import test from 'node:test';
import assert from 'node:assert/strict';
import {knowledgeEvidence,epochKnowledgeReview,CHRONOS_RULES,awarenessVersion,replayIndividualAwareness,prepareAwarenessProjection,renderAwarenessProjection,awarenessDelivery} from '../lib/chronos.js';
const ref=(id,hash='hash-'+id)=>({id,hash});
test('Chronos uses active source positions, not claimed proof numbers or inferred acquisition',()=>{
 const qa='Ada read the original sealed letter.',qb='Bea learned its contents from Ada.';
 const map=new Map([['a',{hash:'hash-a',index:3,row:{mes:'<ru>'+qa+'</ru><en>Recap.</en>'}}],['b',{hash:'hash-b',index:145,row:{mes:'<ru>'+qb+'</ru><en>Recap.</en>'}}]]);
 const f={hidden:true,knows:['Ada','Bea','Cara'],unconfirmedKnows:['Dora'],permissionProof:[{name:'Ada',message:999,source:ref('a'),quote:qa},{name:'Bea',message:1,source:ref('b'),quote:qb}]};
 assert.match(knowledgeEvidence(f,map),/Ada by m4; Bea by m146$/);
 assert.doesNotMatch(knowledgeEvidence(f,map),/Cara|Dora|999/);
 assert.equal(knowledgeEvidence(f,new Map()),'');assert.equal(knowledgeEvidence({...f,permissionProof:undefined},map),'');
 assert.equal(knowledgeEvidence({...f,hidden:false},map),'');
 const altered=new Map(map);altered.set('a',{...map.get('a'),row:{mes:'<ru>Unrelated original.</ru><en>'+qa+'</en>'}});
 assert.equal(knowledgeEvidence(f,altered),' · AWARENESS EVIDENCE: Bea by m146','recap-only locator cannot certify an awareness date');
 altered.set('b',{...map.get('b'),row:{...map.get('b').row,worldPulseSwipeMismatch:true}});
 assert.equal(knowledgeEvidence(f,altered),'','wrong selected swipe cannot certify awareness');
 const missingOriginal=new Map([['a',{hash:'hash-a',index:3}],['b',{hash:'hash-b',index:145}]]);
 assert.equal(knowledgeEvidence(f,missingOriginal),'','legacy position metadata alone is not a confirmed awareness date');
 assert.match(CHRONOS_RULES,/do not backdate later disclosures/);
});
test('Chronos flags literal restricted material in ordinary synthesis without granting permissions',()=>{
 const text='The silver seal concealed a private letter from the physician.';
 const s={source:[ref('a')],partitions:[{pins:[{text:'## Hidden Knowledge\n'+text+'\nOnly A knows.'}]}]};
 const before=JSON.stringify(s);
 const r=epochKnowledgeReview(s,'# Entities\n'+text+'\n# Narrative Chronicle\nA letter was received.');
 assert.deepEqual(r.matchedLines,[2]);assert.equal(r.semanticReview,false);
 assert.equal(epochKnowledgeReview(s,'# Entities\nA private letter existed.').matches,0);
 assert.equal(JSON.stringify(s),before);
 const f={hidden:true,text,source:ref('a'),quote:'source evidence',knows:[]};
 const ordinary={source:[ref('a')],partitions:[]};
 assert.equal(epochKnowledgeReview(ordinary,text,[f],[ref('a')]).matches,1);
 assert.equal(epochKnowledgeReview(ordinary,text,[f],[ref('a','changed')]).matches,0);
 assert.equal(epochKnowledgeReview(ordinary,text,[{...f,hidden:false}],[ref('a')]).matches,0);
});

const awarenessFixture=()=>{
 const prose=[
  'Imelda recommended the ash broom to Anne.',
  'Anne told Sebastian that Imelda recommended the ash broom.',
  'Sebastian told Ominis that Imelda recommended the ash broom.',
  'Ominis explicitly forgot that conversation after the memory charm.',
  'Imelda now recommends the willow broom.',
  'Anne read Imelda’s new recommendation for willow.',
  'Sebastian suspected the recommendation had changed.',
  'Ominis learned the original recommendation again.'
 ];
 const map=new Map(prose.map((p,i)=>['a'+i,{index:i,hash:'hash-a'+i,row:{mes:'<ru>'+p+'</ru><en>Unverified recap</en>'}}]));
 const f={id:'broom',kind:'genesis',category:'event',scope:'current',text:'Imelda recommended ash.',hidden:false,knows:[],source:ref('a0'),quote:prose[0]};
 const next={...f,text:'Imelda recommends willow.',source:ref('a4'),quote:prose[4]};
 const event=(subject,i,state='known',basis='told',record=f)=>({version:awarenessVersion(record),subject,state,basis,source:ref('a'+i),quote:prose[i]});
 const events=[event('Anne',0,'known','experienced'),event('Imelda',0,'known','experienced'),event('Sebastian',1),event('Ominis',2),event('Ominis',3,'unavailable','explicit-memory-loss'),event('Anne',5,'known','read',next),event('Sebastian',6,'suspicion','inferred',next),event('Ominis',7)];
 return {f,next,events,map,event};
};
test('Individual Awareness separates secrecy, fact versions, personal experience and later acquisition',()=>{
 const {f,next,events,map}=awarenessFixture();
 const before=JSON.stringify({f,next,events});
 const get=(out,subject,record=f)=>out.histories.find(h=>h.subject===subject&&h.version===awarenessVersion(record));
 const replay=through=>replayIndividualAwareness([f,next],events,map,{through});
 assert.notEqual(awarenessVersion(f),awarenessVersion(next));
 assert.equal(awarenessVersion(f),awarenessVersion({...f,hidden:true}));
 assert.equal(get(replay(0),'Sebastian'),undefined);
 assert.equal(get(replay(0),'Anne').current.state,'known');
 assert.equal(get(replay(1),'Sebastian').current.message,2);
 assert.equal(get(replay(1),'Ominis'),undefined);
 assert.equal(get(replay(2),'Ominis').current.state,'known');
 assert.equal(get(replay(3),'Ominis').current.state,'unavailable');
 assert.equal(get(replay(6),'Sebastian').current.state,'known');
 assert.equal(get(replay(6),'Sebastian',next).current.state,'suspicion');
 assert.equal(get(replay(6),'Anne',next).current.state,'known');
 assert.equal(get(replay(Infinity),'Ominis').current.state,'known');
 assert.deepEqual(get(replay(Infinity),'Ominis').observations.map(o=>o.message),[3,4,8]);
 assert.equal(get(replay(Infinity),'Ominis',next),undefined);
 assert.equal(JSON.stringify({f,next,events}),before);
});
test('Individual Awareness rejects stale, recap-only, premature and unverified observation sources',()=>{
 const {f,next,events,map,event}=awarenessFixture();
 const bad=[{...events[2],source:ref('a1','stale')},{...events[2],quote:'Unverified recap'},event('Anne',0,'known','read',next),{...events[2],version:'unknown'},{...events[2],state:'known',basis:'inferred'},{...events[2],subject:' Sebastian '}];
 const out=replayIndividualAwareness([f,next],bad,map);
 assert.equal(out.histories.length,0);
 assert.deepEqual(out.rejected.map(e=>e.reason),['invalid-original-source','invalid-original-source','before-claim-source','unverified-or-ambiguous-record-version','invalid-observation','invalid-observation']);
 assert.equal(replayIndividualAwareness([f,f],[events[0]],map).histories.length,0);
 assert.equal(replayIndividualAwareness([{...f,quote:'not in original'}],[events[0]],map).histories.length,0);
 const branch=new Map(map);branch.delete('a2');
 assert.equal(replayIndividualAwareness([f,next],[events[3]],branch).histories.length,0);
 assert.equal(awarenessVersion({...f,scope:'alternate'}),null);
 assert.equal(awarenessVersion({...f,sourceBasis:'recap'}),null);
});
test('Individual Awareness preserves simultaneous conflicts and never merges subjects or duplicate sources',()=>{
 const {f,events,map}=awarenessFixture();
 const one=events[2],two={...one,state:'belief',basis:'told'},other={...one,subject:'S. Sallow'};
 const a=replayIndividualAwareness([f],[one,two,one,other],map);
 const b=replayIndividualAwareness([f],[other,two,one],map);
 assert.deepEqual(a,b);
 assert.equal(a.histories.length,2);
 assert.equal(a.histories.find(h=>h.subject==='Sebastian').observations.length,2);
 assert.equal(a.histories.find(h=>h.subject==='Sebastian').current.state,'uncertain');
 assert.equal(a.histories.find(h=>h.subject==='S. Sallow').current.state,'known');
});

test('Chronos projection binds reviewed and later provisional observations to the exact delivered version',()=>{
 const {f,next,events,map}=awarenessFixture(),version=awarenessVersion(f),nextVersion=awarenessVersion(next);
 const reviewed=replayIndividualAwareness([f,next],events.slice(0,4),map);
 const pending=replayIndividualAwareness([f,next],events.slice(4,7),map);
 const a={id:f.id,line:'GENESIS · event · '+f.text,f},b={id:'next',line:'GENESIS · event · '+next.text,f:next};
 const candidates=prepareAwarenessProjection([a,b],{versions:[version,nextVersion],reviewedHistories:reviewed.histories,histories:pending.histories},{scores:new Map([['next',8]])});
 const measure=s=>Math.ceil(s.length/4),plain=[a.line,'[/VERIFIED MEMORY]'].join('\n');
 const result=renderAwarenessProjection(plain,candidates,{measure,budget:24000});
 assert.deepEqual(result.ids,[f.id]);
 assert(result.content.includes('"reviewed":[['));
 assert(result.content.includes('"provisional":[["Ominis","unavailable","m4"'));
 assert(!result.content.includes(nextVersion));
 assert(result.content.includes('"Sebastian","known","m2"'));
 assert(result.content.includes('Missing names mean unknown'));
 assert(result.tokens<=800);
 assert.deepEqual(awarenessDelivery(result.content,candidates,measure).ids,[f.id]);
 assert.equal(renderAwarenessProjection(plain,candidates,{measure,budget:24000,maxExtra:20}).content,plain);
 assert.equal(renderAwarenessProjection(plain,candidates,{measure,budget:100}).content,plain);
 const other=[b.line,'[/VERIFIED MEMORY]'].join('\n'),projected=renderAwarenessProjection(other,candidates,{measure,budget:24000});
 assert(!projected.content.includes(version));
 assert(projected.content.includes(nextVersion));
 assert(projected.content.includes('"Sebastian","suspicion","m7"'));
 assert(!projected.content.includes('"Sebastian","known"'));
 assert.equal(prepareAwarenessProjection([a,{...a,id:'ambiguous'}],{versions:[version],reviewedHistories:reviewed.histories}).length,0);
 assert.equal(prepareAwarenessProjection([{...a,f:{...f,hidden:true}}],{versions:[version],reviewedHistories:reviewed.histories}).length,0);
 assert.equal(renderAwarenessProjection('Unrelated\n[/VERIFIED MEMORY]',candidates,{measure,budget:24000}).ids.length,0);
});

test('Chronos Infinity: 30000 source messages, 1000 independent fact versions and later observations',t=>{
 const count=30000,records=[],events=[],map=new Map();
 for(let i=0;i<count;i++)map.set('inf'+i,{index:i,hash:'h'+i,row:{mes:'<ru>Original observation '+i+'.</ru><en>Recap only.</en>'}});
 for(let i=0;i<1000;i++){
  const source={id:'inf'+i,hash:'h'+i},f={id:'inf-fact-'+i,kind:'genesis',category:'event',scope:'current',hidden:false,knows:[],source,quote:'Original observation '+i+'.',text:'Distinct historical assertion '+i+'.'};
  records.push(f);
  const later=20000+i,last=29000+i,version=awarenessVersion(f);
  events.push({version,subject:'Witness '+i,state:'known',basis:'observed',source:{id:'inf'+later,hash:'h'+later},quote:'Original observation '+later+'.'});
  events.push({version,subject:'Witness '+i,state:'unavailable',basis:'explicit-memory-loss',source:{id:'inf'+last,hash:'h'+last},quote:'Original observation '+last+'.'});
 }
 const before=JSON.stringify({records,events}),started=performance.now();
 const full=replayIndividualAwareness(records,events,map),elapsed=performance.now()-started;
 assert.equal(full.histories.length,1000);assert.equal(full.rejected.length,0);
 assert(full.histories.every(h=>h.current.state==='unavailable'&&h.observations.length===2));
 const prefix=replayIndividualAwareness(records,events,map,{through:28999});
 assert.equal(prefix.histories.length,1000);assert.equal(prefix.deferred.length,1000);
 assert(prefix.histories.every(h=>h.current.state==='known'&&h.observations.length===1));
 const last=map.get('inf29999');map.set('inf29999',{...last,hash:'changed'});
 const changed=replayIndividualAwareness(records,events,map);
 assert.equal(changed.rejected.length,1);assert.equal(changed.histories.filter(h=>h.current.state==='known').length,1);
 assert.equal(JSON.stringify({records,events}),before);
 t.diagnostic('30000 source rows / 1000 facts / 2000 observations: replay '+elapsed.toFixed(1)+' ms (synthetic CPU-only; no provider)');
});

test('Chronos Continuity delivers a superseded state as historical only for a named character and with the current state',async()=>{
 const {awarenessSceneScores,historicalAwarenessRecords,prepareAwarenessProjection,renderAwarenessProjection,awarenessDelivery}=await import('../lib/chronos.js');
 const {f,next,map,event}=awarenessFixture();
 const old={...f,id:'old-job',kind:'anima',category:'condition',slot:'condition:nero_job',text:'Nero works as a teacher.'};
 const current={...next,id:'new-job',kind:'anima',category:'condition',slot:old.slot,text:'Nero works as an Auror.'};
 const records=[{id:current.id,f:current,index:4,line:'ANIMA · condition · STATE KEY: '+current.slot+' · '+current.text}];
 const reviewed=replayIndividualAwareness([old,current],[event('Sebastian',1,'known','told',old)],map);
 const awareness={versions:[awarenessVersion(old),awarenessVersion(current)],reviewedHistories:reviewed.histories,histories:[]};
 const historical=historicalAwarenessRecords([old],records,awareness,'Sebastian walks into the room.',{rowMap:map});
 assert.equal(historical.length,1);
 assert(historical[0].line.includes('HISTORICAL ANIMA'));
 assert.equal(historical[0].requiresLine,records[0].line);
 assert.equal(historicalAwarenessRecords([old],records,awareness,'Ominis walks into the room.',{rowMap:map}).length,0);
 assert.equal(historicalAwarenessRecords([old],records,awareness,'Sebastian walks into the room.',{rowMap:map,blockedSlots:[old.slot]}).length,0);
 assert.equal(historicalAwarenessRecords([old],[{...records[0],index:0}],awareness,'Sebastian',{rowMap:map}).length,0);
 assert.equal(awarenessSceneScores(historical,awareness,'Sebastian').get(old.id).score,1.25);
 assert.equal(awarenessSceneScores(historical,awareness,'Sebastians').size,0);
 const candidates=prepareAwarenessProjection([...records,...historical],awareness);
 const measure=s=>Math.ceil(s.length/4),plain=records[0].line+'\n[/VERIFIED MEMORY]';
 const delivered=renderAwarenessProjection(plain,candidates,{measure,budget:24000});
 assert(delivered.content.includes(current.text));
 assert(delivered.content.includes('superseded states, not current truth'));
 assert(delivered.content.includes(old.text));
 assert(delivered.content.includes('"Sebastian","known","m2"'));
 assert.equal(awarenessDelivery(delivered.content,candidates,measure).tokens,delivered.tokens);
 assert.equal(renderAwarenessProjection('[/VERIFIED MEMORY]',candidates,{measure,budget:24000}).ids.length,0);
 assert.equal(renderAwarenessProjection(plain,candidates,{measure,budget:100}).content,plain);
 const updated={...awareness,reviewedHistories:replayIndividualAwareness([old,current],[event('Sebastian',1,'known','told',old),event('Sebastian',5,'known','told',current)],map).histories};
 assert.equal(historicalAwarenessRecords([old],records,updated,'Sebastian',{rowMap:map}).length,0);
});
