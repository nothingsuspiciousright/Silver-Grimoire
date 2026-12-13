import test from 'node:test';
import assert from 'node:assert/strict';
import {knowledgeEvidence,epochKnowledgeReview,CHRONOS_RULES} from '../lib/chronos.js';
const ref=(id,hash='hash-'+id)=>({id,hash});
test('Chronos uses active source positions, not claimed proof numbers or inferred acquisition',()=>{
 const map=new Map([['a',{hash:'hash-a',index:3}],['b',{hash:'hash-b',index:145}]]);
 const f={hidden:true,knows:['A','B','C'],unconfirmedKnows:['D'],permissionProof:[{name:'A',message:999,source:ref('a')},{name:'B',message:1,source:ref('b')}]};
 assert.match(knowledgeEvidence(f,map),/A by m4; B by m146$/);
 assert.doesNotMatch(knowledgeEvidence(f,map),/\bD\b|999/);
 assert.equal(knowledgeEvidence(f,new Map()),'');assert.equal(knowledgeEvidence({...f,permissionProof:undefined},map),'');
 assert.equal(knowledgeEvidence({...f,hidden:false},map),'');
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
