import test from 'node:test';
import assert from 'node:assert/strict';
import {automaticAuditOffer,readyCheckpointRecovery} from '../public/memory-live.js';
const candidate=(id,overrides={})=>({id,origin:'model',volumeId:'v',...overrides});
test('automatic audits are volume-owned and exclude restored/manual/orphan records',()=>{
 const memory={volumes:[{id:'v'}],candidates:[candidate('a',{bundled:true}),candidate('b'),candidate('c',{origin:'manual'}),candidate('d',{auditRestored:true}),candidate('e',{volumeId:'deleted'})]};
 assert.deepEqual(automaticAuditOffer(memory).ids,['a','b']);
 const remaining={...memory,candidates:memory.candidates.slice(1)};
 assert.equal(automaticAuditOffer(remaining),null);
 assert.deepEqual(automaticAuditOffer(remaining,{continuation:true}).ids,['b']);
 assert.notEqual(automaticAuditOffer(memory).key,automaticAuditOffer(remaining,{continuation:true}).key);
 assert.equal(automaticAuditOffer(memory,{attempts:4}),null);
});
test('unchanged pending set has stable key regardless of order',()=>{
 const a={volumes:[{id:'v'}],candidates:[candidate('b',{bundled:true}),candidate('a')]};
 assert.equal(automaticAuditOffer(a).key,automaticAuditOffer({...a,candidates:[...a.candidates].reverse()}).key);
});

test('automatic recovery never applies stale, edited, interrupted or protected results',()=>{
 const job={status:'ready',finish:'stop',text:'Volume [m1]',orphan:false};
 assert(readyCheckpointRecovery(job,{enabled:true}));
 for(const opts of [{enabled:false},{enabled:true,busy:true},{enabled:true,protectedEpoch:true},{enabled:true,stale:true}])assert.equal(readyCheckpointRecovery(job,opts),false);
 for(const patch of [{edited:true},{orphan:true},{status:'interrupted'},{finish:'length'},{text:' '}])assert.equal(readyCheckpointRecovery({...job,...patch},{enabled:true}),false);
});

test('explicit audit continues only while saved pending count strictly decreases',async()=>{
 const {continueAuditBatch}=await import('../public/memory-live.js');
 assert.equal(continueAuditBatch(14,{auditStatus:'partial',auditProgress:true,auditPending:3}),true);
 for(const v of [{auditStatus:'partial',auditProgress:true,auditPending:14},{auditStatus:'partial',auditProgress:false,auditPending:3},{auditStatus:'partial',auditProgress:true,auditPending:0},{auditStatus:'completed',auditProgress:true,auditPending:0},{auditStatus:'deferred',auditProgress:true,auditPending:3}])assert.equal(continueAuditBatch(14,v),false);
});

test('automatic audit resumes ordinary extraction checkpoints after panel reload',()=>{
 const memory={volumes:[{id:'v'}],candidates:[candidate('b'),candidate('c',{origin:'manual'}),candidate('d',{auditRestored:true})],evidenceChecks:[{origin:'model',kind:'both',volumeId:'v',candidateIds:['a','b']}]};
 assert.deepEqual(automaticAuditOffer(memory).ids,['b']);
 assert.equal(automaticAuditOffer({...memory,evidenceChecks:[{...memory.evidenceChecks[0],kind:'nomina'}]}),null);
 assert.equal(automaticAuditOffer({...memory,evidenceChecks:[{...memory.evidenceChecks[0],volumeId:'deleted'}]}),null);
});
test('automatic paid work is claimed before request and not retried on reload without durable progress',async()=>{
 const {automaticAttemptSeen,claimAutomaticAttempt}=await import('../public/memory-live.js');
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const memory={volumes:[{id:'v'}],candidates:[candidate('a',{bundled:true}),candidate('b')],evidenceChecks:[{origin:'model',kind:'both',volumeId:'v',candidateIds:['a','b']}]};
 const first=automaticAuditOffer(memory).key;
 assert(claimAutomaticAttempt(storage,'story',first));
 assert(automaticAttemptSeen(storage,'story',first));
 assert(!claimAutomaticAttempt(storage,'story',first));
 assert(claimAutomaticAttempt(storage,'other',first));
 const next=automaticAuditOffer({...memory,candidates:[candidate('b')]}).key;
 assert.notEqual(next,first);assert(claimAutomaticAttempt(storage,'story',next));
 assert(!claimAutomaticAttempt(storage,'story',next));
 const broken={getItem:()=>null,setItem:()=>{throw Error('quota')}};
 assert(!claimAutomaticAttempt(broken,'story',first));
});

test('blocked audit and failed extraction do not starve independent automatic offers',async()=>{
 const {nextAutomaticEvidence,claimAutomaticAttempt}=await import('../public/memory-live.js');
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const offers=[{id:'audit',attemptKey:'audit'},{id:'old',attemptKey:'extract:old'},{id:'new',attemptKey:'extract:new'}],seen=new Set();
 assert.equal(nextAutomaticEvidence(offers,storage,'s',seen).id,'audit');
 claimAutomaticAttempt(storage,'s','audit');claimAutomaticAttempt(storage,'s','extract:old');
 assert.equal(nextAutomaticEvidence(offers,storage,'s',seen).id,'new');
 seen.add('s:new');assert.equal(nextAutomaticEvidence(offers,storage,'s',seen),null);
 assert.equal(nextAutomaticEvidence(offers,storage,'other',seen).id,'audit');
});

test('a partial audit requires fresh explicit consent even after reload or new candidates',async()=>{
 const {auditAwaitingConsent,holdAuditConsent,releaseAuditConsent,auditShortcutState}=await import('../public/memory-live.js');
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const memory={volumes:[{id:'v'}],candidates:[candidate('a',{bundled:true}),candidate('b',{bundled:true})]};
 assert(automaticAuditOffer(memory));assert(holdAuditConsent(storage,'s'));
 const remaining={...memory,candidates:[candidate('b',{bundled:true}),candidate('c',{bundled:true})]};
 assert.equal(automaticAuditOffer(remaining,{awaitingConsent:auditAwaitingConsent(storage,'s')}),null);
 assert.match(auditShortcutState(2,{awaitingConsent:true}).label,/Продолжить аудит/);
 assert(!auditAwaitingConsent(storage,'other'));assert(releaseAuditConsent(storage,'s'));assert(automaticAuditOffer(remaining,{awaitingConsent:auditAwaitingConsent(storage,'s')}));
 assert(!holdAuditConsent({getItem:()=>null,setItem:()=>{throw Error('quota')}},'s'));
});

test('server-blocked extraction is skipped after browser storage reset; independent range remains eligible',async()=>{
 const {nextAutomaticEvidence}=await import('../public/memory-live.js');
 const storage={getItem:()=>null},offers=[{id:'old',attemptKey:'extract:both:old'},{id:'new',attemptKey:'extract:both:new'}];
 assert.equal(nextAutomaticEvidence(offers,storage,'s',new Set(),{blockedKeys:['extract:both:old']}).id,'new');
 assert.equal(nextAutomaticEvidence(offers,storage,'s',new Set(),{blockedKeys:offers.map(o=>o.attemptKey)}),null);
});
