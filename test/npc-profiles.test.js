import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {profileMarkers,inspectNpcProfiles,profileSlot,currentProfileFacts} from '../lib/npc-profiles.js';
import {emptyMemory,projectMemory,recapEnvelope} from '../lib/memory-core.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {evidenceAction} from '../lib/evidence-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createIdentity} from '../lib/identity-store.js';
const row=(i,mes,extra={})=>({mes,_memoryRef:{id:'r'+i,hash:createHash('sha256').update(mes).digest('hex')},...extra});
const marker=(owner,facet,aspect,text,quote,extra={})=>({source:'self',owner,observer:'Player',basis:'observed',facet,aspect,text,quote,scope:'current',hidden:false,knows:[],...extra});
const wrap=(prose,notes=[],ops=[])=>'<ru>'+prose+'</ru>\n'+(notes.length?'<!--SC_MEMORY\n'+notes.map(n=>'PROFILE '+JSON.stringify(n)).join('\n')+'\n-->\n':'')+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>A meeting took place.</details></en>';
const build=(i,quote,m)=>row(i,wrap(quote,[m]),{extra:{generation_identity:{user:'Player'}}});
const run=(s,rs,a)=>evidenceAction(s,a,rs.map(r=>r._memoryRef),async ref=>rs.find(r=>r._memoryRef.id===ref.id));
const mem=()=>({...emptyMemory(),mode:'chronicle',budget:24000,recent:2,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},evidenceConfig:{genesis:true,anima:true}});
const grant=async(s,rs,c,extra={})=>run(s,rs,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Exact original confirms this facet.',...extra}]});
test('Personae markers keep source, owner, public/restricted roles and omit unknown, player, wrong swipe, dream, invented quote',()=>{
 const q='Bea has dark hair. Bea said she has always loved swimming.';
 const good=marker('Bea','appearance','hair','Bea has dark hair.','Bea has dark hair.');
 const invalid=[marker('Player','skill','swim','Player swims well.',q),marker('Bea','origin','canon','Bea is mysterious.',q),marker('Bea','appearance','eyes','Bea has purple eyes.','Bea has purple eyes.'),{...good,facet:'invented'}];
 const r=row(0,wrap(q,[...invalid,good]),{extra:{generation_identity:{user:'Player'}}});
 // Bound accepted count, not arbitrary invalid rows.
 const p=profileMarkers([{message:1,row:r}]);assert.equal(p.length,1);assert.equal(p[0].text,good.text);
 assert.ok(recapEnvelope(r.mes).notes);
 assert.equal(profileMarkers([{message:1,row:{...r,swipes:['changed']}}]).length,0);
 assert.equal(profileMarkers([{message:1,row:row(0,wrap('[DREAM]\n'+q,[good]))}]).length,0);
 const s=mem(),pending=inspectNpcProfiles(s,[r]).records[0];
 assert.equal(pending.facets[0].status,'unreviewed');assert.deepEqual(pending.facets[0].knows,[]);assert.equal(pending.origin,'unknown');
});
test('existing audit reviews original-only profile; old appearance retained after evidenced change, no new fields invented',async()=>{
 const a='Bea has dark hair.',b='Bea returned with her hair dyed copper.';
 const rs=[build(0,a,marker('Bea','appearance','hair',a,a)),build(1,b,marker('Bea','appearance','hair','Bea now has copper hair.',b))];
 const s=mem();
 await run(s,rs,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:1,items:[]});
 assert.equal(s.candidates.length,1);await grant(s,rs,s.candidates[0]);assert.equal(s.facts.length,1);
 await run(s,rs,{type:'evidence-batch',origin:'model',kind:'both',from:2,to:2,items:[]});
 const next=s.candidates.find(x=>x.message===2);assert.ok(next);
 // Explicit later original is needed for the change.
 await grant(s,rs,next,{replacement:next.text,stateProof:{message:2,quote:b}});
 assert.equal(s.facts.length,2);
 const p=inspectNpcProfiles(s,rs).records[0];
 assert.equal(p.count,2);assert.equal(p.origin,'unknown');
 assert.equal(p.facets.find(x=>x.status==='current').text,'Bea now has copper hair.');
 assert.equal(p.facets.find(x=>x.status==='historical').text,a);
 assert.deepEqual(new Set(p.facets.map(x=>x.facet)),new Set(['appearance']));
 const queryRows=[...rs,row(2,'Bea approached.')];
 const direct=projectMemory(s,queryRows,'','Bea',null,undefined,null,{playerName:'Player'});assert.ok(direct.blocks.some(z=>z.content.includes('Bea now has copper hair')));
 const c=compile({rows:queryRows,memory:s,preset:defaultPreset(),settings:{context:64000,output:1000},persona:{name:'Player'},draft:'Bea smiled.'});
 assert.equal(c.blocked,false);const wire=c.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
 assert.match(wire,/Bea now has copper hair/);assert.doesNotMatch(wire,/ANIMA[^\n]*Bea has dark hair/);
 const alt=[...rs,row(2,wrap('The story moved into another branch.',[],[{op:'BRANCH',id:'other'}])),row(3,'An unrelated scene. ')];
 assert.equal(currentProfileFacts(s.facts,alt).length,0);
 assert.ok(inspectNpcProfiles(s,alt).records[0].facets.every(x=>x.status==='historical'));
});
test('profile source mutation is not a learned fact and private live observations remain unverified',()=>{
 const q='Bea whispered to Player: "I am afraid of crowds."';
 const m=marker('Bea','motive','crowds','Bea fears crowds.',q,{hidden:true,knows:['Bea','Player'],basis:'learned'});
 const r=build(0,q,m),s=mem(),p=inspectNpcProfiles(s,[r]).records[0];
 assert.deepEqual(p.facets[0].declaredKnows,['Bea','Player']);
 assert.deepEqual(p.facets[0].knows,[]);assert.equal(p.facets[0].status,'unreviewed');
 assert.equal(inspectNpcProfiles(s,[{...r,worldPulseSwipeMismatch:true}]).records.length,0);
});
test('Personae actual memory-page endpoint data is revision-bound and uses source-bound live markers',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'npc-profile-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const identity=createIdentity(dir),n=createNarrative(dir,createLibrary(dir),identity);
 const q='Bea has dark hair.',m=marker('Bea','appearance','hair',q,q);
 let v=await n.create({title:'NPC discovery',text:'Bea came to the door.'});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'user',name:'Player',text:'I look at Bea.'});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'assistant',text:wrap(q,[m])});
 v=await n.mutate(v.id,{revision:v.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:24000}});
 const page=await n.memoryPage(v.id,v.revision,'npcProfiles',{offset:0,limit:40});
 assert.equal(page.count,1);assert.equal(page.records[0].facets[0].text,q);
 assert.equal(page.records[0].facets[0].status,'unreviewed');assert.equal(page.next,null);
 const got=await n.memoryPage(v.id,v.revision,'npcProfiles',{offset:0,limit:40});assert.deepEqual(got,page);
});

test('same NPC, distinct player perspectives and relationship counterparts cannot overwrite one another',()=>{
 const q1='Player told Bea: "You seem kind to me."';
 const q2='Other told Bea: "You seem cruel to me."';
 const p1=row(0,q1,{name:'Player',is_user:true}),p2=row(2,q2,{name:'Other',is_user:true});
 const a=marker('Bea','relationship','player-trust','Bea seems kind to Player.',q1,{observer:'Player',source:'previous_user',basis:'impression',hidden:true,knows:['Player','Bea']});
 const b=marker('Bea','relationship','other-conflict','Bea seems cruel to Other.',q2,{observer:'Other',source:'previous_user',basis:'impression',hidden:true,knows:['Other','Bea']});
 const r1=row(1,wrap('Bea listened.',[a]),{extra:{generation_identity:{user:'Player'}}});
 const r2=row(3,wrap('Bea listened.',[b]),{extra:{generation_identity:{user:'Other'}}});
 const rs=[p1,r1,p2,r2],markers=profileMarkers(rs.map((row,i)=>({message:i+1,row})));
 assert.equal(markers.length,2);assert.notEqual(markers[0].slot,markers[1].slot);
 const profiles=inspectNpcProfiles(mem(),rs).records;assert.equal(profiles.length,2);
 assert.deepEqual(profiles.map(x=>x.perspective).sort(),['Other','Player']);
 assert.ok(profiles.every(x=>x.facets[0].basis==='impression'&&x.facets[0].status==='unreviewed'));
 const wrong=build(4,'Bea thought in an empty room: "Nobody understands me."',marker('Bea','motive','loneliness','Bea feels lonely.','Bea thought in an empty room: "Nobody understands me."',{hidden:true,knows:['Bea'],basis:'learned'}));
 assert.equal(profileMarkers([{message:5,row:wrong}]).length,0,'unheard private thoughts are not a player profile');
});

test('reader-visible meanwhile scene does not become the player view; actual subsequent encounter can',()=>{
 const q='Bea has silver hair.',m=marker('Bea','appearance','hair',q,q);
 const r=build(0,'Player rested.\n[MEANWHILE - distant room]\n'+q,[m][0]);
 assert.equal(profileMarkers([{message:1,row:r}]).length,0);
 const later=build(1,'[MEANWHILE - distant room]\nA stranger waited.\n[MEANWHILE - END]\nPlayer saw Bea. '+q,m);
 assert.equal(profileMarkers([{message:2,row:later}]).length,1);
});

test('base profile collected by normal volume packet even without hidden marker, recap locator independently repaired',async()=>{
 const {candidatePacket}=await import('../lib/candidate-contract.js');
 const {memoryAction}=await import('../lib/memory-core.js');
 const original='Player watched Bea complete the long swim without resting.';
 const recap='Player observed Bea completing a long swim.';
 const rs=[row(0,'<ru>'+original+'</ru><en><details closed><summary>recap</summary>'+recap+'</details></en>',{extra:{generation_identity:{user:'Player'}}}),row(1,'Player waited.')];
 const refs=rs.map(r=>r._memoryRef),read=async ref=>rs.find(r=>r._memoryRef.id===ref.id);
 let s={...mem(),recent:1};s=await memoryAction(s,{type:'volume-draft',from:1,to:1},refs,read);
 const packet=candidatePacket({items:[{kind:'anima',category:'condition',scope:'current',slot:'',due:'',hidden:false,knows:[],message:1,quote:recap,text:'Bea demonstrated endurance during a long swim.',profile:{owner:'Bea',observer:'Player',basis:'observed',facet:'skill',aspect:'swimming-endurance'}}],questions:[],names:[]},{combined:true});
 s=await memoryAction(s,{type:'volume-generated-apply',id:s.draft.id,sourceFrom:1,finish:'stop',jobId:'test-profile',text:'Bea demonstrated swimming endurance.',bundledEvidence:{kind:'both',...packet}},refs,read);
 const c=s.candidates.find(v=>v.slot.startsWith('condition:profile:'));assert.ok(c);
 await grant(s,rs,c,{originalProof:{message:1,quote:original}});
 assert.equal(s.facts.length,1);assert.equal(s.facts[0].quote,original);assert.equal(inspectNpcProfiles(s,rs).records[0].facets[0].status,'current');
});
test('recent dynamic portrait is optional player-view context before audit, never permission or a verified fact',()=>{
 const q='Player observed Bea speak very softly.',m=marker('Bea','voice','volume','Bea speaks softly.',q);
 const rs=[build(0,q,m),row(1,'Player comes closer.')],s=mem();
 const p=projectMemory(s,rs,'','Bea',null,undefined,null,{playerName:'Player',sceneText:'Bea'});
 const block=p.blocks.find(b=>b.source==='memory:profile-hints');
 assert.ok(block);assert.match(block.content,/provisional, not independently reviewed/);
 assert.match(block.content,/Bea speaks softly/);assert.equal(p.evidence.npcProfiles.provisional,1);assert.equal(s.facts.length,0);
 const different=projectMemory(s,rs,'','Bea',null,undefined,null,{playerName:'Other',sceneText:'Bea'});
 assert.ok(!different.blocks.some(b=>b.source==='memory:profile-hints'));
});

test('profile returns ahead of a source-confirmed same-day meeting without forcing that event',async()=>{
 const {storyDay}=await import('../lib/narrative-calendar.js');
 const trait='Player noticed that Bea speaks in short, dry sentences.';
 const plan='Player agreed to meet Bea on 2026-01-05.';
 const rs=[row(0,trait),row(1,plan),row(2,'Player packs a bag.')];
 const s=mem();s.facts=[
  {id:'profile',kind:'anima',category:'condition',scope:'current',slot:profileSlot('Bea','Player','voice','sentence-length'),profileBasis:'observed',text:'Bea speaks in short, dry sentences.',quote:trait,source:rs[0]._memoryRef,hidden:false,knows:[]},
  {id:'meeting',kind:'anima',category:'obligation',scope:'current',slot:'obligation:player:meeting',text:plan,quote:plan,due:'2026-01-05',source:rs[1]._memoryRef,hidden:false,knows:[]}
 ];
 const p=projectMemory(s,rs,'','Pack a bag.',null,undefined,null,{playerName:'Player',sceneText:'Player packs a bag.',calendar:{day:storyDay('2026-01-05'),anchor:'Player packs a bag.'}});
 assert.equal(p.blocked,false);
 const w=p.blocks.map(b=>b.content).join('\n');assert.match(w,/PERSONAE · PLAYER VIEW: player/);assert.match(w,/Bea speaks in short, dry sentences/);
 assert.match(w,/last-reviewed commitments/);
});

test('Personae: a named background NPC first contacted by phone can have a private source-bound profile; unseen office cutaway cannot',async()=>{
 const {PROFILE_RULES,PROFILE_AUDIT}=await import('../lib/npc-profiles.js');
 const role='Player heard Daniel West say over the phone: "I am your regional archivist."';
 const voice='Daniel West addressed Player in a formal, measured voice.';
 const unseen='Daniel West wore a red vest in his private office.';
 const thought='Daniel West secretly feared losing his position.';
 const p=role+' '+voice+'\n[MEANWHILE - distant office]\n'+unseen+' '+thought+'\n[MEANWHILE - END]\nPlayer hung up and returned to the garden.';
 const priv={hidden:true,knows:['Player','Daniel West']};
 const notes=[
  marker('Daniel West','appearance','wardrobe','Daniel West wears a red vest.',unseen,priv),
  marker('Daniel West','motive','career','Daniel West fears losing his position.',thought,priv),
  marker('Daniel West','history','regional-role','Daniel West is Player’s regional archivist.',role,{basis:'learned',...priv}),
  marker('Daniel West','voice','formal-delivery','Daniel West addressed Player in a formal, measured voice.',voice,priv)
 ];
 const r=build(0,p,notes[0]);r.mes=wrap(p,notes);r._memoryRef.hash=createHash('sha256').update(r.mes).digest('hex');
 const found=profileMarkers([{message:1,row:r}]);
 assert.deepEqual(found.map(f=>f.profileBasis),['learned','observed']);
 assert.ok(found.every(f=>f.hidden&&f.knows.includes('Player')));
 const s=mem(),rs=[r,row(1,'Player calls Daniel West again.')];
 const pview=inspectNpcProfiles(s,rs).records[0];
 assert.equal(pview.name,'Daniel West');
 assert.deepEqual(new Set(pview.facets.map(f=>f.facet)),new Set(['history','voice']));
 assert.ok(pview.facets.every(f=>f.status==='unreviewed'&&f.knows.length===0));
 // Direct call may be retained immediately as provisional, never promoted into
 // omniscience. A private recipient is required for a private player-view facet.
 const m=projectMemory(s,rs,'','Daniel West',null,undefined,null,{playerName:'Player',sceneText:'Daniel West'});
 const hints=m.blocks.find(b=>b.source==='memory:profile-hints');
 assert.ok(hints);assert.match(hints.content,/regional archivist/);assert.doesNotMatch(hints.content,/red vest|losing his position/);
 const c=compile({rows:rs,memory:s,preset:defaultPreset(),settings:{context:64000,output:1000},persona:{name:'Player'},draft:'Call Daniel West.'});
 assert.equal(c.blocked,false);
 const instruction=c.trace.findIndex(x=>x.source==='memory:profile-instruction');
 assert.ok(instruction>=0);assert.match(c.messages[instruction].content,/secondary and background NPCs/);
 assert.match(PROFILE_RULES,/phone call, letter, radio exchange/);assert.match(PROFILE_AUDIT,/directly heard calls/);
});

test('Personae: a missed phone-contact marker can be recovered by existing volume and original-proof audit',async()=>{
 const {candidatePacket}=await import('../lib/candidate-contract.js');
 const {memoryAction}=await import('../lib/memory-core.js');
 const q='Daniel West told Player over the telephone: "I am your regional archivist."';
 const off='Daniel West privately worried about his promotion.';
 const rec='Player learned that Daniel West is the regional archivist. Daniel West privately worried about his promotion.';
 const r=row(0,'<ru>'+q+'\n[MEANWHILE - office]\n'+off+'</ru><en><details closed><summary>recap</summary>'+rec+'</details></en>',{extra:{generation_identity:{user:'Player'}}});
 const rs=[r,row(1,'Player waited.')],refs=rs.map(r=>r._memoryRef),read=async ref=>rs.find(r=>r._memoryRef.id===ref.id);
 let s={...mem(),recent:1};s=await memoryAction(s,{type:'volume-draft',from:1,to:1},refs,read);
 const propose=(facet,aspect,text,quote)=>({kind:'anima',category:'condition',scope:'current',slot:'',due:'',hidden:true,knows:['Daniel West','Player'],message:1,quote,text,profile:{owner:'Daniel West',observer:'Player',basis:'learned',facet,aspect}});
 const packet=candidatePacket({items:[propose('history','regional-role','Daniel West is Player’s regional archivist.','Player learned that Daniel West is the regional archivist.'),propose('motive','promotion','Daniel West privately worried about his promotion.',off)],questions:[],names:[]},{combined:true});
 s=await memoryAction(s,{type:'volume-generated-apply',id:s.draft.id,sourceFrom:1,finish:'stop',jobId:'phone-profile',text:rec,bundledEvidence:{kind:'both',...packet}},refs,read);
 const c=s.candidates.find(x=>x.text.includes('regional archivist'));assert.ok(c);
 assert.ok(!s.candidates.some(x=>x.text.includes('promotion')));
 await grant(s,rs,c,{privacy:'restricted',confirmedKnows:['Daniel West','Player'],permissionProof:['Daniel West','Player'].map(name=>({name,message:1,quote:q})),originalProof:{message:1,quote:q}});
 assert.equal(s.facts.length,1,JSON.stringify(s.evidenceQuarantine));
 const group=inspectNpcProfiles(s,rs).records[0];assert.equal(group.facets[0].status,'current');assert.deepEqual(group.facets[0].knows,['Daniel West','Player']);assert.equal(group.facets[0].quote,q);
});

test('recovery accepts an exact same-primary restricted profile observation without certifying a lasting trait',async()=>{
 const {candidatePacket}=await import('../lib/candidate-contract.js');
 const {memoryAction}=await import('../lib/memory-core.js');
 const primary='In a private call, Nora Vale introduced herself to Player as the city archivist and answered the question promptly and politely.';
 const recap='Nora Vale answered professionally as the city archivist.';
 const rs=[row(0,'<ru>'+primary+'</ru><en><details closed><summary>recap</summary>'+recap+'</details></en>',{extra:{generation_identity:{user:'Player'}}}),row(1,'Player waited.')];
 const refs=rs.map(r=>r._memoryRef),read=async r=>rs.find(x=>x._memoryRef.id===r.id);
 let s={...mem(),recent:1};s=await memoryAction(s,{type:'volume-draft',from:1,to:1},refs,read);
 const packet=candidatePacket({items:[{kind:'anima',category:'condition',scope:'current',slot:'',due:'',hidden:false,knows:[],message:1,quote:recap,text:'Nora Vale always responds professionally.',profile:{owner:'Nora Vale',observer:'Player',basis:'observed',facet:'temperament',aspect:'professionalism'}}],questions:[],names:[]},{combined:true});
 s=await memoryAction(s,{type:'volume-generated-apply',id:s.draft.id,sourceFrom:1,finish:'stop',jobId:'recovery-profile',text:recap,bundledEvidence:{kind:'both',...packet}},refs,read);
 const c=s.candidates.find(x=>x.slot.startsWith('condition:profile:'));assert.ok(c);assert.equal(c.hidden,false);
 await run(s,rs,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Restricted claim needs original evidence and explicit permissions: later state omitted'}]});
 await run(s,rs,{type:'evidence-requeue-verdict-repair'});
 const pending=s.candidates[0];assert.equal(pending.recoveryPending,true);delete pending.profileOwner;
 const verdict={privacy:'restricted',confirmedKnows:['Player'],permissionProof:[{name:'Player',message:1,quote:primary}],historyOnly:true,lifecycle:'unknown',uncertainty:'Later behavior is not established.',replacement:'During the private call, Vale responded politely and promptly.',stateProof:{message:1,quote:primary}};
 const invalid=structuredClone(s);
 await grant(invalid,rs,invalid.candidates[0],{...verdict,stateProof:{message:1,quote:'Invented original.'}});
 assert.equal(invalid.facts.length,0);
 // The production object reader requires the complete selected reference,
 // including byte length, not just the source's immutable id and hash.
 const strictRefs=refs.map((r,i)=>({...r,bytes:Buffer.byteLength(rs[i].mes)+1}));
 const strictRead=async r=>{const expected=strictRefs.find(x=>x.id===r?.id);if(!expected||r.hash!==expected.hash||r.bytes!==expected.bytes)throw Error('Object checksum mismatch');return rs.find(x=>x._memoryRef.id===r.id)};
 const {quarantineSources}=await import('../lib/evidence-core.js');
 assert.equal((await quarantineSources(pending,strictRefs,strictRead,{pending:true})).missing.length,1);
 await evidenceAction(s,{type:'evidence-audit',items:[{id:pending.id,fingerprint:auditFingerprint(pending),decision:'approve',reason:'Exact private source',...verdict}]},strictRefs,strictRead);
 assert.equal(s.evidenceReport.results[0].status,'approve',JSON.stringify(s.evidenceReport));
 assert.equal(s.facts.length,1,JSON.stringify(s.evidenceQuarantine));const f=s.facts[0];
 assert.equal(f.hidden,true);assert.deepEqual(f.knows,['Player']);assert.equal(f.quote,primary);assert.equal(f.historyOnly,true);assert.equal(f.profileOwner,'Nora Vale');assert.equal(f.text,'Nora Vale: '+verdict.replacement);
 assert.equal(inspectNpcProfiles(s,rs).records[0].facets[0].status,'uncertain');
});

test('recovery restores canonical legacy owner from its slot and a safe surname subject, never a different or ambiguous owner',async()=>{
 const {restoreProfileOwner}=await import('../lib/npc-profiles.js');
 const slot=profileSlot('Daniel West','Player','voice','professionalism');
 const original={kind:'anima',slot,text:'Daniel West responds professionally.'};
 const reviewed={...original,text:'During the call, West responded promptly.'};
 const repaired=restoreProfileOwner(original,reviewed,{entities:[{en:'Daniel West',ru:'Дэниел Уэст'}]});
 assert.equal(repaired.profileOwner,'Daniel West');assert.equal(repaired.text,'Daniel West: During the call, West responded promptly.');
 assert.equal(restoreProfileOwner(original,reviewed,{records:[{profileOwner:'Olivia West'}]}),null);
 assert.equal(restoreProfileOwner(original,{...reviewed,text:'Olivia West responded promptly.'}),null);
 assert.equal(restoreProfileOwner(original,{...reviewed,text:'Rosa criticized Daniel West.'}),null);
 assert.equal(restoreProfileOwner({...original,profileOwner:'Olivia West'},reviewed),null);
 assert.equal(restoreProfileOwner(original,{...reviewed,slot:profileSlot('Olivia West','Player','voice','professionalism')}),null);
});

test('verified bilingual profile aliases preserve owner, source and observer; narrowed fact does not publish unsupported detail',async()=>{
 const {importNomina}=await import('../lib/nomina.js');
 const s=mem(),owner='Нора Вейл';
 const q='Нора Вейл сказала Player: «У меня братья-близнецы».';
 const r=build(0,q,marker(owner,'history','siblings',owner+' has twin brothers and a private detail.',q,{basis:'learned',hidden:true,knows:['Player']}));
 importNomina(s,'Nora Vale — Нора Вейл');
 await run(s,[r],{type:'evidence-batch',kind:'both',origin:'model',from:1,to:1,items:[]});
 const c=s.candidates[0];assert.equal(c.slot,profileSlot('Nora Vale','Player','history','siblings'));
 const d={privacy:'restricted',confirmedKnows:['Player'],permissionProof:[{name:'Player',message:1,quote:q}],replacement:owner+' has twin brothers.',stateProof:{message:1,quote:q}};
 const wrong=structuredClone(s);await grant(wrong,[r],wrong.candidates[0],{...d,replacement:'Olivia Vale has twin brothers.'});assert.equal(wrong.facts.length,0);
 const stale=structuredClone(s);stale.entities[0].canonicalByUser=false;await grant(stale,[r],stale.candidates[0],d);assert.equal(stale.facts.length,0);
 const noKnowledge=structuredClone(s);await grant(noKnowledge,[r],noKnowledge.candidates[0],{...d,confirmedKnows:[],permissionProof:[]});assert.equal(noKnowledge.facts.length,0);
 await grant(s,[r],c,d);assert.equal(s.facts.length,1,JSON.stringify(s.evidenceQuarantine));
 const f=s.facts[0];assert.equal(f.profileOwner,owner);assert.equal(f.text,d.replacement);assert.deepEqual(f.knows,['Player']);assert.deepEqual(f.source,c.source);
});

test('old Cyrillic facet and newer Latin facet share one proven NPC card but do not erase source history',async()=>{
 const {importNomina}=await import('../lib/nomina.js');
 const s=mem(),owner='Нора Вейл',q1=owner+' has dark hair.',q2=owner+' now has copper hair.';
 const rs=[build(0,q1,marker(owner,'appearance','hair',q1,q1)),build(1,q2,marker(owner,'appearance','hair',q2,q2))];
 await run(s,rs,{type:'evidence-batch',kind:'both',origin:'model',from:1,to:1,items:[]});await grant(s,rs,s.candidates[0]);assert.equal(s.facts.length,1);
 const old=structuredClone(s.facts[0]);importNomina(s,'Nora Vale — Нора Вейл');
 await run(s,rs,{type:'evidence-batch',kind:'both',origin:'model',from:2,to:2,items:[]});
 const c=s.candidates[0];assert.notEqual(c.slot,old.slot);
 const absent=structuredClone(s);await grant(absent,rs,absent.candidates[0]);assert.equal(absent.facts.length,1);
 await grant(s,rs,c,{replacement:c.text,stateProof:{message:2,quote:q2}});assert.equal(s.facts.length,2,JSON.stringify(s.evidenceQuarantine));assert.deepEqual(s.facts[0],old);
 const p=inspectNpcProfiles(s,rs).records;assert.equal(p.length,1);assert.equal(p[0].facets.filter(x=>x.status==='current').length,1);assert.equal(p[0].facets.find(x=>x.status==='current').text,q2);assert.equal(p[0].facets.find(x=>x.status==='historical').text,q1);
 const stale=structuredClone(s);stale.entities[0].canonicalByUser=false;assert.equal(inspectNpcProfiles(stale,rs).records.length,2);
});

test('glued meanwhile closer restores player-scene evidence only after the actual delimiter',async()=>{
 const {validProfileOriginal,profileSlot}=await import('../lib/npc-profiles.js');
 const hidden='Daniel West privately hides a red vest.';
 const witnessed='Daniel West addressed Player in a formal voice.';
 const text='Player waited.\n[MEANWHILE - office]\n'+hidden+' "Goodbye?"[MEANWHILE - END]\n'+witnessed;
 const r=row(0,'<ru>'+text+'</ru>');
 const f={kind:'anima',category:'condition',scope:'current',slot:profileSlot('Daniel West','Player','voice','formal-delivery')};
 assert.equal(validProfileOriginal(f,r,hidden),false);
 assert.equal(validProfileOriginal(f,r,witnessed),true);
 assert(r.mes.includes('?"[MEANWHILE - END]'));
});
