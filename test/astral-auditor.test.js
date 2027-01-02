import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyMemory,memoryAction} from '../lib/memory-core.js';
import {auditFingerprint,parseAuditResponse,sameMemoryAssertion} from '../lib/astral-auditor.js';
const refs=[{id:'one',hash:'a'},{id:'two',hash:'b'}],read=async r=>({mes:r.id==='one'?'A blue lantern was found. A secret was whispered.':'A blue lantern was found.'});
const candidate=(message,quote,text,extra={})=>({kind:'genesis',message,quote,text,category:'event',scope:'current',...extra});
test('auditor rechecks sources, isolates hidden records and consolidates exact facts',async()=>{
 let s={...emptyMemory(),mode:'chronicle'};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:2,items:[candidate(1,'A blue lantern was found.','A blue lantern was found.'),candidate(2,'A blue lantern was found.','A blue lantern was found.'),candidate(1,'A secret was whispered.','A secret was whispered.',{category:'secret',hidden:true,knows:[]})]},refs,read);
 const items=s.candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Verified'}));
 s=await memoryAction(s,{type:'evidence-audit',items},refs,read);
 assert.equal(s.facts.length,2);assert.equal(s.candidates.length,0);assert.equal(s.evidenceQuarantine.length,1);assert.equal(s.evidenceReport.results[1].status,'approve');
 assert.equal(s.evidenceQuarantine[0].hidden,true);
});
test('stale fingerprint or source never becomes an approved fact',async()=>{
 let s={...emptyMemory(),mode:'chronicle'};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:1,items:[candidate(1,'A blue lantern was found.','A blue lantern was found.')]},refs,read);
 const c=s.candidates[0];s=await memoryAction(s,{type:'evidence-audit',items:[{id:c.id,fingerprint:'bad',decision:'approve',reason:'Verified'}]},refs,read);
 assert.equal(s.facts.length,0);assert.equal(s.candidates.length,1);
 s=await memoryAction(s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Verified'}]},[{id:'one',hash:'changed'},refs[1]],read);
 assert.equal(s.facts.length,0);assert.equal(s.candidates.length,1);
});
test('audit rejects invented or duplicate decision IDs',()=>{
 assert.throws(()=>parseAuditResponse(JSON.stringify({decisions:[{id:'wrong',decision:'approve',reason:'yes'}]}),['right']));
 assert.throws(()=>parseAuditResponse(JSON.stringify({decisions:[{id:'right',decision:'approve',reason:'yes'},{id:'right',decision:'reject',reason:'no'}]}),['right']));
 assert.equal(sameMemoryAssertion(candidate(1,'a','same',{hidden:true,knows:['A']}),candidate(2,'a','same',{hidden:true,knows:['B']})),false);
});

test('compact audit retains exact quote and timeline without uploading irrelevant original prose',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const raw='Before. A blue lantern was found. After. '+('IRRELEVANT_PROSE '.repeat(15000))+'<en>A lantern was found.</en>';
 const rows=[{mes:raw,_memoryRef:{id:'one',hash:'a'}},{mes:'<ru>'+('OTHER_PROSE '.repeat(10000))+'</ru><en>The lantern was given away.</en>',_memoryRef:{id:'two',hash:'b'}}];
 const c={...candidate(1,'A blue lantern was found.','A blue lantern was found.'),id:'c',origin:'model',source:{id:'one',hash:'a'},knows:[]};
 const record={revision:1,messages:2,memory:{candidates:[c],facts:[],entities:[]}};
 const n={async *contextRows(){yield* rows}},counter={method:'fixture',measure:async messages=>messages.reduce((n,m)=>n+m.content.length,0)};
 // The fixture counts characters as tokens, including the expanded privacy
 // instructions. Keep a realistic margin for that fixed instruction while
 // still enforcing the independent 2,000-character evidence packet limit.
 const p=await buildAuditInput(n,{story:'s',context:32000,maxOutput:1000},counter,record);
 const data=JSON.parse(p.messages[1].content);
 assert.equal(p.candidates.length,1);assert.equal(data.evidence[0].excerpts[0].text.includes(c.quote),true);
 assert(data.records.some(r=>r.text==='The lantern was given away.'));
 assert(p.messages[1].content.length<2000);assert(!p.messages[1].content.includes('OTHER_PROSE'));
 assert.deepEqual(p.omitted,[]);
});

test('rescue retains verified historical gift and explicit uncertainty, not current possession',async()=>{
 let s={...emptyMemory(),mode:'chronicle'};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:1,items:[candidate(1,'A blue lantern was found.','A blue lantern was found and is still held.')]},refs,read);
 const c=s.candidates[0];
 const [d]=parseAuditResponse(JSON.stringify({decisions:[{id:c.id,decision:'approve',reason:'Only finding is established.',replacement:'A blue lantern was found.',uncertainty:'Its subsequent fate is unknown.'}]}),[c.id]);
 s=await memoryAction(s,{type:'evidence-audit',items:[{...d,fingerprint:auditFingerprint(c)}]},refs,read);
 assert.equal(s.facts[0].text,'A blue lantern was found.');assert.equal(s.facts[0].uncertainty,'Its subsequent fate is unknown.');
 assert.match(s.facts[0].auditRevision.originalText,/still held/);assert.equal(s.evidenceQuarantine.length,0);
});
test('explicit narrator-only secret survives without granting knowledge; fabricated permissions stay deferred',async()=>{
 let s={...emptyMemory(),mode:'chronicle'};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:1,items:[candidate(1,'A secret was whispered.','A secret was whispered.',{category:'secret',hidden:true,knows:['A']})]},refs,read);
 const c=s.candidates[0];
 const bad={id:c.id,decision:'approve',reason:'Bad permission',confirmedKnows:['B'],permissionProof:[{name:'B',message:1,quote:'A secret was whispered.'}],fingerprint:auditFingerprint(c)};
 let q=await memoryAction(s,{type:'evidence-audit',items:[bad]},refs,read);
 assert.equal(q.facts.length,0);assert.equal(q.evidenceQuarantine.length,1);
 s=await memoryAction(s,{type:'evidence-audit',items:[{...bad,confirmedKnows:[],permissionProof:[]}]},refs,read);
 assert.equal(s.facts.length,1);assert.deepEqual(s.facts[0].knows,[]);assert.deepEqual(s.facts[0].unconfirmedKnows,['A']);
});

test('original prose packet excludes headers, statblocks and recaps; incomplete passage is explicit',async()=>{
 const {primaryProse,originalPacket}=await import('../lib/audit-source-packet.js');
 const row={mes:'<mobile_header location="false knowledge"/><ru>Ominis knew the secret.</ru><stats>other</stats><en>Ominis knew.</en>'};
 assert.equal(primaryProse(row),'Ominis knew the secret.');
 assert.equal(originalPacket(row).complete,true);
 assert.equal(originalPacket(row,{max:8}).complete,false);
 assert.equal(primaryProse({mes:'<en>Ominis knew.</en>'}),'');
});
test('Anima same-slot source attribution can be narrowed without changing state key',async()=>{
 let s={...emptyMemory(),mode:'chronicle'};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:1,items:[candidate(1,'A blue lantern was found.','The lantern is blue.',{kind:'anima',category:'condition',slot:'condition:lantern'})]},refs,read);
 const c=s.candidates[0];
 s=await memoryAction(s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Same supported condition, attributed.',replacement:'The lantern was described as blue.',stateProof:{message:1,quote:'A blue lantern was found.'}}]},refs,read);
 assert.equal(s.facts[0].text,'The lantern was described as blue.');
 assert.equal(s.facts[0].slot,'condition:lantern');
});
test('sensitive recap citation supplies actual original prose and omits unrelated existing facts',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const row={mes:'<mobile_header location="test"/><ru>Ominis knew the secret.</ru><en>Ominis knew.</en>',_memoryRef:refs[0]};
 const c={...candidate(1,'Ominis knew.','Ominis knew the secret.',{hidden:true,category:'secret',knows:['Ominis']}),id:'c',origin:'model',source:refs[0]};
 const record={revision:1,messages:1,memory:{candidates:[c],facts:[{id:'unrelated',text:'UNRELATED_OLD_MEMORY',source:refs[1]}],entities:[]}};
 const p=await buildAuditInput({async *contextRows(){yield row}},{story:'s',context:20000,maxOutput:1000},{method:'fixture',measure:async m=>m.reduce((n,x)=>n+x.content.length,0)},record);
 const data=JSON.parse(p.messages[1].content);
 assert.equal(data.evidence[0].original.text,'Ominis knew the secret.');
 assert.equal(data.evidence[0].original.complete,true);assert.equal(data.existing.length,0);
});

test('partially confirmed permission keeps unconfirmed names outside permissions',async()=>{
 let s={...emptyMemory(),mode:'chronicle'};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:1,items:[candidate(1,'A secret was whispered.','A secret was whispered.',{category:'secret',hidden:true,knows:['A','B']})]},refs,read);
 const c=s.candidates[0];s=await memoryAction(s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'A knows; B not proven.',confirmedKnows:['A'],permissionProof:[{name:'A',message:1,quote:'A secret was whispered.'}]}]},refs,read);
 assert.equal(s.facts.length,1);assert.deepEqual(s.facts[0].knows,['A']);assert.deepEqual(s.facts[0].unconfirmedKnows,['B']);
});
test('recap-only secret retains narrator context, never permissions',async()=>{
 const readRecap=async()=>({mes:'<ru>She remembered a cold.</ru><en>Secret resurrection.</en>'});
 let s={...emptyMemory(),mode:'chronicle'};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:1,items:[candidate(1,'Secret resurrection.','Secret resurrection.',{category:'secret',hidden:true,knows:['A']})]},refs,readRecap);
 const c=s.candidates[0];s=await memoryAction(s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Recap only.',replacement:'The recap states a secret resurrection.',sourceBasis:'recap',confirmedKnows:[],permissionProof:[]}]},refs,readRecap);
 assert.equal(s.facts[0].sourceBasis,'recap');assert.deepEqual(s.facts[0].knows,[]);
});
test('history-only Anima suppresses prior state and never becomes active',async()=>{
 const {evidenceProjection}=await import('../lib/evidence-core.js');
 const older={id:'old',kind:'anima',scope:'current',slot:'object:lantern',source:refs[0],text:'Has lantern.'};
 const past={...older,id:'new',source:refs[1],text:'Received lantern earlier.',historyOnly:true};
 const projection=evidenceProjection([older,past],new Map([['one',{index:0}],['two',{index:1}]]));
 assert.deepEqual(projection.active,[]);assert.equal(projection.historical.length,2);
});
test('restricted public verdict is quarantined; exact public substring can be retained',async()=>{
 let s={...emptyMemory(),mode:'chronicle'};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:1,items:[candidate(1,'A secret was whispered.','A blue lantern was found while hiding a secret.')]},refs,read);
 const c=s.candidates[0],base={id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Mixed public and secret.'};
 let q=await memoryAction(s,{type:'evidence-audit',items:[{...base,privacy:'restricted'}]},refs,read);assert.equal(q.facts.length,0);
 q=await memoryAction(s,{type:'evidence-audit',items:[{...base,privacy:'redacted',replacement:'A blue lantern was found'}]},refs,read);assert.equal(q.facts[0].text,'A blue lantern was found');
});

test('later Anima state proof must be primary prose and reanchors the evidence bundle',async()=>{
 const {advanceAnimaSource}=await import('../lib/evidence-core.js');
 const refs=[{id:'a',hash:'1'},{id:'b',hash:'2'}],rows=[{mes:'<ru>Ring in basket.</ru>'},{mes:'<ru>Ring in drawer.</ru><en>Ring sold.</en>'}],read=async r=>rows[refs.indexOf(r)];
 const c={kind:'anima',scope:'current',hidden:false,slot:'object:ring',message:1,source:refs[0],quote:'Ring in basket.',text:'Ring in basket.'},approved={...c,text:'Ring in drawer.'};
 const next=await advanceAnimaSource(c,approved,{replacement:approved.text,stateProof:{message:2,quote:'Ring in drawer.'}},refs,read);
 assert.equal(next.message,2);assert.equal(next.source.id,'b');assert.equal(next.support[0].source.id,'a');
 assert.equal(await advanceAnimaSource(c,approved,{replacement:approved.text,stateProof:{message:2,quote:'Ring sold.'}},refs,read),null);
 assert.equal((await advanceAnimaSource(c,approved,{replacement:approved.text,stateProof:{message:1,quote:c.quote}},refs,read)).source.id,'a');
});

test('Veil restricts a candidate without granting new names and revalidates original proof',async()=>{
 const quote='Ada privately told Bea about the missing seal.';
 const localRead=async r=>({mes:r.id==='one'?quote+' Cara waited.':'An unrelated scene.'});
 let s={...emptyMemory(),mode:'chronicle'};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:1,items:[candidate(1,quote,'A secret was whispered.',{knows:['Ada','Bea']})]},refs,localRead);
 const c=s.candidates[0],d={id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Restricted',privacy:'restricted',confirmedKnows:['Ada'],permissionProof:[{name:'Ada',message:1,quote}]};
 let q=await memoryAction(s,{type:'evidence-audit',items:[{...d,confirmedKnows:['Cara'],permissionProof:[{name:'Cara',message:1,quote:c.quote}]}]},refs,localRead);
 assert.equal(q.facts.length,0);
 q=await memoryAction(s,{type:'evidence-audit',items:[d]},refs,localRead);
 assert.equal(q.facts[0].hidden,true);assert.deepEqual(q.facts[0].knows,['Ada']);assert.deepEqual(q.facts[0].unconfirmedKnows,['Bea']);
 const {evidenceRowMap,verifyEvidenceBundle}=await import('../lib/evidence-sources.js');
 const map=evidenceRowMap([{mes:(await localRead(refs[0])).mes,_memoryRef:refs[0]}]);
 assert(verifyEvidenceBundle(q.facts[0],map));
 assert.equal(verifyEvidenceBundle({...q.facts[0],permissionProof:[{...q.facts[0].permissionProof[0],quote:'not present'}]},map),null);
 const unproved=await memoryAction(s,{type:'evidence-audit',items:[{...d,permissionProof:[{name:'Ada',message:1,quote:'fabricated quote'}]}]},refs,localRead);
 assert.equal(unproved.facts.length,0);
});
test('private Anima closure keeps separate audiences and suppresses older same-audience and public states',async()=>{
 const {evidenceProjection}=await import('../lib/evidence-core.js');
 const older={id:'p',kind:'anima',scope:'current',slot:'obligation:ring',source:refs[0],text:'Return ring.',hidden:true,knows:['A']};
 const closed={...older,id:'closed',source:refs[1],text:'Returned ring.',historyOnly:true,lifecycle:'fulfilled'};
 const publicOld={...older,id:'public',hidden:false,knows:[]},other={...older,id:'other',knows:['B']};
 const map=new Map([['one',{index:0}],['two',{index:1}]]);
 const p=evidenceProjection([older,closed,publicOld,other],map);
 assert.deepEqual(p.active.map(f=>f.id),['other']);assert(p.historical.some(f=>f.id==='closed'));
 assert.equal(evidenceProjection([older,closed],map,{staleSlots:new Set(['obligation:ring'])}).active.length,0);
});
test('private closure directly grounded in primary message needs no invented later event',async()=>{
 const localRead=async r=>({mes:r.id==='one'?'A promised to return the ring.':'A returned the ring to B in private.'});
 let s={...emptyMemory(),mode:'chronicle'};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:2,to:2,items:[candidate(2,'A returned the ring to B in private.','A returned the ring to B.',{kind:'anima',category:'obligation',slot:'obligation:ring',hidden:true,knows:['A','B']})]},refs,localRead);
 const c=s.candidates[0];s=await memoryAction(s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Closure',replacement:'A returned the ring to B.',historyOnly:true,lifecycle:'fulfilled',stateProof:{message:2,quote:c.quote},confirmedKnows:['A','B'],permissionProof:[{name:'A',message:2,quote:c.quote},{name:'B',message:2,quote:c.quote}]}]},refs,localRead);
 assert.equal(s.facts.length,1);assert.equal(s.facts[0].lifecycle,'fulfilled');assert.equal(s.facts[0].hidden,true);
});


test('Veil gives restricted Anima precedence over public state from the same source',async()=>{
 const {evidenceProjection}=await import('../lib/evidence-core.js');
 const publicState={id:'public',kind:'anima',scope:'current',slot:'obligation:ring',source:refs[0],text:'Return ring.',hidden:false,knows:[]};
 const privateState={...publicState,id:'restricted',hidden:true,knows:['A']};
 const map=new Map([['one',{index:0}],['two',{index:1}]]);
 for(const facts of [[publicState,privateState],[privateState,publicState]]){
  const p=evidenceProjection(facts,map);
  assert.deepEqual(p.active.map(x=>x.id),['restricted']);
  assert(p.historical.some(x=>x.id==='public'));
 }
 assert.deepEqual(evidenceProjection([privateState,{...publicState,source:refs[1]}],map).active.map(x=>x.id),['restricted','public']);
});

test('Evidence Chain refuses ambiguous source identifiers on approval',async()=>{
 let s={...emptyMemory(),mode:'chronicle'};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:1,items:[candidate(1,'A blue lantern was found.','A blue lantern was found.')]},refs,read);
 const c=s.candidates[0];
 s=await memoryAction(s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Verified'}]},[refs[0],refs[0]],read);
 assert.equal(s.facts.length,0);assert.equal(s.candidates.length,1);
});

test('Veil preserves distinct audiences during candidate extraction',async()=>{
 let s={...emptyMemory(),mode:'chronicle'};
 const item=candidate(1,'A secret was whispered.','A secret was whispered.',{hidden:true,knows:['A']});
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:1,items:[item,{...item,knows:['B']},item]},refs,read);
 assert.equal(s.candidates.length,2);
 assert.deepEqual(s.candidates.map(x=>x.knows),[['A'],['B']]);
});

test('Evidence Chain repairs support without dropping permission proof',async()=>{
 let s={...emptyMemory(),mode:'chronicle'};
 const item=candidate(2,'A blue lantern was found.','A blue lantern was found.',{hidden:true,knows:['A'],support:[{message:1,quote:'A secret was whispered.'}]});
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:2,items:[item]},refs,read);
 const c=s.candidates[0];
 s=await memoryAction(s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Verified',confirmedKnows:['A'],permissionProof:[{name:'A',message:1,quote:'A secret was whispered.'}]}]},refs,read);
 assert.equal(s.facts.length,1);
 const f=s.facts[0];
 const repaired=await memoryAction(s,{type:'evidence-support-edit',id:f.id,reviewed:true,support:[{message:1,quote:'A secret was whispered.'}]},refs,read);
 assert.deepEqual(repaired.facts[0].permissionProof,f.permissionProof);
 await assert.rejects(memoryAction(s,{type:'evidence-support-edit',id:f.id,reviewed:true,support:[]},refs,read),/permission proof/i);
});


test('Evidence Rescue consolidates only exact already reviewed public duplicates',async()=>{
 const {planExactRescue,evidenceAction}=await import('../lib/evidence-core.js');
 let s={...emptyMemory(),mode:'chronicle'};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:1,items:[candidate(1,'A blue lantern was found.','A blue lantern was found.')]},refs,read);
 const c=s.candidates[0];
 s=await memoryAction(s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Verified',privacy:'public'}]},refs,read);
 assert.equal(s.facts.length,1);
 const q={...c,id:'duplicate',audit:{status:'quarantine'}};
 s.evidenceQuarantine=[q,{...q,id:'rejected',audit:{status:'reject'}},{...q,id:'private',hidden:true},{...q,id:'different',text:'A different lantern was found.'}];
 assert.deepEqual(planExactRescue(s),[{candidate:'duplicate',existing:c.id}]);
 const stale=structuredClone(s);
 await evidenceAction(stale,{type:'evidence-rescue-exact'},[{...refs[0],hash:'changed'},refs[1]],read);
 assert.equal(stale.evidenceQuarantine.length,4);
 await evidenceAction(s,{type:'evidence-rescue-exact'},refs,read);
 assert.equal(s.facts.length,1);
 assert.deepEqual(s.evidenceQuarantine.map(x=>x.id),['rejected','private','different']);
 assert.equal(s.evidenceReport.results[0].duplicateOf,c.id);
 assert.equal(planExactRescue(s).length,0);
});

test('auditor tries all candidates, then chooses the largest fitting prefix instead of halving',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const raw='A blue lantern was found.';
 const row={mes:raw,_memoryRef:{id:'one',hash:'a'}};
 const candidates=Array.from({length:26},(_,i)=>({...candidate(1,raw,'Lantern observation '+i),id:'c'+i,origin:'model',source:row._memoryRef,knows:[]}));
 const record={revision:1,messages:1,memory:{candidates,facts:[],entities:[]}},n={async *contextRows(){yield row}};
 const count=messages=>JSON.parse(messages.find(m=>m.role==='user').content).candidates.length;
 const full=await buildAuditInput(n,{story:'s',context:10000,maxOutput:1000},{method:'fixture',measure:async messages=>count(messages)*100},record);
 assert.equal(full.candidates.length,26);assert.equal(full.remaining,0);
 const measured=[];
 const limited=await buildAuditInput(n,{story:'s',context:10000,maxOutput:1000},{method:'fixture',measure:async messages=>{const size=count(messages);measured.push(size);return size>20?100000:1000}},record);
 assert.equal(measured[0],26);assert.equal(limited.candidates.length,20);assert.equal(limited.remaining,6);
 assert.deepEqual(limited.candidates.map(c=>c.id),candidates.slice(0,20).map(c=>c.id));
});

test('latest verified Anima closure is explicitly projected and never reopened by older archive state',async()=>{
 const {evidenceProjection}=await import('../lib/evidence-core.js');
 const older={id:'open',kind:'anima',scope:'current',slot:'obligation:ring',source:refs[0],text:'Return ring.',hidden:false,knows:[]};
 const closed={...older,id:'closed',source:refs[1],text:'Returned ring.',historyOnly:true,lifecycle:'fulfilled'};
 const rowMap=new Map([['one',{index:0}],['two',{index:1}],['three',{index:2}]]);
 const p=evidenceProjection([older,closed],rowMap);
 assert.equal(p.active.length,0);assert.deepEqual(p.closed.map(x=>x.id),['closed']);assert.equal(p.historical.length,2);
 const reopened={...older,id:'reopened',source:{id:'three',hash:'c'}};
 assert.equal(evidenceProjection([older,closed,reopened],rowMap).closed.length,0);
 assert.equal(evidenceProjection([older,closed],rowMap,{staleSlots:new Set([older.slot])}).closed.length,0);
 const hidden={...closed,hidden:true,knows:['A']};
 const q=evidenceProjection([older,hidden],rowMap);assert.equal(q.active.length,0);assert.deepEqual(q.closed[0].knows,['A']);assert.equal(q.closed[0].hidden,true);
});

import {parseLimitedAuditResponse} from '../lib/astral-auditor.js';
test('output-limited audit recovers only complete independently validated decisions',()=>{
 const a={id:'a',decision:'approve',privacy:'public',reason:'Verified { with brackets ] and quote "'},b={id:'b',decision:'approve',reason:'Verified',confirmedKnows:['Alice'],permissionProof:[{name:'Alice',message:2,quote:'Exact quote.'}]};
 const prefix='{"decisions":['+JSON.stringify(a)+','+JSON.stringify(b);
 assert.deepEqual(parseLimitedAuditResponse(prefix.slice(0,-12),['a','b']),[a]);
 assert.deepEqual(parseLimitedAuditResponse(prefix,['a','b']),[a,b]);
 assert.deepEqual(parseLimitedAuditResponse(prefix+']',['a','b']),[a,b]);
 assert.deepEqual(parseLimitedAuditResponse('{"decisions":[{"id":"a"', ['a']),[]);
 assert.throws(()=>parseLimitedAuditResponse('{"decisions":['+JSON.stringify(a)+','+JSON.stringify({...a,decision:'reject'}),['a','b']));
 assert.throws(()=>parseLimitedAuditResponse('{"decisions":['+JSON.stringify({...a,id:'unknown'}),['a']));
 assert.throws(()=>parseLimitedAuditResponse('{"decisions":['+JSON.stringify(a)+' garbage',['a']));
 assert.throws(()=>parseAuditResponse(prefix,['a','b']));
});

test('automatic graph links require two unchanged approved public events and original relation proof',async()=>{
 const refs=[{id:'a',hash:'a'},{id:'b',hash:'b'}];
 const quote='Because the compass broke, the bridge collapsed.';
 const read=async ref=>({mes:ref.id==='a'?'<ru>The compass broke.</ru><en>The compass broke.</en>':'<ru>'+quote+'</ru><en>The bridge collapsed. Recap-only claim.</en>'});
 let s={...emptyMemory(),mode:'chronicle',stableConfig:{enabled:true,living:true}};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:2,items:[candidate(1,'The compass broke.','The compass broke.'),candidate(2,'The bridge collapsed.','The bridge collapsed.')]},refs,read);
 const [a,b]=s.candidates;
 const items=s.candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Verified',...(c.id===b.id?{graphLink:{from:a.id,kind:'causes',quote}}:{})}));
 const parsed=parseAuditResponse(JSON.stringify({decisions:items}),[a.id,b.id]);
 assert.deepEqual(parsed[1].graphLink,items[1].graphLink);
 const good=await memoryAction(s,{type:'evidence-audit',items},refs,read);
 assert.equal(good.facts.length,2);assert.equal(good.memoryLinks.length,1);assert.equal(good.memoryLinks[0].from,a.id);assert.equal(good.memoryLinks[0].to,b.id);assert.equal(good.memoryLinks[0].proof.quote,quote);
 for(const patch of [{quote:'Recap-only claim.'},{quote:'Invented proof.'},{from:b.id},{kind:'reveals'}]){
  const bad=await memoryAction(s,{type:'evidence-audit',items:[items[0],{...items[1],graphLink:{...items[1].graphLink,...patch}}]},refs,read);
  assert.equal(bad.facts.length,2);assert.equal(bad.memoryLinks.length,0);
 }
 const rejected=await memoryAction(s,{type:'evidence-audit',items:[{...items[0],decision:'reject'},items[1]]},refs,read);
 assert.equal(rejected.memoryLinks.length,0);
 assert.equal(s.memoryLinks.length,0);
});

test('cross-batch graph audit shortlists verified older events and binds the link to both fact versions',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const {activeLinks}=await import('../lib/stable-memory.js');
 const {evidenceRowMap}=await import('../lib/evidence-sources.js');
 const refs=[{id:'old',hash:'a'},{id:'other',hash:'b'},{id:'new',hash:'c'}];
 const proof='Because the sapphire compass broke, the western bridge collapsed.';
 const rows=[{mes:'<ru>The sapphire compass broke.</ru><en>The sapphire compass broke.</en>'},{mes:'A rose was planted.'},{mes:'<ru>'+proof+'</ru><en>The western bridge collapsed.</en>'}].map((r,i)=>({...r,_memoryRef:refs[i]}));
 const rowMap=evidenceRowMap(rows),read=async ref=>rows[refs.findIndex(r=>r.id===ref.id)];
 let s={...emptyMemory(),mode:'chronicle',stableConfig:{enabled:true,living:true}};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:2,items:[candidate(1,'The sapphire compass broke.','The sapphire compass broke.'),candidate(2,'A rose was planted.','A rose was planted.')]},refs,read);
 s=await memoryAction(s,{type:'evidence-audit',items:s.candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Verified'}))},refs,read);
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:3,to:3,items:[candidate(3,'The western bridge collapsed.','The western bridge collapsed because the sapphire compass broke.')]},refs,read);
 const old=s.facts.find(f=>f.message===1),c=s.candidates[0];
 const narrative={async *contextRows(){yield*rows}};
 const input=await buildAuditInput(narrative,{story:'s',context:100000,maxOutput:16000},{measure:async m=>JSON.stringify(m).length/3,method:'test'},{memory:s,revision:1,messages:3});
 assert.deepEqual(JSON.parse(input.messages[1].content).graphEarlier.map(f=>f.id),[old.id]);
 const item={id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Verified',graphLink:{from:old.id,kind:'causes',quote:proof,fromFingerprint:auditFingerprint(old)}};
 assert.equal(parseAuditResponse(JSON.stringify({decisions:[item]}),[c.id],[old.id])[0].graphLink.from,old.id);
 assert.equal(parseAuditResponse(JSON.stringify({decisions:[item]}),[c.id])[0].graphLink,undefined);
 const next=await memoryAction(s,{type:'evidence-audit',items:[item]},refs,read);
 assert.equal(next.memoryLinks.length,1);assert.equal(activeLinks(next,next.facts,rowMap).length,1);
 assert.equal(activeLinks(next,next.facts).length,0,'missing timeline proof fails closed');
 const changedRows=rows.map((r,i)=>i===2?{...r,mes:'The western bridge collapsed.'}:r);
 assert.equal(activeLinks(next,next.facts,evidenceRowMap(changedRows)).length,0,'relation quote must remain in original prose');
 assert.equal(activeLinks(next,next.facts.map(f=>f.id===old.id?{...f,text:'Different assertion'}:f),rowMap).length,0);
 const bad=await memoryAction(s,{type:'evidence-audit',items:[{...item,graphLink:{...item.graphLink,fromFingerprint:'stale'}}]},refs,read);
 assert.equal(bad.memoryLinks.length,0);assert.equal(bad.facts.length,3);
 const stale={...s,facts:s.facts.map(f=>f.id===old.id?{...f,source:{...f.source,hash:'stale'}}:f)};
 const p=await buildAuditInput(narrative,{story:'s',context:100000,maxOutput:16000},{measure:async m=>JSON.stringify(m).length/3,method:'test'},{memory:stale,revision:1,messages:3});
 assert.equal(JSON.parse(p.messages[1].content).graphEarlier,undefined);
});

test('stale first hundred audit candidates cannot starve a later valid candidate',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const row={mes:'A blue lantern was found.',_memoryRef:refs[0]};
 const s={...emptyMemory(),mode:'chronicle',candidates:[...Array.from({length:100},(_,i)=>({...candidate(1,row.mes,row.mes),id:'stale'+i,origin:'model',source:{id:'missing'+i,hash:'old'}})),{...candidate(1,row.mes,row.mes),id:'valid',origin:'model',source:refs[0]}]};
 const input=await buildAuditInput({async *contextRows(){yield row}},{story:'s',context:20000,maxOutput:1000},{method:'fixture',measure:async()=>1000},{memory:s,revision:1,messages:1});
 assert.deepEqual(input.candidates.map(c=>c.id),['valid']);
});

test('audit comparison facts and registry must have current exact source bundles',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const rs=[{id:'old',hash:'a'},{id:'now',hash:'b'}];
 const rows=[{mes:'The blue lantern was found. Ada.',_memoryRef:rs[0]},{mes:'The blue lantern was found.',_memoryRef:rs[1]}];
 const c={...candidate(2,rows[1].mes,rows[1].mes),id:'c',origin:'model',source:rs[1],knows:[]};
 const good={...c,id:'good',source:rs[0],message:1};
 const stale={...good,id:'stale',source:{...rs[0],hash:'previous'}};
 const hidden={...stale,id:'hidden',hidden:true,text:'STALE PRIVATE ASSERTION'};
 const registry=[{id:'manual',en:'Manual',ru:'Мануал'},{id:'valid',en:'Ada',ru:'Ада',source:rs[0],quote:'Ada.'},{id:'stale-name',en:'Stale',ru:'Старое',source:stale.source,quote:'Ada.'}];
 const p=await buildAuditInput({async *contextRows(){yield*rows}},{story:'s',context:20000,maxOutput:1000},{method:'fixture',measure:async()=>1000},{revision:1,messages:2,memory:{candidates:[c],facts:[good,stale,hidden],entities:registry}});
 const data=JSON.parse(p.messages[1].content);
 assert.deepEqual(data.existing.map(f=>f.id),['good']);assert.deepEqual(data.restricted,[]);assert.deepEqual(data.registry.map(e=>e.id),['manual','valid']);
});
test('audit input rejects ambiguous row identities even when duplicate is excluded',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const row={mes:'A blue lantern was found.',_memoryRef:refs[0]};
 const c={...candidate(1,row.mes,row.mes),id:'c',origin:'model',source:refs[0],knows:[]};
 const record={revision:1,messages:2,memory:{candidates:[c],facts:[],entities:[]}};
 await assert.rejects(buildAuditInput({async *contextRows(){yield row;yield {...row,is_system:true}}},{story:'s',context:20000,maxOutput:1000},{method:'fixture',measure:async()=>1000},record),/No current exact audit sources/);
});
test('recap-only and restricted verdicts resolve immutable source after earlier message deletion',async()=>{
 const rr=[{id:'before',hash:'a'},{id:'source',hash:'b'}],raw='<ru>A secret was whispered.</ru><en>Secret resurrection.</en>';
 const read=async r=>r?.id==='source'?{mes:raw}:{mes:'Earlier scene.'};
 let s={...emptyMemory(),mode:'chronicle'};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:2,to:2,items:[candidate(2,'Secret resurrection.','Secret resurrection.',{category:'secret',hidden:true,knows:['A']}),candidate(2,'A secret was whispered.','A secret was whispered.')]},rr,read);
 const [a,b]=s.candidates;
 const next=await memoryAction(s,{type:'evidence-audit',items:[{id:a.id,fingerprint:auditFingerprint(a),decision:'approve',reason:'Recap only.',replacement:'The recap states a secret resurrection.',sourceBasis:'recap',confirmedKnows:[],permissionProof:[]},{id:b.id,fingerprint:auditFingerprint(b),decision:'approve',reason:'Restricted.',privacy:'restricted',confirmedKnows:[],permissionProof:[]}]},[rr[1]],read);
 assert.equal(next.facts.length,2);assert(next.facts.every(f=>f.hidden&&f.source.id==='source'&&f.knows.length===0));assert.equal(next.facts[0].sourceBasis,'recap');
});

test('audit input does not artificially split 120 fitting candidates at the old 100-item cap',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const raw='A blue lantern was found.',row={mes:raw,_memoryRef:{id:'one',hash:'a'}};
 const candidates=Array.from({length:120},(_,i)=>({...candidate(1,raw,'Lantern observation '+i),id:'c'+i,origin:'model',source:row._memoryRef,knows:[]}));
 const record={revision:1,messages:1,memory:{candidates,facts:[],entities:[]}};
 const n={async *contextRows(){yield row}};
 const p=await buildAuditInput(n,{story:'s',context:100000,maxOutput:16000},{method:'fixture',measure:async m=>JSON.parse(m[1].content).candidates.length*100},record);
 assert.equal(p.candidates.length,120);assert.equal(p.remaining,0);assert.equal(p.eligible,120);
});

test('audit fits all 25 candidates with compact exact original excerpts before splitting rich packets',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const rows=[],candidates=[];
 for(let i=0;i<25;i++){
  const quote='Witness '+i+' explicitly knew the silver key was hidden.';
  const raw='<ru>'+('Unrelated scene detail. '.repeat(220))+quote+(' Other scene detail. '.repeat(220))+'</ru><en>'+quote+'</en>';
  const ref={id:'row'+i,hash:'hash'+i};
  rows.push({mes:raw,_memoryRef:ref});
  candidates.push({...candidate(i+1,quote,quote,{hidden:true,category:'secret',knows:['Witness '+i]}),id:'c'+i,origin:'model',source:ref});
 }
 const record={revision:1,messages:rows.length,memory:{candidates,facts:[],entities:[]}};
 const counter={method:'fixture bytes / 3',measure:async m=>Math.ceil(JSON.stringify(m).length/3)};
 const p=await buildAuditInput({async *contextRows(){yield*rows}},{story:'s',context:100000,maxOutput:32000},counter,record);
 assert.equal(p.candidates.length,25);assert.equal(p.remaining,0);assert.equal(p.budget.format,'compact');
 assert(p.budget.attempts[0].estimated>p.budget.inputLimit);
 assert(p.budget.estimated<=p.budget.inputLimit);
 const packet=JSON.parse(p.messages[1].content);
 assert.deepEqual(packet.omittedTimeline,[]);
 for(const [i,e] of packet.evidence.entries()){
  assert.equal(e.original.complete,false);
  assert(e.original.excerpts.some(x=>x.text.includes(candidates[i].quote)));
 }
});

test('lean audit removes duplicate source text without dropping exact proofs or subsequent chronology',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const rows=[],candidates=[];
 for(let i=0;i<25;i++){
  const quote='Witness '+i+' explicitly knows the secret.';
  const prose=quote+' '+('Actual narrative. '.repeat(60));
  const raw='<mobile_header location="'+('VISUAL_TELEMETRY '.repeat(350))+'"/><ru>'+prose+'</ru><pose>'+('DISPLAY_ONLY '.repeat(350))+'</pose>';
  const ref={id:'row'+i,hash:'hash'+i};
  rows.push({mes:raw,_memoryRef:ref});
  candidates.push({...candidate(i+1,quote,quote,{hidden:true,category:'secret',knows:['Witness '+i]}),id:'c'+i,origin:'model',source:ref});
 }
 const counter={method:'fixture',measure:async m=>Math.ceil(JSON.stringify(m).length/3)};
 const record={revision:1,messages:rows.length,memory:{candidates,facts:[],entities:[]}};
 const p=await buildAuditInput({async *contextRows(){yield*rows}},{story:'s',context:24000,maxOutput:4000},counter,record);
 assert.equal(p.candidates.length,25);assert.equal(p.remaining,0);assert.match(p.budget.format,/^lean(?:-full)?$/);
 const packet=JSON.parse(p.messages[1].content);
 assert.deepEqual(packet.omittedTimeline,[]);assert.equal(packet.records.length,25);
 assert(!p.messages[1].content.includes('VISUAL_TELEMETRY'));assert(!p.messages[1].content.includes('DISPLAY_ONLY'));
 for(const [i,r] of packet.records.entries()){
  assert.equal(r.sourceKind,'original');assert(r.text.includes(candidates[i].quote));
  assert.equal(packet.evidence[i].original,undefined);assert.deepEqual(packet.evidence[i].excerpts,[]);
 }
 assert.equal(p.budget.sectionBytes.records,Buffer.byteLength(JSON.stringify(packet.records),'utf8'));
});

test('audit normalizes transport fields and retains exact local evidence for restoration',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const quote='A\u2800silver\u2800key\u2800was\u2800found.';
 const original='A\u2800silver\u2800key\u2800was\u2800found\u2800beside\u2800the\u2800door.';
 const raw='<ru>'+original+'</ru><en>'+quote+'</en>';
 const ref={id:'row',hash:'hash'};
 const c={...candidate(1,quote,'A silver key was found.',{hidden:true,category:'secret',knows:['Ada']}),id:'c',origin:'model',source:ref};
 const record={revision:1,messages:1,memory:{candidates:[c],facts:[],entities:[]}};
 const p=await buildAuditInput({async *contextRows(){yield {mes:raw,_memoryRef:ref}}},{story:'s',context:100000,maxOutput:32000},{method:'fixture',measure:async m=>JSON.stringify(m).length},record);
 const packet=JSON.parse(p.messages[1].content);
 assert.equal(packet.records[0].text,'A silver key was found.');
 assert.equal(packet.records[0].sourceKind,'recap');
 assert.equal(packet.candidates[0].quote,'A silver key was found.');
 assert.deepEqual(packet.evidence[0].recapQuotes,['A silver key was found.']);
 assert.equal(packet.evidence[0].original.text,'A silver key was found beside the door.');
 assert.equal(p.proofPacket.evidence[0].original.text,original);
 assert(!p.messages[1].content.includes('\u2800'));
 assert.equal(packet.evidence[0].original.complete,true);
 assert(p.proofPacket.evidence[0].excerpts.some(x=>x.text.includes(quote)));
 const {resolveAuditProof}=await import('../lib/audit-source-packet.js');
 assert.equal(resolveAuditProof(p.proofPacket,{message:1,quote:'A silver key was found'},p.proofOriginals,{normalized:true}).quote,'A\u2800silver\u2800key\u2800was\u2800found');
 assert.equal(c.quote,quote);
});

test('audit proof restores only uniquely identifiable Braille whitespace in supplied original prose',async()=>{
 const {resolveAuditProof}=await import('../lib/audit-source-packet.js');
 const exact='Ada\u2800received\u2800the\u2800key.';
 const originals=new Map([[1,exact+' Another scene.'],[2,'Bob read a note.'],[3,exact+' '+exact]]);
 const packet={records:[{message:1,sourceKind:'recap',text:'Ada received the key. Another scene.'},{message:2,sourceKind:'recap',text:'Bob read a note.'},{message:3,sourceKind:'original',text:exact+' '+exact}],evidence:[{message:1,original:{text:exact,complete:false}}]};
 assert.deepEqual(resolveAuditProof(packet,{message:1,quote:'Ada received the key.',name:'Ada'},originals),{message:1,quote:exact,name:'Ada'});
 assert.equal(resolveAuditProof(packet,{message:1,quote:'Another scene.'},originals),null);
 assert.equal(resolveAuditProof(packet,{message:2,quote:'Bob read a note.'},originals),null);
 assert.equal(resolveAuditProof(packet,{message:3,quote:'Ada received the key.'},originals),null);
 assert.equal(resolveAuditProof(packet,{message:1,quote:'Ada lost the key.'},originals),null);
 assert.equal(resolveAuditProof({records:[],evidence:[{message:2,excerpts:[{text:'Bob read a note.'}]}]},{message:2,quote:'Bob read a note.'},originals).quote,'Bob read a note.');
 assert.equal(resolveAuditProof({records:[],evidence:[{message:2,excerpts:[{text:'<en>Bob read a note.</en>'}]}]},{message:2,quote:'Bob read a note.'},originals),null);
});
test('later Anima source ranking favors relevant closure over early generic mentions',async()=>{
 const {rankAuditStateSources}=await import('../lib/audit-source-packet.js');
 const claims=[{kind:'anima',message:1,text:'Adelaide promised to return the silver lantern to Rowan',slot:'obligation:lantern'}];
 const records=Array.from({length:8},(_,i)=>({message:i+2,sourceKind:'recap',text:'The silver lantern stood in the hallway.'}));
 records.push({message:10,sourceKind:'recap',text:'Adelaide returned the silver lantern to Rowan and fulfilled her promise.'});
 const ranked=rankAuditStateSources(records,claims,[{en:'Adelaide'},{en:'Rowan'}]);
 assert.equal(ranked[0],10);assert.equal(ranked.length,9);
});

test('Serenity selects exact middle originals using bilingual registry hints within the existing packet cap',async()=>{
 const {auditAnchors,originalPacket,resolveAuditProof}=await import('../lib/audit-source-packet.js');
 const exact='Аделаида⠀вернула⠀фонарь⠀Роуэну.';
 const prose='Начало. '+('Нейтральная деталь. '.repeat(400))+exact+(' Конец сцены. '.repeat(400));
 const row={mes:'<ru>'+prose+'</ru><en>Adelaide returned the lantern to Rowan.</en>'};
 const anchors=auditAnchors([{text:'Adelaide returned the lantern to Rowan',slot:'obligation:lantern'}],[{en:'Adelaide',ru:'Аделаида'},{en:'Rowan',ru:'Роуэн',aliases_ru:['Роуэну']}]);
 const original=originalPacket(row,{max:1200,anchors});
 assert.equal(original.complete,false);
 assert(original.excerpts.some(x=>x.text.includes(exact)));
 assert(original.excerpts.reduce((n,x)=>n+x.text.length,0)<=1200);
 for(const x of original.excerpts)assert.equal(x.text,prose.slice(x.from,x.to));
 const proof=resolveAuditProof({records:[{message:2,original}]},{message:2,quote:exact.replaceAll('\u2800',' ')},new Map([[2,prose]]));
 assert.equal(proof.quote,exact);
 assert.equal(resolveAuditProof({records:[{message:2,original}]},{message:2,quote:'Аделаида потеряла фонарь.'},new Map([[2,prose]])),null);
});


test('complete fenced audit accepts a neutral formatting preamble without changing verdicts',()=>{
 const decisions=[{id:'a',decision:'approve',reason:'Source confirms the lesson.',privacy:'public'},{id:'b',decision:'reject',reason:'Unsupported assertion.'}];
 const json=JSON.stringify({decisions}),fence='\x60\x60\x60json\n'+json+'\n\x60\x60\x60';
 assert.deepEqual(parseAuditResponse("I'll review each candidate systematically against the original sources.\n\n"+fence,['a','b']),decisions);
 assert.deepEqual(parseAuditResponse("I'll work through each candidate systematically.\n\n"+fence,['a','b']),decisions);
 assert.throws(()=>parseAuditResponse("I'll work through each candidate systematically.\nI cannot comply.\n"+fence,['a','b']));
 assert.deepEqual(parseAuditResponse(fence,['a','b']),decisions);
 assert.deepEqual(parseAuditResponse(json,['a','b']),decisions);
 assert.throws(()=>parseAuditResponse("I cannot comply with this request.\n"+fence,['a','b']));
 assert.throws(()=>parseAuditResponse(fence+'\nAdditional commentary',['a','b']));
 assert.throws(()=>parseAuditResponse(fence+'\n'+fence,['a','b']));
 assert.throws(()=>parseAuditResponse("I'll review each candidate systematically against the original sources.\n"+fence.slice(0,-4),['a','b']));
 assert.throws(()=>parseAuditResponse(fence,['a']));
});

import {auditResponseDiagnostic} from '../lib/astral-auditor.js';
test('audit diagnostics separate syntax from schema without leaking response text',()=>{
 const issue=(value)=>{try{parseAuditResponse(value,['a','b']);assert.fail('expected failure')}catch(e){return auditResponseDiagnostic(e)}};
 const a={id:'a',decision:'approve',reason:'Source confirms a lesson.',privacy:'public'};
 assert.equal(issue('{"decisions":[broken secret text'), 'syntax · malformed JSON or unexpected surrounding text');
 assert.equal(issue(JSON.stringify({decisions:[a,{...a,id:'b',privacy:'private'}]})), 'schema · verdict #2 · privacy');
 assert.equal(issue(JSON.stringify({decisions:[a,a]})), 'schema · verdict #2 · duplicate candidate ID');
 assert.equal(issue(JSON.stringify({decisions:[{...a,id:'private identifier'}]})), 'schema · verdict #1 · unknown candidate ID');
 assert.equal(issue(JSON.stringify({decisions:[{...a,lifecycle:'fulfilled'}]})), 'schema · verdict #1 · lifecycle');
});


test('audit can retain invalid individual verdicts without dropping valid neighbors',()=>{
 const a={id:'a',decision:'approve',privacy:'public',reason:'Supported event'};
 const b={...a,id:'b',historyOnly:true,lifecycle:'unknown',uncertainty:'Later fate unknown'};
 const c={...a,id:'c'};
 const payload=JSON.stringify({decisions:[a,b,c]});
 const issues=[];
 assert.throws(()=>parseAuditResponse(payload,['a','b','c']));
 assert.deepEqual(parseAuditResponse(payload,['a','b','c'],[],x=>issues.push(x)),[a,c]);
 assert.deepEqual(issues,[{id:'b',index:2,field:'historyOnly'}]);
 assert.deepEqual(parseLimitedAuditResponse(payload,['a','b','c'],[],()=>{}),[a,c]);
});
test('partial schema validation never accepts duplicate or unknown candidate IDs',()=>{
 const a={id:'a',decision:'approve',reason:'Supported event'};
 const b={...a,historyOnly:true};
 assert.throws(()=>parseAuditResponse(JSON.stringify({decisions:[b,a]}),['a','b'],[],()=>{}));
 assert.throws(()=>parseAuditResponse(JSON.stringify({decisions:[a,{...a,id:'unknown'}]}),['a','b'],[],()=>{}));
});


test('old archived citations and recovery citations retain complete canonical originals in compact audit packets',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const old='Old original start. '+'a'.repeat(10000)+' Exact old evidence. Original ending.';
 const supporting='Supporting original. '+'b'.repeat(11000)+' Exact support ending.';
 const recent='Recent original start. '+'c'.repeat(12000)+' Exact recent evidence. Original ending.';
 const rows=Array.from({length:250},(_,i)=>({mes:'Unrelated scene '+(i+1),_memoryRef:{id:'row'+(i+1),hash:'hash'+(i+1)}}));
 rows[0].mes='<ru>'+supporting+'</ru><en>Short support recap.</en>';
 rows[1].mes='<ru>'+old+'</ru><en>Short old recap.</en>';
 rows[239].mes='<ru>'+recent+'</ru><en>Short recent recap.</en>';
 const mk=(id,message,quote,extra={})=>({id,kind:'genesis',origin:'model',text:'Historical event '+id,message,quote,source:rows[message-1]._memoryRef,category:'event',scope:'current',slot:'',due:'',hidden:false,knows:[],...extra});
 const candidates=[mk('old',2,'Exact old evidence.',{support:[{message:1,source:rows[0]._memoryRef,quote:'Exact support ending.'}]}),mk('recovery',240,'Exact recent evidence.',{recoveryPending:true})];
 const record={revision:1,messages:250,memory:{candidates,facts:[],entities:[]}};
 const p=await buildAuditInput({async *contextRows(){yield*rows}},{story:'s',context:100000,maxOutput:1000},{method:'fixture',measure:async()=>1000},record);
 const packet=JSON.parse(p.messages[1].content);
 assert.equal(p.candidates.length,2);
 for(const [message,original] of [[1,supporting],[2,old],[240,recent]]){
  const e=packet.evidence.find(x=>x.message===message);
  assert.deepEqual(e.original,{text:original,complete:true});
  assert.equal(p.proofOriginals.get(message),original);
 }
 assert.equal(packet.records.some(x=>x.message===1||x.message===2),false);
 // Force the fitting loop to a smaller batch and ensure the archived original
 // is still complete in every attempted representation.
 const seen=[];
 const split=await buildAuditInput({async *contextRows(){yield*rows}},{story:'s',context:100000,maxOutput:1000},{method:'fixture',measure:async messages=>{const packet=JSON.parse(messages[1].content);seen.push(packet.evidence.find(e=>e.message===2)?.original);return packet.candidates.length>1?200000:1000}},record);
 assert.equal(split.candidates.length,1);assert.equal(split.remaining,1);
 assert(seen.every(x=>x?.complete===true&&x.text===old));
});


test('archive recovery sends only explicitly cited original messages, including old supporting sources',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const rows=Array.from({length:260},(_,i)=>({mes:'Unrelated passage '+(i+1),_memoryRef:{id:'r'+(i+1),hash:'h'+(i+1)}}));
 rows[4].mes='<ru>Original sapphire lantern agreement.</ru><en>Sapphire lantern agreement.</en>';
 rows[249].mes='<ru>She recalled the sapphire lantern agreement.</ru><en>The sapphire lantern agreement was mentioned.</en>';
 const c={id:'r',kind:'genesis',origin:'model',message:250,source:rows[249]._memoryRef,quote:'She recalled the sapphire lantern agreement.',text:'Sapphire lantern agreement',category:'event',scope:'current',slot:'',due:'',hidden:false,knows:[],recoveryPending:true,recoveryReason:'Missing prior source'};
 c.support=[{message:5,source:rows[4]._memoryRef,quote:'Original sapphire lantern agreement.'}];
 rows[248].mes='<ru>Uncited sapphire lantern agreement must not be uploaded.</ru>';
 const p=await buildAuditInput({async *contextRows(){yield*rows}},{story:'s',context:100000,maxOutput:1000},{method:'fixture',measure:async()=>1000},{revision:1,messages:260,memory:{candidates:[c],facts:[],entities:[]}});
 const packet=JSON.parse(p.messages[1].content);
 assert.deepEqual(packet.records,[]);assert.deepEqual(packet.evidence.map(e=>e.message),[5,250]);
 assert(!p.messages[1].content.includes('must not be uploaded'));
 assert.deepEqual(p.omitted,[[6,249],[251,260]]);
 assert.equal(packet.evidence.find(e=>e.message===5).original.text,'Original sapphire lantern agreement.');
 assert.equal(p.proofOriginals.get(5),'Original sapphire lantern agreement.');
});


test('recovery retry reuses exact prepared packet and subsequent revisions reuse archive search',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const {createAuditPreparationCache}=await import('../lib/audit-preparation-cache.js');
 let scans=0,measures=0,signature='archive-v1';
 const rows=Array.from({length:220},(_,i)=>({mes:'Unrelated passage '+(i+1),_memoryRef:{id:'r'+(i+1),hash:'h'+(i+1)}}));
 rows[0].mes='Original sapphire lantern agreement.';
 rows[209].mes='She recalled the sapphire lantern agreement.';
 rows[211].mes='He carried the sapphire lantern.';
 const mk=(id,message)=>({id,kind:'genesis',origin:'model',message,source:rows[message-1]._memoryRef,quote:rows[message-1].mes,text:'Sapphire lantern agreement',category:'event',scope:'current',slot:'',due:'',hidden:false,knows:[],recoveryPending:true,recoveryReason:'Missing source'});
 const candidates=[mk('a',210),mk('b',212)];
 const record={revision:1,messages:220,memory:{candidates,facts:[],entities:[]}};
 const n={async auditArchiveSignature(){return signature},async *contextRows(){scans++;yield*rows}};
 const counter={model:'fixture',method:'fixture',measure:async()=>{measures++;return 1000}};
 const cache=createAuditPreparationCache(),body={story:'s',context:100000,maxOutput:1000};
 const first=await buildAuditInput(n,body,counter,record,null,'none',null,cache);
 const before=measures;
 const retry=await buildAuditInput(n,body,counter,record,null,'none',null,cache);
 assert.equal(retry.budget.preparationCache,'packet-hit');assert.deepEqual(retry.messages,first.messages);assert.equal(scans,1);assert.equal(measures,before);
 const next={...record,revision:2,memory:{...record.memory,candidates:[candidates[1]]}};
 const remaining=await buildAuditInput(n,body,counter,next,null,'none',null,cache);
 assert.equal(remaining.budget.preparationCache,'archive-hit');assert.equal(scans,1);
 assert.equal(remaining.candidates.length,1);
 signature='archive-v2';
 const changed=await buildAuditInput(n,body,counter,next,null,'none',null,cache);
 assert.equal(changed.budget.preparationCache,'miss');assert.equal(scans,2);
 const altered=await buildAuditInput(n,{...body,maxOutput:2000},counter,next,null,'none',null,cache);
 assert.equal(altered.budget.preparationCache,'archive-hit');
});

 test('cited-only recovery fits a batch without uploading unrelated large Anima chronology',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const rows=Array.from({length:100},(_,i)=>({mes:'<ru>'+('UNRELATED '.repeat(3000))+'</ru><en>'+('unrelated recap '.repeat(300))+'</en>',_memoryRef:{id:'r'+i,hash:'h'+i}}));
 rows[0].mes='<ru>Ada wore a blue coat.</ru><en>Ada wore a coat.</en>';
 const c={id:'c',kind:'anima',origin:'model',message:1,source:rows[0]._memoryRef,quote:'Ada wore a blue coat.',text:'Ada wore a blue coat.',category:'object',scope:'current',slot:'object:coat',due:'',hidden:false,knows:[],recoveryPending:true,recoveryReason:'Missing state proof'};
 const p=await buildAuditInput({async *contextRows(){yield*rows}},{story:'s',context:30000,maxOutput:1000},{method:'fixture',measure:async m=>JSON.stringify(m).length},{revision:1,messages:100,memory:{candidates:[c],facts:[],entities:[]}});
 assert.equal(p.candidates.length,1);assert.deepEqual(p.omitted,[[2,100]]);assert(!p.messages[1].content.includes('UNRELATED'));assert.equal(JSON.parse(p.messages[1].content).evidence[0].original.text,'Ada wore a blue coat.');
 });


test('covered verdict is compact and rejects missing proofs or unrelated revision fields',()=>{
 const a={id:'a',decision:'covered',coveredBy:'old',reason:'Equivalent assertion',proof:{message:2,quote:'The lantern was lit.'}};
 const parse=v=>parseAuditResponse(JSON.stringify({decisions:[v]}),['a']);
 assert.deepEqual(parse(a),[a]);assert.throws(()=>parse({...a,proof:null}));assert.throws(()=>parse({...a,privacy:'public'}));
});

test('normalized audit rejects a collision and a passage outside the transmitted proof',async()=>{
 const {resolveAuditProof}=await import('../lib/audit-source-packet.js');
 const original='Ada\u2800read. Ada read. A hidden detail.';
 const packet={records:[],evidence:[{message:1,original:{text:'Ada\u2800read. Ada read.',complete:false}}]};
 const originals=new Map([[1,original]]);
 assert.equal(resolveAuditProof(packet,{message:1,quote:'Ada read.'},originals,{normalized:true}),null);
 assert.equal(resolveAuditProof(packet,{message:1,quote:'A hidden detail.'},originals,{normalized:true}),null);
});

test('ordinary audit offers same-source public semantic coverage without restricting later chronology',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const ref={id:'r',hash:'h'},later={id:'later',hash:'j'};
 const c={...candidate(1,'The lantern was lit.','A lantern was lit.'),id:'new',origin:'model',source:ref,hidden:false,knows:[]};
 const old={...c,id:'old',text:'Someone lit the lantern.'};
 const record={revision:1,messages:2,memory:{candidates:[c],facts:[old],entities:[]}};
 const n={async *contextRows(){yield {mes:'The lantern was lit.',_memoryRef:ref};yield {mes:'Then the door opened.',_memoryRef:later}}};
 const p=await buildAuditInput(n,{story:'s',context:100000,maxOutput:1000},{method:'fixture',measure:async m=>JSON.stringify(m).length},record);
 const packet=JSON.parse(p.messages[1].content);
 assert.deepEqual(packet.candidates[0].coveredOptions,['old']);
 assert.equal(packet.existing.find(f=>f.id==='old').quote,old.quote);
 assert.equal(packet.records.some(r=>r.message===2),true);
});

test('bundled recap candidate is independently approved only with an exact original anchor',async()=>{
 const row={mes:'<ru>Ада открыла дверь.</ru><en>Ada opened the door.</en>'};
 const readRow=async()=>row;
 let s={...emptyMemory(),mode:'chronicle'};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',bundled:true,from:1,to:1,items:[candidate(1,'Ada opened the door.','Ada opened the door.')]},refs,readRow);
 const c=s.candidates[0];
 const verdict={id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Verified',privacy:'public'};
 const bad=await memoryAction(s,{type:'evidence-audit',items:[verdict]},refs,readRow);
 assert.equal(bad.facts.length,0);
 assert.match(bad.evidenceQuarantine[0].audit.reason,/recap locator requires original/);
 const good=await memoryAction(s,{type:'evidence-audit',items:[{...verdict,originalProof:{message:1,quote:'Ада открыла дверь.'}}]},refs,readRow);
 assert.equal(good.facts.length,1);
 assert.equal(good.facts[0].quote,'Ада открыла дверь.');
});
test('bundled recap audit supplies full original primary even for public Genesis',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const ref={id:'r',hash:'h'},row={mes:'<ru>Ада открыла дверь.</ru><en>Ada opened the door.</en>',_memoryRef:ref};
 const c={...candidate(1,'Ada opened the door.','Ada opened the door.'),id:'c',origin:'model',bundled:true,source:ref,hidden:false,knows:[]};
 const record={revision:1,messages:1,memory:{candidates:[c],facts:[],entities:[]}};
 const input=await buildAuditInput({async *contextRows(){yield row}},{story:'s',context:100000,maxOutput:1000},{method:'fixture',measure:async m=>JSON.stringify(m).length},record);
 const packet=JSON.parse(input.messages[1].content);
 assert.equal(packet.candidates[0].recapLocator,true);
 assert.equal(packet.evidence[0].original.text,'Ада открыла дверь.');
 assert.equal(packet.evidence[0].original.complete,true);
});

test('parallel obligation closes with exact later evidence and unchanged restricted audience',async()=>{
 const {evidenceProjection}=await import('../lib/evidence-core.js');
 const {animaStateKey}=await import('../lib/evidence-sources.js');
 const localRead=async r=>({mes:r.id==='one'?'A promised B to return the ring.':'A returned the ring to B in private.'});
 let s={...emptyMemory(),mode:'chronicle'};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:1,items:[candidate(1,'A promised B to return the ring.','A owes B the ring.',{kind:'anima',category:'obligation',scope:'meanwhile',slot:'obligation:ring',hidden:true,knows:['A','B']})]},refs,localRead);
 const c=s.candidates[0],proof={message:2,quote:'A returned the ring to B in private.'};
 const d={id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Returned',privacy:'restricted',replacement:'A returned the ring to B.',historyOnly:true,lifecycle:'fulfilled',stateProof:proof,confirmedKnows:['A','B'],permissionProof:[{name:'A',...proof},{name:'B',...proof}]};
 const wrong=await memoryAction(s,{type:'evidence-audit',items:[{...d,stateProof:{...proof,quote:'Invented return'}}]},refs,localRead);assert.equal(wrong.facts.length,0);
 const extra=await memoryAction(s,{type:'evidence-audit',items:[{...d,confirmedKnows:['A','B','C'],permissionProof:[...d.permissionProof,{name:'C',...proof}]}]},refs,localRead);assert.equal(extra.facts.length,0);
 const good=await memoryAction(s,{type:'evidence-audit',items:[d]},refs,localRead);
 const f=good.facts[0];assert.equal(f.scope,'meanwhile');assert.equal(f.historyOnly,true);assert.equal(f.lifecycle,'fulfilled');assert.deepEqual(f.knows,['A','B']);assert.equal(f.source.id,'two');assert.equal(f.support[0].source.id,'one');
 for(const scope of ['dream','alternate','flashback'])assert.equal(animaStateKey({...c,scope}),null);
 const p=evidenceProjection([{...c,id:'old'},f],new Map([['one',{index:0}],['two',{index:1}]]));
 assert.equal(p.active.length,0);assert.deepEqual(p.closed.map(x=>x.id),[f.id]);
});

test('Chronos public awareness survives ordinary privacy review without changing HIDDEN semantics',async()=>{
 const {replayIndividualAwareness}=await import('../lib/chronos.js');
 const {evidenceRowMap}=await import('../lib/evidence-sources.js');
 const prose=['Imelda recommended ash to Anne.','Anne told Sebastian about Imelda’s ash recommendation.','Sebastian explicitly forgot the conversation.'];
 const localRefs=prose.map((_,i)=>({id:'aw'+i,hash:'hash'+i}));
 const localRead=async r=>({mes:'<ru>'+prose[localRefs.findIndex(x=>x.id===r.id)]+'</ru><en>Unverified recap</en>'});
 let s={...emptyMemory(),mode:'chronicle'};
 s.stableConfig={...s.stableConfig,enabled:true,living:true};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:3,items:[candidate(1,prose[0],'Imelda recommended ash to Anne.',{hidden:false,knows:['Anne','Imelda','Sebastian']})]},localRefs,localRead);
 const c=s.candidates[0];
 const proof=(subject,message,state,basis,quote=prose[message-1])=>({subject,message,state,basis,quote});
 const observations=[proof('Anne',1,'known','experienced'),proof('Imelda',1,'known','experienced'),proof('Sebastian',2,'known','told'),proof('Sebastian',3,'unavailable','explicit-forgetting'),proof('Sebastian',2,'known','observed','Unverified recap'),proof('Ominis',2,'known','told'),proof('Sebastian',2,'known','inferred')];
 const [d]=parseAuditResponse(JSON.stringify({decisions:[{id:c.id,decision:'approve',privacy:'public',reason:'Supported',awarenessProofs:observations}]}),[c.id]);
 assert.equal(d.awarenessProofs.length,6);
 const approved=await memoryAction(s,{type:'evidence-audit',items:[{...d,fingerprint:auditFingerprint(c)}]},localRefs,localRead);
 assert.equal(approved.facts.length,1);assert.equal(approved.evidenceQuarantine.length,0);
 const f=approved.facts[0];
 assert.equal(f.hidden,false);assert.deepEqual(f.knows,[]);assert.equal(f.permissionProof,undefined);
 assert.equal(f.individualAwareness.length,4);
 assert.equal(approved.evidenceReport.results[0].awarenessCount,4);
 const rows=await Promise.all(localRefs.map(async ref=>({...await localRead(ref),_memoryRef:ref})));
 const replay=replayIndividualAwareness([f],f.individualAwareness,evidenceRowMap(rows));
 assert.equal(replay.histories.find(h=>h.subject==='Sebastian').current.state,'unavailable');
 assert.equal(replay.histories.find(h=>h.subject==='Ominis'),undefined);
 const bad=await memoryAction(s,{type:'evidence-audit',items:[{...d,awarenessProofs:[proof('Anne',1,'known','experienced','Invented quote')],fingerprint:auditFingerprint(c)}]},localRefs,localRead);
 assert.equal(bad.facts.length,1);assert.equal(bad.facts[0].individualAwareness,undefined);assert.equal(bad.evidenceQuarantine.length,0);
});
test('Chronos optional awareness cannot change a privacy verdict or attach to revised wording',async()=>{
 let s={...emptyMemory(),mode:'chronicle'};s.stableConfig={...s.stableConfig,enabled:true,living:true};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:1,items:[candidate(1,'A blue lantern was found.','A blue lantern was found.',{hidden:false,knows:['A']})]},refs,read);
 const c=s.candidates[0],p={subject:'A',state:'known',basis:'observed',message:1,quote:c.quote};
 const verdict={id:c.id,decision:'approve',privacy:'public',reason:'Supported',fingerprint:auditFingerprint(c),awarenessProofs:[p]};
 const revised=await memoryAction(s,{type:'evidence-audit',items:[{...verdict,replacement:'A lantern was found.'}]},refs,read);
 assert.equal(revised.facts.length,1);assert.equal(revised.facts[0].individualAwareness,undefined);
 const restricted=await memoryAction(s,{type:'evidence-audit',items:[{...verdict,privacy:'restricted',confirmedKnows:[],permissionProof:[]}]},refs,read);
 assert.equal(restricted.facts.length,1);assert.equal(restricted.facts[0].hidden,true);assert.equal(restricted.facts[0].individualAwareness,undefined);
 const [parsed]=parseAuditResponse(JSON.stringify({decisions:[{...verdict,awarenessProofs:'malformed optional field'}]}),[c.id]);
 assert.equal(parsed.decision,'approve');assert.equal(parsed.awarenessProofs,undefined);
});

test('Chronos later audit offers a source-local observation of an older reviewed assertion and persists only its confirmed key',async()=>{
 const {awarenessVersion,sourceAwarenessOptions}=await import('../lib/chronos.js');
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const {inheritStableMemory}=await import('../lib/stable-memory.js');
 const oldText='Imelda recommended an ash broom to Anne.',newText='Anne told Sebastian about the ash broom.';
 const history=Array.from({length:205},(_,i)=>({mes:'Routine travel.',is_user:true,_memoryRef:{id:'chronos-r'+i,hash:'chronos-h'+i}}));
 history[0].mes=oldText;
 const target={id:'old-ash',kind:'genesis',category:'world',scope:'current',hidden:false,knows:[],text:oldText,quote:oldText,source:history[0]._memoryRef};
 const version=awarenessVersion(target);
 const observation={op:'AWARENESS',version,subject:'Sebastian',state:'known',basis:'told',quote:newText};
 history[204]={...history[204],is_user:false,mes:'<ru>'+newText+'</ru><!--SC_WORLD_DELTA '+JSON.stringify([observation])+'-->\n<en><details><summary>recap</summary>'+newText+'</details></en>'};
 const rs=history.map(r=>r._memoryRef),readRow=async r=>history.find(x=>x._memoryRef.id===r.id);
 let s={...emptyMemory(),mode:'chronicle',stableConfig:{enabled:true,living:true},facts:[target]};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:205,to:205,items:[candidate(205,newText,newText,{hidden:false,knows:[]})]},rs,readRow);
 const c=s.candidates[0],record={revision:1,messages:history.length,memory:s};
 const input=await buildAuditInput({async *contextRows(){yield* history}},{story:'s',context:100000,maxOutput:1000},{method:'fixture',measure:async m=>JSON.stringify(m).length},record);
 const packet=JSON.parse(input.messages[1].content),option=packet.candidates[0].chronosOptions?.[0];
 assert(option);assert.equal(option.target,target.id);assert.equal(option.version,version);
 assert.equal(option.key,sourceAwarenessOptions(history[204],new Map([[version,target]]))[0].key);
 assert(input.messages[0].content.includes('confirmedAwareness'));
 const verdict={id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Explicit conversation',awarenessConfirmations:[{key:option.key,target:target.id,version}]};
 const parsed=parseAuditResponse(JSON.stringify({decisions:[{id:c.id,decision:'approve',privacy:'public',reason:'Supported',confirmedAwareness:[option.key,option.key,'invalid']}]}),[c.id]);
 assert.deepEqual(parsed[0].confirmedAwareness,[option.key]);
 const wrong=await memoryAction(s,{type:'evidence-audit',items:[{...verdict,awarenessConfirmations:[{...verdict.awarenessConfirmations[0],key:'0'.repeat(64)}]}]},rs,readRow);
 assert.equal(wrong.facts.find(f=>f.id===target.id).individualAwareness,undefined);
 const good=await memoryAction(s,{type:'evidence-audit',items:[verdict]},rs,readRow);
 const saved=good.facts.find(f=>f.id===target.id);
 assert.equal(saved.individualAwareness.length,1);assert.equal(saved.individualAwareness[0].subject,'Sebastian');
 assert.equal(saved.individualAwareness[0].source.id,rs[204].id);
 assert.deepEqual(saved.knows,[]);assert.equal(saved.text,target.text);
 assert.equal(auditFingerprint(saved),auditFingerprint(target));
 assert.equal(good.evidenceReport.results[0].awarenessConfirmed,1);
 assert.equal(sourceAwarenessOptions(history[204],new Map([[version,saved]])).length,0);
 const fork=inheritStableMemory(good,rs.slice(0,204));
 assert(fork.facts.some(f=>f.id===target.id));assert.equal(fork.facts.find(f=>f.id===target.id).individualAwareness,undefined);
 assert.equal(saved.individualAwareness.length,1);
});

test('dialogue recovery supplies only adjacent original context for a bare player reply, not other branches or recaps',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const {resolveAuditProof}=await import('../lib/audit-source-packet.js');
 const rows=[
  {mes:'Unrelated archive.'},
  {mes:'<ru>Rosa asked Eli, "Did you send the sealed letter?"</ru><en>Invented recipient.</en>'},
  {mes:'"Yes, to the council only."',is_user:true},
  {mes:'<ru>Rosa heard Eli’s answer and postponed the hearing.</ru><en>Invented audience.</en>'},
  {mes:'Other unrelated archive.'}
 ].map((r,i)=>({...r,_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const c={id:'reply',kind:'genesis',origin:'model',message:3,source:rows[2]._memoryRef,quote:rows[2].mes,text:'Eli told Rosa he sent the sealed letter to the council.',category:'event',scope:'current',hidden:true,knows:['Eli','Rosa'],recoveryPending:true,recoveryReason:'Bare quote lacks speaker and addressee'};
 const make=rs=>buildAuditInput({async *contextRows(){yield*rs}},{story:'s',context:100000,maxOutput:1000},{method:'fixture',measure:async()=>1000},{revision:1,messages:rs.length,memory:{candidates:[c],facts:[],entities:[]}});
 const p=await make(rows),packet=JSON.parse(p.messages[1].content);
 assert.deepEqual(packet.candidates[0].dialogueSources,[2,4]);
 assert.deepEqual(packet.evidence.map(e=>e.message).sort((a,b)=>a-b),[2,3,4]);
 assert(!p.messages[1].content.includes('Invented recipient')&&!p.messages[1].content.includes('Invented audience')&&!p.messages[1].content.includes('Unrelated archive'));
 assert(resolveAuditProof(packet,{message:2,quote:'Rosa asked Eli'},p.proofOriginals));
 assert(resolveAuditProof(packet,{message:4,quote:'Rosa heard Eli’s answer'},p.proofOriginals));
 assert.equal(resolveAuditProof(packet,{message:4,quote:'Invented audience'},p.proofOriginals),null);
 const other=rows.map((r,i)=>i===3?{...r,mes:r.mes+'<!--SC_WORLD_DELTA [{"op":"BRANCH","id":"other"}]-->'}:r);
 const f=JSON.parse((await make(other)).messages[1].content);
 assert.deepEqual(f.candidates[0].dialogueSources,[2]);
 const excluded=rows.map((r,i)=>i===1?{...r,is_hidden:true}:r);
 assert.deepEqual(JSON.parse((await make(excluded)).messages[1].content).candidates[0].dialogueSources,[4]);
});

test('recovery proof spans bind long original dialogue, restore only exact typography and reject invented or unsupplied words',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const {resolveAuditProof}=await import('../lib/audit-source-packet.js');
 const target='Rosa said, “I received the sealed letter.”';
 const long='The corridor was quiet. '.repeat(170)+'\n'+target+'\n'+'The rain continued. '.repeat(170);
 const rows=[{mes:'Rosa asked Eli a question.'},{mes:'Yes, to you only.',is_user:true},{mes:'<ru>'+long+'</ru><en>Invented fact about a jewel.</en>'}].map((r,i)=>({...r,_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const c={id:'reply',kind:'genesis',origin:'model',message:2,quote:rows[1].mes,source:rows[1]._memoryRef,text:'Eli privately answered Rosa.',category:'event',scope:'current',hidden:true,knows:['Eli','Rosa'],recoveryPending:true,recoveryReason:'Bare quote lacks context'};
 const p=await buildAuditInput({async *contextRows(){yield*rows}},{story:'s',context:100000,maxOutput:1000},{method:'fixture',measure:async()=>1000},{revision:1,messages:3,memory:{candidates:[c],facts:[],entities:[]}});
 const packet=JSON.parse(p.messages[1].content),adjacent=packet.evidence.find(e=>e.message===3);
 assert.equal(adjacent.original.complete,true);assert.equal(adjacent.original.text,long);
 const span=adjacent.proofSpans.find(s=>long.slice(s.from,s.to).includes(target));assert.ok(span);
 const id=resolveAuditProof(packet,{message:3,quote:span.id},p.proofOriginals,{normalized:true});
 assert.equal(id.quote,long.slice(span.from,span.to));assert(id.quote.includes(target));
 assert.equal(resolveAuditProof(packet,{message:3,quote:'Rosa said, "I received the sealed letter."'},p.proofOriginals,{normalized:true}).quote,target);
 assert.equal(resolveAuditProof(packet,{message:3,quote:'Rosa said, "I stole the sealed letter."'},p.proofOriginals,{normalized:true}),null);
 assert.equal(resolveAuditProof(packet,{message:3,quote:'@proof:999'},p.proofOriginals),null);
 assert.equal(resolveAuditProof(packet,{message:3,quote:'Invented fact about a jewel.'},p.proofOriginals),null);
});

test('ordinary Anima audit preserves a long later original when it fits the measured budget',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const rows=[{mes:'<ru>Ada received the parcel.</ru><en>Ada received the parcel.</en>',_memoryRef:refs[0]},
 {mes:'<ru>'+('A quiet afternoon passed. '.repeat(190))+'Ada returned the parcel.</ru>',_memoryRef:refs[1]}];
 const c={...candidate(1,'Ada received the parcel.','Ada has the parcel.',{kind:'anima',category:'object',slot:'object:parcel:custody'}),id:'parcel',origin:'model',source:refs[0],knows:[]};
 const record={revision:1,messages:2,memory:{candidates:[c],facts:[],entities:[]}};
 const counter={method:'fixture',measure:async messages=>messages.reduce((n,m)=>n+m.content.length,0)};
 const p=await buildAuditInput({async *contextRows(){yield* rows}},{story:'s',context:100000,maxOutput:16000},counter,record);
 const data=JSON.parse(p.messages[1].content);
 assert.deepEqual(p.omitted,[]);
 assert.equal(data.records.find(r=>r.message===2).partial,undefined);
 assert.match(data.records.find(r=>r.message===2).text,/Ada returned the parcel\./);
 assert(p.budget.estimated<=p.budget.inputLimit);
 // A truly oversized original may still be bounded, but never silently
 // promoted into complete chronology.
 const huge={...rows[1],mes:'<ru>'+('A quiet afternoon passed. '.repeat(9000))+'Ada returned the parcel.</ru>'};
 const bounded=await buildAuditInput({async *contextRows(){yield rows[0];yield huge}},{story:'s',context:100000,maxOutput:16000},counter,record);
 assert.deepEqual(bounded.omitted,[[2,2]]);
 assert.equal(JSON.parse(bounded.messages[1].content).records.find(r=>r.message===2).partial,true);
 assert.match(bounded.budget.format,/bounded-timeline/);
 assert(bounded.budget.estimated<=bounded.budget.inputLimit);
});

test('recovery of local incomplete chronology uses the later timeline instead of repeating citation-only quarantine',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const rows=[{mes:'<ru>Ada received the parcel.</ru><en>Ada received the parcel.</en>',_memoryRef:refs[0]},
 {mes:'<ru>'+('A quiet afternoon passed. '.repeat(190))+'Ada returned the parcel.</ru>',_memoryRef:refs[1]}];
 const c={...candidate(1,'Ada received the parcel.','Ada has the parcel.',{kind:'anima',category:'object',slot:'object:parcel:custody'}),id:'parcel',origin:'model',source:refs[0],knows:[],recoveryPending:true,recoveryReason:'Incomplete later timeline; primary source supported'};
 const ordinary={...candidate(1,'Ada received the parcel.','Ada received the parcel.'),id:'other',origin:'model',source:refs[0],knows:[],recoveryPending:true,recoveryReason:'Check exact evidence'};
 const record={revision:1,messages:2,memory:{candidates:[c,ordinary],facts:[],entities:[]}};
 const counter={method:'fixture',measure:async messages=>messages.reduce((n,m)=>n+m.content.length,0)};
 const p=await buildAuditInput({async *contextRows(){yield* rows}},{story:'s',context:100000,maxOutput:16000},counter,record);
 const data=JSON.parse(p.messages[1].content);
 assert.deepEqual(p.candidates.map(c=>c.id),['parcel','other']);assert.equal(p.remaining,0);
 assert.deepEqual(p.omitted,[]);
 assert.match(data.records.find(r=>r.message===2).text,/Ada returned the parcel\./);
 assert.equal(data.candidates[0].recovery,true);
});

test('chronology recovery selects a smaller complete batch before a larger truncated batch',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const rows=[{mes:'<ru>Ada received the parcel.</ru><en>Ada received the parcel.</en>',_memoryRef:refs[0]},
 {mes:'<ru>'+('A quiet afternoon passed. '.repeat(190))+'Ada returned the parcel.</ru>',_memoryRef:refs[1]}];
 const c={...candidate(1,'Ada received the parcel.','Ada has the parcel.',{kind:'anima',category:'object',slot:'object:parcel:custody'}),id:'parcel',origin:'model',source:refs[0],knows:[],recoveryPending:true,recoveryReason:'Incomplete later timeline; source supported'};
 const other={...c,id:'second',slot:'object:parcel:condition',text:'Parcel was received sealed.'};
 const record={revision:1,messages:2,memory:{candidates:[c,other],facts:[],entities:[]}};
 // Make the budget boundary deterministic: two complete candidates do not
 // fit; one complete candidate or two with truncated history would fit.
 const counter={method:'fixture',measure:async messages=>{const p=JSON.parse(messages[1].content);return p.candidates.length>1&&!p.omittedTimeline.length?90000:50000}};
 const p=await buildAuditInput({async *contextRows(){yield* rows}},{story:'s',context:100000,maxOutput:16000},counter,record);
 assert.equal(p.candidates.length,1);assert.equal(p.remaining,1);assert.deepEqual(p.omitted,[]);
 assert.match(JSON.parse(p.messages[1].content).records.find(r=>r.message===2).text,/Ada returned the parcel\./);
});

test('rich audit retains the complete long cited original for restricted and mutable claims when it fits',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const quote='Witness Ada explicitly knew the silver key was hidden.';
 const original='Opening context. '+('Earlier detail. '.repeat(470))+quote+(' Later detail.'.repeat(470))+' Exit context.';
 const row={mes:'<ru>'+original+'</ru><en>'+quote+'</en>',_memoryRef:{id:'long',hash:'selected'}};
 const a={...candidate(1,quote,quote,{hidden:true,category:'secret',knows:['Ada']}),id:'hidden',origin:'model',source:row._memoryRef};
 const b={...candidate(1,quote,'The key was last known to be hidden.',{category:'object',kind:'anima',slot:'object:silver-key:location',hidden:true,knows:['Ada']}),id:'state',origin:'model',source:row._memoryRef};
 const counter={method:'fixture',measure:async m=>Math.ceil(JSON.stringify(m).length/3)},record={revision:1,messages:1,memory:{candidates:[a,b],facts:[],entities:[]}};
 const result=await buildAuditInput({async *contextRows(){yield row}},{story:'s',context:100000,maxOutput:8192},counter,record);
 const data=JSON.parse(result.messages[1].content);
 assert.equal(result.candidates.length,2);
 assert.equal(data.evidence[0].original.complete,true);
 assert.equal(data.evidence[0].original.text,original);
 assert(result.budget.estimated<=result.budget.inputLimit);
});

test('dated obligation recovery selects complete later chronology immediately even after a citation error',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const rows=[{mes:'<ru>Ada promised Bea to lend the atlas Friday.</ru><en>Ada offered the atlas Friday.</en>',_memoryRef:refs[0]},{mes:'<ru>They went home that Wednesday.</ru><en>They went home that Wednesday.</en>',_memoryRef:refs[1]}];
 const c={...candidate(1,'Ada offered the atlas Friday.','Ada promised to lend Bea the atlas Friday.',{kind:'anima',category:'obligation',slot:'obligation:atlas',due:'Friday',hidden:true,knows:['Ada','Bea']}),id:'due',origin:'model',source:refs[0],citationRepair:[refs[0].id],recoveryPending:true,recoveryReason:'State or permission proof was not supplied in original prose'};
 const other={...candidate(1,'Ada promised Bea to lend the atlas Friday.','Ada spoke to Bea.'),id:'other',origin:'model',source:refs[0],knows:[],recoveryPending:true,recoveryReason:'Check exact evidence'};
 const p=await buildAuditInput({async *contextRows(){yield*rows}},{story:'s',context:100000,maxOutput:16000},{method:'fixture',measure:async m=>Math.ceil(JSON.stringify(m).length/3)},{revision:1,messages:2,memory:{candidates:[c,other],facts:[],entities:[]}});
 const data=JSON.parse(p.messages[1].content);assert.deepEqual(p.candidates.map(c=>c.id),['due','other']);assert.deepEqual(p.omitted,[]);assert.equal(p.remaining,0);
 assert.equal(data.records.find(r=>r.message===2).partial,undefined);
 const original=data.evidence.find(e=>e.message===1);assert.equal(original.original.complete,true);assert(original.proofSpans.length);
});

test('tight chronology packet compacts only generic retrieval hints and may fill spare budget with a separately proved restricted candidate',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const {resolveAuditProof}=await import('../lib/audit-source-packet.js');
 const refs=Array.from({length:5},(_,i)=>({id:'s'+(i+1),hash:'hash'+(i+1)}));
 const known='Ada received the silver parcel earlier.';
 const generic='The silver parcel was mentioned beside the large wooden table.';
 const original1='Earlier conversation. '+('Background detail. '.repeat(400))+known;
 const original2='Optional scene. '+('Long narrative detail. '.repeat(400))+generic;
 const primary='Ada took the silver parcel.';
 const secret='I hid the second map in the cabinet.';
 const response='Bea said, "I understand; the second map is in the cabinet." Ada returned the silver parcel.';
 const rows=[{mes:'<ru>'+original1+'</ru><en>'+known+'</en>',_memoryRef:refs[0]},{mes:'<ru>'+original2+'</ru><en>'+generic+'</en>',_memoryRef:refs[1]},
 {mes:'<ru>'+primary+'</ru><en>'+primary+'</en>',_memoryRef:refs[2]},
 {mes:secret,is_user:true,_memoryRef:refs[3]},
 {mes:'<ru>'+response+'</ru>',_memoryRef:refs[4]}];
 const base={origin:'model',scope:'current',recoveryPending:true,hidden:true,knows:['Ada']};
 const state={...base,id:'state',kind:'anima',category:'object',slot:'object:parcel:custody',message:3,source:refs[2],quote:primary,text:'Ada took the silver parcel.',recoveryReason:'Incomplete later timeline; verify the silver parcel custody'};
 const other={...base,id:'secret',kind:'genesis',category:'secret',message:4,source:refs[3],quote:secret,text:'Ada told Bea she hid the second map in the cabinet.',knows:['Ada','Bea'],recoveryReason:'Secret requires an explicit restricted verdict'};
 const earlier={...base,id:'earlier',kind:'anima',category:'object',slot:state.slot,message:1,source:refs[0],quote:known,text:known,recoveryPending:false};
 const record={revision:1,messages:rows.length,memory:{candidates:[state,other],facts:[earlier],entities:[]}};
 const narrative={async *contextRows(){yield* rows}};
 let refuseSupplement=false;
 const counter={method:'fixture',measure:async m=>{const p=JSON.parse(m[1].content);const generic=p.evidence.find(e=>e.message===2);if(!generic||generic.original?.complete!==false)return 90000;if(refuseSupplement&&p.candidates.some(c=>c.id==='secret'))return 90000;return 50000;}};
 const body={story:'fixture',context:100000,maxOutput:16000};
 const p=await buildAuditInput(narrative,body,counter,record),packet=JSON.parse(p.messages[1].content);
 assert.deepEqual(p.candidates.map(c=>c.id),['state','secret']);assert.match(p.budget.format,/compact-hints|tight-hints/);assert.deepEqual(p.omitted,[]);
 assert.deepEqual(packet.records.map(r=>r.message),[3,4,5]);assert(packet.records.every(r=>!r.partial));
 assert.equal(packet.evidence.find(e=>e.message===1).original.complete,true);assert.equal(packet.evidence.find(e=>e.message===1).original.text,original1);
 assert.equal(packet.evidence.find(e=>e.message===2).original.complete,false);
 assert(packet.evidence.find(e=>e.message===2).original.excerpts.every(e=>original2.slice(e.from,e.to)===e.text));
 for(const [message,text] of [[3,primary],[4,secret],[5,response]]){const evidence=packet.evidence.find(e=>e.message===message)?.original,record=packet.records.find(r=>r.message===message);assert(evidence?.complete&&evidence.text===text||record?.sourceKind==='original'&&!record.partial&&record.text===text);assert.deepEqual(resolveAuditProof(p.proofPacket,{message,quote:text},p.proofOriginals),{message,quote:text});}
 assert.deepEqual(packet.candidates.map(c=>[c.id,c.hidden,c.knows]),[['state',true,['Ada']],['secret',true,['Ada','Bea']]]);assert.equal(packet.existing.find(c=>c.id==='earlier').quote,known);
 assert.deepEqual(resolveAuditProof(p.proofPacket,{message:5,quote:'Ada returned the silver parcel.'},p.proofOriginals),{message:5,quote:'Ada returned the silver parcel.'});assert.equal(resolveAuditProof(p.proofPacket,{message:5,quote:'Ada gave the parcel away.'},p.proofOriginals),null);
 // The chronology lane is never displaced or truncated just to fit the extra.
 refuseSupplement=true;const tight=await buildAuditInput(narrative,body,counter,record);assert.deepEqual(tight.candidates.map(c=>c.id),['state']);assert.deepEqual(tight.omitted,[]);assert.equal(tight.remaining,1);
});

 test('restricted approval accepts only redundant missing permission bookkeeping, never grants a holder without a proof',()=>{
 const base={id:'a',decision:'approve',reason:'Verified',privacy:'restricted'};
 const proof={name:'Ada',message:1,quote:'Ada privately disclosed the map.'};
 const parse=v=>parseAuditResponse(JSON.stringify({decisions:[{...base,...v}]}),['a'])[0];
 assert.deepEqual(parse({permissionProof:[proof]}).confirmedKnows,['Ada']);assert.deepEqual(parse({permissionProof:[proof]}).permissionProof,[proof]);
 assert.deepEqual(parse({confirmedKnows:[]}).permissionProof,[]);
 assert.throws(()=>parse({confirmedKnows:['Ada']}),e=>e.auditIssue?.field==='permissionProof');
 assert.throws(()=>parse({permissionProof:[{...proof,quote:''}]}),e=>e.auditIssue?.field==='permissionProof');
 assert.equal(parse({}).confirmedKnows,undefined);
 });

test('recovery corrects only a failed scheduled-obligation primary within the same branch and volume',async()=>{
 const {evidenceAction,primaryObligationRepairEligible}=await import('../lib/evidence-core.js');
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const refs=Array.from({length:5},(_,i)=>({id:'repair-'+i,hash:'hash-'+i}));
 const exact='Ада сказала Беа: "Я подам квитанцию в понедельник."';
 const rows=['Earlier unrelated scene.',exact,'Bea tucked the receipt into her bag.','Bea checked the receipt again.','The evening was quiet.'].map((mes,i)=>({mes,_memoryRef:refs[i]}));
 const c={...candidate(4,'Ada agreed to file the receipt Monday.','Ada will file the receipt Monday.',{kind:'anima',category:'obligation',due:'Monday',hidden:true,knows:['Ada','Bea']}),id:'relocation',origin:'model',volumeId:'v',source:refs[3],citationRepair:[refs[3].id],recoveryPending:true};
 assert(primaryObligationRepairEligible(c));
 for(const scenario of ['valid','different-volume','branch','too-far','nonexact','invalid-original','replacement']){
  const s={...emptyMemory(),mode:'chronicle',volumes:[{id:'v',source:scenario==='different-volume'?refs.slice(2):refs}],candidates:[structuredClone(c)]};
  const sourceRows=structuredClone(rows);if(scenario==='branch')sourceRows[2].mes+='\n<!--SC_WORLD_DELTA [{"op":"BRANCH"}]-->';if(scenario==='invalid-original')sourceRows[3].mes+=' '+c.quote;
  const read=async r=>sourceRows[refs.findIndex(x=>x.id===r.id)];
  const p={message:scenario==='too-far'?1:2,quote:scenario==='nonexact'?'not an exact quote':scenario==='too-far'?sourceRows[0].mes:exact};
  const verdict={id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Exact source for same scheduled obligation',privacy:'restricted',confirmedKnows:[],permissionProof:[],primaryRepairProof:p,...(scenario==='replacement'?{replacement:'Ada will file a different receipt Tuesday.'}:{})};
  if(scenario==='valid'){
   const packet=await buildAuditInput({async *contextRows(){yield*sourceRows}},{story:'s',context:100000,maxOutput:1000},{method:'fixture',measure:async m=>JSON.stringify(m).length},{revision:1,messages:5,memory:s});
   const data=JSON.parse(packet.messages[1].content);assert.deepEqual(data.candidates[0].primaryRepairSources,[2,3]);assert(data.evidence.some(e=>e.message===2&&e.original?.complete&&e.original.text.includes(exact)));
  }
  await evidenceAction(s,{type:'evidence-audit',items:[verdict]},refs,read);
  if(scenario==='valid'){assert.equal(s.facts.length,1,JSON.stringify(s.evidenceReport));assert.equal(s.facts[0].message,2);assert.equal(s.facts[0].quote,exact);assert.equal(s.facts[0].hidden,true);assert.deepEqual(s.facts[0].knows,[]);assert.equal(s.facts[0].auditRevision.previousMessage,4);}
  else {assert.equal(s.facts.length,0,scenario);assert.equal(s.candidates[0]?.source.id??s.evidenceQuarantine[0]?.source.id,refs[3].id,scenario);}
 }
});

test('offline review package checks the entire selected history and applies all proofs atomically, without touching saved facts',async()=>{
 const {createHash}=await import('node:crypto'),{evidenceAction}=await import('../lib/evidence-core.js');
 const refs=[{id:'offline1',hash:'h1'},{id:'offline2',hash:'h2'},{id:'offline3',hash:'h3'}];
 const rows=[{mes:'<ru>Ada privately told Bea: "The lantern is in the cupboard."</ru><en>Ada disclosed the lantern location.</en>'},{mes:'<ru>Ada and Bea checked the cupboard.</ru>'},{mes:'<ru>They went home.</ru>'}];
 const read=async r=>rows[refs.findIndex(x=>x.id===r.id)];
 let s={...emptyMemory(),mode:'chronicle'};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',bundled:true,from:1,to:2,items:[candidate(1,'Ada disclosed the lantern location.','Ada told Bea the lantern was in the cupboard.',{hidden:true,knows:['Ada','Bea']}),candidate(2,'Ada and Bea checked the cupboard.','Ada and Bea checked the cupboard.',{hidden:true,knows:['Ada','Bea']})]},refs,read);
 const cs=s.candidates;assert.equal(cs.length,2);
 s=await memoryAction(s,{type:'evidence-audit',items:cs.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Needs exact originals'}))},refs,read);
 const seen=JSON.stringify(s),quote='Ada privately told Bea: "The lantern is in the cupboard."';
 const items=cs.map((c,i)=>({id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Offline source review',privacy:'restricted',confirmedKnows:['Ada','Bea'],permissionProof:['Ada','Bea'].map(name=>({name,message:i+1,quote:i?c.quote:quote})),...(i?{}:{originalProof:{message:1,quote}})}));
 const pack={schema:'starlight-offline-evidence-review-v1',story:'fixture',sourceDigest:createHash('sha256').update(JSON.stringify(refs.map(r=>[r.id,r.hash]))).digest('hex'),items};
 for(const scenario of ['digest','fingerprint','proof','widen','replace','duplicate','privacy']){
  const p=structuredClone(pack);
  if(scenario==='digest')p.sourceDigest='bad';
  if(scenario==='fingerprint')p.items[1].fingerprint='bad';
  if(scenario==='proof')p.items[1].permissionProof[0].quote='invented';
  if(scenario==='widen'){p.items[1].confirmedKnows.push('Eve');p.items[1].permissionProof.push({name:'Eve',message:2,quote:cs[1].quote});}
  if(scenario==='replace')p.items[1].replacement='Changed claim';
  if(scenario==='duplicate')p.items.push(p.items[0]);
  if(scenario==='privacy')p.items[1].privacy='public';
  const working=structuredClone(s);await assert.rejects(evidenceAction(working,{type:'evidence-import-offline-review',package:p},refs,read),undefined,scenario);assert.equal(JSON.stringify(working),seen,scenario);
 }
 const edited=refs.map((r,i)=>i===2?{...r,hash:'changed later chronology'}:r);
 await assert.rejects(memoryAction(s,{type:'evidence-import-offline-review',package:pack},edited,read));
 const good=await memoryAction(s,{type:'evidence-import-offline-review',package:pack},refs,read);
 assert.equal(good.facts.length,2);assert.equal(good.evidenceQuarantine.length,0);assert.equal(good.candidates.length,0);assert(good.facts.every(f=>f.hidden&&f.knows.length===2));
 assert.equal(JSON.stringify(s),seen);
 await assert.rejects(memoryAction(good,{type:'evidence-import-offline-review',package:pack},refs,read));
});

test('compact verdict expands only candidate-bound exact proof references and explicit audiences',async()=>{
 const {expandCompactAuditReview}=await import('../lib/evidence-service.js');
 const c={...candidate(4,'English recap','Ada told Bea a secret',{hidden:true,knows:['Ada','Bea']}),id:'compact',origin:'model',recoveryPending:true};
 const claim={id:c.id,message:4,kind:'genesis',recapLocator:true,compactReview:true,support:[{message:2}],echoReplySources:[5]};
 const r={id:c.id,decision:'approve',reason:'Independently reviewed',review:{source:'4:1-2',support:['2:1'],audience:[['Ada','4:1'],['Bea','5:1']]}};
 const parse=v=>parseAuditResponse(JSON.stringify({decisions:[v]}),[c.id])[0],resolve=p=>p&&[2,4,5].includes(p.message)?p:null;
 const good=expandCompactAuditReview(parse(r),c,claim,resolve);
 assert.deepEqual(good.originalProof,{message:4,quote:'@proof:1-2'});assert.deepEqual(good.confirmedKnows,['Ada','Bea']);assert.deepEqual(good.permissionProof[1],{name:'Bea',message:5,quote:'@proof:1'});assert.equal(good.privacy,'restricted');assert.equal(good.review,undefined);const disclosed=expandCompactAuditReview(parse({...r,review:{source:'5:1',audience:[['Ada','4:1'],['Bea','5:1']]}}),c,{...claim,recapLocator:false,echoReplySources:[],dialogueSources:[5]},resolve);assert.deepEqual(disclosed.disclosureProof,{message:5,quote:'@proof:1'});
 assert.equal(expandCompactAuditReview(parse({...r,review:{...r.review,audience:[['Eve','5:1']]}}),c,claim,resolve),null);
 assert.equal(expandCompactAuditReview(parse({...r,review:{...r.review,source:'99:1'}}),c,claim,p=>p),null);
 assert.equal(expandCompactAuditReview(parse({...r,review:{...r.review,source:undefined}}),c,claim,resolve),null);
 assert.equal(expandCompactAuditReview(parse({...r,review:{...r.review,audience:'public'}}),c,claim,resolve),null);
 assert.equal(expandCompactAuditReview(parse(r),c,{...claim,compactReview:false},resolve),null);const ordinary=expandCompactAuditReview(parse(r),{...c,recoveryPending:false},claim,resolve);assert(ordinary);assert.equal(ordinary.supportProof,undefined);assert.equal(expandCompactAuditReview(parse(r),{...c,recoveryPending:false},{...claim,support:[],continuitySources:[2]},resolve),null);
 assert.deepEqual(parse({...r,privacy:'restricted',confirmedKnows:['Bea','Ada']}),parse(r));assert.throws(()=>parse({...r,privacy:'public'}));assert.throws(()=>parse({...r,confirmedKnows:['Ada','Eve']}));assert.throws(()=>parse({...r,review:{...r.review,audience:['Bea']}}));
 const {resolveAuditProof}=await import('../lib/audit-source-packet.js');
 const text='First sentence. Second sentence. Third sentence.',rows=new Map([[4,text]]);
 const packet={evidence:[{message:4,original:{text,complete:true},proofSpans:[{id:'@proof:1',from:0,to:18,preview:text.slice(0,6)},{id:'@proof:2',from:16,to:34,preview:text.slice(16,22)},{id:'@proof:3',from:34,to:text.length,preview:text.slice(34,40)}]}]};
 assert.equal(resolveAuditProof(packet,{message:4,quote:'@proof:1-3'},rows).quote,text);
 assert.equal(resolveAuditProof(packet,{message:4,quote:'@proof:1-4'},rows),null);
 const gap=structuredClone(packet);gap.evidence[0].proofSpans[1]={id:'@proof:2',from:20,to:34,preview:text.slice(20,25)};
 assert.equal(resolveAuditProof(gap,{message:4,quote:'@proof:1-3'},rows),null);
});

test('technical bundled current-Anima recovery includes later chronology before the next request',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const rows=[{mes:'<ru>Ada received the parcel.</ru><en>Ada received it.</en>',_memoryRef:refs[0]},{mes:'<ru>Ada returned the parcel.</ru><en>Ada returned it.</en>',_memoryRef:refs[1]}];
 const c={...candidate(1,'Ada received it.','Ada has the parcel.',{kind:'anima',category:'object',slot:'object:parcel:custody'}),id:'parcel',origin:'model',source:refs[0],knows:[],bundled:true,recoveryPending:true,recoveryReason:'Bundled recap locator requires original primary proof: prior verdict'};
 const p=await buildAuditInput({async *contextRows(){yield* rows}},{story:'s',context:100000,maxOutput:16000},{method:'fixture',measure:async m=>Math.ceil(JSON.stringify(m).length/3)},{revision:1,messages:2,memory:{candidates:[c],facts:[],entities:[]}});
 assert.equal(p.candidates.length,1);assert.deepEqual(p.omitted,[]);const data=JSON.parse(p.messages[1].content);assert(data.candidates[0].compactReview);assert.equal(data.records.find(r=>r.message===2).partial,undefined);assert.match(data.records.find(r=>r.message===2).text,/returned/);
});

test('compact recovery does not offer a generic proof hit across an explicit branch cut',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const rows=[
  {mes:'<ru>Ada stored the silver lantern in a cupboard.</ru><en>Ada stored the silver lantern in a cupboard.</en>'},
  {mes:'<ru>A new branch begins.</ru><!--SC_WORLD_DELTA [{"op":"BRANCH"}]-->'},
  {mes:'<ru>Ada received the silver lantern.</ru><en>Ada received the silver lantern.</en>'},
  {mes:'<ru>Ada placed the silver lantern on the table.</ru><en>Ada placed the silver lantern on the table.</en>'}
 ].map((r,i)=>({...r,_memoryRef:{id:'b'+i,hash:'h'+i}}));
 const c={...candidate(3,'Ada received the silver lantern.','Ada received the silver lantern.',{kind:'anima',category:'object',slot:'object:lantern',hidden:true,knows:['Ada']}),id:'lantern',origin:'model',source:rows[2]._memoryRef,bundled:true,recoveryPending:true,recoveryReason:'Incomplete later timeline; previous proof'};
 const p=await buildAuditInput({async *contextRows(){yield* rows}},{story:'s',context:100000,maxOutput:16000},{method:'fixture',measure:async m=>Math.ceil(JSON.stringify(m).length/3)},{revision:1,messages:rows.length,memory:{candidates:[c],facts:[],entities:[]}});
 const claim=JSON.parse(p.messages[1].content).candidates[0];assert(claim.compactReview);assert(!(claim.recoverySources??[]).includes(1));assert(!(claim.continuitySources??[]).includes(1));
});
