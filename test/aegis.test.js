import test from 'node:test';
import assert from 'node:assert/strict';
import {epochProtection,epochProtectionFor,epochProtectionVersion} from '../public/epoch-protection.js';
import {epochSnapshot,stableAction,activeEpochs} from '../lib/stable-memory.js';
import {emptyMemory} from '../lib/memory-core.js';
const ordinary='- **E1 (Morning)** [m1]: The train arrived at the station.';
const secret='- **E2 (Noon)** [m2]: A hidden letter was passed to Ada.';
const later='- **E3 (Evening)** [m3]: The baker closed the shop.';
const hidden='## Hidden Knowledge\n\n- The letter bears a private seal. Knows: Ada only.\n\n';
const raw='## Narrative Chronicle\n\n'+[ordinary,secret,later].join('\n')+'\n\n'+hidden+'## Unresolved Threads\n\nThe delivery is pending.';
test('Aegis partitions independent source-numbered events without altering any protected bytes',()=>{
 const v1=epochProtection(raw),v2=epochProtectionFor(raw,2);
 assert.equal(v1.pins.length,2);assert(v1.pins[0].text.includes(ordinary));
 assert(v2.pins.some(p=>p.text===secret));assert(v2.pins.some(p=>p.text===hidden));
 assert(v2.compressible.includes(ordinary));assert(v2.compressible.includes(later));
 assert(!v2.compressible.includes(secret));assert(!v2.compressible.includes('private seal'));
 for(const p of v2.pins)assert.equal(raw.slice(p.start,p.end),p.text);
 assert(v2.pins.reduce((n,p)=>n+p.text.length,0)<v1.pins.reduce((n,p)=>n+p.text.length,0));
});
test('Aegis retains unstructured, nested, uncited and uncertain paragraphs conservatively',()=>{
 for(const change of [raw.replace(later,'  '+later),raw.replace('[m1]',''),raw.replace(ordinary,ordinary+'\nContinued explanation.')]){
  assert.deepEqual(epochProtectionFor(change,2),epochProtection(change));
 }
 const uncertain=raw.replace(ordinary,'- **E1 (Morning)** [m1]: Ada privately wondered about the station.');
 assert(epochProtectionFor(uncertain,2).pins.some(p=>p.text.includes('privately wondered')));
 assert.equal(epochProtectionFor('HIDDEN: only Ada knows',2),null);
});
test('Aegis versions bind new signatures and retain previously approved v1 partitions',async()=>{
 const refs=[{id:'a',hash:'ha'},{id:'b',hash:'hb'},{id:'c',hash:'hc'}];
 const s={...emptyMemory(),mode:'chronicle',recent:1,epochConfig:{enabled:true,target:40},volumes:[{id:'a',title:'A',from:1,to:1,source:[refs[0]],text:raw+'\n\n'+('Ordinary description. '.repeat(100))},{id:'b',title:'B',from:2,to:2,source:[refs[1]],text:'Ordinary history. '.repeat(200)}],epochs:[{id:'e',title:'E',volumes:['a','b']}]};
 const first=epochSnapshot(s,'e');assert.equal(first.partitionVersion,1);
 const apply=async()=>{const p=epochSnapshot(s,'e'),a={epoch:'e',signature:p.signature,text:'The train arrived and the bakery closed.'};await stableAction(s,{...a,type:'stable-epoch-draft'},refs,async()=>null);await stableAction(s,{...a,type:'stable-epoch-approve',reviewed:true},refs,async()=>null)};
 await apply();assert.equal(s.epochs[0].distillation.protectionVersion,1);
 const accepted=s.volumes.map((v,i)=>({v,start:i,end:i+1}));
 assert(activeEpochs(s,accepted).get('a').content.includes(first.partitions[0].pins[0].text));
 const old=structuredClone(s);s.epochs[0].partitionVersion=2;
 assert.notEqual(epochSnapshot(s,'e').signature,first.signature);assert.equal(activeEpochs(s,accepted).size,0);
 await apply();assert.equal(s.epochs[0].distillation.protectionVersion,2);
 assert.equal(epochProtectionVersion(old.epochs[0]),1);assert(activeEpochs(old,accepted).size>0);
});
