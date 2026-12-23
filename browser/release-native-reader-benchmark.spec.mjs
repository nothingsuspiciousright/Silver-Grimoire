import {test,expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
function fixture(count){const rows=[JSON.stringify({chat_metadata:{synthetic:true}})];for(let i=1;i<=count;i++){const mes='<ru>Benchmark '+i+' · '+('Звёзды⠀над морем. The moon was bright. '.repeat(8+i%35))+'</ru><en>Recap '+i+'</en>';rows.push(JSON.stringify({name:'Narrator',mes,swipe_id:0,swipes:[mes,'<ru>Alternative '+i+'</ru>']}))}return Buffer.from(rows.join('\n'))}
for(const count of [1000,10000])test('native persisted story '+count,async({page},info)=>{
 test.setTimeout(180000);
 await page.goto('/');
 const data=fixture(count),origin=new URL(page.url()).origin,headers={Origin:origin,'X-Starlight-Import':'1'};
 const t=performance.now();
 const imported=await page.request.post(origin+'/api/library/import',{timeout:90000,headers:{...headers,'Content-Type':'application/octet-stream','X-Starlight-Filename':'synthetic-'+count+'.jsonl'},data});
 expect(imported.ok()).toBeTruthy();const lib=await imported.json(),importMs=performance.now()-t;expect(lib.entry.messages).toBe(count);
 const createStart=performance.now();
 const create=await page.request.post(origin+'/api/stories',{timeout:150000,headers:{...headers,'Content-Type':'application/json'},data:{source:lib.entry.id,title:'Native benchmark '+randomUUID()}});
 expect(create.ok()).toBeTruthy();const story=await create.json(),materializeMs=performance.now()-createStart;expect(story.messages).toBe(count);
 const openStart=performance.now();
 expect(await page.evaluate(async id=>{const {openStory}=await import('/narrative.js');return openStory(id,0)},story.id)).toBe(true);
 await expect(page.locator('.message[data-id="0"] .body')).toContainText('Benchmark 1 ·',{timeout:90000});
 const openMs=performance.now()-openStart;
 const metrics=await page.evaluate(()=>window.starlightReaderDiagnostics());
 const result={project:info.project.name,count,bytes:data.length,importMs,materializeMs,openMs,metrics};
 console.log('STARLIGHT_NATIVE '+JSON.stringify(result));await info.attach('native-reader-benchmark.json',{body:JSON.stringify(result,null,2),contentType:'application/json'});
});
test('library refuses a 30k compact fixture without hitting byte limit',async({page},info)=>{
 await page.goto('/');const data=Buffer.from(Array.from({length:30000},(_,i)=>JSON.stringify({name:'Narrator',mes:'Message '+i})).join('\n'));
 const origin=new URL(page.url()).origin;
 const response=await page.request.post(origin+'/api/library/import',{headers:{Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/octet-stream','X-Starlight-Filename':'synthetic-30k.jsonl'},data});
 expect(response.status()).toBe(413);
 const body=await response.json();expect(body.error).toContain('20 000');
 console.log('STARLIGHT_NATIVE_LIMIT '+JSON.stringify({bytes:data.length,count:30000,code:response.status(),error:body.error}));
});
