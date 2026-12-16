import test from 'node:test';
import assert from 'node:assert/strict';
import {psycheHistory,selectPsyche} from '../lib/psyche-history.js';
import {groupRepeatedRecall,recallSignature,repeatedObservationIndex} from '../lib/psyche-homeostasis.js';
const measure=s=>Math.ceil(s.length/3);
const episode=(id,message,extra={})=>({id,message,line:1,kind:'private',owner:'Ada',hidden:true,readerVisibility:'revealed',visibilityBasis:'declared',declaredAudience:['Ada'],confirmedKnows:[],scope:'unknown',status:'attributed',text:'The letter brought back winter.',quote:'source '+id,...extra});
test('Homeostasis keeps one exact repeated observation in recall without changing archive or asserting duration',()=>{
 const h=psycheHistory([episode('a',1),episode('b',40),episode('c',90)]);
 const before=JSON.stringify(h);
 const r=selectPsyche(h,'Ada letter winter',{measure,budget:2000});
 assert.deepEqual(r.selected,['c']);assert.equal(r.resonance.repeatedObservations,2);
 assert.equal(r.eligible,3);assert.equal(r.deferred,2);assert.equal(JSON.stringify(h),before);
 assert.equal(r.content.split('The letter brought back winter.').length,2);
 assert.match(r.content,/not established current states/);
});
test('Same text with different owner, audience, scope, disclosure, or item key is not equivalent',()=>{
 const base=episode('a',1),variants=[episode('b',2,{owner:'Bea'}),episode('c',3,{declaredAudience:['Ada','Bea']}),episode('d',4,{scope:'flashback'}),episode('e',5,{readerVisibility:'withheld'}),episode('f',6,{itemKey:'another-letter'}),episode('g',7,{kind:'belief'}),episode('h',8,{visibilityBasis:'literal-match'})];
 for(const v of variants)assert.notEqual(recallSignature(base),recallSignature(v));
 assert.equal(groupRepeatedRecall([base,...variants].map(e=>({e}))).repeated,0);
 assert.equal(recallSignature(episode('i',9,{arcKey:'line'})),null);
 assert.equal(recallSignature(episode('j',10,{threadKey:'question'})),null);
});
test('Compact conditional guidance preserves safeguards and leaves room for distinct observations',()=>{
 const h=psycheHistory([episode('a',1),episode('b',2,{kind:'belief',text:'The letter may be counterfeit.'})]);
 const r=selectPsyche(h,'Ada letter winter counterfeit',{measure,budget:768});
 assert.equal(r.selected.length,2);assert.ok(r.tokens<=768);
 assert.doesNotMatch(r.content,/Lacuna:|Evolution:|Associations are personal/);
 assert.match(r.content,/Do not infer current state/);
 const p=selectPsyche(psycheHistory([episode('c',3,{kind:'residue',itemKey:'letter'})]),'Ada letter winter',{measure,budget:768});
 assert.match(p.content,/Associations are personal/);
});

test('Psyche recurrence counts distinct source messages, not identical annotations or events',()=>{
 const a=episode('a',1),b=episode('b',40),c=episode('c',90),duplicate=episode('d',90);
 const variants=[episode('private-audience',120,{declaredAudience:['Ada','Bea']}),episode('dream',130,{scope:'dream'}),episode('other',140,{owner:'Bea'}),episode('arc',150,{arcKey:'other'})];
 const h=psycheHistory([a,b,c,duplicate,...variants]);
 const before=JSON.stringify(h),index=repeatedObservationIndex(h.episodes);
 const count=index.get(recallSignature(a));assert.deepEqual(count,{distinctMessages:3,firstMessage:1,lastMessage:90,status:'repeated attributed observation, not event count or continuous state'});
 assert.equal(index.size,1);
 const selected=selectPsyche(psycheHistory([a,b,c,duplicate]),'Ada letter winter',{measure,budget:2000});
 assert.equal(selected.selected.length,1);assert.equal(selected.resonance.recurrenceDelivered,1);
 assert.match(selected.content,/"distinctMessages":3/);assert.match(selected.content,/"firstMessage":1,"lastMessage":90/);
 assert.match(selected.content,/not event count or continuous state/);
 const one=selectPsyche(psycheHistory([c]),'Ada letter winter',{measure,budget:2000});
 const tight=selectPsyche(psycheHistory([a,b,c]),'Ada letter winter',{measure,budget:one.tokens});
 assert.deepEqual(tight.selected,['c']);assert.equal(tight.resonance.recurrenceDelivered,0);
 assert.equal(tight.content,one.content);assert.equal(JSON.stringify(h),before);
 const rolledBack=repeatedObservationIndex([a,b]);assert.equal(rolledBack.get(recallSignature(a)).distinctMessages,2);
 assert.equal(rolledBack.get(recallSignature(a)).lastMessage,40);
});
