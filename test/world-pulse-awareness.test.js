import test from 'node:test';
import assert from 'node:assert/strict';
import {replayAnima,animaPrompt,audienceGuard} from '../lib/world-pulse/anima.mjs';
import {projectWorldPulse} from '../lib/world-pulse/adapter.mjs';
import {REVIEW_GUIDANCE} from '../lib/world-pulse/aeterna.mjs';
const row=(prose,ops)=>({mes:'<ru>'+prose+'</ru>\n<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n<en><details closed><summary>recap</summary>'+prose+'</details></en>'});
const memory={mode:'chronicle',recent:1,facts:[],volumes:[]};
const mixedText='Ivy photographed Bea in Evan’s scarf.';
const add=(id,text,known,scope='KNOWN',kind='knowledge')=>({op:'ADD',id,text,known,scope,kind});
const mixed=()=>row('Ivy took a photograph of Bea wearing a scarf.',[add('ivy_photo',mixedText,['Ivy','Bea'])]);
test('mixed observational ownership is redacted, not permanently lost or rewritten',()=>{
 const source=mixed(),journal=replayAnima([source]);
 assert.deepEqual(journal.active[0].known,['Ivy','Bea']);
 assert.equal(journal.active[0].text,mixedText);
 const p=projectWorldPulse([source],memory);
 const r=p.audienceAnchors[0];
 assert.equal(p.diagnostics.audienceDeferred,1);
 assert.equal(r.text,mixedText);assert.deepEqual(r.known,[]);assert.equal(r.scope,'UNSPECIFIED');assert.equal(r.source,0);assert.equal(r.created,0);assert.equal(r.audienceDeferred,true);
 assert.match(p.base,/"id":"ivy_photo"[^\n]+"scope":"KNOWN","known":\["Ivy","Bea"\][^\n]*"audienceWarning"/);
 assert.match(p.base,/Ivy photographed Bea in a scarf/);assert.doesNotMatch(p.base,/Evan’s scarf/);
 const compact=animaPrompt(journal,{compactActive:true});
 assert.match(compact,/Ownership omitted/);assert.match(compact,/\["Ivy","Bea"\]/);assert.doesNotMatch(compact,/Evan’s scarf/);
 assert.match(source.mes,/"known":\["Ivy","Bea"\]/);
 assert.match(p.base,/each listed knower must know EVERY qualifier/);
 assert.match(REVIEW_GUIDANCE,/Witnessing or photographing a scarf does not establish knowledge/);
});
test('split claims preserve exact audiences and valid possessive disclosures remain intact',()=>{
 const image='Ivy photographed Bea wearing a scarf.',ownership='The wool scarf belongs to Evan.';
 const source=row(image+' Evan and Bea knew it belonged to him.',[add('ivy_photo',image,['Ivy','Bea']),add('scarf_custody',ownership,['Evan','Bea'],'HIDDEN','item')]);
 const p=projectWorldPulse([source],memory);
 assert.equal(p.diagnostics.audienceDeferred,0);
 assert.deepEqual(p.audienceAnchors.map(r=>r.known),[['Ivy','Bea'],['Evan','Bea']]);
 const disclosed={text:"Evan told Bea about Ada's lost keys.",known:['Evan','Bea'],scope:'KNOWN'};
 assert.equal(audienceGuard(disclosed),disclosed);
 const own={text:"Evan saw Evan's scarf.",known:['Evan'],scope:'KNOWN'};
 assert.equal(audienceGuard(own),own);
});
test('edited or switched source and explicit alternate branch cannot leave stale active audience anchors',()=>{
 const source=mixed(),replacement=row('Ivy photographed Bea wearing a scarf.',[add('ivy_photo','Ivy photographed Bea wearing a scarf.',['Ivy'])]);
 const selected={...replacement,swipes:[source.mes,replacement.mes],swipe_id:1};
 assert.equal(projectWorldPulse([selected],memory).diagnostics.audienceDeferred,0);
 assert.deepEqual(projectWorldPulse([selected],memory).audienceAnchors[0].known,['Ivy']);
 const mismatch={...source,swipes:[source.mes,replacement.mes],swipe_id:1};
 assert.equal(projectWorldPulse([mismatch],memory).audienceAnchors.length,0);
 const alternate=row('An alternate story began.',[{op:'BRANCH',id:'alternate'}]);
 assert.equal(projectWorldPulse([source,alternate],memory).audienceAnchors.length,0);
 const returnMain=row('The main story resumed.',[{op:'BRANCH',id:'main'}]);
 assert.equal(projectWorldPulse([source,alternate,returnMain],memory).audienceAnchors.length,1);
});
test('superseded hidden mixed row remains history but no historical permissions delivered',()=>{
 const source=row('Ivy photographed Bea wearing a scarf.',[add('ivy_photo',mixedText,['Ivy','Bea'],'HIDDEN')]);
 const later=row('Ivy photographed Bea wearing a scarf.',[{op:'CORRECT',id:'ivy_photo',text:'Ivy photographed Bea wearing a scarf.',evidence:[{ref:1,quote:'Ivy photographed Bea wearing a scarf.',sourceKind:'original'}]}]);
 const journal=replayAnima([source,later]);
 assert.equal(journal.errors.length,0);assert.equal(journal.protectedHistory.length,1);
 assert.deepEqual(journal.protectedHistory[0].known,['Ivy','Bea']);
 const p=projectWorldPulse([source,later],memory);
 const historical=p.audienceAnchors.find(r=>r.text===mixedText);
 assert.equal(historical.scope,'HIDDEN');assert.deepEqual(historical.known,[]);
 assert.match(p.base,/Historical \/ other-branch HIDDEN evidence/);
});
test('identical reviewed full-claim permission proof permits the existing audience only at its source',()=>{
 const prose='Evan identified his own scarf to Ivy, who then photographed Bea in it.';
 const source={...row(prose,[add('ivy_photo',mixedText,['Ivy'])]),_memoryRef:{id:'source',hash:'hash'}};
 const fact={kind:'genesis',category:'event',scope:'current',text:mixedText,quote:prose,source:{id:'source',hash:'hash'},hidden:true,knows:['Ivy'],permissionProof:[{name:'Ivy',source:{id:'source',hash:'hash'},quote:prose}]};
 const project=(f,rows=[source])=>projectWorldPulse(rows,{...memory,facts:[f]});
 assert.equal(project(fact).diagnostics.audienceDeferred,0);
 assert.deepEqual(project(fact).audienceAnchors[0].known,['Ivy']);
 assert.equal(project({...fact,permissionProof:[]}).diagnostics.audienceDeferred,1);
 assert.equal(project({...fact,text:'Ivy photographed Bea wearing a scarf.'}).diagnostics.audienceDeferred,1);
 assert.equal(project({...fact,source:{id:'source',hash:'stale'}}).diagnostics.audienceDeferred,1);
});

test('observation of a person, school premises, and explicitly reported private dialogue retain their original audiences',()=>{
 const facts=[
  {text:"Nolan told Rowan privately that Bea was inside Evan's RV during his visit, that he saw her bicycle, and fears she photographed him.",known:['Nolan','Rowan']},
  {text:"Nolan confirmed the old bicycle belongs to Bea after seeing her lock it at Oakwood's main entrance.",known:['Nolan']},
  {text:"Ada saw the bruise on Bea's neck; Cy signaled not to ask.",known:['Ada','Cy']},
  {text:"Nolan walked past Bea's locker, which Ivy noticed.",known:['Nolan','Ivy']},
  {text:"Studying Ivy's forwarded bathroom photo alongside Bea's print, Rowan decided to see whether Bea signs the form.",known:['Rowan']},
  {text:"Cy met Bea at Oakwood's bike rack and saw her off.",known:['Cy','Bea']}
 ];
 for(const data of facts){
  const entry={...data,scope:'HIDDEN'};
  assert.equal(audienceGuard(entry),entry,entry.text);
 }
});
test('compound observation keeps independent details and the declared audience while owner is removed',()=>{
 const text="Ivy saw a mark on Bea's neck, smelled tobacco on Evan's wool scarf, photographed the mark, and threatened to tell Rowan.";
 const r={id:'compound',text,known:['Ivy','Bea'],scope:'HIDDEN',status:'active'};
 const view=audienceGuard(r);
 assert.equal(view.text,"Ivy saw a mark on Bea's neck, smelled tobacco on a wool scarf, photographed the mark, and threatened to tell Rowan.");
 assert.deepEqual(view.known,r.known);assert.equal(view.scope,r.scope);
 assert.equal(r.text,text);assert.ok(view.audienceWarning);
 // The full older claim still cannot grant ownership through the Genesis anchor.
 const source=row('Ivy saw a mark and smelled tobacco on a scarf.',[add('compound',text,r.known,'HIDDEN')]);
 const p=projectWorldPulse([source],memory);
 assert.match(p.base,/smelled tobacco on a wool scarf/);assert.doesNotMatch(p.base,/Evan's wool scarf/);
 assert.equal(p.audienceAnchors[0].text,text);assert.deepEqual(p.audienceAnchors[0].known,[]);
});

test('private motivation cannot become shared knowledge merely because witnesses heard the remark',()=>{
 const raw="Jealous of Teacher Gray's attention to Bea South, Ada North spitefully told Bea South to check the noticeboard; Celia Reed and Dana Bell heard the remark.";
 // Independent source includes the outward remark, not an expressed jealousy.
 const source={...row('Ada North told Bea to check the noticeboard; Celia and Dana heard the remark.',[add('notice_remark',raw,['Ada North','Bea South','Celia Reed','Dana Bell'],'HIDDEN')]),_memoryRef:{id:'remark',hash:'source'}};
 const journal=replayAnima([source]),before=JSON.stringify(journal.active[0]);
 const guarded=audienceGuard(journal.active[0]);assert.equal(guarded.text,raw.slice(raw.indexOf(', Ada')+2));assert.deepEqual(guarded.known,journal.active[0].known);assert.match(guarded.audienceWarning,/Private motive omitted/);
 const projected=projectWorldPulse([source],memory);assert.equal(projected.audienceAnchors[0].audienceDeferred,true);assert.deepEqual(projected.audienceAnchors[0].known,[]);assert.equal(projected.audienceAnchors[0].text,raw);
 assert.match(projected.base,/Ada North spitefully told/);assert.doesNotMatch(projected.base,/Jealous of Teacher Gray/);assert.match(projected.base,/hearing a remark does not establish its private motive/);assert.equal(JSON.stringify(journal.active[0]),before);assert(source.mes.includes(raw));
});
test('motivation guard preserves own observations, explicit spoken admissions and unrelated causal context',()=>{
 const texts=[
  'Ada told Bea that she was jealous of Gray’s attention.',
  'Ada publicly admitted that she was afraid of Celia.',
  'Ada said, “Jealous of him? Not at all.”',
  'After the rain, Ada North told Bea to close the window.',
  'Jealous of Gray’s attention, Ada North privately wondered whether Bea had noticed.',
  'Ada heard Dana say he was jealous of Cora.'
 ];
 for(const text of texts){const r={text,kind:'knowledge',scope:'HIDDEN',known:['Ada North','Bea South']};assert.equal(audienceGuard(r),r,text)}
 const own={text:'Fearing a confrontation after class, Ada North warned Bea about the stairs.',scope:'HIDDEN',known:['Ada North']};assert.equal(audienceGuard(own),own);
 const mixed={...own,known:['Ada North','Bea South']};const view=audienceGuard(mixed);assert.equal(view.text,'Ada North warned Bea about the stairs.');assert.equal(audienceGuard(view),view);
 const result={text:'The task was pending.',result:'Hoping to impress the professor, Ada North handed Bea the notebook.',scope:'HIDDEN',known:['Ada North','Bea South']};assert.equal(audienceGuard(result).result,'Ada North handed Bea the notebook.');
});

test('late arrival defers the composite audience without erasing any observed event or identifying the unknown visitor',()=>{
 const raw='An unidentified visitor pushed Ada North aside and dropped the blue parcel before leaving as Bea South and Cora Reed entered the hall after the crash.';
 const source={...row('Ada North was there when the parcel fell. Bea South arrived only after the crash.',[add('parcel_incident',raw,['Ada North','Bea South'],'HIDDEN')]),_memoryRef:{id:'incident',hash:'source'}};
 const original=JSON.stringify(source),journal=replayAnima([source]),guarded=audienceGuard(journal.active[0]);
 assert.equal(guarded.text,raw);assert.deepEqual(guarded.known,[]);assert.equal(guarded.scope,'HIDDEN');
 assert.match(guarded.audienceWarning,/Partial witness: Bea South/);assert.match(guarded.audienceWarning,/Earlier participants retain what they personally experienced/);
 const p=projectWorldPulse([source],memory);assert.equal(p.diagnostics.audienceDeferred,1);
 assert.deepEqual(p.audienceAnchors[0].known,[]);assert.equal(p.audienceAnchors[0].text,raw);assert(p.audienceAnchors[0].audienceDeferred);
 assert.match(p.base,/unidentified visitor pushed Ada North/);assert.match(p.base,/late arrival may know only their own observations or an explicit later report/);
 assert.equal(JSON.stringify(source),original);assert.deepEqual(journal.active[0].known,['Ada North','Bea South']);
});

test('verified bilingual spelling identifies a late witness, but unrelated names and full reports remain untouched',()=>{
 const raw='An unidentified visitor dropped a parcel near Ада Норт as Bea South crossed the hall after the crash.';
 const source={...row('Ada saw the parcel fall; Bea arrived later.',[add('parcel_bilingual',raw,['Ада Норт','Беа Саут'],'KNOWN')]),_memoryRef:{id:'incident',hash:'source'}};
 const entities=[{id:'be-a',en:'Bea South',ru:'Беа Саут',canonicalByUser:true}];
 const p=projectWorldPulse([source],{...memory,entities});assert.match(p.base,/Partial witness: Беа Саут/);assert.equal(p.audienceAnchors[0].scope,'UNSPECIFIED');
 assert.deepEqual(p.audienceAnchors[0].known,[]);
 const ambiguous=projectWorldPulse([source],{...memory,entities:[...entities,{id:'other',en:'Bea West',ru:'Беа Саут',canonicalByUser:true}]});
 assert.equal(ambiguous.diagnostics.audienceDeferred,0);
 const unrelated={kind:'knowledge',scope:'HIDDEN',known:['Ada North','Dana West'],text:'Ada North and Dana West saw the parcel fall as Bea South entered the hall after the crash.'};assert.equal(audienceGuard(unrelated),unrelated);
 const report={kind:'knowledge',scope:'HIDDEN',known:['Ada North','Bea South'],text:'Ada North told Bea South that the parcel fell as Bea South arrived after the crash.'};assert.equal(audienceGuard(report),report);
 const firsthand={kind:'knowledge',scope:'KNOWN',known:['Ada North','Bea South'],text:'Ada North and Bea South saw the parcel fall together.'};assert.equal(audienceGuard(firsthand),firsthand);
 const aftermath={kind:'knowledge',scope:'HIDDEN',known:['Bea South'],text:'Bea South arrived after the crash and saw a blue parcel lying on the floor.'};assert.equal(audienceGuard(aftermath),aftermath);
});
