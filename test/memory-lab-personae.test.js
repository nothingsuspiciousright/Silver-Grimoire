// Synthetic multi-chapter stories; no provider calls. Keep the oracle independent
// of the annotation/auditor fixtures and examine actual compiler system messages.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {emptyMemory,projectMemory} from '../lib/memory-core.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {profileSlot,profileMarkers,inspectNpcProfiles,provisionalProfileRecall,profileSceneMatches} from '../lib/npc-profiles.js';
import {evidenceAction} from '../lib/evidence-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';

const row=(i,mes,player='Iris',extra={})=>({mes,_memoryRef:{id:'r'+i,hash:createHash('sha256').update(mes).digest('hex')},extra:{generation_identity:{user:player}},...extra});
const mark=(owner,observer,facet,aspect,text,quote,extra={})=>({source:'self',owner,observer,basis:'observed',facet,aspect,text,quote,scope:'current',hidden:false,knows:[],...extra});
const story=(prose,markers=[],ops=[])=>'<ru>'+prose+'</ru>\n'+(markers.length?'<!--SC_MEMORY\n'+markers.map(m=>'PROFILE '+JSON.stringify(m)).join('\n')+'\n-->\n':'')+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>A scene occurred.</details></en>';
const state=()=>({...emptyMemory(),mode:'chronicle',budget:24000,recent:3,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},evidenceConfig:{genesis:true,anima:true},worldPulseEnabled:true,psycheEnabled:true,psycheResonanceEnabled:true});
const act=(s,rs,a)=>evidenceAction(s,a,rs.map(r=>r._memoryRef),async ref=>rs.find(r=>r._memoryRef.id===ref.id));
async function audit(s,rs,i){
 await act(s,rs,{type:'evidence-batch',origin:'model',kind:'both',from:i+1,to:i+1,items:[]});
 for(const c of s.candidates.filter(c=>c.message===i+1)){
  await act(s,rs,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Synthetic oracle: exact original behavior supports this facet.',replacement:c.text,stateProof:{message:i+1,quote:c.quote}}]});
 }
}
const wire=(s,rs,player,draft)=>{const c=compile({rows:rs,memory:s,preset:defaultPreset(),settings:{context:64000,output:1000},persona:{name:player},draft});assert.equal(c.blocked,false);return c.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n')};
const hints=(rs,fs=[],player='Iris',q='Ronan')=>provisionalProfileRecall(rs,fs,[],q,{playerName:player,measure:x=>Math.ceil(x.length/4),budget:600});
const record=(id,r,m)=>({id,kind:'anima',category:'condition',scope:'current',slot:profileSlot(m.owner,m.observer,m.facet,m.aspect),profileBasis:m.basis,profileOwner:m.owner,text:m.text,quote:m.quote,source:r._memoryRef,hidden:m.hidden,knows:m.knows});
const entry=(i,owner,observer,facet,aspect,text,extra={})=>{const m=mark(owner,observer,facet,aspect,text,text,extra);return {r:row(i,story(text,[m]),observer),m}};
test('lab Personae · 180-turn reunion, three revisions of a trait, two distinct counterpart relationships',async()=>{
 const s=state(),rs=[];
 const add=async (owner,facet,aspect,text)=>{const i=rs.length,{r}=entry(i,owner,'Iris',facet,aspect,text);rs.push(r);await audit(s,rs,i);};
 await add('Ronan','appearance','hair','Ronan has black hair.');
 await add('Ronan','voice','cadence','Ronan speaks with clipped sentences.');
 await add('Ronan','relationship','iris-trust','Ronan openly trusts Iris.');
 await add('Ronan','relationship','jules-conflict','Ronan openly distrusts Jules.');
 for(let i=0;i<180;i++)rs.push(row(rs.length,story(i%2?'The station clock ticked.':'The train crossed an empty field.')));
 await add('Ronan','appearance','hair','Ronan has copper hair.');
 await add('Ronan','appearance','hair','Ronan has silver hair.');
 const p=inspectNpcProfiles(s,rs).records.find(x=>x.name==='Ronan');
 assert.equal(p.facets.filter(f=>f.status==='current').length,4);
 assert.deepEqual(p.facets.filter(f=>f.facet==='appearance').map(f=>[f.text,f.status]),[['Ronan has silver hair.','current'],['Ronan has copper hair.','historical'],['Ronan has black hair.','historical']]);
 const w=wire(s,rs,'Iris','Ronan returns to the station.');
 assert.match(w,/PERSONAE · PLAYER VIEW: iris/);assert.match(w,/Ronan has silver hair/);assert.match(w,/Ronan openly trusts Iris/);assert.match(w,/Ronan openly distrusts Jules/);assert.doesNotMatch(w,/ANIMA[^\n]*Ronan has (?:black|copper) hair/);
});
test('lab Personae · pending evolution uses newest observation, not every historical value',()=>{
 const a=entry(0,'Ronan','Iris','appearance','hair','Ronan has black hair.');
 const b=entry(1,'Ronan','Iris','appearance','hair','Ronan has copper hair.');
 const c=entry(2,'Ronan','Iris','appearance','hair','Ronan has silver hair.');
 const rs=[a.r,b.r,c.r,row(3,'Ronan returns.')];
 const w=hints(rs);
 assert.equal(w.count,1);assert.match(w.content,/silver hair/);assert.doesNotMatch(w.content,/black hair|copper hair/);
});
test('lab Personae · older pending claim cannot reappear after newer reviewed value',()=>{
 const a=entry(0,'Ronan','Iris','appearance','hair','Ronan has black hair.');
 const b=entry(1,'Ronan','Iris','appearance','hair','Ronan has copper hair.');
 assert.equal(hints([a.r,b.r,row(2,'Ronan returns.')],[record('latest',b.r,b.m)]).count,0);
});
test('lab Personae · contradictory observations in the same scene do not pick a random winner',()=>{
 const a='Ronan has black hair.',b='Ronan has silver hair.';
 const r=row(0,story(a+' '+b,[mark('Ronan','Iris','appearance','hair',a,a),mark('Ronan','Iris','appearance','hair',b,b)]));
 assert.equal(hints([r,row(1,'Ronan returns.')]).count,0);
});
test('lab Personae · 96 combinations of viewpoint, disclosure and source validity',()=>{
 let count=0;
 for(const owner of ['Ronan','Ронан','Ada North','Ada South'])for(const player of ['Iris','Jules'])for(const privateDetail of [true,false])for(const scenario of ['original','cutaway','dream','swipe','wrongObserver','noPermission']){
  const q=owner+' speaks softly.',observer=scenario==='wrongObserver'?'Stranger':player;
  const m=mark(owner,observer,'voice','volume',q,q,{hidden:privateDetail,knows:privateDetail?(scenario==='noPermission'?[owner]:[owner,player]):[]});
  const prefix=scenario==='dream'?'[DREAM]\n':scenario==='cutaway'?'[MEANWHILE - distant room]\n':'';
  let r=row(0,story(prefix+q,[m]),player);if(scenario==='swipe')r={...r,swipes:['different'],swipe_id:0};
  const expected=(scenario==='original'||scenario==='noPermission'&&!privateDetail)?1:0;
  assert.equal(profileMarkers([{message:1,row:r}]).length,expected,owner+' '+player+' '+scenario+' '+privateDetail);
  count++;
 }
 assert.equal(count,96);
});
test('lab Personae · two perspectives: one NPC, divergent experience, no protagonist swap leakage',()=>{
 const a=entry(0,'Ronan','Iris','temperament','manners','Ronan behaves patiently toward Iris.');
 const b=entry(1,'Ronan','Jules','temperament','manners','Ronan behaves harshly toward Jules.');
 const rs=[a.r,b.r,row(2,'Ronan approaches.')],s=state();s.facts=[record('a',a.r,a.m),record('b',b.r,b.m)];
 for(const [player,yes,no] of [['Iris','patiently','harshly'],['Jules','harshly','patiently']]){
  const w=wire(s,rs,player,'Ronan approaches.');
  const lines=w.split('\n').filter(l=>l.includes('ANIMA')&&l.includes('PERSONAE · PLAYER VIEW'));
  assert.ok(lines.some(l=>l.includes(yes)));assert.ok(lines.every(l=>!l.includes(no)));
 }
 assert.equal(inspectNpcProfiles(s,rs).records.length,2);
});
test('lab Personae · bilingual recall before Nomina has audited a name; ambiguous variants cannot cross identities',()=>{
 const a={id:'a',slot:profileSlot('Frank','Iris','voice','cadence')};
 const b={id:'b',slot:profileSlot('Френк','Iris','voice','cadence')};
 assert.deepEqual([...profileSceneMatches([a],'Ирис окликнула Фрэнка.')],['a']);
 assert.equal(profileSceneMatches([a,b],'Ирис окликнула Фрэнка.').size,0);
 assert.deepEqual([...profileSceneMatches([a,b],'Iris called Frank.')],['a']);
});
test('lab Personae · a trait can return to a formerly reviewed value, not freeze forever',()=>{
 const a=entry(0,'Ronan','Iris','appearance','hair','Ronan has black hair.');
 const b=entry(1,'Ronan','Iris','appearance','hair','Ronan has copper hair.');
 const c=entry(2,'Ronan','Iris','appearance','hair','Ronan has black hair.');
 const w=hints([a.r,b.r,c.r,row(3,'Ronan returns.')],[record('old',a.r,a.m),record('new',b.r,b.m)]);
 assert.equal(w.count,1);assert.match(w.content,/black hair/);assert.doesNotMatch(w.content,/copper hair/);
});
test('lab Personae · explicit public aliases still block ambiguous exact canonical recall',()=>{
 const a={id:'a',slot:profileSlot('Frank','Iris','voice','cadence')};
 const b={id:'b',slot:profileSlot('Francis','Iris','voice','cadence')};
 const entities=[{id:'one',en:'Frank',ru:'Фрэнк'},{id:'two',en:'Francis',ru:'Фрэнсис',aliases_en:['Frank']}];
 assert.equal(profileSceneMatches([a,b],'Iris called Frank.',entities).size,0);
});
