import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createSummaryService,fitSummaryBatch,appendSummarySuffix,buildSummarySnapshot} from '../lib/summary-service.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';

test('summary batch fits whole entries and exact continuation overlap',()=>{
 const entries=['a'.repeat(1500),'b'.repeat(1500)];
 const batch=fitSummaryBatch(entries,x=>[{role:'user',content:x.join('\n')}],4096,1000);
 assert.equal(batch.count,1);assert.equal(batch.messages[0].content,entries[0]);
 assert.equal(appendSummarySuffix('Before '+'x'.repeat(30),'x'.repeat(30)+' after'),'Before '+'x'.repeat(30)+' after');
});
test('frozen Summary interruption, resume, explicit Apply and next reviewed batch',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-summary-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));
 let s=await n.create({title:'Summary test',text:'<ru>LONG BODY</ru><en>SHORT RECAP</en>'});
 s=await n.mutate(s.id,{revision:s.revision,op:'append',role:'user',text:'USER TURN'});
 s=await n.mutate(s.id,{revision:s.revision,op:'append',text:'ORIGINAL FALLBACK'});
 let requests=[];
 const mock=async(url,o)=>{const p=JSON.parse(o.body);requests.push(p);assert.equal(p.verbosity,undefined);assert.equal(p.tools,undefined);if(requests.length===1)return new Response('data: '+JSON.stringify({choices:[{delta:{content:'Partial book'}}]})+'\n\n',{headers:{'content-type':'text/event-stream'}});return Response.json({model:'fixture',choices:[{message:{content:' continued'},finish_reason:'stop'}]})};
 const api=createSummaryService(root,n,null,null,mock),body={story:s.id,revision:s.revision,context:10000,maxOutput:1000,prompt:'ORIGINAL SKELETON',connection:{endpoint:'https://example.test/v1',key:'fixture',model:'gpt-5',stream:true,verbosity:'high',webSearch:true,media:true,requestReasoning:true}};
 await assert.rejects(api.generate({...body,op:'start'},new AbortController().signal,()=>{}));
 let state=await api.status(s.id);assert.equal(state.job.text,'Partial book');assert.equal(state.job.status,'interrupted');assert.equal((await n.memory(s.id)).memory.summary,null);
 const reopened=createSummaryService(root,n,null,null,mock);
 await reopened.generate({...body,op:'resume',jobId:state.job.id,prompt:'CHANGED PROMPT',connection:{...body.connection,stream:false}},new AbortController().signal,()=>{});
 state=await reopened.status(s.id);assert.equal(state.job.text,'Partial book continued');
 assert.match(requests[1].messages[0].content,/ORIGINAL SKELETON/);assert.doesNotMatch(requests[1].messages[0].content,/CHANGED PROMPT/);
 assert.match(requests[0].messages[1].content,/SHORT RECAP/);assert.match(requests[0].messages[1].content,/USER TURN/);assert.match(requests[0].messages[1].content,/ORIGINAL FALLBACK/);assert.doesNotMatch(requests[0].messages[1].content,/LONG BODY/);
 const applied=await reopened.mutate({op:'apply',story:s.id,revision:s.revision,jobId:state.job.id,reviewed:true});
 s=await n.snapshot(s.id);assert.equal(s.revision,applied.revision);const memory=(await n.memory(s.id)).memory;
 assert.equal(memory.summary.text,'Partial book continued');assert.equal(memory.summary.coverage.reviewed,true);assert.equal(memory.mode,'off');assert.equal((await reopened.status(s.id)).job,null);
 s=await n.mutate(s.id,{revision:s.revision,op:'append',text:'NEXT EVENT'});
 const next=await buildSummarySnapshot(n,null,s,(await n.memory(s.id)).memory,body);
 assert.equal(next.coverage.start,3);assert.match(next.messages[1].content,/NEXT EVENT/);assert.match(next.messages[1].content,/Partial book continued/);assert.doesNotMatch(next.messages[1].content,/ORIGINAL FALLBACK/);
});
test('Summary-only injection and macro duplication guard',()=>{
 const memory={...emptyMemory(),summaryEnabled:true,summary:{id:'s',manual:true,text:'A'},summaryConfig:{position:'depth',depth:1,role:'system',template:'[Summary: {{summary}}]',budget:32000}};
 const rows=[{mes:'first',is_user:true},{mes:'second'}];
 const input={memory,rows,settings:{context:10000,output:1000},preset:defaultPreset()};
 let p=compile(input);assert.equal(p.blocked,false);assert.equal(p.memory.covered,0);assert.equal(p.savings.archive,null);assert.equal(p.messages.filter(m=>m.content==='[Summary: A]').length,1);
 const preset=defaultPreset();preset.prompts[0]={...preset.prompts[0],content:'Book: {{palimpest}}'};
 p=compile({...input,preset});assert.equal(p.blocked,true);
 p=compile({...input,preset,memory:{...memory,summaryConfig:{...memory.summaryConfig,position:'none'}}});assert.equal(p.blocked,false);assert(p.messages.some(m=>m.content==='Book: A'));
});

test('summary batching uses injected token measure, not UTF-8 bytes',()=>{
 const entries=['Я'.repeat(1500),'Б'.repeat(1500)],make=x=>[{role:'user',content:x.join('\n')}];
 const estimate=messages=>messages.reduce((n,m)=>n+Math.ceil(m.content.length/3)+6,0);
 assert.equal(fitSummaryBatch(entries,make,4096,1000,estimate).count,2);
 assert.throws(()=>fitSummaryBatch(entries,make,4096,1000),/one complete message/);
});
