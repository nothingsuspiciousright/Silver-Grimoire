import {test,expect} from '@playwright/test';
import {cpus,totalmem,platform,release} from 'node:os';
const summarize=xs=>{const a=[...xs].sort((a,b)=>a-b);return {samples:a.length,p50:a[Math.ceil(a.length*.5)-1],p95:a[Math.ceil(a.length*.95)-1],max:a.at(-1)}};
function fixture(count){const rows=[JSON.stringify({chat_metadata:{synthetic:true}})];for(let i=1;i<=count;i++){const mes='<ru>Benchmark '+i+' · '+('Звёзды⠀над морем. The moon was bright. '.repeat(8+i%35))+'</ru><en>Recap '+i+'</en>';rows.push(JSON.stringify({name:'Narrator',mes,swipe_id:0,swipes:[mes,'<ru>Alternative '+i+'</ru>']}))}return Buffer.from(rows.join('\n'))}
async function timedJump(page,id){return page.evaluate(async id=>{
 const t=performance.now();document.querySelector('#number').value=id;document.querySelector('#jump').click();
 return await new Promise((resolve,reject)=>{const tick=()=>{const el=document.querySelector('.message[data-id="'+(id-1)+'"] .body');const v=document.querySelector('#viewport');const rect=el?.getBoundingClientRect(),vr=v.getBoundingClientRect();if(el&&el.textContent.startsWith('Benchmark '+id+' ·')&&rect.bottom>vr.top&&rect.top<vr.bottom)return resolve(performance.now()-t);if(performance.now()-t>10000)return reject(Error('jump timeout '+id));requestAnimationFrame(tick)};requestAnimationFrame(tick)});
 },id)}
for(const count of [300,1000,3000,10000])test('reader benchmark '+count,async({page},info)=>{
 test.setTimeout(120000);
 const data=fixture(count);await page.goto('/');await page.locator('#file').setInputFiles({name:'synthetic.jsonl',mimeType:'text/plain',buffer:data});await expect(page.locator('.message[data-id="0"] .body')).toContainText('Benchmark 1 ·');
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
 const report={project:info.project.name,host:{os:platform(),release:release(),cpu:cpus()[0]?.model,ramBytes:totalmem()},fixture:{count,bytes:data.length},metrics,randomJumpMs:summarize(random),warmAdjacentJumpMs:summarize(warm),swipeMs:summarize(swipes),frameIntervalMs:summarize(frameIntervals),limitations:'CI headless Chromium; mobile viewport emulation, not real Android. Timings include next animation frame. Cache warmth is workload-defined, not proof of cache hit. Heap excludes worker and native memory.'};
 console.log('STARLIGHT_BENCHMARK '+JSON.stringify(report));await info.attach('reader-benchmark.json',{body:JSON.stringify(report,null,2),contentType:'application/json'});
 expect(metrics.maxDom).toBeLessThanOrEqual(40);
 expect(metrics.maxCache).toBeLessThanOrEqual(96);
});
