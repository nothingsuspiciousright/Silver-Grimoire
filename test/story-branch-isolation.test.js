import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Readable} from 'node:stream';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createSpectrum} from '../lib/spectrum-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {nominaProof,nominaMarkerCandidates} from '../lib/nomina.js';
import {emptyMemory,projectMemory} from '../lib/memory-core.js';
import {buildAstralFocus} from '../lib/astral-focus.js';
const env=(ru,en,notes=[],ops=[])=>'<ru>'+ru+'</ru>\n'+(notes.length?'<!--SC_MEMORY\n'+notes.join('\n')+'\n-->\n':'')+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details><summary>recap</summary>'+en+'</details></en>';
const marker=(canonical,variant,quote,hidden,kind='nickname')=>'NOMINA '+JSON.stringify({source:'self',canonical,variant,kind,giver:canonical,giverRole:'speaker',quote,lang:'ru',scope:'current',hidden,knows:hidden?[canonical,'Iris']:[]});
const pair=(message,en,ru)=>({message,en,ru,quote:en,ruQuote:ru});
const names=p=>p.messages.map(m=>m.content).join('\n').match(/\[NOMINA · CANONICAL SPELLINGS\][\s\S]*?\[\/NOMINA\]/)?.[0]??'';
const all=p=>p.messages.map(m=>m.content).join('\n');
const common='Iris privately promised Mira to keep the shared azure compass safe.';
const prefix=[env('Мира кивнула.','Mira nodded.'),env(common,common,[],[{op:'ADD',id:'shared_compass',kind:'knowledge',text:common,scope:'HIDDEN',known:['Iris','Mira']}]),...Array.from({length:128},(_,i)=>env('A quiet afternoon passed '+i+'.','A quiet afternoon passed.'))];
const data={vale:{en:'Mira Vale',ru:'Мира Вейл',pub:'Ворон',pubEn:'Raven',priv:'Элиана',privEn:'Eliana',state:'JASPER_VALE_STONE',feeling:'Mira Vale remembered the broken amber violin.'},west:{en:'Mira West',ru:'Мира Уэст',pub:'Сова',pubEn:'Owl',priv:'Лиора',privEn:'Liora',state:'JASPER_WEST_STONE',feeling:'Mira West remembered the silver flute.'},north:{en:'Mira North',ru:'Мира Норт',pub:'Луна',pubEn:'Moon',priv:'Аделина',privEn:'Adelina',state:'JASPER_NORTH_STONE',feeling:'Mira North remembered the copper drum.'}};
function future(d){
 const pub=d.ru+' публично сказала всем: «Зовите меня '+d.pub+'».';
 const priv=d.ru+' тайно сказала Iris: «Моё настоящее имя '+d.priv+'».';
 const state=d.en+' privately received '+d.state+' from Iris.';
 return [env(d.ru+' вошла.',d.en+' entered.'),env(pub,d.en+' publicly adopted the nickname '+d.pubEn+'.',[marker(d.ru,d.pub,pub,false)]),env(priv,d.en+' privately disclosed the name '+d.privEn+'.',[marker(d.ru,d.priv,priv,true,'real-name')]),env(state,state,['INTERIOR [RESIDUE | owner: '+d.en+' | known: '+d.en+']: '+d.feeling],[{op:'ADD',id:'independent_stone',kind:'item',text:state,scope:'HIDDEN',known:['Iris',d.en]}]),env('Tail scene.','Tail scene.')];
}
async function lab(t){
 const root=await mkdtemp(join(tmpdir(),'starlight-branch-isolation-'));const lib=createLibrary(root),identity=createIdentity(root),n=createNarrative(root,lib,identity),s=createSpectrum(root,n,identity);
 t.after(async()=>{await s.resetLinguistics();await rm(root,{recursive:true,force:true})});
 const persona=await identity.save({kind:'persona',name:'Iris',description:'Cartographer.'}),character=await identity.save({kind:'character',payload:{name:'Mira',description:'Traveler.'}});
 const fresh=async(title,rows)=>{
  const lines=[{chat_metadata:{}},...rows.map(mes=>({name:'Mira',is_user:false,mes}))].map(x=>JSON.stringify(x)).join('\n')+'\n';
  const imported=await lib.importStream(Readable.from([Buffer.from(lines)]),title+'.jsonl');
  return n.create({source:imported.entry.id,title,binding:{character:character.id,persona:persona.id}});
 };
 const act=async(v,a)=>{const story=await n.mutate(v.id,{revision:v.revision,op:'memory',action:a});return [story,(await n.memory(story.id)).memory]};
 const audit=async(v,m)=>act(v,{type:'evidence-audit',items:m.candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Synthetic source audit.',privacy:c.hidden?'restricted':'public',...(c.hidden?{confirmedKnows:c.knows,permissionProof:c.knows.map(name=>({name,message:c.message,quote:c.quote}))}:{})}))});
 const volume=async(v,from,to,text,ns=[],items=[])=>{
  let m;[v,m]=await act(v,{type:'volume-draft',from,to});
  [v,m]=await act(v,{type:'volume-generated-apply',id:m.draft.id,text,jobId:'fixture-'+from,finish:'stop',bundledEvidence:{kind:'both',items,questions:[],names:ns,questionUpdates:[]}});
  return audit(v,m);
 };
 async function early(v){
  [v]=await act(v,{type:'settings',mode:'chronicle',recent:1,budget:24000});
  [v]=await act(v,{type:'stable-config',enabled:true,living:true,recallBudget:4000,maxRecall:6});
  [v]=await act(v,{type:'evidence-config',genesis:true,anima:true});
  return volume(v,1,2,'# Narrative Chronicle\n- [m1] Mira arrived.\n- [m2] Iris and Mira shared a promise.',[pair(1,'Mira','Мира')],[{kind:'genesis',message:2,quote:common,text:common,category:'event',scope:'current',hidden:true,knows:['Iris','Mira']}]);
 }
 async function finish(v,d){
  const from=prefix.length+1;
  [v]=await volume(v,from,from,'# Narrative Chronicle\n- [m'+from+'] '+d.en+' introduced herself.',[pair(from,d.en,d.ru)]);
  let m;[v,m]=await volume(v,from+1,from+3,'# Narrative Chronicle\n- [m'+(from+1)+'] The traveler addressed the group.\n- [m'+(from+2)+'] A private conversation.\n- [m'+(from+3)+'] An item was received.',[pair(from+1,d.pubEn,d.pub),pair(from+2,d.privEn,d.priv)]);
  return [v,m];
 }
 async function preview(v,d,mode){return s.preview({story:v.id,revision:v.revision,generationMode:mode,draft:mode==='send'?d.ru+' спросила Iris о компасе, имени и камне.':'',settings:{context:100000,output:16000,recapOnly:true,recapDepth:4}})}
 return {n,s,fresh,act,early,finish,preview};
}
test('independent nickname pair cannot create a second canonical card, private name stays attributed',()=>{
 for(const d of Object.values(data)){
  const [a,pub,priv]=future(d),entity={id:'mira',en:d.en,ru:d.ru};
  assert(nominaProof({mes:a},pair(1,d.en,d.ru)));
  assert.equal(nominaProof({mes:pub},pair(2,d.pubEn,d.pub)),null);
  assert.equal(nominaProof({mes:priv},pair(3,d.privEn,d.priv)),null);
  const items=nominaMarkerCandidates([{message:2,row:{mes:pub}},{message:3,row:{mes:priv}}],[entity]);
  assert.equal(items.filter(x=>x.kind==='entity').length,1);assert.equal(items.find(x=>x.kind==='entity').variants[0].name,d.pub);
  assert.deepEqual(items.find(x=>x.hidden).knows,[d.ru,'Iris']);
 }
});
test('a previously saved false independent nickname card is not delivered as a public spelling; source remains intact',()=>{
 const d=data.vale,[canonical,pub,priv]=future(d);
 const rs=[canonical,pub,priv,'A quiet afternoon.'].map((mes,i)=>({mes,_memoryRef:{id:'nomina-'+i,hash:'source-'+i}}));
 const entities=[{id:'mira',en:d.en,ru:d.ru,source:rs[0]._memoryRef,quote:d.en,nominaProof:{ruQuote:d.ru}},{id:'false-public',en:d.pubEn,ru:d.pub,source:rs[1]._memoryRef,quote:d.pubEn,nominaProof:{ruQuote:d.pub}},{id:'false-private',en:d.privEn,ru:d.priv,source:rs[2]._memoryRef,quote:d.privEn,nominaProof:{ruQuote:d.priv}}];
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,entities,evidenceConfig:{genesis:true,anima:true}};
 const before=JSON.stringify(memory),p=projectMemory(memory,rs,'',d.priv+' '+d.pub),registry=p.blocks.map(b=>b.content).join('\n').match(/\[NOMINA · CANONICAL SPELLINGS\][\s\S]*?\[\/NOMINA\]/)?.[0]??'';
 assert.match(registry,new RegExp(d.en));assert(!registry.includes(d.pub));assert(!registry.includes(d.priv));
 const draft=d.priv+' '+d.pub;
 assert.deepEqual(buildAstralFocus(rs,draft,memory),buildAstralFocus(rs,draft,{...memory,entities:[entities[0]]}));
 assert.equal(JSON.stringify(memory),before);
 const full='Мира публично сказала всем: «Моё настоящее имя Мира Вейл».';
 assert(nominaProof({mes:env(full,'Mira Vale introduced herself.',[marker('Мира','Мира Вейл',full,false,'real-name')])},pair(1,'Mira Vale','Мира Вейл')));
});
test('real revisions: same card and names in independent stories and sibling forks; no future nickname, item or quote crosses the prefix',{timeout:90000},async t=>{
 const {n,fresh,early,finish,preview}=await lab(t);
 let a=await fresh('Vale', [...prefix,...future(data.vale)]),b=await fresh('West',[...prefix,...future(data.west)]);
 let ma,mb;[a,ma]=await early(a);[b,mb]=await early(b);
 const aId=ma.entities[0].id,bId=mb.entities[0].id;assert.notEqual(a.id,b.id);assert.notEqual(aId,bId);
 [a,ma]=await finish(a,data.vale);[b,mb]=await finish(b,data.west);
 assert.equal(ma.entities.length,1);assert.equal(mb.entities.length,1);assert.equal(ma.entities[0].id,aId);assert.equal(mb.entities[0].id,bId);
 const snap=await n.snapshot(a.id);let branch=await n.mutate(a.id,{revision:a.revision,op:'branch',message:snap.rowIds[prefix.length-1],roleplay:true});
 let m=(await n.memory(branch.id)).memory;assert.deepEqual(m.entities.map(e=>[e.id,e.en,e.ru]),[[aId,'Mira','Мира']]);
 assert.equal(m.facts.filter(f=>f.text===common).length,1);
 const before=await preview(branch,{ru:'Мира'},'send');assert.equal(before.blocked,false,before.warnings.join('; '));assert.match(names(before),/"en":"Mira"/);assert.match(all(before),/HIDDEN · KNOWS: Iris, Mira/);
 for(const d of Object.values(data))for(const x of [d.en,d.ru,d.pub,d.priv,d.state])assert(!all(before).includes(x),x);
 for(const text of future(data.north))branch=await n.mutate(branch.id,{revision:branch.revision,op:'append',text,role:'assistant'});
 [branch,m]=await finish(branch,data.north);assert.equal(m.entities.length,1);assert.equal(m.entities[0].id,aId);
 const variants=[[a,data.vale],[b,data.west],[branch,data.north],[a,data.vale],[b,data.west]];
 for(const [story,d] of variants)for(const mode of ['send','regenerate']){
  const p=await preview(story,d,mode);assert.equal(p.blocked,false,p.warnings.join('; '));const wire=all(p),registry=names(p);
  assert.match(registry,new RegExp(d.en));assert.match(registry,new RegExp(d.pub));assert(!registry.includes(d.priv));
  assert(wire.includes(d.state));assert(wire.includes(common));assert(wire.includes(d.priv));
  for(const other of Object.values(data).filter(x=>x!==d))for(const x of [other.en,other.ru,other.pub,other.priv,other.state,other.feeling])assert(!wire.includes(x),`${mode}: ${d.en} unexpectedly received ${x}`);
 }
 assert.equal((await n.snapshot(a.id)).revision,a.revision);assert.equal((await n.snapshot(b.id)).revision,b.revision);
});
