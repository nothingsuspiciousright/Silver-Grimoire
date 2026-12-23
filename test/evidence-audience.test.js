import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {emptyMemory} from '../lib/memory-core.js';
import {evidenceAction} from '../lib/evidence-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
const dialogue='Nolan told Rowan privately that the missing van was blue.';
const presence='Ivy entered the room.';
const original=dialogue+' '+presence;
function fixture(rowOverrides={}){
 const rows=[{mes:'<ru>'+original+'</ru><en>They met.</en>',...rowOverrides}];
 const refs=rows.map((r,i)=>({id:'r'+i,hash:createHash('sha256').update(r.mes).digest('hex')}));
 const s={...emptyMemory(),mode:'chronicle',evidenceConfig:{genesis:true,anima:true}};
 const act=a=>evidenceAction(s,a,refs,async ref=>rows[refs.findIndex(x=>x.id===ref?.id)]);
 const add=(text,quote=dialogue,extra={})=>act({type:'evidence-batch',origin:'model',kind:'both',from:1,to:1,items:[{kind:'genesis',message:1,text,quote,category:'event',scope:'current',hidden:false,knows:[],...extra}]});
 const audit=(extra={})=>{const c=s.candidates.at(-1);assert.ok(c);return act({type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Original shows this.',...extra}]})};
 return {s,act,add,audit};
}
const proof=names=>names.map(name=>({name,message:1,quote:dialogue}));
test('public extraction can be corrected to narrower proved private audience, even when knows was empty',async()=>{
 const {s,add,audit}=fixture();
 await add('Nolan informed Rowan privately about the blue van.');
 await audit({privacy:'restricted',confirmedKnows:['Nolan','Rowan'],permissionProof:proof(['Nolan','Rowan'])});
 assert.equal(s.facts.length,1);assert.equal(s.facts[0].hidden,true);assert.deepEqual(s.facts[0].knows,['Nolan','Rowan']);
 assert.equal(s.facts[0].permissionProof.length,2);
});
test('mere doorway presence is not proof of knowing a different private clause; narrowing remains possible',async()=>{
 const {s,add,audit}=fixture();
 await add('Nolan informed Rowan privately about the blue van.',dialogue,{hidden:true,knows:['Nolan','Rowan','Ivy']});
 await audit({privacy:'restricted',confirmedKnows:['Nolan','Rowan','Ivy'],permissionProof:[...proof(['Nolan','Rowan']),{name:'Ivy',message:1,quote:presence}]});
 assert.equal(s.facts.length,0);assert.equal(s.evidenceQuarantine.length,1);
 await add('Rowan learnt the van was blue.',dialogue,{hidden:true,knows:['Nolan','Rowan','Ivy']});
 await audit({privacy:'restricted',confirmedKnows:['Rowan'],permissionProof:proof(['Rowan'])});
 assert.deepEqual(s.facts[0].knows,['Rowan']);assert.deepEqual(s.facts[0].unconfirmedKnows,['Nolan','Ivy']);
});
test('verified private source protects paraphrase and cross-layer public extraction; independent same-message claim survives',async()=>{
 const {s,add,audit}=fixture();
 await add('Nolan informed Rowan privately about the blue van.',dialogue,{hidden:true,knows:['Nolan','Rowan']});
 await audit({privacy:'restricted',confirmedKnows:['Nolan','Rowan'],permissionProof:proof(['Nolan','Rowan'])});
 await add('Rowan has information about a blue missing van.',dialogue,{kind:'anima',category:'condition',slot:'condition:rowan:van'});
 await audit();
 assert.equal(s.facts.length,1);assert.match(s.evidenceQuarantine.at(-1).audit.reason,/narrower private audience/);
 await add('Ivy came into the room.',presence);
 await audit();
 assert.equal(s.facts.length,2);assert.equal(s.facts[1].hidden,false);
 await add('Rowan and Ivy know the van is blue.',dialogue,{hidden:true,knows:['Rowan','Ivy']});
 await audit({privacy:'restricted',confirmedKnows:['Rowan','Ivy'],permissionProof:proof(['Rowan','Ivy'])});
 assert.equal(s.facts.length,2);assert.match(s.evidenceQuarantine.at(-1).audit.reason,/narrower private audience/);
});
test('opaque or inactive rows cannot certify audience',async()=>{
 for(const flags of [{is_hidden:true},{extra:{type:'narrator'}},{worldPulseSwipeMismatch:true}]){
  const {s,add,audit}=fixture(flags);
  await add('Nolan informed Rowan privately about the blue van.');
  if(s.candidates.length)await audit({privacy:'restricted',confirmedKnows:['Nolan'],permissionProof:proof(['Nolan'])});
  assert.equal(s.facts.length,0);
 }
});
test('same-batch public first cannot bypass subsequently verified restricted source',async()=>{
 const {s,add,act}=fixture();
 await add('Rowan has information about a blue missing van.');
 await add('Nolan informed Rowan privately about the blue van.',dialogue,{hidden:true,knows:['Nolan','Rowan']});
 const [pub,priv]=s.candidates;
 await act({type:'evidence-audit',items:[
  {id:pub.id,fingerprint:auditFingerprint(pub),decision:'approve',privacy:'public',reason:'Public proposal.'},
  {id:priv.id,fingerprint:auditFingerprint(priv),decision:'approve',privacy:'restricted',confirmedKnows:['Nolan','Rowan'],permissionProof:proof(['Nolan','Rowan']),reason:'Private conversation.'}
 ]});
 assert.equal(s.facts.length,1);assert.equal(s.facts[0].hidden,true);assert.equal(s.evidenceQuarantine[0].id,pub.id);
});
