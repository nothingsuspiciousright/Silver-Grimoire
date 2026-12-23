import {test,expect} from '@playwright/test';
import {cpus,totalmem,platform,release,tmpdir} from 'node:os';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
const summarize=xs=>{const a=[...xs].sort((a,b)=>a-b);return {samples:a.length,p50:a[Math.ceil(a.length*.5)-1],p95:a[Math.ceil(a.length*.95)-1],max:a.at(-1)}};
function fixture(count){const rows=[JSON.stringify({chat_metadata:{synthetic:true}})];for(let i=1;i<=count;i++){const mes='<ru>Benchmark '+i+' · '+('Звёзды⠀над морем. The moon was bright. '.repeat(8+i%35))+'</ru><en>Recap '+i+'</en>';rows.push(JSON.stringify({name:'Narrator',mes,swipe_id:0,swipes:[mes,'<ru>Alternative '+i+'</ru>']}))}return Buffer.from(rows.join('\n'))}
async function timedJump(page,id){return page.evaluate(async id=>{
 const t=performance.now();document.querySelector('#number').value=id;document.querySelector('#jump').click();
 return await new Promise((resolve,reject)=>{const tick=()=>{const el=document.querySelector('.message[data-id="'+(id-1)+'"] .body');const v=document.querySelector('#viewport');const rect=el?.getBoundingClientRect(),vr=v.getBoundingClientRect();if(el&&el.textContent.startsWith('Benchmark '+id+' ·')&&rect.bottom>vr.top&&rect.top<vr.bottom)return resolve(performance.now()-t);if(performance.now()-t>10000)return reject(Error('jump timeout '+id));requestAnimationFrame(tick)};requestAnimationFrame(tick)});
 },id)}
for(const count of [1000,10000,20000])test('reader file benchmark '+count,async({page},info)=>{
 test.setTimeout(120000);
 const data=fixture(count);const dir=await mkdtemp(join(tmpdir(),'reader-bench-file-'));const file=join(dir,'synthetic.jsonl');await writeFile(file,data);await info.attach('fixture-digest.txt',{body:'Synthetic file generated locally; '+data.length+' bytes',contentType:'text/plain'});await page.goto('/');const client=await page.context().newCDPSession(page);await client.send('Performance.enable');const heap=async()=>Object.fromEntries((await client.send('Performance.getMetrics')).metrics.filter(x=>['JSHeapUsedSize','JSHeapTotalSize','Documents','Nodes','JSEventListeners'].includes(x.name)).map(({name,value})=>[name,value]));const heapBefore=await heap();const openingStarted=performance.now();await page.locator('#file').setInputFiles(file);await expect(page.locator('.message[data-id="0"] .body')).toContainText('Benchmark 1 ·');
 const openingMs=performance.now()-openingStarted;const heapOpened=await heap();
 const distinct=[];for(let i=1;i<=12;i++)distinct.push(Math.max(2,Math.min(count,Math.floor(count*i/13))));
 const random=[];for(const id of distinct)random.push(await timedJump(page,id));
 const base=Math.floor(count/2);await timedJump(page,base);await timedJump(page,base+1);
 const warm=[];for(let i=0;i<20;i++)warm.push(await timedJump(page,base+i%2));
 const swipes=await page.evaluate(async id=>{
  const results=[];const wait=(text,t)=>new Promise((resolve,reject)=>{const tick=()=>{const b=document.querySelector('.message[data-id="'+(id-1)+'"] .body');if(b?.textContent.startsWith(text))return resolve(performance.now()-t);if(performance.now()-t>10000)return reject(Error('swipe timeout'));requestAnimationFrame(tick)};requestAnimationFrame(tick)});
  for(let i=0;i<10;i++){const selector='.message[data-id="'+(id-1)+'"] .swipes button';const buttons=document.querySelectorAll(selector);const t=performance.now();buttons[i%2===0?1:0].click();results.push(await wait(i%2===0?'Alternative '+id:'Benchmark '+id+' ·',t))}
  return results;
 },base+1);
 const frameIntervals=await page.evaluate(async()=>{const v=document.querySelector('#viewport'),intervals=[];let prior=performance.now();for(let i=0;i<90;i++){await new Promise(requestAnimationFrame);const now=performance.now();intervals.push(now-prior);prior=now;v.scrollTop+=i<45?70:-70}return intervals});
 const metrics=await page.evaluate(()=>window.starlightReaderDiagnostics());
 const heapAfter=await heap();await page.locator('#cancel').click();await page.waitForTimeout(200);await client.send('HeapProfiler.collectGarbage');const heapClosed=await heap();await rm(dir,{recursive:true,force:true});
 const report={openingMs,heapBefore,heapOpened,heapAfter,heapClosed,project:info.project.name,host:{os:platform(),release:release(),cpu:cpus()[0]?.model,ramBytes:totalmem()},fixture:{count,bytes:data.length},metrics,randomJumpMs:summarize(random),warmAdjacentJumpMs:summarize(warm),swipeMs:summarize(swipes),frameIntervalMs:summarize(frameIntervals),limitations:'CI headless Chromium; mobile viewport emulation, not real Android. Timings include next animation frame. Cache warmth is workload-defined, not proof of cache hit. Heap excludes worker and native memory.'};
 console.log('STARLIGHT_BENCHMARK '+JSON.stringify(report));await info.attach('reader-benchmark.json',{body:JSON.stringify(report,null,2),contentType:'application/json'});
 expect(metrics.maxDom).toBeLessThanOrEqual(40);
 expect(metrics.maxCache).toBeLessThanOrEqual(96);
});

test('reader rejects 30,000 messages with an explicit limit',async({page},info)=>{
 test.setTimeout(120000);
 const data=fixture(30000),dir=await mkdtemp(join(tmpdir(),'reader-bench-file-')),file=join(dir,'synthetic.jsonl');
 try{
  await writeFile(file,data);await page.goto('/');
  const start=performance.now();await page.locator('#file').setInputFiles(file);
  await expect(page.locator('#status')).toHaveText('Limit: 20,000 messages.');
  const metrics={project:info.project.name,count:30000,bytes:data.length,limitRejectionMs:performance.now()-start,status:await page.locator('#status').textContent()};
  console.log('STARLIGHT_LIMIT '+JSON.stringify(metrics));
  await expect(page.locator('.message')).toHaveCount(0);
 }finally{await rm(dir,{recursive:true,force:true})}
});
