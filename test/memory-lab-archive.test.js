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
 const preview=async()=>s.preview({story:id,revision:v.revision});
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
