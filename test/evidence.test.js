import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createEvidenceService,parseEvidenceResponse,fitEvidencePrefix} from '../lib/evidence-service.js';
import {planEvidenceExtraction} from '../lib/evidence-core.js';
import {createHash} from 'node:crypto';
import {projectMemory} from '../lib/memory-core.js';

async function setup(t,lines){
 const root=await mkdtemp(join(tmpdir(),'starlight-evidence-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let v=await n.create({title:'Evidence',text:lines[0]});const id=v.id;
 for(const text of lines.slice(1))v=await n.mutate(id,{revision:v.revision,op:'append',text});
 return {n,id,get revision(){return v.revision},async refresh(){v=await n.snapshot(id)},async act(action){v=await n.mutate(id,{revision:v.revision,op:'memory',action});return (await n.memory(id)).memory},async edit(index,text){v=await n.mutate(id,{revision:v.revision,op:'edit',message:(await n.snapshot(id)).rowIds[index],text})},async project(){const rows=[];for await(const r of n.contextRows(id,v.revision))rows.push(r);return projectMemory((await n.memory(id)).memory,rows)}};
}
const candidate=(message,quote,text,extra={})=>({kind:'genesis',message,quote,text,category:'event',scope:'current',...extra});
test('isolated extraction retains evidence omitted from recap, rejects invented quotes and stores ASK only',async t=>{
 const x=await setup(t,['<ru>The key was buried.</ru><en>They went home.</en>','Noah entered.']);
 let requests=0;
 const service=createEvidenceService(x.n,null,async(url,o)=>{
  requests++;const p=JSON.parse(o.body);assert.equal(p.verbosity,undefined);assert.equal(p.tools,undefined);assert.match(p.messages[1].content,/The key was buried/);assert.match(p.messages[1].content,/They went home/);
  return Response.json({choices:[{message:{content:JSON.stringify({items:[candidate(1,'The key was buried.','The key is buried',{category:'secret',knows:[]}),candidate(2,'Nonexistent quote','False fact')],questions:[{message:2,text:'Who saw Noah enter?'}]})},finish_reason:'stop'}]});
 });
 const body={story:x.id,revision:x.revision,from:1,to:2,context:24000,maxOutput:1000,connection:{endpoint:'https://example.test/v1',key:'fixture',model:'gpt-5',stream:false,verbosity:'high',webSearch:true,media:true,requestReasoning:true}};
 const result=await service(body,new AbortController().signal);assert.equal(requests,1);await x.refresh();assert.equal(x.revision,result.revision);
 let m=(await x.n.memory(x.id)).memory;assert.equal(m.facts.length,0);assert.equal(m.candidates.length,1);assert.equal(m.questions.length,1);assert.equal(m.evidenceReport.results[1].status,'rejected');assert.equal(m.candidates[0].hidden,true);
 await x.act({type:'evidence-config',genesis:true,anima:false});
 assert(!(await x.project()).blocks.some(b=>b.content.includes('The key is buried')));
 m=await x.act({type:'evidence-review',items:[{id:m.candidates[0].id,decision:'approve'}]});
 assert.equal(m.facts.length,1);assert((await x.project()).blocks.some(b=>b.content.includes('HIDDEN · KNOWS: NONE CONFIRMED')));
 m=await x.act({type:'evidence-check-review',id:m.evidenceChecks[0].id});assert.equal(m.evidenceChecks[0].reviewed,true);
 await x.act({type:'summary-only'});assert(!(await x.project()).blocks.some(b=>b.content.includes('The key is buried')));
});
test('mixed decisions validate independently and reject stale exact sources',async t=>{
 const x=await setup(t,['First source','Second source','Third source']);
 let m=await x.act({type:'evidence-batch',from:1,to:3,items:[candidate(1,'First source','First'),candidate(2,'Second source','Second'),candidate(3,'Third source','Third')]});
 const ids=m.candidates.map(c=>c.id);
 await x.edit(1,'Changed second');
 m=await x.act({type:'evidence-review',items:[{id:ids[0],decision:'approve'},{id:ids[1],decision:'approve'},{id:ids[2],decision:'reject'}]});
 assert.deepEqual(m.evidenceReport.results.map(x=>x.status),['approve','error','reject']);assert.equal(m.facts.length,1);assert.equal(m.candidates.length,1);
 await assert.rejects(x.act({type:'evidence-check-review',id:m.evidenceChecks[0].id}),e=>e.status===409);
});
test('Anima replay preserves historical scope and hidden facts, distinct bilingual identities',async t=>{
 const x=await setup(t,['At the pier','At the inn','Dream of the garden','Noah told nobody the secret','Noah and another Noah']);
 const loc=(i,q,text,extra={})=>candidate(i,q,text,{kind:'anima',category:'location',slot:'location',...extra});
 let m=await x.act({type:'evidence-batch',from:1,to:5,items:[loc(1,'At the pier','LOCATION PIER'),loc(2,'At the inn','LOCATION INN'),loc(3,'Dream of the garden','DREAM GARDEN',{scope:'dream'}),loc(4,'Noah told nobody the secret','PRIVATE LOCATION',{hidden:true}),{kind:'entity',message:5,quote:'Noah and another Noah',en:'Noah',ru:'Ноа',aliases_en:['N.'],aliases_ru:[]},{kind:'entity',message:5,quote:'another Noah',en:'Noah',ru:'Ноа',aliases_en:['Other'],aliases_ru:[]} ]});
 assert.equal(m.candidates.length,6);m=await x.act({type:'evidence-review',items:m.candidates.map(c=>({id:c.id,decision:'approve'}))});
 assert.equal(m.entities.length,2);assert.notEqual(m.entities[0].id,m.entities[1].id);assert.equal(m.facts.length,4);
 await x.act({type:'evidence-config',genesis:false,anima:true});
 const p=await x.project(),text=p.blocks.map(b=>b.content).join('\n');
 assert.equal(p.blocked,false);assert.doesNotMatch(text,/LOCATION PIER/);assert.doesNotMatch(text,/LOCATION INN/);assert.match(text,/DREAM GARDEN/);assert.match(text,/HIDDEN · KNOWS: NONE CONFIRMED.*PRIVATE LOCATION/);assert.equal(p.evidence.historical,2);
 m=await x.act({type:'evidence-batch',from:2,to:2,items:[candidate(2,'At the inn','FIRST STATE',{kind:'anima',category:'condition',slot:'condition:injury'}),candidate(2,'At the inn','CONFLICTING STATE',{kind:'anima',category:'condition',slot:'condition:injury'})]});
 await x.act({type:'evidence-review',items:m.candidates.map(c=>({id:c.id,decision:'approve'}))});assert.equal((await x.project()).blocked,true);
});
test('strict JSON response parsing does not silently repair malformed output',()=>{
 assert.throws(()=>parseEvidenceResponse('almost JSON'),e=>e.status===422);
 assert.deepEqual(parseEvidenceResponse('```json\n{"items":[]}\n```'),{items:[],questions:[]});
});

test('Evidence streams provider output and saves only complete JSON',async t=>{
 const x=await setup(t,['A blue lantern was found.','A door opened.']);
 const progress=[];
 const service=createEvidenceService(x.n,null,async(url,o)=>{
  const p=JSON.parse(o.body);assert.equal(p.stream,true);assert.equal(o.headers.Accept,'text/event-stream');
  const content=JSON.stringify({items:[candidate(1,'A blue lantern was found.','A blue lantern was found.')],questions:[]});
  const frames=[{model:'provider-reported-extractor',choices:[{delta:{content:content.slice(0,20)}}]},{choices:[{delta:{content:content.slice(20)},finish_reason:'stop'}]}];
  return new Response(frames.map(v=>'data: '+JSON.stringify(v)+'\n\n').join('')+'data: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream'}});
 });
 const body={story:x.id,revision:x.revision,from:1,to:2,context:24000,maxOutput:1000,progress:true,connection:{endpoint:'https://example.test/v1',key:'fixture',model:'gpt-5',stream:false}};
 const result=await service(body,new AbortController().signal,e=>progress.push(e));
 assert(progress.some(x=>x.stage==='extraction'&&x.state==='receiving'));assert(progress.some(x=>x.state==='saving'));
 const live=progress.filter(e=>e.type==='metrics');assert.equal(live[0].metrics.requestedModel,'gpt-5');assert.equal(live[0].metrics.providerModel,null);assert.equal(live.at(-1).metrics.providerModel,'provider-reported-extractor');assert.equal(live.at(-1).metrics.done,true);
 const m=(await x.n.memory(x.id,result.revision)).memory;assert.equal(m.candidates.length,1);assert.equal(m.facts.length,0);
});
test('524 reports extraction stage and does not save or retry',async t=>{
 const x=await setup(t,['A blue lantern was found.']);let calls=0;
 const service=createEvidenceService(x.n,null,async()=>{calls++;return new Response('<html>timeout</html>',{status:524})});
 await assert.rejects(service({story:x.id,revision:x.revision,from:1,to:1,context:24000,maxOutput:1000,progress:true,connection:{endpoint:'https://example.test/v1',key:'fixture',model:'gpt-5'}},new AbortController().signal),/Evidence extraction.*Provider HTTP 524.*Proxy timed out/);
 assert.equal(calls,1);assert.equal((await x.n.memory(x.id)).memory.candidates.length,0);
});

test('small auxiliary context refuses the fixed extraction contract before calling the provider',async t=>{
 const x=await setup(t,['A blue lantern was found.']);let calls=0;
 const service=createEvidenceService(x.n,null,async()=>{calls++;throw Error('unexpected provider request')});
 // This explicit 4k fixture is about the budget guard, not transport. The
 // normal streaming/HTTP tests reserve enough room for the current contract.
 await assert.rejects(service({story:x.id,revision:x.revision,from:1,to:1,context:4096,maxOutput:3000,connection:{endpoint:'https://example.test/v1',key:'fixture',model:'gpt-5'}},new AbortController().signal),/exceeds budget|smaller range/);
 assert.equal(calls,0);assert.equal((await x.n.memory(x.id)).memory.candidates.length,0);
});

test('budget fitting keeps a whole-message prefix without a provider call',async()=>{
 const rows=[{message:1,text:'a'.repeat(100)},{message:2,text:'b'.repeat(100)},{message:3,text:'c'.repeat(100)}],make=records=>[{role:'user',content:JSON.stringify(records)}],measure=async m=>m[0].content.length;
 const p=await fitEvidencePrefix(rows,make,measure,270,true);
 assert.equal(p.count,2);assert.deepEqual(JSON.parse(p.messages[0].content),rows.slice(0,2));
 await assert.rejects(fitEvidencePrefix(rows,make,measure,270,false),/smaller range/);
 await assert.rejects(fitEvidencePrefix(rows,make,measure,20,true),/one complete source/);
});
test('automatic extraction resumes only uncovered source ranges, checks modes and hashes',()=>{
 const refs=Array.from({length:40},(_,i)=>({id:'r'+i,hash:'h'+i}));
 const sig=(from,to)=>createHash('sha256').update(JSON.stringify(refs.slice(from-1,to).map(r=>[r.id,r.hash]))).digest('hex');
 const s={mode:'chronicle',volumes:[{id:'v',source:refs}],candidates:[],facts:[],evidenceConfig:{genesis:true,anima:true},evidenceChecks:[]};
 assert.deepEqual([planEvidenceExtraction(s,refs).from,planEvidenceExtraction(s,refs).to],[1,40]);
 s.evidenceChecks.push({volumeId:'v',from:1,to:12,kind:'both',signature:sig(1,12)});
 assert.equal(planEvidenceExtraction(s,refs).from,13);
 s.evidenceChecks.push({volumeId:'v',from:25,to:40,kind:'both',signature:sig(25,40)});
 assert.equal(planEvidenceExtraction(s,refs).to,24);
 s.evidenceChecks.push({volumeId:'v',from:13,to:24,kind:'genesis',signature:sig(13,24)});
 assert.equal(planEvidenceExtraction(s,refs).from,13);
 s.evidenceChecks.push({volumeId:'v',from:13,to:24,kind:'both',signature:'stale'});
 assert.equal(planEvidenceExtraction(s,refs).from,13);
 s.evidenceChecks.push({volumeId:'v',from:13,to:24,kind:'both',signature:sig(13,24)});
 assert.equal(planEvidenceExtraction(s,refs),null);
});

test('Anima continuity supplies latest verified prior slot and never revives a restricted or stale state',async()=>{
 const {priorAnimaCandidates,priorAnimaHints}=await import('../lib/narrative-distillation.js');
 const refs=[{id:'a',hash:'1'},{id:'b',hash:'2'},{id:'c',hash:'3'}],ids=refs.map(r=>r.id),rows=new Map(refs.map((r,index)=>[r.id,{index,hash:r.hash,row:{mes:'source '+r.id}}]));
 const fact=(i,slot,text,extra={})=>({kind:'anima',scope:'current',slot,text,source:refs[i],message:i+1,quote:'source '+ids[i],...extra});
 const a=fact(0,'obligation:letter','Letter promised'),b=fact(1,'obligation:letter','Letter sent',{historyOnly:true}),c=fact(2,'obligation:letter','Secret letter',{hidden:true});
 const hints=(facts,from)=>priorAnimaHints(priorAnimaCandidates({facts},from,ids),rows,ids,from);
 assert.deepEqual(hints([a,b],2),[{slot:b.slot,text:b.text,message:2,historyOnly:true}]);assert.deepEqual(hints([a,b,c],3),[{slot:c.slot,text:c.text,message:3,hidden:true,knows:[],permissions:'Narrator-only except explicitly confirmed names; never infer disclosure'}]);assert.deepEqual(hints([a,{...b,quote:'absent'}],2),[]);assert.deepEqual(hints([a,b],1),[{slot:a.slot,text:a.text,message:1}]);
});

test('auditor honors streaming preference independently of browser progress',async()=>{
 const {auditConnection}=await import('../lib/evidence-service.js');
 const c={endpoint:'https://example.test/v1',key:'fixture',model:'gpt-5'};
 assert.equal(auditConnection({...c,stream:false}).stream,false);
 assert.equal(auditConnection({...c,stream:true}).stream,true);
});

test('older unfinished volume survives newer approval and incomplete checkpoint is not coverage',()=>{
 const refs=Array.from({length:8},(_,i)=>({id:'r'+i,hash:'h'+i}));
 const sig=(a,b)=>createHash('sha256').update(JSON.stringify(refs.slice(a-1,b).map(r=>[r.id,r.hash]))).digest('hex');
 const s={mode:'chronicle',recent:2,volumes:[{id:'old',source:refs.slice(0,3)},{id:'new',source:refs.slice(3,6)}],evidenceConfig:{genesis:true,anima:true},evidenceChecks:[{volumeId:'old',from:1,to:3,kind:'both',signature:sig(1,3),incomplete:true}]};
 assert.equal(planEvidenceExtraction(s,refs).volume,'old');
 s.evidenceChecks.push({volumeId:'old',from:1,to:3,kind:'genesis',signature:sig(1,3)},{volumeId:'old',from:1,to:3,kind:'anima',signature:sig(1,3)});
 assert.equal(planEvidenceExtraction(s,refs).volume,'new');
 s.evidenceChecks.push({volumeId:'new',from:4,to:6,kind:'both',signature:sig(4,6)});
 assert.equal(planEvidenceExtraction(s,refs),null);
});
test('invalid extraction is recorded but never certifies source coverage',async t=>{
 const x=await setup(t,['The blue key remained.','New scene.']);
 const m=await x.act({type:'evidence-batch',origin:'model',kind:'both',from:1,to:1,items:[candidate(1,'invented quote','False')]});
 assert.equal(m.evidenceChecks[0].incomplete,true);assert.equal(m.evidenceReport.incomplete,true);assert.equal(m.candidates.length,0);
});

test('all outstanding disjoint volume ranges are exposed while legacy first-plan API remains stable',async()=>{
 const {planEvidenceExtractions}=await import('../lib/evidence-core.js');
 const refs=Array.from({length:10},(_,i)=>({id:'r'+i,hash:'h'+i}));
 const s={mode:'chronicle',recent:2,volumes:[{id:'a',source:refs.slice(0,4)},{id:'b',source:refs.slice(4,8)}],evidenceConfig:{genesis:true,anima:true},evidenceChecks:[]};
 const plans=planEvidenceExtractions(s,refs);
 assert.deepEqual(plans.map(p=>[p.volume,p.from,p.to]),[['a',1,4],['b',5,8]]);
 assert.deepEqual(planEvidenceExtraction(s,refs),plans[0]);
 assert.deepEqual(planEvidenceExtractions({...s,memoryPaused:true},refs),[]);
});

test('one audit call sends the whole pending batch, saves partial verdicts, never retries by itself',async t=>{
 const x=await setup(t,['The red door opened.','The blue lantern broke.','The silver bell rang.']);
 const items=[candidate(1,'The red door opened.','The red door opened.'),candidate(2,'The blue lantern broke.','The blue lantern broke.'),candidate(3,'The silver bell rang.','The silver bell rang.')];
 const m=await x.act({type:'evidence-batch',origin:'model',from:1,to:3,items});
 assert.equal(m.candidates.length,3);
 const packets=[];
 const service=createEvidenceService(x.n,null,async(url,o)=>{
  const p=JSON.parse(o.body),packet=JSON.parse(p.messages.find(m=>m.role==='user').content);
  packets.push(packet.candidates.map(c=>c.id));
  assert(p.messages.some(m=>m.role==='system'&&m.content.includes('Return exactly '+packet.candidates.length+' decision objects')));
  const selected=packets.length===1?packet.candidates.slice(0,1):packet.candidates;
  const decisions=selected.map(c=>({id:c.id,decision:'approve',reason:'Exact original event.',privacy:'public'}));
  return Response.json({model:'provider-reported-auditor',choices:[{message:{content:JSON.stringify({decisions})},finish_reason:'stop'}]});
 });
 const body={story:x.id,revision:x.revision,auditOnly:true,context:100000,maxOutput:16000,connection:{endpoint:'https://example.test/v1',key:'fixture',model:'gpt-5',stream:false}};
 const auditEvents=[];const first=await service(body,new AbortController().signal,e=>auditEvents.push(e));const live=auditEvents.filter(e=>e.type==='metrics');assert.equal(live[0].stage,'audit');assert.equal(live[0].metrics.requestedModel,'gpt-5');assert.equal(live.at(-1).metrics.providerModel,'provider-reported-auditor');assert.equal(packets.length,1);assert.equal(packets[0].length,3);assert.equal(first.auditSent,3);assert.equal(first.auditVerdicts,1);assert.equal(first.auditMissingVerdicts,2);assert.equal(first.auditFinish,'stop');assert.equal(first.auditPending,2);assert.equal(first.auditNeedsConsent,true);
 const second=await service({...body,revision:first.revision},new AbortController().signal);assert.equal(packets.length,2);assert.equal(packets[1].length,2);assert(!packets[1].includes(packets[0][0]));assert.equal(second.auditPending,0);
});

test('incomplete source checkpoints stop automatic re-extraction without marking coverage or hiding untouched suffixes',async()=>{
 const {planEvidenceExtractions}=await import('../lib/evidence-core.js');
 const refs=Array.from({length:67},(_,i)=>({id:'r'+i,hash:'h'+i}));
 const sig=(a,b)=>createHash('sha256').update(JSON.stringify(refs.slice(a-1,b).map(r=>[r.id,r.hash]))).digest('hex');
 const s={mode:'chronicle',recent:14,volumes:[{id:'v',source:refs.slice(0,39)}],evidenceConfig:{genesis:true,anima:true},evidenceChecks:[
  {volumeId:'v',from:1,to:22,kind:'both',signature:sig(1,22),incomplete:true},
  {volumeId:'v',from:1,to:39,kind:'both',signature:sig(1,39),incomplete:true,bundled:true}
 ]};
 assert.deepEqual(planEvidenceExtractions(s,refs).map(p=>[p.from,p.to,p.manualOnly??false]),[[1,39,true]]);
 s.evidenceChecks.pop();
 assert.deepEqual(planEvidenceExtractions(s,refs).map(p=>[p.from,p.to,p.manualOnly??false]),[[1,22,true],[23,39,false]]);
 s.evidenceChecks.push({volumeId:'v',from:1,to:22,kind:'both',signature:sig(1,22)});
 assert.deepEqual(planEvidenceExtractions(s,refs).map(p=>[p.from,p.to,p.manualOnly??false]),[[23,39,false]]);
});

test('extraction preserves exact display-space proof and durable diagnostics after review',async t=>{
 const x=await setup(t,['A\u2800blue\u2800key.','The\u2800gate\u2800opened.','A\u2800red key. A red\u2800key.']);
 let m=await x.act({type:'evidence-batch',origin:'model',kind:'both',from:1,to:3,items:[
  candidate(2,'The gate opened.','Gate opened',{support:[{message:1,quote:'A blue key.'}]}),
  candidate(3,'A red key.','Ambiguous'),
  candidate(1,'A green key.','Invented')]});
 assert.equal(m.candidates.length,1);
 assert.equal(m.candidates[0].quote,'The\u2800gate\u2800opened.');
 assert.equal(m.candidates[0].support[0].quote,'A\u2800blue\u2800key.');
 const check=m.evidenceChecks[0];
 assert.equal(check.incomplete,true);
 assert.deepEqual(check.extractionResults.map(r=>[r.kind,r.message,r.status]),[['genesis',2,'candidate'],['genesis',3,'rejected'],['genesis',1,'rejected']]);
 m=await x.act({type:'evidence-review',items:[{id:m.candidates[0].id,decision:'approve'}]});
 assert.equal(m.evidenceReport.kind,'review');
 assert.deepEqual(m.evidenceChecks[0].extractionResults,check.extractionResults);
});

test('shared display-space resolver preserves punctuation, offsets and ambiguity checks',async()=>{
 const {auxiliaryData,restoreDisplayQuote}=await import('../lib/auxiliary-display-spaces.js');
 const raw='Ada\u2800read.\nNext\u2800line.';
 assert.equal(JSON.parse(auxiliaryData({text:raw})).text,'Ada read.\nNext line.');
 assert.equal(restoreDisplayQuote(raw,'Ada read.',{normalized:true}),'Ada\u2800read.');
 assert.equal(restoreDisplayQuote(raw,'Ada read!',{normalized:true}),null);
 assert.equal(restoreDisplayQuote(raw+' Ada read.','Ada read.',{normalized:true}),null);
});

test('localized quotation failure retries only its source, preserving unaffected extracted range',async()=>{
 const {planEvidenceExtractions}=await import('../lib/evidence-core.js');
 const refs=Array.from({length:10},(_,i)=>({id:'r'+i,hash:'h'+i}));
 const sig=(a,b)=>createHash('sha256').update(JSON.stringify(refs.slice(a-1,b).map(r=>[r.id,r.hash]))).digest('hex');
 const s={mode:'chronicle',recent:2,volumes:[{id:'v',source:refs.slice(0,8)}],evidenceConfig:{genesis:true,anima:true},evidenceChecks:[
  {volumeId:'v',from:1,to:6,kind:'both',signature:sig(1,6),incomplete:true,extractionResults:[{status:'candidate',kind:'genesis',message:1},{status:'rejected',kind:'anima',message:4,reason:'Exact quote absent from source'}]}
 ]};
 assert.deepEqual(planEvidenceExtractions(s,refs).map(p=>[p.from,p.to,!!p.manualOnly]),[[4,4,true],[7,8,false]]);
 s.evidenceChecks.push({volumeId:'v',from:4,to:4,kind:'both',signature:sig(4,4)});
 assert.deepEqual(planEvidenceExtractions(s,refs).map(p=>[p.from,p.to]),[[7,8]]);
 s.evidenceChecks.pop();s.evidenceChecks[0].extractionResults[1].reason='Exact supporting quote absent from source';
 assert.deepEqual(planEvidenceExtractions(s,refs).map(p=>[p.from,p.to,!!p.manualOnly]),[[1,6,true],[7,8,false]]);
});
test('ordinary duplicate coverage only offers structurally matching reviewed public assertions',async()=>{
 const {coveredEvidencePair}=await import('../lib/evidence-core.js');
 const c={id:'new',origin:'model',kind:'genesis',category:'event',scope:'current',hidden:false,knows:[],source:{id:'r',hash:'h'},text:'A lantern was lit.'};
 const f={...c,id:'old',text:'Someone lit the lantern.'};
 assert(coveredEvidencePair(c,f));
 for(const patch of [{hidden:true},{knows:['Ada']},{scope:'dream'},{category:'quote'},{source:{id:'r',hash:'changed'}},{historyOnly:true},{uncertainty:'Unknown'}])assert(!coveredEvidencePair(c,{...f,...patch}));
 const a={...c,kind:'anima',category:'relationship',slot:'relationship:ada_bob'};
 assert(coveredEvidencePair(a,{...a,id:'old',text:'Equivalent wording'}));
 assert(!coveredEvidencePair(a,{...a,id:'old',slot:'relationship:ada_other'}));
});

test('sparse recovery includes all remaining ranges and keeps recap input small',async()=>{
 const {buildEvidenceInput}=await import('../lib/evidence-service.js');
 const refs=Array.from({length:8},(_,i)=>({id:'r'+i,hash:'h'+i}));
 const plans=[{volume:'v',from:2,to:2,signature:'a',kind:'both'},{volume:'v',from:4,to:4,signature:'b',kind:'both'},{volume:'v',from:6,to:7,signature:'c',kind:'both'}];
 const memory={mode:'chronicle',volumes:[{id:'v',source:refs}],entities:[],facts:[],candidates:[]};
 const narrative={async snapshot(){return {id:'s',revision:1,messages:8,rowIds:refs.map(r=>r.id)}},async memory(){return {memory,evidencePlans:plans}},async *contextRows(){for(const [i,r] of refs.entries())yield {mes:'<ru>"Line '+(i+1)+'." Long original prose.</ru><en>Recap '+(i+1)+'.</en>',_memoryRef:r}}};
 const input=await buildEvidenceInput(narrative,{story:'s',revision:1,kind:'both',from:2,to:2,signature:'a',batchRecovery:true,context:100000,maxOutput:32000},{measure:async m=>JSON.stringify(m).length});
 assert.deepEqual(input.selectedMessages,[2,4,6,7]);assert.equal(input.to,7);assert.equal(input.recapExtraction,true);
 const records=JSON.parse(input.messages[1].content).records;
 assert.deepEqual(records.map(r=>r.message),[2,4,6,7]);
 assert.equal(records[0].text,'Recap 2.');assert.deepEqual(records[0].originalDialogueHints,['Line 2.']);
 assert(!JSON.stringify(records).includes('Long original prose'));
});
test('sparse checkpoint does not mark omitted messages as covered',async()=>{
 const {planEvidenceExtractions}=await import('../lib/evidence-core.js');
 const refs=Array.from({length:8},(_,i)=>({id:'r'+i,hash:'h'+i}));
 const sig=(a,b)=>createHash('sha256').update(JSON.stringify(refs.slice(a-1,b).map(r=>[r.id,r.hash]))).digest('hex');
 const s={mode:'chronicle',recent:1,volumes:[{id:'v',source:refs.slice(0,7)}],evidenceConfig:{genesis:true,anima:true},evidenceChecks:[{volumeId:'v',from:2,to:7,kind:'both',signature:sig(2,7),selectedMessages:[2,4,6,7]}]};
 assert.deepEqual(planEvidenceExtractions(s,refs).map(p=>[p.from,p.to]),[[1,1],[3,3],[5,5]]);
});

test('ordinary audit sends complete originals for unverified volume citations and resolves them in the same request',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const {verifyEvidenceBundle}=await import('../lib/evidence-sources.js');
 const ref={id:'r',hash:'h'},row={mes:'<ru>Ada took the lantern.</ru><en>Ada left.</en>',_memoryRef:ref};
 const c={...candidate(1,'Ada took a lamp.','Ada took the lantern.'),id:'c',origin:'model',source:ref,hidden:false,knows:[],citationRepair:['r']};
 const map=new Map([['r',{index:0,hash:'h',row}]]);
 assert.equal(verifyEvidenceBundle(c,map),null);assert(verifyEvidenceBundle(c,map,{allowCitationRepair:true}));
 const record={revision:1,messages:1,memory:{candidates:[c],facts:[],entities:[]}};
 const input=await buildAuditInput({async *contextRows(){yield row}},{story:'s',context:100000,maxOutput:1000},{method:'fixture',measure:async m=>JSON.stringify(m).length},record);
 const packet=JSON.parse(input.messages[1].content);
 assert.deepEqual(packet.candidates[0].citationRepair,[1]);assert.equal(packet.evidence[0].original.text,'Ada took the lantern.');assert.match(input.messages[0].content,/CITATION REPAIR/);
});

test('legacy mixed extraction with rejected Divergence does not reopen an already scanned volume',async()=>{
 const {planEvidenceExtractions}=await import('../lib/evidence-core.js');
 const refs=Array.from({length:75},(_,i)=>({id:'r'+i,hash:'h'+i}));
 const sig=(a,b)=>createHash('sha256').update(JSON.stringify(refs.slice(a-1,b).map(r=>[r.id,r.hash]))).digest('hex');
 const selectedMessages=Array.from({length:59},(_,i)=>i+1);
 const checkpoint={volumeId:'v',from:1,to:59,kind:'both',signature:sig(1,59),selectedMessages,incomplete:true,extractionResults:[
  {status:'candidate',kind:'genesis',message:48},
  {status:'rejected',kind:'genesis',message:59,reason:'Divergence requires an established main-timeline historical change with original evidence'},
  {status:'candidate',kind:'anima',message:59}
 ]};
 const s={mode:'chronicle',recent:14,volumes:[{id:'v',source:refs.slice(0,59),evidenceRetry:true}],evidenceConfig:{genesis:true,anima:true},evidenceChecks:[checkpoint]};
 assert.deepEqual(planEvidenceExtractions(s,refs),[]);
 assert.deepEqual(planEvidenceExtractions({...s,evidenceChecks:[{...checkpoint,bundled:true}]},refs),[]);
 const partial={...checkpoint,to:50,signature:sig(1,50),selectedMessages:selectedMessages.slice(0,50),extractionResults:[{status:'candidate',kind:'genesis',message:48},{status:'rejected',kind:'genesis',message:50,reason:'Echo requires exact short original words, not recap or metadata'}]};
 assert.deepEqual(planEvidenceExtractions({...s,evidenceChecks:[partial]},refs).map(p=>[p.from,p.to]),[[51,59]]);
 const mixed={...checkpoint,extractionResults:[...checkpoint.extractionResults,{status:'rejected',kind:'anima',message:27,reason:'Exact quote absent from source'}]};
 assert.deepEqual(planEvidenceExtractions({...s,evidenceChecks:[mixed]},refs).map(p=>[p.from,p.to]),[[27,27]]);
 const allRejected={...checkpoint,extractionResults:checkpoint.extractionResults.filter(r=>r.status==='rejected')};
 assert.deepEqual(planEvidenceExtractions({...s,evidenceChecks:[allRejected]},refs).map(p=>[p.from,p.to]),[[1,59]]);
 assert.deepEqual(planEvidenceExtractions({...s,evidenceChecks:[{...checkpoint,signature:'stale'}]},refs).map(p=>[p.from,p.to]),[[1,59]]);
});
test('mixed extraction retains Divergence rejection diagnostics without setting incomplete',async t=>{
 const x=await setup(t,['Ada opened the door.','Next scene.']);
 const m=await x.act({type:'evidence-batch',origin:'model',kind:'both',from:1,to:1,items:[
  candidate(1,'Ada opened the door.','Ada opened the door.'),
  candidate(1,'Ada opened the door.','Alternate outcome',{category:'divergence',scope:'alternate'})
 ]});
 assert.equal(m.candidates.length,1);
 assert.equal(m.evidenceChecks[0].incomplete,undefined);
 assert.equal(m.evidenceReport.rejectedProposals,1);
 assert.equal(m.evidenceChecks[0].extractionResults[1].status,'rejected');
});

test('partial repeated extractions recover only invalid citation source rows',async()=>{
 const {planEvidenceExtractions,reconcileEvidenceReviews}=await import('../lib/evidence-core.js');
 const refs=Array.from({length:54},(_,i)=>({id:'r'+i,hash:'h'+i}));
 const sig=(a,b)=>createHash('sha256').update(JSON.stringify(refs.slice(a-1,b).map(r=>[r.id,r.hash]))).digest('hex');
 const reason='Supporting source must be distinct, earlier than primary and inside selected range';
 const latest={volumeId:'v',from:1,to:40,kind:'both',signature:sig(1,40),incomplete:true,reviewed:false,candidateIds:['approved'],selectedMessages:Array.from({length:40},(_,i)=>i+1),extractionResults:[{status:'candidate',kind:'anima',message:2,id:'approved'},{status:'rejected',kind:'anima',message:24,reason},{status:'rejected',kind:'anima',message:32,reason},{status:'rejected',kind:'genesis',message:34,reason:'Exact quote absent from source'}]};
 const s={mode:'chronicle',recent:14,volumes:[{id:'v',source:refs.slice(0,40)}],evidenceConfig:{genesis:true,anima:true},facts:[{id:'approved'}],candidates:[],evidenceQuarantine:[],evidenceChecks:[latest,{volumeId:'v',from:1,to:27,kind:'both',signature:sig(1,27),incomplete:true},{volumeId:'v',from:1,to:40,kind:'both',signature:sig(1,40),incomplete:true,bundled:true}]};
 assert.deepEqual(planEvidenceExtractions(s,refs).map(p=>[p.from,p.to,p.manualOnly]),[[24,24,true],[32,32,true],[34,34,true]]);
 reconcileEvidenceReviews(s,{recordTime:false});
 assert.equal(latest.reviewed,true);
 assert.equal(latest.reviewedAt,undefined);
 assert.equal(latest.incomplete,true);
 assert.equal(s.facts.length,1);
 s.evidenceChecks.unshift({volumeId:'v',from:24,to:34,kind:'both',signature:sig(24,34),selectedMessages:[24,32,34]});
 assert.deepEqual(planEvidenceExtractions(s,refs),[]);
 const pending={candidateIds:['pending'],reviewed:false},quarantined={candidateIds:['q'],reviewed:false};
 reconcileEvidenceReviews({candidates:[{id:'pending'}],evidenceQuarantine:[{id:'q'}],evidenceChecks:[pending,quarantined]});
 assert.equal(pending.reviewed,false);assert.equal(quarantined.reviewed,false);
});

test('one real audit-service transaction preserves observed cutaway history with unknown outcome and narrows bilingual profile',async t=>{
 const {profileSlot}=await import('../lib/npc-profiles.js');
 const q='Нора Вейл сказала Player: «У меня братья-близнецы».',parallel='Ada told Bea they were driving west toward the gate.';
 const x=await setup(t,[q,'<ru>Player waited.\n[MEANWHILE - road]\n'+parallel+'\n[MEANWHILE - END]\nPlayer waited again.</ru>','Player went home.']);
 await x.act({type:'nomina-import',text:'Nora Vale — Нора Вейл'});
 await x.act({type:'evidence-config',genesis:true,anima:true});
 const m=await x.act({type:'evidence-batch',origin:'model',from:1,to:2,items:[
  candidate(1,q,'Нора Вейл has twin brothers and a private detail.',{kind:'anima',category:'condition',slot:profileSlot('Nora Vale','Player','history','siblings'),profileBasis:'learned',profileOwner:'Нора Вейл',hidden:true,knows:['Player']}),
  candidate(2,parallel,'Ada and Bea are driving east.',{kind:'anima',category:'condition',scope:'meanwhile',slot:'condition:travel-to-gate',hidden:true,knows:['Ada','Bea']})
 ]});
 assert.equal(m.candidates.length,2,JSON.stringify(m.evidenceReport));
 let calls=0;
 const service=createEvidenceService(x.n,null,async(url,o)=>{
  calls++;const packet=JSON.parse(JSON.parse(o.body).messages.find(m=>m.role==='user').content);
  const decisions=packet.candidates.map(c=>({...c.slot.startsWith('condition:profile:')?{replacement:'Нора Вейл has twin brothers.',stateProof:{message:1,quote:q},confirmedKnows:['Player'],permissionProof:[{name:'Player',message:1,quote:q}]}:{replacement:'In that parallel scene, Ada and Bea were driving west toward the gate.',historyOnly:true,lifecycle:'unknown',uncertainty:'Later outcome unknown.',stateProof:{message:2,quote:parallel},confirmedKnows:['Ada','Bea'],permissionProof:[{name:'Ada',message:2,quote:parallel},{name:'Bea',message:2,quote:parallel}]},id:c.id,decision:'approve',reason:'Exact original proof.',privacy:'restricted'}));
  return Response.json({choices:[{message:{content:JSON.stringify({decisions})},finish_reason:'stop'}]});
 });
 await service({story:x.id,revision:x.revision,auditOnly:true,context:100000,maxOutput:16000,connection:{endpoint:'https://example.test/v1',key:'fixture',model:'gpt-5',stream:false}},new AbortController().signal);
 const saved=(await x.n.memory(x.id)).memory;
 assert.equal(calls,1);assert.equal(saved.facts.length,2,JSON.stringify(saved.evidenceQuarantine));const f=saved.facts.find(f=>f.scope==='meanwhile');assert.equal(f.lifecycle,'unknown');assert.equal(f.historyOnly,true);assert.deepEqual(f.knows,['Ada','Bea']);assert.equal(f.quote,parallel);assert.deepEqual(f.source,m.candidates.find(c=>c.scope==='meanwhile').source);
 const {evidenceProjection}=await import('../lib/evidence-core.js');
 const projection=evidenceProjection(saved.facts,new Map(saved.facts.map(f=>[f.source.id,{index:f.message-1}])));assert(!projection.active.some(f=>f.id===saved.facts.find(f=>f.scope==='meanwhile').id));assert(projection.historical.some(f=>f.scope==='meanwhile'));
});

test('ECHO extractor and audit cannot independently certify acquisition by repeating a real later quote',async t=>{
 const {auditFingerprint}=await import('../lib/astral-auditor.js');
 const words='No stars on the scarf.';
 const primary='Ivo handed Ada the parcel and said, "'+words+'" while Ada listened.';
 const x=await setup(t,['<ru>Ada privately joked with Bea about stars on her scarf. Oleg was on watch.</ru><en>Private joke.</en>','<ru>'+primary+'</ru><en>They exchanged a parcel.</en>','New scene.']);
 await x.act({type:'evidence-config',genesis:true,anima:false});
 const bad='Ivo → Ada: gift exchange; significance: callback to the private joke he overheard the previous night';
 let m=await x.act({type:'evidence-batch',from:1,to:2,kind:'genesis',origin:'model',items:[candidate(2,words,bad,{category:'quote',hidden:true,knows:['Ivo','Ada']})]});
 const c=m.candidates[0];assert(c);assert.equal(c.quote,words);assert.deepEqual(c.knows,['Ivo','Ada']);assert.doesNotMatch(c.text,/overheard/);
 // Simulate a bad audit response that reintroduces the earlier invented
 // witness despite the source proving only this utterance to Ada.
 m=await x.act({type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'restricted',reason:'Original utterance.',replacement:bad,confirmedKnows:['Ivo','Ada'],permissionProof:[{name:'Ivo',message:2,quote:primary},{name:'Ada',message:2,quote:primary}]}]});
 assert.equal(m.facts.length,1,JSON.stringify(m.evidenceReport));
 const f=m.facts[0];assert.equal(f.quote,words);assert.equal(f.hidden,true);assert.deepEqual(f.knows,['Ivo','Ada']);
 assert.doesNotMatch(f.text,/overheard/);assert.match(f.text,/gift exchange/);
 assert.match(f.auditRevision.originalText,/prior acquisition/);
 const projected=await x.project(),wire=projected.blocks.map(b=>b.content).join('\n');
 assert.doesNotMatch(wire,/overheard the previous night/);
});

test('Recovery follows a same-branch World Pulse task outcome to exact later prose without granting the old audience',async t=>{
 const {auditFingerprint}=await import('../lib/astral-auditor.js');
 const start='Ada asked Bea to return the brass key while Cara listened.';
 const end='Later Bea handed the brass key to Ada in private.';
 const wrap=(text,ops)=>`<ru>${text}</ru>\n<!--SC_WORLD_DELTA ${JSON.stringify(ops)}-->\n<en><details closed><summary>recap</summary>${text}</details></en>`;
 const task={op:'ADD',id:'return_brass_key',kind:'task',text:'Bea must return the brass key to Ada.',scope:'HIDDEN',known:['Ada','Bea','Cara']};
 const done={op:'DONE',id:task.id,text:'Bea returned the key.'};
 const x=await setup(t,[wrap(start,[task]),'Cara walked away.',wrap('Another task ended.',[{op:'DONE',id:'wrong_id',text:'Something else happened.'}]),wrap(end,[done]),'Unrelated later history.']);
 await x.act({type:'settings',mode:'chronicle',recent:1,budget:20000});
 let m=await x.act({type:'evidence-batch',origin:'model',from:1,to:1,items:[candidate(1,start,'Bea must return the brass key to Ada.',{kind:'anima',category:'obligation',slot:'obligation:brass-key',hidden:true,knows:['Ada','Bea','Cara']})]});
 const c=m.candidates[0];await x.act({type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Earlier missing state proof'}]});
 await x.act({type:'evidence-requeue-recovery'});
 let calls=0;
 const service=createEvidenceService(x.n,null,async(url,o)=>{
  calls++;const wire=JSON.parse(o.body),p=JSON.parse(wire.messages.at(-1).content),claim=p.candidates[0];
  assert.deepEqual(claim.obligationOutcomeSources,[{message:4,id:'return_brass_key',operation:'DONE'}]);
  assert.equal(p.evidence.find(e=>e.message===4).original.text,end);assert(!p.evidence.some(e=>e.message===3));assert.match(wire.messages[0].content,/WORLD PULSE OUTCOME LOCATORS/);
  const decisions=[{id:claim.id,decision:'approve',reason:'Original shows the exact return and only Ada and Bea witnessed it.',privacy:'restricted',replacement:'Bea returned the brass key to Ada.',historyOnly:true,lifecycle:'fulfilled',stateProof:{message:4,quote:end},confirmedKnows:['Ada','Bea'],permissionProof:[{name:'Ada',message:4,quote:end},{name:'Bea',message:4,quote:end}]}];
  return Response.json({choices:[{message:{content:JSON.stringify({decisions})},finish_reason:'stop'}]});
 });
 const out=await service({story:x.id,revision:x.revision,auditOnly:true,recoveryOnly:true,context:100000,maxOutput:16000,connection:{endpoint:'https://example.test/v1',key:'fixture',model:'gpt-5',stream:false}},new AbortController().signal);
 m=(await x.n.memory(x.id,out.revision)).memory;assert.equal(calls,1);assert.equal(m.facts.length,1);const f=m.facts[0];assert.equal(f.lifecycle,'fulfilled');assert.equal(f.historyOnly,true);assert.equal(f.message,4);assert.deepEqual(f.knows,['Ada','Bea']);assert.deepEqual(f.unconfirmedKnows,['Cara']);assert.equal(f.support[0].message,1);
});

test('World Pulse outcome locators do not cross a branch or reused task id',async t=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');const {auditFingerprint}=await import('../lib/astral-auditor.js');
 const wrap=(text,ops)=>`<ru>${text}</ru>\n<!--SC_WORLD_DELTA ${JSON.stringify(ops)}-->\n<en><details closed><summary>recap</summary>${text}</details></en>`;
 const task={op:'ADD',id:'return_brass_key',kind:'task',text:'Bea must return the brass key.',scope:'PUBLIC'};
 const start='Bea promised to return the brass key.',done={op:'DONE',id:task.id,text:'Bea returned the key.'};
 for(const boundary of [[{op:'BRANCH',id:'alternate'}],[task]]){
  const x=await setup(t,[wrap(start,[task]),wrap('A different event.',boundary),wrap('Bea returned the key.',[done]),'Later.']);
  await x.act({type:'settings',mode:'chronicle',recent:1,budget:20000});
  let m=await x.act({type:'evidence-batch',origin:'model',from:1,to:1,items:[candidate(1,start,'Bea must return the brass key.',{kind:'anima',category:'obligation',slot:'obligation:brass-key'})]});
  const c=m.candidates[0];await x.act({type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Earlier missing state proof'}]});await x.act({type:'evidence-requeue-recovery'});
  const record=await x.n.memory(x.id,x.revision);const packet=await buildAuditInput(x.n,{story:x.id,context:100000,maxOutput:16000},{method:'test',measure:async m=>Math.ceil(JSON.stringify(m).length/3)},record);
  const p=JSON.parse(packet.messages[1].content);assert.equal(p.candidates[0].obligationOutcomeSources,undefined);assert(!p.evidence.some(e=>e.message===3));
 }
});

test('glued cutaway close cannot certify later main-scene prose as meanwhile evidence',async()=>{
 const {advanceAnimaSource}=await import('../lib/evidence-core.js');
 const inner='Ada told Bea they were driving west toward the gate.';
 const outer='Player waited by the front door.';
 const ref={id:'parallel-glued',hash:'source-hash'};
 const r={mes:'<ru>Player waited.\n[MEANWHILE - road]\n'+inner+'[MEANWHILE - END]\n'+outer+'</ru>',_memoryRef:ref};
 const c={kind:'anima',category:'condition',scope:'meanwhile',slot:'condition:travel-gate',hidden:true,source:ref,quote:inner,text:'Ada and Bea were traveling west.'};
 const item={privacy:'restricted',historyOnly:true,lifecycle:'unknown',replacement:'In that parallel scene, Ada and Bea traveled west.',uncertainty:'Later outcome unknown.',stateProof:{message:1,quote:inner}};
 const ok=await advanceAnimaSource(c,{...c},item,[ref],async()=>r);
 assert.equal(ok?.quote,inner);assert.equal(ok?.auditRevision.stateProof.quote,inner);
 const wrong=await advanceAnimaSource(c,{...c},{...item,stateProof:{message:1,quote:outer}},[ref],async()=>r);
 assert.equal(wrong,null);
 assert(r.mes.includes('.[MEANWHILE - END]'));
});
