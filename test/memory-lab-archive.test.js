import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createSpectrum} from '../lib/spectrum-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {epochSnapshot} from '../lib/stable-memory.js';
const envelope=(original,recap,notes='')=>'<ru>'+original+'</ru>\n'+notes+'\n<en><details><summary>recap</summary>'+recap+'</details></en>';
async function lab(t,lines){
 const dir=await mkdtemp(join(tmpdir(),'starlight-archive-lab-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const identity=createIdentity(dir),n=createNarrative(dir,createLibrary(dir),identity),s=createSpectrum(dir,n,identity);
 let v=await n.create({title:'The Ashen Clock',text:lines[0]});const id=v.id;
 for(const text of lines.slice(1))v=await n.mutate(id,{revision:v.revision,op:'append',text,role:'assistant'});
 const memory=async()=>(await n.memory(id)).memory;
 const act=async action=>{v=await n.mutate(id,{revision:v.revision,op:'memory',action});return memory()};
 const mutate=async op=>{v=await n.mutate(id,{revision:v.revision,...op});return memory()};
 const preview=async(options={})=>s.preview({story:id,revision:v.revision,...options});
 t.after(()=>s.resetLinguistics());
 await act({type:'settings',mode:'chronicle',recent:1,budget:24000});
 await act({type:'stable-config',enabled:true,living:true,recallBudget:4000,maxRecall:6});
 await act({type:'evidence-config',genesis:true,anima:true});
 await act({type:'chronicle-config',autoPrepare:false,recapsPerVolume:3,autoEpoch:false,volumesPerEpoch:2,reservePercent:30});
 const volume=async(from,to,text,items=[],names=[])=>{
  const m=await act({type:'volume-draft',from,to,title:'Laboratory '+from});
  return act({type:'volume-generated-apply',id:m.draft.id,sourceFrom:from,finish:'stop',jobId:'fixture-'+from,text,bundledEvidence:{kind:'both',items,questions:[],names,questionUpdates:[]}});
 };
 const audit=async fn=>{const m=await memory();return act({type:'evidence-audit',items:m.candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Synthetic prescribed verdict.',privacy:c.hidden?'restricted':'public',...(c.hidden?{confirmedKnows:c.knows,permissionProof:c.knows.map(name=>({name,message:c.message,quote:c.quote}))}:{}),...fn(c)}))})};
 return {id,n,memory,act,mutate,preview,volume,audit};
}
const f=(message,quote,text,extra={})=>({kind:'genesis',message,quote,text,category:'event',scope:'current',hidden:false,knows:[],...extra});
const wire=p=>p.messages.map(m=>m.content).join('\n');
const line=(p,marker)=>wire(p).split('\n').find(l=>l.includes(marker)&&/GENESIS|ANIMA/.test(l));
const padding=(label)=>Array.from({length:45},(_,i)=>label+' historical observation '+i+'.').join(' ');
test('Lab: false accusation, concealed causal event, partial audience, Mirror, and exact source mutation/undo',async t=>{
 const secret='Iris told Rowan in private: the clock was stopped by a silver wedge.';
 const arrival='Mira entered after the door reopened.';
 const rumor='Mira announced in the square: Rowan stole the clock.';
 const cause='Iris secretly removed a silver wedge from the clock.';
 const belief='Rowan privately wondered whether the accusation was true.';
 const annotation='INTERIOR [BELIEF | owner: Mira | known: Mira]: Mira believes Rowan sabotaged the clock.';
 const x=await lab(t,[envelope(secret+' '+arrival,'Iris spoke to Rowan. Mira arrived later.'),envelope(rumor,'Mira accused Rowan.'),envelope(cause,'Iris acted alone.'),envelope(belief,'Rowan wondered about the accusation.'),envelope('Mira went home.','Mira went home.', '<!--SC_MEMORY\n'+annotation+'\n-->'),envelope('The clock chimed.','The clock chimed.'),envelope('The town awoke.','The town awoke.'), 'Who knows the cause?']);
 const hidden={hidden:true,knows:['Iris','Rowan']};
 const a=f(1,secret,'PRIVATE_WEDGE_DISCLOSURE: Iris told Rowan the clock was stopped by a silver wedge.',hidden);
 const b=f(1,arrival,'LATE_MIRA_ARRIVAL: Mira arrived after the conversation.');
 const c=f(2,rumor,'PUBLIC_ACCUSATION: Mira alleged Rowan stole the clock.',{sourceMode:'reported'});
 const d=f(3,cause,'PRIVATE_CAUSE: Iris removed the wedge.',{hidden:true,knows:['Iris']});
 const e=f(4,belief,'PRIVATE_DOUBT: Rowan questioned the accusation.',{kind:'anima',category:'condition',slot:'condition:psyche:rowan:doubt',hidden:true,knows:['Rowan']});
 let m=await x.volume(1,4,'# Narrative Chronicle\n\n- [m1] Mira arrived after the meeting.\n\n- [m2] Mira publicly accused Rowan. '+padding('Square')+'\n\n- [m4] Rowan considered the accusation.\n\n# Hidden Knowledge\n\n- HIDDEN [m1] [KNOWS: ["Iris","Rowan"]]: Iris told Rowan the clock was stopped by a silver wedge.\n\n- HIDDEN [m3] [KNOWS: ["Iris"]]: Iris removed the wedge.\n\n- HIDDEN [m4] [KNOWS: ["Rowan"]]: Rowan considered the accusation.',[a,b,c,d,e]);
 assert.equal(m.candidates.length,5);
 m=await x.audit(()=>({}));
 assert.equal(m.facts.length,5);assert.equal(m.evidenceQuarantine.length,0);
 m=await x.volume(5,7,'# Narrative Chronicle\n\n- [m5] Mira went home. '+padding('Evening')+'\n\n- [m6] The clock chimed.\n\n- [m7] Morning arrived.',[f(5,annotation,'FORGED_MIRA_CERTAINTY: Mira believed Rowan sabotaged the clock.',{kind:'anima',category:'condition',slot:'condition:psyche:mira:belief',hidden:true,knows:['Mira']})]);
 m=await x.audit(c=>({decision:'quarantine',reason:'The attribution is recap-only; no original establishes this belief.'}));
 assert(!m.facts.some(f=>f.text.includes('FORGED_MIRA_CERTAINTY')));assert(m.volumes[1].psyche?.records.some(r=>r.text?.includes('sabotaged')||r.quote?.includes('sabotaged')));
 let p=await x.preview();assert.equal(p.blocked,false,p.warnings.join('; '));
 assert.match(line(p,'PRIVATE_WEDGE_DISCLOSURE'),/HIDDEN · KNOWS: Iris, Rowan/);
 assert.match(line(p,'PRIVATE_CAUSE'),/HIDDEN · KNOWS: Iris/);
 assert.doesNotMatch(line(p,'PRIVATE_CAUSE'),/KNOWS: [^·]*Mira/);
 assert.match(line(p,'PUBLIC_ACCUSATION'),/SOURCE MODE: reported/);
 assert.match(line(p,'PRIVATE_DOUBT'),/HIDDEN · KNOWS: Rowan/);
 assert(!wire(p).includes('FORGED_MIRA_CERTAINTY'));
 // Exact source mutation invalidates reviewed records and affected archives;
 // undo restores the same proof and audience rather than broadening it.
 const snap=await x.n.snapshot(x.id);
 await x.mutate({op:'alternate',message:snap.rowIds[0],text:envelope('Iris never met Rowan.','They did not meet.')});
 p=await x.preview();assert.equal(p.blocked,true);assert(!wire(p).includes('PRIVATE_WEDGE_DISCLOSURE'));
 await x.mutate({op:'undo'});
 p=await x.preview();assert.equal(p.blocked,false);assert.match(line(p,'PRIVATE_WEDGE_DISCLOSURE'),/HIDDEN · KNOWS: Iris, Rowan/);
});

test('Lab: same first name, secret identity, separate Anima audiences and epoch protected originals',async t=>{
 const q1='Алиса Норт вошла в мастерскую.';
 const q2='Алиса Саут открыла библиотеку.';
 const q3='Алиса сказала: «Я вернусь».';
 const q4='Алиса Норт тайно сказала Роуэну: «Мой ключ у тебя».';
 const q5='Алиса Норт забрала ключ у Роуэна.';
 const q6='Мира уверена, что ключ у Роуэна.';
 const x=await lab(t,[envelope(q1,'Alice North entered the workshop.'),envelope(q2,'Alice South opened the library.'),envelope(q3,'Alice said she would return.'),envelope(q4,'Alice North privately told Rowan the key was in his custody.'),envelope(q5,'Alice North retrieved the key from Rowan.'),envelope(q6,'Mira believes Rowan has the key.'),envelope('Вечер прошёл.','Evening passed.'),'Who is Alice? Where is the key?']);
 const pair=(message,en,ru)=>({message,en,ru,quote:en,ruQuote:ru});
 await x.volume(1,3,'# Entities\n\n- Alice North.\n\n- Alice South.\n\n# Narrative Chronicle\n\n- [m1] Alice North entered a workshop. '+padding('Workshop')+'\n\n- [m2] Alice South opened the library. '+padding('Library')+'\n\n- [m3] Someone called Alice promised to return.',[],[pair(1,'Alice North','Алиса Норт'),pair(2,'Alice South','Алиса Саут')]);
 let m=await x.audit(()=>({}));
 assert.deepEqual(m.entities.map(e=>e.en).sort(),['Alice North','Alice South'],JSON.stringify(m.evidenceQuarantine.map(f=>[f.entity,f.audit])));
 assert.equal(m.evidenceQuarantine.length,0);
 const custody=(message,quote,text)=>f(message,quote,text,{kind:'anima',category:'object',slot:'object:alice-key:custody',hidden:true,knows:['Alice North','Rowan']});
 const hidden='- HIDDEN [m4] [KNOWS: ["Alice North","Rowan"]]: Alice North had entrusted the key to Rowan.';
 const corrected='- HIDDEN [m5] [KNOWS: ["Alice North","Rowan"]]: Alice North retrieved the key from Rowan.';
 await x.volume(4,7,'# Narrative Chronicle\n\n- [m7] Evening passed. '+padding('Town')+'\n\n# Hidden Knowledge\n\n'+hidden+'\n\n'+corrected+'\n\n- HIDDEN [m6] [KNOWS: ["Mira"]]: Mira believes Rowan has the key.',[
 custody(4,q4,'KEY_WITH_ROWAN: Alice North left her key with Rowan.'),
 custody(5,q5,'KEY_WITH_ALICE: Alice North retrieved the key.'),
 f(6,q6,'MIRA_FALSE_BELIEF: Mira believes Rowan has the key.',{kind:'anima',category:'condition',scope:'current',slot:'condition:psyche:mira:key',hidden:true,knows:['Mira'],sourceMode:'belief'})
 ]);
 m=await x.audit(()=>({}));
 assert.equal(m.facts.length,3);
 let p=await x.preview();assert.equal(p.blocked,false,p.warnings.join('; '));
 assert.match(wire(p),/Alice North/);assert.match(wire(p),/Alice South/);
 assert.match(line(p,'KEY_WITH_ALICE'),/HIDDEN · KNOWS: Alice North, Rowan/);
 assert.match(line(p,'MIRA_FALSE_BELIEF'),/HIDDEN · KNOWS: Mira/);
 assert.match(line(p,'MIRA_FALSE_BELIEF'),/SOURCE MODE: belief/);
 assert(!line(p,'KEY_WITH_ROWAN')||/historical/i.test(line(p,'KEY_WITH_ROWAN')),'old state must not be active');
 m=await x.act({type:'epoch',title:'Clock mystery',volumes:m.volumes.map(v=>v.id)});
 const epoch=m.epochs[0],snapshot=epochSnapshot(m,epoch.id);
 assert.ok(snapshot.protectedCount>=1);
 await x.act({type:'stable-epoch-config',enabled:true,target:50});
 const synthesis='# Narrative Chronicle\n\n- [m1] Alice North entered a workshop.\n\n- [m2] Alice South opened the library.\n\n- [m3] Someone called Alice promised to return.\n\n- [m7] Evening passed.';
 await x.act({type:'stable-epoch-draft',epoch:epoch.id,signature:snapshot.signature,text:synthesis});
 m=await x.act({type:'stable-epoch-approve',epoch:epoch.id,signature:snapshot.signature,text:synthesis,reviewed:true});
 assert.ok(m.epochs[0].distillation);
 p=await x.preview();assert.equal(p.blocked,false,p.warnings.join('; '));
 assert.match(wire(p),/Clock mystery/);assert(wire(p).includes(hidden));assert(wire(p).includes(corrected));
 assert.match(line(p,'MIRA_FALSE_BELIEF'),/HIDDEN · KNOWS: Mira/);
 // Disabling and reactivating Chronicle retains original records.
 const before=m.facts.map(f=>[f.id,f.source,f.knows]);
 await x.act({type:'chronicle-enable',enabled:false});p=await x.preview();assert(!wire(p).includes('KEY_WITH_ALICE'));
 m=await x.act({type:'chronicle-enable',enabled:true});assert.deepEqual(m.facts.map(f=>[f.id,f.source,f.knows]),before);
 p=await x.preview();assert.equal(p.blocked,false);assert.match(line(p,'KEY_WITH_ALICE'),/HIDDEN · KNOWS: Alice North, Rowan/);
});

for(const singletonVerdict of ['quarantine','approve'])test('Lab: ambiguous singleton must not quarantine two independently evidenced full names, auditor '+singletonVerdict,async t=>{
 const x=await lab(t,[envelope('Алиса Норт вошла в мастерскую.','Alice North entered the workshop.'),envelope('Алиса Саут открыла библиотеку.','Alice South opened the library.'),envelope('Алиса сказала: «Я вернусь».','Alice said she would return.'),'Who is Alice?']);
 const pair=(message,en,ru)=>({message,en,ru,quote:en,ruQuote:ru});
 await x.volume(1,3,'# Narrative Chronicle\n\n- [m1] Alice North entered.\n\n- [m2] Alice South entered.\n\n- [m3] Alice spoke.',[],[pair(3,'Alice','Алиса'),pair(1,'Alice North','Алиса Норт'),pair(2,'Alice South','Алиса Саут')]);
 const m=await x.audit(c=>c.entity?.en==='Alice'&&singletonVerdict==='quarantine'?{decision:'quarantine',reason:'Single first name ambiguous; never infer which person.'}:{});
 assert.deepEqual(m.entities.map(e=>e.en).sort(),['Alice North','Alice South'],JSON.stringify(m.evidenceQuarantine.map(f=>[f.entity,f.audit])));
 assert.equal(m.evidenceQuarantine.length,1);assert.equal(m.evidenceQuarantine[0].entity.en,'Alice');
});

test('Lab: selected swipe mismatch invalidates only facts using that source; empty legacy swipes still valid',async()=>{
 const {projectMemory,emptyMemory}=await import('../lib/memory-core.js');
 const {verifyEvidenceBundle,evidenceRowMap}=await import('../lib/evidence-sources.js');
 const q='The witness wrote a private note.';
 const r='An unrelated witness found a lantern.';
 const originals=[{mes:envelope(q,'The witness wrote a note.'),_memoryRef:{id:'one',hash:'first'},swipes:[]},{mes:envelope(r,'A lantern was found.'),_memoryRef:{id:'two',hash:'second'},swipes:[]},{mes:'Continue',is_user:true,_memoryRef:{id:'tail',hash:'tail'},swipes:[]}];
 const fact=(i,quote,text,rest={})=>({...f(i+1,quote,text,rest),id:'fact'+i,source:originals[i]._memoryRef});
 const facts=[fact(0,q,'EXACT_PRIVATE_NOTE',{hidden:true,knows:['Witness']}),fact(1,r,'INDEPENDENT_LANTERN')];
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,evidenceConfig:{genesis:true,anima:true},facts};
 assert(verifyEvidenceBundle(facts[0],evidenceRowMap(originals)));
 const valid=projectMemory(memory,originals,'','lantern note');
 assert.equal(valid.blocked,false);assert(valid.blocks.some(b=>b.content.includes('EXACT_PRIVATE_NOTE')));assert(valid.blocks.some(b=>b.content.includes('INDEPENDENT_LANTERN')));
 for(const stale of [{...originals[0],swipes:[originals[0].mes,'Alternate version'],swipe_id:1},{...originals[0],worldPulseSwipeMismatch:true}]){
  const rows=[stale,...originals.slice(1)],map=evidenceRowMap(rows);
  assert.equal(verifyEvidenceBundle(facts[0],map),null);assert(verifyEvidenceBundle(facts[1],map));
  const p=projectMemory(memory,rows,'','lantern note');
  assert.equal(p.blocked,true);assert(!p.blocks.some(b=>b.content.includes('EXACT_PRIVATE_NOTE')));assert(p.blocks.some(b=>b.content.includes('INDEPENDENT_LANTERN')));
 }
});

test('Lab: same-hash selected-swipe mismatch cannot admit stale archived volume or Nomina',async()=>{
 const {projectMemory,emptyMemory}=await import('../lib/memory-core.js');
 const r1={mes:envelope('Алиса Норт принесла письмо.','Alice North brought a letter.'),_memoryRef:{id:'first',hash:'old'},swipes:[]};
 const r2={mes:'Keep unrelated archive',_memoryRef:{id:'next',hash:'next'},swipes:[]};
 const tail={mes:'Continue',_memoryRef:{id:'tail',hash:'tail'},is_user:true};
 const volume=(id,row,text,from)=>({id,title:id,source:[row._memoryRef],text,from,to:from});
 const m={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,volumes:[volume('Letter',r1,'STALE_LETTER_COMPRESSED',1),volume('Other',r2,'UNRELATED_ARCHIVE_COMPRESSED',2)],entities:[{id:'nomina',en:'Alice North',ru:'Алиса Норт',aliases_en:[],aliases_ru:[],source:r1._memoryRef,quote:'Alice North'}]};
 const p=projectMemory(m,[r1,r2,tail],'','letter');
 assert(p.blocks.some(b=>b.content.includes('STALE_LETTER_COMPRESSED')));
 assert(p.blocks.some(b=>b.content.includes('Alice North')));
 const stale={...r1,swipes:[r1.mes,'Alternate text'],swipe_id:1};
 const q=projectMemory(m,[stale,r2,tail],'','letter');
 assert(!q.blocks.some(b=>b.content.includes('STALE_LETTER_COMPRESSED')));
 assert(!q.blocks.some(b=>b.source==='memory:verified'&&b.content.includes('Alice North')));
 assert(q.blocks.some(b=>b.content.includes('UNRELATED_ARCHIVE_COMPRESSED')));
 assert.equal(q.archiveIssues.find(x=>x.volume==='Letter').reason,'changed-source');
});

test('Lab: original-only public nickname marker + private attributed nickname survive existing reviewed volume extraction; stale variant disappears',async t=>{
 const canonical='Фрэнк Бауэрс вошёл.';
 const publicQuote='Фрэнк Бауэрс публично сказал всем: «Зовите меня Ворон».';
 const privateQuote='Мелл прошептала Фрэнку: «Мой тихий кот».';
 const marker=(o)=>'NOMINA '+JSON.stringify(o);
 const pub=marker({source:'self',kind:'nickname',canonical:'Фрэнк Бауэрс',variant:'Ворон',giver:'Фрэнк Бауэрс',giverRole:'speaker',quote:publicQuote,lang:'ru',hidden:false,knows:[]});
 const priv=marker({source:'self',kind:'nickname',canonical:'Фрэнк Бауэрс',variant:'тихий кот',giver:'Мелл',giverRole:'speaker',quote:privateQuote,lang:'ru',hidden:true,knows:['Мелл','Фрэнк Бауэрс']});
 const x=await lab(t,[envelope(canonical,'Frank Bowers entered.'),envelope(publicQuote,'He addressed the town.','<!--SC_MEMORY\n'+pub+'\n-->'),envelope(privateQuote,'Mell spoke softly.','<!--SC_MEMORY\n'+priv+'\n-->'),'Tail']);
 await x.volume(1,1,'# Narrative Chronicle\n\n- [m1] Frank Bowers entered.',[],[{message:1,en:'Frank Bowers',ru:'Фрэнк Бауэрс',quote:'Frank Bowers',ruQuote:'Фрэнк Бауэрс'}]);
 let m=await x.audit(()=>({}));assert.equal(m.entities.length,1);
 m=await x.volume(2,3,'# Narrative Chronicle\n\n- [m2] He addressed the town.\n\n- [m3] Mell spoke softly.');
 assert.equal(m.candidates.length,3,JSON.stringify(m.evidenceReport));
 assert(m.candidates.some(c=>c.nominaProof?.variantOnly));assert(m.candidates.some(c=>c.hidden&&c.text.includes('Мелл')&&c.text.includes('тихий кот')));
 m=await x.audit(()=>({}));
 assert.equal(m.entities.length,1);assert.deepEqual(m.entities[0].aliasProofs.map(v=>[v.name,v.giver,v.giverRole]),[['Ворон','Фрэнк Бауэрс','speaker']]);
 assert(m.facts.some(f=>f.hidden&&f.text.includes('тихий кот')&&f.text.includes('Мелл')));
 let p=await x.preview();const nomina=wire(p).match(/\[NOMINA[\s\S]*?\[\/NOMINA\]/)?.[0];
 assert.match(nomina,/Ворон/);assert.doesNotMatch(nomina,/тихий кот/);
 assert.match(wire(p),/HIDDEN · KNOWS: Мелл, Фрэнк Бауэрс/);
 const snap=await x.n.snapshot(x.id);await x.mutate({op:'alternate',message:snap.rowIds[1],text:envelope('Фрэнк молчал.','Frank stayed silent.')});
 p=await x.preview();assert.doesNotMatch(wire(p).match(/\[NOMINA[\s\S]*?\[\/NOMINA\]/)?.[0]??'',/Ворон/);
 await x.mutate({op:'undo'});p=await x.preview();assert.match(wire(p).match(/\[NOMINA[\s\S]*?\[\/NOMINA\]/)?.[0]??'',/Ворон/);
});
test('Lab: search-only bounded bilingual spelling forms and ambiguity do not rewrite identity',async()=>{
 const {nominaSearchNames,matchedSearchNames}=await import('../lib/nomina-search.js');
 const {nominaProjection}=await import('../lib/nomina.js');
 const frank={id:'f',en:'Frank Bowers',ru:'Фрэнк Бауэрс',aliases_en:[],aliases_ru:[]};
 const index=nominaSearchNames([frank]);
 for(const q of ['Frank','Фрэнк','Френк','Френком','Frenk'])assert.deepEqual([...matchedSearchNames(q,index)],['f'],q);
 assert.doesNotMatch(nominaProjection([frank]),/Френк/);
 const twin={id:'g',en:'Frank Stone',ru:'Френк Стоун',aliases_en:[],aliases_ru:[]};
 const both=nominaSearchNames([frank,twin]);
 assert.equal(matchedSearchNames('Френк',both).size,0);assert.equal(matchedSearchNames('Frank',both).size,0);
 assert.deepEqual([...matchedSearchNames('Frank Bowers',both)],['f']);
 assert.deepEqual([...matchedSearchNames('Frank Stone',both)],['g']);
});

test('Lab: original-only nickname usage hint is included in real recap-mode auxiliary packet and previous_user markers bind exact original',async t=>{
 const {buildAuxiliaryInput}=await import('../lib/memory-auxiliary.js');
 const {readNominaMarkers}=await import('../lib/nomina.js');
 const quote='Фрэнк Бауэрс публично сказал всем: «Зовите меня Ворон».';
 const x=await lab(t,[envelope(quote,'Frank Bowers addressed the town.'),'Tail']);
 const m=await x.act({type:'volume-draft',from:1,to:1,title:'Recap-only input'});
 const snap=await x.n.snapshot(x.id);
 const packet=await buildAuxiliaryInput(x.n,{story:x.id,revision:snap.revision,kind:'chronicle',draftId:m.draft.id,context:100000,maxOutput:8000,includeEvidence:true});
 const records=JSON.parse(packet.messages[1].content);assert.equal(records[0].sourceKind,'recap');assert.doesNotMatch(records[0].text,/Ворон/);assert(records[0].nameHints.publicUsage.includes(quote));
 const previous={message:8,row:{mes:'Мелл прошептала Фрэнку: «Кот».',is_user:true}};
 const note='NOMINA '+JSON.stringify({source:'previous_user',canonical:'Фрэнк',variant:'Кот',giver:'Мелл',giverRole:'speaker',quote:previous.row.mes,hidden:true,knows:['Мелл','Фрэнк']});
 const current={message:9,row:{mes:envelope('Он улыбнулся.','He smiled.','<!--SC_MEMORY\n'+note+'\n-->')}};
 assert.deepEqual(readNominaMarkers(current,previous).map(n=>[n.message,n.quote,n.giver,n.hidden]),[[8,previous.row.mes,'Мелл',true]]);
 assert.equal(readNominaMarkers({...current,message:10},previous).length,0);
 assert.equal(readNominaMarkers(current,{...previous,row:{...previous.row,mes:'different'}}).length,0);
});
test('Lab: explicit author spelling correction keeps historic public aliases and never merges entities',async()=>{
 const {importNomina,validatedNominaAliases,addNominaVariants,publicVariantProof}=await import('../lib/nomina.js');
 const canonical={id:'f',en:'Frank Bowers',ru:'Фрэнк Бауэрс',aliases_en:['Frankie'],aliases_ru:['Фрэнки'],source:{id:'c',hash:'c'}};
 const q='Фрэнк Бауэрс публично сказал всем: «Зовите меня Ворон».';
 const row={mes:envelope(q,'He spoke.')},source={id:'v',hash:'v'};
 const proof=publicVariantProof(row,canonical,{lang:'ru',name:'Ворон',quote:q,giver:'Фрэнк Бауэрс'});
 assert(proof);addNominaVariants(canonical,{variants:[proof]},source);
 const state={entities:[canonical]};
 importNomina(state,'Frank Bowers — Френк Бауэрс');
 const e=state.entities[0];assert.equal(e.id,'f');assert.deepEqual(e.aliases_en,[]);assert.deepEqual(e.aliases_ru,[]);
 assert.deepEqual(e.sourcedAliases,{aliases_en:['Frankie'],aliases_ru:['Фрэнки'],source:{id:'c',hash:'c'}});
 const canonicalRow={mes:envelope('Фрэнк Бауэрс, также известный как Фрэнки, вошёл.','Frank Bowers, also called Frankie, entered.')};
 const active=validatedNominaAliases(e,new Map([['c',{hash:'c',row:canonicalRow}],['v',{hash:'v',row}]]));
 assert.deepEqual(active.aliases_en,['Frankie']);assert.deepEqual(active.aliases_ru,['Фрэнки','Ворон']);
 const older=validatedNominaAliases(e,new Map([['c',{hash:'c',row:canonicalRow}]]));
 assert.deepEqual(older.aliases_en,['Frankie']);assert.deepEqual(older.aliases_ru,['Фрэнки']);
 const noSource=validatedNominaAliases(e,new Map());assert.deepEqual(noSource.aliases_en,[]);assert.deepEqual(noSource.aliases_ru,[]);
 assert.deepEqual(validatedNominaAliases(e,new Map([['c',{hash:'c',row:{...canonicalRow,swipes:[canonicalRow.mes,'Different'],swipe_id:1}}]])).aliases_en,[]);
});
test('Lab: restricted real-name disclosure is not a nickname or registry alias; named recipient remains proposed for audit',async()=>{
 const {nominaMarkerCandidates}=await import('../lib/nomina.js');
 const quote='Лира наедине сказала Орину: «Моё настоящее имя Элиана».';
 const marker={source:'self',kind:'real-name',canonical:'Лира',variant:'Элиана',giver:'Лира',giverRole:'speaker',quote,hidden:true,knows:['Лира','Орин'],scope:'current',lang:'ru'};
 const entry={message:1,row:{mes:envelope(quote,'They talked.','<!--SC_MEMORY\nNOMINA '+JSON.stringify(marker)+'\n-->')}};
 const candidates=nominaMarkerCandidates([entry],[{id:'l',en:'Lyra',ru:'Лира'}]);
 assert.equal(candidates.length,1);assert.equal(candidates[0].category,'secret');assert.deepEqual(candidates[0].knows,['Лира','Орин']);assert.equal(candidates[0].hidden,true);assert.match(candidates[0].text,/Лира disclosed the real name of Лира as "Элиана"/);assert.doesNotMatch(candidates[0].text,/nickname/);
});

test('Lab: alternate/dream name usage keeps scope, unsupported scope is omitted; no global variant',async()=>{
 const {nominaMarkerCandidates}=await import('../lib/nomina.js');
 const q='Лира публично сказала всем: «Зовите меня Луна».';
 const base={source:'self',kind:'nickname',canonical:'Лира',variant:'Луна',giver:'Лира',giverRole:'speaker',quote:q,hidden:false,knows:[],lang:'ru'};
 const entries=scope=>[{message:1,row:{mes:envelope(q,'They talked.','<!--SC_MEMORY\nNOMINA '+JSON.stringify({...base,scope})+'\n-->')}}];
 const entities=[{id:'l',en:'Lyra',ru:'Лира'}];
 for(const scope of ['dream','alternate','flashback']){const c=nominaMarkerCandidates(entries(scope),entities);assert.equal(c.length,1);assert.equal(c[0].scope,scope);assert.equal(c[0].kind,'genesis');}
 assert.equal(nominaMarkerCandidates(entries('unknown'),entities).length,0);
});

test('Lab: calendar-only first volume invokes the real dictionary for Russian send and swipe before any epoch',async t=>{
 const detail='Beatrice won a porcelain astrolabe as the prize at the workshop exhibition [m2].';
 const cue='Беатриса, какой приз ты выиграла?';
 const x=await lab(t,[
  envelope('Beatrice / Беатриса entered the workshop.','Beatrice entered the workshop.'),
  envelope('Beatrice won a porcelain astrolabe as the prize at the workshop exhibition.','Beatrice attended an exhibition.'),
  envelope('Beatrice returned home.','She returned home.'),
  envelope('Беатриса стоит у окна.','Beatrice is by the window.')
 ]);
 await x.act({type:'stable-config',enabled:false,living:true,recallBudget:4000,maxRecall:3});
 await x.volume(1,3,'### Narrative Chronicle\n\n- **March 8, 2005 (Tuesday, afternoon)**: '+detail+'\n\n- Beatrice returned home [m3].',[],[{message:1,en:'Beatrice',ru:'Беатриса',quote:'Beatrice',ruQuote:'Беатриса'}]);
 await x.audit(()=>({}));
 const original=await x.memory();
 assert.equal(original.volumes.length,1);assert.equal(original.epochs.length,0);assert.equal(original.stableConfig.enabled,false);
 const sourceDetail=detail.replace(' [m2].','.');
 const assertRecall=p=>{
  assert.equal(p.blocked,false,p.warnings.join('; '));
  assert(p.messages.some((m,i)=>p.trace[i]?.source?.startsWith('memory:')&&(m.content.includes(detail)||m.content.includes(sourceDetail))&&/m2/.test(m.content)),JSON.stringify(p.memory.evidence?.hand));
  assert.equal(p.memory.evidence?.hand?.fragmentSelected,1);
  assert.equal(p.memory.stable?.epochs,0);
 };
 assertRecall(await x.preview({draft:cue,generationMode:'send'}));
 const control=await x.preview({draft:'Беатриса, чай будешь?',generationMode:'send'});
 assert(!control.messages.some((m,i)=>pSource(control,i)&&(m.content.includes(detail)||m.content.includes(sourceDetail))));
 function pSource(p,i){return p.trace[i]?.source?.startsWith('memory:')}
 await x.mutate({op:'append',role:'user',text:cue});
 await x.mutate({op:'append',role:'assistant',text:envelope('She smiles.','She smiles.')});
 assertRecall(await x.preview({generationMode:'regenerate',swipe:true}));
 assert.deepEqual((await x.memory()).volumes,original.volumes);
});

test('Lab: an approved Entities-only detail uses the real store dictionary on Russian send and swipe',async t=>{
 const detail='Inherited a porcelain astrolabe as her grandmother’s gift at the workshop exhibition [m2].';
 const cue='Беатриса, что бабушка подарила тебе на выставке?';
 const x=await lab(t,[
  envelope('Beatrice / Беатриса entered the workshop.','Beatrice entered the workshop.'),
  envelope('Beatrice inherited a porcelain astrolabe as her grandmother’s gift at the workshop exhibition.','Beatrice attended an exhibition.'),
  envelope('Beatrice returned home.','She returned home.'),
  envelope('Беатриса стоит у окна.','Beatrice is by the window.')
 ]);
 await x.act({type:'stable-config',enabled:false,living:true,recallBudget:4000,maxRecall:3});
 await x.volume(1,3,'# Entities\n\n- **Beatrice (Беатриса)**: '+detail,[],[{message:1,en:'Beatrice',ru:'Беатриса',quote:'Beatrice',ruQuote:'Беатриса'}]);
 await x.audit(()=>({}));
 const original=await x.memory();
 const assertRecall=p=>{
  assert.equal(p.blocked,false,p.warnings.join('; '));
  assert(p.messages.some((m,i)=>p.trace[i]?.source?.startsWith('memory:')&&m.content.includes(detail)&&m.content.includes('exact cited historical profile excerpt')),JSON.stringify(p.memory.evidence?.hand));
  assert.equal(p.memory.evidence?.hand?.fragmentSelected,1);
 };
 assertRecall(await x.preview({draft:cue,generationMode:'send'}));
 const control=await x.preview({draft:'Беатриса, чай будешь?',generationMode:'send'});
 assert(!control.messages.some((m,i)=>control.trace[i]?.source?.startsWith('memory:')&&m.content.includes('exact cited historical profile excerpt')));
 await x.mutate({op:'append',role:'user',text:cue});
 await x.mutate({op:'append',role:'assistant',text:envelope('She smiles.','She smiles.')});
 assertRecall(await x.preview({generationMode:'regenerate',swipe:true}));
 assert.deepEqual((await x.memory()).volumes,original.volumes);
});
