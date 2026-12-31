import test from 'node:test';
import assert from 'node:assert/strict';
import {buildAstralFocus} from '../lib/astral-focus.js';
import {memoryRecallQuery} from '../lib/spectrum-core.js';
const row=(id,mes,extra={})=>({mes,_memoryRef:{id,hash:id+'-hash'},...extra});
const fact=(id,source,quote,text,extra={})=>({id,kind:'genesis',category:'object',scope:'current',source:{id:source,hash:source+'-hash'},quote,text,hidden:false,knows:[],...extra});
test('focus follows latest NPC action and scene rather than a vague user reply or stale location',()=>{
 const rows=[row('old','<mobile_header location="Greenhouse"/><ru>Irrelevant emerald cauldron.</ru><en>Emerald cauldron.</en>'),row('new','<mobile_header location="Library" atmosphere="Rain"/><ru>Ominis touched the mint packet in his pocket.</ru><en>The mint packet was a gift.</en>'),row('system','FORBIDDEN_METADATA',{is_system:true}),row('excluded','EXCLUDED_CUE',{extra:{excludeFromContext:true}})];
 const focus=buildAstralFocus(rows,'What is it?');
 assert.match(focus.query,/mint packet/);assert.match(focus.query,/Library/);assert.doesNotMatch(focus.query,/Greenhouse|emerald|FORBIDDEN_METADATA|EXCLUDED_CUE|mobile_header/);assert(focus.diagnostics.sceneBoundary);
 assert.equal(memoryRecallQuery(rows,'What is it?'),focus.query);
});
test('focus only expands verified relevant public facts and latest Anima',()=>{
 const rows=[row('a','The amber lantern belonged to a sailor.'),row('b','The lantern was lost.'),row('c','The lantern was found.'),row('d','A letter remained sealed.'),row('e','<ru>He examined the amber lantern.</ru><en>He examined the amber lantern.</en>')];
 const memory={facts:[fact('gift','a','amber lantern','The amber lantern belonged to a sailor.'),fact('hidden','a','amber lantern','The amber lantern hid a secret ruby.',{hidden:true}),fact('stale','a','amber lantern','The amber lantern concealed a false diamond.',{source:{id:'a',hash:'wrong'}}),fact('past','b','lantern was lost','The amber lantern was lost.',{kind:'anima',category:'condition',slot:'condition:lantern'}),fact('current','c','lantern was found','The amber lantern was found.',{kind:'anima',category:'condition',slot:'condition:lantern'}),fact('unrelated','d','letter remained sealed','A letter remained sealed.',{category:'obligation'})],entities:[]};
 const focus=buildAstralFocus(rows,'Examine the amber lantern.',memory);
 assert(focus.diagnostics.factHints>=1);assert.match(focus.query,/amber lantern was found/);assert.doesNotMatch(focus.query,/secret ruby|false diamond/);
 // Old raw messages may still be legitimate scene history; the active Anima hint is not duplicated.
 assert(focus.diagnostics.factHints<=3);assert(focus.query.length<=3000);
});
test('focus stays compact and ignores unsupported facts and private knowledge',()=>{
 const rows=[row('x','<ru>'+('A silver key. '.repeat(2000))+'</ru><en>Silver key.</en>')];
 const memory={facts:[fact('p','x','silver key','A silver key was promised to Raven.',{category:'obligation',knows:['Raven']}),fact('bad','x','missing quote','A silver key concealed a sapphire.')],entities:[]};
 const f=buildAstralFocus(rows,'The silver key?',memory);assert.equal(f.diagnostics.factHints,0);assert(f.query.length<=3000);
});


test('Constellation recall follows one verified public edge without recursively expanding it',async()=>{
 const {emptyMemory,memoryAction}=await import('../lib/memory-core.js');
 const rows=[
  row('a','<mobile_header location="Old workshop"/><ru>The amber lantern was entrusted to the sailor.</ru>'),
  row('b','<mobile_header location="Old workshop"/><ru>A brass compass was exchanged for passage.</ru>'),
  row('c','<mobile_header location="Old workshop"/><ru>A paper crane was folded.</ru>'),
  row('w','<mobile_header location="Old workshop"/><ru>The exchange was documented: the amber lantern was pledged alongside the brass compass, and the compass was wrapped with the paper crane.</ru>'),
  row('now','<mobile_header location="Library"/><ru>She examined the amber lantern.</ru>')
 ];
 const facts=[fact('lantern','a','amber lantern','The amber lantern was entrusted to the sailor.'),fact('compass','b','brass compass','A brass compass was exchanged for passage.'),fact('crane','c','paper crane','A paper crane was folded.'),fact('witness','w','The exchange was documented: the amber lantern was pledged alongside the brass compass, and the compass was wrapped with the paper crane.','The exchange was documented.',{category:'event'})];
 const refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(r=>r._memoryRef.id===ref.id);
 let state={...emptyMemory(),mode:'chronicle',facts};
 state=await memoryAction(state,{type:'stable-link',kind:'related',from:'lantern',to:'compass',evidence:'witness'},refs,read);
 state=await memoryAction(state,{type:'stable-link',kind:'related',from:'compass',to:'crane',evidence:'witness'},refs,read);
 const [link,next]=state.memoryLinks;
 const focus=buildAstralFocus(rows,'Examine the amber lantern.',{facts:state.facts,entities:[],memoryLinks:[link,next]});
 assert.equal(buildAstralFocus(rows,'Examine the amber lantern.',{facts:state.facts,entities:[],memoryLinks:[{kind:'related',from:'lantern',to:'compass',evidence:'witness'}]}).diagnostics.associatedHints,0,'unreviewed links must not retrieve facts');
 assert.match(focus.query,/brass compass/);assert.doesNotMatch(focus.query,/paper crane/);
 assert.equal(focus.diagnostics.associatedHints,1);
 assert.deepEqual(focus.diagnostics.associationKinds,['verified-link']);
 assert(focus.diagnostics.factHints<=3);assert(focus.query.length<=3000);
 for(const changed of [
  state.facts.map(f=>f.id==='witness'?{...f,hidden:true}:f),
  state.facts.map(f=>f.id==='witness'?{...f,source:{...f.source,hash:'invalid'}}:f),
  state.facts.map(f=>f.id==='compass'?{...f,scope:'alternate'}:f),
  state.facts.map(f=>f.id==='compass'?{...f,hidden:true}:f),
  state.facts.map(f=>f.id==='compass'?{...f,historyOnly:true}:f)
 ]){
  const result=buildAstralFocus(rows,'Examine the amber lantern.',{facts:changed,entities:[],memoryLinks:[link]});
  assert.doesNotMatch(result.query,/brass compass/);assert.equal(result.diagnostics.associatedHints,0);
 }
 for(const kind of ['reveals','contradicts']){
  const result=buildAstralFocus(rows,'Examine the amber lantern.',{facts:state.facts,entities:[],memoryLinks:[{...link,kind}]});
  assert.doesNotMatch(result.query,/brass compass/);
 }
});

test('two unique participants recall a relationship without guessing from one name',()=>{
 const rows=[
  row('a','<mobile_header location="Old workshop"/><ru>Raven and Morgan became rivals.</ru>'),
  row('now','<mobile_header location="Library"/><ru>Raven approached Morgan.</ru>')
 ];
 const entities=[{id:'r',en:'Raven',ru:'Рейвен',source:{id:'a',hash:'a-hash'},quote:'Raven'},{id:'m',en:'Morgan',ru:'Морган',source:{id:'a',hash:'a-hash'},quote:'Morgan'}];
 const facts=[fact('rivalry','a','Raven and Morgan became rivals.','Raven and Morgan became rivals.',{category:'relationship'})];
 const focus=buildAstralFocus(rows,'Raven and Morgan.',{facts,entities});
 assert.match(focus.query,/became rivals/);
 const alone=buildAstralFocus([rows[0],row('now','<mobile_header location="Library"/><ru>Raven waited.</ru>')],'Raven.',{facts,entities});
 assert.equal(alone.diagnostics.factHints,0);
 const ambiguous=buildAstralFocus(rows,'Raven and Morgan.',{facts,entities:[...entities,{...entities[0],id:'r2',ru:'Другой'}]});
 assert.equal(ambiguous.diagnostics.factHints,0);
});


test('Anticipatory Recall uses explicit narrative calendar and active public obligation only',()=>{
 const rows=[
  row('a','Raven promised to deliver the sapphire pendant on September 8.'),
  row('now','<mobile_header location="Library" date="Сб, 6 | Сен 1890"/><ru>Raven waited quietly.</ru>')
 ];
 const entities=[{id:'r',en:'Raven',ru:'Рейвен',source:{id:'a',hash:'a-hash'},quote:'Raven'}];
 const f=fact('promise','a','Raven promised to deliver','Raven promised to deliver the sapphire pendant.',{kind:'anima',category:'obligation',slot:'obligation:pendant',due:'1890-09-08'});
 const focus=buildAstralFocus(rows,'Raven.',{facts:[f],entities});
 assert.equal(focus.diagnostics.anticipatedHints,1);assert.match(focus.query,/sapphire pendant/);
 for(const changed of [{due:'1890-09-09'},{due:'1890-09-05'},{due:'tomorrow'},{due:'1890-09-31'},{hidden:true},{historyOnly:true,lifecycle:'fulfilled'},{source:{id:'a',hash:'bad'}},{scope:'alternate'}]){
  const result=buildAstralFocus(rows,'Raven.',{facts:[{...f,...changed}],entities});
  assert.equal(result.diagnostics.anticipatedHints,0,JSON.stringify(changed));
 }
 const noDate=[rows[0],row('now','<mobile_header location="Library"/><ru>Raven waited quietly.</ru>')];
 assert.equal(buildAstralFocus(noDate,'Raven.',{facts:[f],entities}).diagnostics.anticipatedHints,0);
 const closed=fact('closed','now','Raven waited quietly.','Raven waited quietly.',{kind:'anima',category:'obligation',slot:f.slot,historyOnly:true,lifecycle:'fulfilled'});
 assert.equal(buildAstralFocus(rows,'Raven.',{facts:[f,closed],entities}).diagnostics.anticipatedHints,0);
});

test('Memory Inertia keeps only a source-verified cue across an adjacent same-day scene',()=>{
 const old=row('a','<mobile_header location="Workshop" date="1890-09-06"/><ru>Raven received a sapphire pendant.</ru>');
 const prior=row('b','<mobile_header location="Garden" date="1890-09-06"/><ru>Raven examined the sapphire pendant.</ru>');
 const current=row('now','<mobile_header location="Library" date="1890-09-06"/><ru>Raven waited quietly.</ru>');
 const entities=[{id:'r',en:'Raven',ru:'Рейвен',source:{id:'a',hash:'a-hash'},quote:'Raven'}];
 const f=fact('gift','a','Raven received a sapphire pendant.','Raven received a sapphire pendant.');
 const memory={facts:[f],entities};
 const focus=buildAstralFocus([old,prior,current],'Raven.',memory);
 assert.equal(focus.diagnostics.inertiaHints,1);assert.match(focus.query,/received a sapphire pendant/);
 for(const replacement of [
  row('now','<mobile_header location="Library" date="1890-09-07"/><ru>Raven waited quietly.</ru>'),
  row('now','<mobile_header location="Library" date="1890-09-06"/><ru>\n[FLASHBACK: Earlier]\nRaven waited quietly.</ru>'),
  row('now','<mobile_header location="Library" date="1890-09-06"/><ru>Morgan waited quietly.</ru>'),
  row('now','<mobile_header location="Library"/><ru>Raven waited quietly.</ru>')
 ]){
  assert.equal(buildAstralFocus([old,prior,replacement],'',{facts:[f],entities}).diagnostics.inertiaHints,0,replacement.mes);
 }
 assert.equal(buildAstralFocus([old,prior,current],'Raven.',{facts:[{...f,hidden:true}],entities}).diagnostics.inertiaHints,0);
 assert.equal(buildAstralFocus([old,prior,current],'Raven.',{facts:[{...f,source:{id:'a',hash:'bad'}}],entities}).diagnostics.inertiaHints,0);
 const later=Array.from({length:9},(_,i)=>row('later'+i,'<mobile_header location="Library" date="1890-09-06"/><ru>Raven waited quietly.</ru>'));
 assert.equal(buildAstralFocus([old,prior,current,...later],'Raven.',memory).diagnostics.inertiaHints,0);
 assert(focus.query.length<=3000);assert(focus.diagnostics.factHints<=3);
});


test('Celestial motif edges require distinct verified sources, literal objects and unique participants',()=>{
 const rows=[
  row('a','<mobile_header location="Workshop"/><ru>Raven received a brass compass after the shipwreck.</ru>'),
  row('b','<mobile_header location="Garden"/><ru>Raven polished the brass compass before departure.</ru>'),
  row('now','<mobile_header location="Library"/><ru>Raven remembered the shipwreck.</ru>')
 ];
 const entities=[{id:'r',en:'Raven',ru:'Рейвен',source:{id:'a',hash:'a-hash'},quote:'Raven'}];
 const motif={en:'brass compass',ru:'латунный компас',role:'keepsake',participants:['Raven']};
 const a=fact('gift','a','Raven received a brass compass after the shipwreck.','Raven received a brass compass after the shipwreck.',{message:1,resonance:{motifs:[{...motif,refs:[1]}]}});
 const b=fact('ritual','b','Raven polished the brass compass before departure.','Raven polished the brass compass before departure.',{message:2,resonance:{motifs:[{...motif,refs:[2]}]}});
 const result=buildAstralFocus(rows,'Raven remembered the shipwreck.',{facts:[a,b],entities});
 assert.equal(result.diagnostics.motifNodes,2);
 assert.match(result.query,/polished the brass compass/);
 assert.deepEqual(result.diagnostics.associationKinds,['motif-constellation']);
 for(const changed of [
  {...b,hidden:true},{...b,scope:'dream'},{...b,source:{id:'b',hash:'bad'}},
  {...b,resonance:{motifs:[{...motif,en:'imaginary pearl',refs:[2]}]}},
  {...b,resonance:{motifs:[{...motif,participants:['Unknown'],refs:[2]}]}}
 ]){
  const x=buildAstralFocus(rows,'Raven remembered the shipwreck.',{facts:[a,changed],entities});
  assert.equal(x.diagnostics.motifNodes,0);
  assert(!x.diagnostics.associationKinds.includes('motif-constellation'));
 }
 assert.equal(buildAstralFocus(rows,'Raven remembered the shipwreck.',{facts:[a,b],entities:[...entities,{...entities[0],id:'r2'}]}).diagnostics.motifNodes,0);
});

test('Living Continuity uses a decaying source-local window and stops at explicit discontinuities',()=>{
 const scene=(id,body)=>row(id,'<mobile_header location="Library" date="1890-09-06"/><ru>'+body+'</ru>');
 const older=scene('old','Raven examined the sapphire pendant.');const newer=scene('new','Morgan unfolded the crimson letter.');const now=scene('now','They waited quietly.');
 const result=buildAstralFocus([older,newer,now],'Go on.');
 assert.equal(result.continuity.length,2);assert.match(result.continuity[0].text,/crimson letter/);assert.match(result.continuity[1].text,/sapphire pendant/);
 assert(result.continuity[0].weight>result.continuity[1].weight);
 assert.equal(buildAstralFocus([older,newer,now],'[TIMESKIP - Tomorrow]').continuity.length,0);
 assert.equal(buildAstralFocus([older,newer,scene('cut','[FLASHBACK⠀-⠀Earlier]\nThey waited.')],'').continuity.length,0);
 assert.equal(buildAstralFocus([older,newer,row('other','<mobile_header location="Garden"/><ru>They waited quietly.</ru>')],'').continuity.length,0);
 const later=Array.from({length:9},(_,i)=>scene('later'+i,'They discussed the ordinary weather '+i+'.'));
 assert(!buildAstralFocus([older,newer,now,...later],'').continuity.some(c=>/pendant|crimson/.test(c.text)));
 assert(!buildAstralFocus([older,now],'').continuity.some(c=>/crimson/.test(c.text)));
});

test('narrative calendar parses explicit dates, not ambiguous or invalid deadlines',async()=>{
 const {storyDay}=await import('../lib/narrative-calendar.js');
 const day=storyDay('1890-09-11');assert(Number.isSafeInteger(day));
 for(const date of ['Чт, 11 | Сен 1890','Thursday, September 11, 1890','Thursday morning, September 11, 1890','Thursday, September 11, 1890 (lunch)','11 сентября 1890','11 Sep 1890'])assert.equal(storyDay(date),day,date);
 for(const date of ['Thursday after Herbology','tomorrow','Winter solstice (December 1890)','September 31, 1890','Wednesday, September 11, 1890','September 11','September 11, 1890 (or later)'])assert.equal(storyDay(date),null,date);
 const rows=[row('now','<mobile_header location="Library" date="Чт, 11 | Сен 1890"/><ru>Raven waited.</ru>')];
 assert.equal(buildAstralFocus(rows,'Raven.').calendar.day,day);
 assert.equal(buildAstralFocus(rows,'[TIMESKIP - Tomorrow]').calendar.day,null);
 assert.equal(buildAstralFocus([...rows,row('next','<ru>Raven waited.</ru>')],'').calendar.day,null);
});

test('forward timeskip retains explicit final header date and finds participants before the prose tail',()=>{
 const rows=[row('source','Raven Morgan Ирис'),row('before','<mobile_header location="Library" date="1890-09-11"/><ru>Raven waited.</ru>'),row('now','<mobile_header location="Hall" date="Пт, 12 | Сен 1890"/><ru>Raven waited.\n[TIMESKIP - HOUR LATER]\nMorgan and Ирис arrived.\n'+('The corridor was quiet. '.repeat(100))+'</ru><en>Raven was in the earlier scene.</en>')];
 const entities=[{id:'r',en:'Raven',ru:'Рейвен',source:{id:'source',hash:'source-hash'},quote:'Raven'},{id:'m',en:'Morgan',ru:'Морган',source:{id:'source',hash:'source-hash'},quote:'Morgan'},{id:'i',en:'Iris',ru:'Ирис',source:{id:'source',hash:'source-hash'},quote:'Ирис'}];
 const p=buildAstralFocus(rows,'',{facts:[],entities});
 assert.equal(p.diagnostics.entities,2);assert(p.diagnostics.storyDateKnown);assert.equal(p.calendar.day,Date.UTC(1890,8,12)/86400000);
 assert.match(p.query,/Morgan/);assert.match(p.query,/Iris/);assert.doesNotMatch(p.query,/Raven/);
 assert.equal(p.continuity.length,0);
 const flash=buildAstralFocus([...rows.slice(0,-1),row('flash',rows.at(-1).mes.replace('TIMESKIP','FLASHBACK'))],'',{facts:[],entities});
 assert.equal(flash.calendar.day,null);
});

test('delegated send and regeneration preserve tomorrow’s prospective search cues without Awakening',()=>{
 const rows=[
  row('a','The flying inspection was scheduled for September 7.'),
  row('now','<mobile_header location="Dormitory" date="1890-09-06"/><ru>The student went to sleep.</ru>')
 ];
 const f=fact('inspection','a','The flying inspection was scheduled','The flying inspection is scheduled for September 7.',{kind:'anima',category:'obligation',slot:'obligation:flying_inspection',due:'1890-09-07'});
 const memory={facts:[f],entities:[],stableConfig:{awakening:false}};
 const send=buildAstralFocus(rows,'.',memory);
 const swipe=buildAstralFocus([...rows,row('dot','.',{is_user:true})],'',memory);
 assert.equal(send.diagnostics.prospectiveHints,1);
 assert.equal(swipe.diagnostics.prospectiveHints,1);
 assert.equal(swipe.denseCues.background[0],send.denseCues.background[0]);
 assert.match(swipe.denseCues.background[0],/flying inspection/);
 assert.equal(buildAstralFocus(rows,'',memory).diagnostics.prospectiveHints,0);
 assert.equal(buildAstralFocus([...rows,row('dot','.',{is_user:true})],'Stay here.',memory).diagnostics.prospectiveHints,0);
 assert.equal(buildAstralFocus([...rows,row('dot','.',{is_user:true}),row('next','<mobile_header location="Dormitory" date="1890-09-06"/><ru>The student woke up.</ru>')],'',memory).diagnostics.prospectiveHints,0);
});

test('calendar recognizes diverse explicit native header spellings without guessing ambiguous date order',async()=>{
 const {storyDay,obligationDay}=await import('../lib/narrative-calendar.js');
 const day=storyDay('2005-02-07');
 for(const date of ['7 февраля 2005, понедельник','Пн. 7 фев. 2005 г.','Monday, February 7th, 2005','07.02.2005','2005/2/7','Monday 02/07/2005','Monday 07/02/2005','7-го февраля 2005 года','2005年2月7日(月)','Mon · 7-Feb-2005','February 7, 2005 (Monday)','Monday, 2005-02-07 (evening)','7 Feb 2005'])assert.equal(storyDay(date),day,date);
 for(const date of ['07/02/2005','03/04/05','2005/02-07','7 февраля 2005, вторник','2005年2月7日(火)','Monday 31/02/2005','Tuesday, February 7, 2005','Monday, February 7, 2005, Wednesday','February 7, 2005 or later','7 февраля'])assert.equal(storyDay(date),null,date);
 for(const due of ['Monday, February 7th, 2005, 5:30–6:00 PM','07.02.2005 в 17:30','2005-02-07 at 17:30'])assert.equal(obligationDay({category:'obligation',due,text:'Explicit agreed duty.'}),day,due);
});

test('saved user turn remains the primary topic for regenerate and reply, like ordinary send',()=>{
 const rows=[row('npc','<mobile_header location="Kitchen" date="2005-02-15"/><ru>Beatrice talked about tea and the book.</ru>')];
 const draft='Мне нравятся старинные платья, воротнички и длинные рукава.';
 const send=buildAstralFocus(rows,draft),swipe=buildAstralFocus([...rows,row('user',draft,{is_user:true})],'');
 assert.equal(swipe.denseCues.primary,send.denseCues.primary);
 assert.match(swipe.query,/воротнички/);
 assert.equal(buildAstralFocus([...rows,row('user',draft,{is_user:true})],'Напиши о книге.').denseCues.primary,'Напиши о книге.');
 assert.equal(buildAstralFocus([...rows,row('user','.',{is_user:true})],'').denseCues.primary,buildAstralFocus(rows,'.').denseCues.primary);
 const shift=buildAstralFocus([...rows,row('shift','[FLASHBACK - earlier]\nВоротнички.',{is_user:true})],'');
 assert.deepEqual(shift.denseCues.background,[]);
 assert.equal(shift.calendar.day,null);
});

test('archive NPC fallback only uses adjacent observed scene, never older cues or explicit scene changes',()=>{
 const rows=[row('npc','<mobile_header location="Kitchen" date="2005-02-15"/><ru>Beatrice discussed the indigo blazer and ornate collar.</ru>')];
 const reply='Расскажи подробнее.';
 assert.match(buildAstralFocus(rows,reply).archiveNpcCue,/indigo blazer/);
 assert.match(buildAstralFocus([...rows,row('user',reply,{is_user:true})],'').archiveNpcCue,/indigo blazer/);
 assert.equal(buildAstralFocus(rows,'.').archiveNpcCue,'');
 assert.equal(buildAstralFocus(rows,'[LOCATION CHANGE - Library]\nРасскажи подробнее.').archiveNpcCue,'');
 assert.equal(buildAstralFocus([...rows,row('moved','[LOCATION CHANGE - Library]\nРасскажи подробнее.',{is_user:true})],'').archiveNpcCue,'');
 assert.equal(buildAstralFocus(rows,'[FLASHBACK - Yesterday]\nРасскажи подробнее.').archiveNpcCue,'');
 assert.equal(buildAstralFocus([...rows,row('older-user','First.',{is_user:true}),row('newer-user',reply,{is_user:true})],'').archiveNpcCue,'');
});

test('dictionary input prioritizes the current observed turn without expanding or reordering ordinary focus',async()=>{
 const {memoryLinguisticQuery}=await import('../lib/spectrum-core.js');
 const {recallWindows}=await import('../lib/linguistic-precision.js');
 const now=row('now','<mobile_header location="Library"/><ru>'+('Raven inspected a shelf of old books. '.repeat(25))+'The brass compass was by the lamp.</ru>');
 const rows=[row('old','<mobile_header location="Greenhouse"/><ru>Raven concealed the emerald cauldron.</ru>'),now];
 const draft='Рейвен, кто выиграл приз за рисунок?';
 for(const [rs,turn] of [[rows,draft],[[...rows,row('player',draft,{is_user:true})],'']]){
  const normal=memoryRecallQuery(rs,turn),dict=memoryLinguisticQuery(rs,turn);
  assert.equal(dict.length,normal.length);
  assert(dict.endsWith(draft));
  assert.equal(recallWindows(dict)[0].text,draft.slice(0,-1));
  assert.deepEqual(dict.split('\n').sort(),normal.split('\n').sort());
  assert.equal(memoryRecallQuery(rs,turn),buildAstralFocus(rs,turn).query);
  assert.doesNotMatch(dict,/emerald cauldron/);
 }
 // Delegated turns should prioritize the immediately preceding NPC, with
 // no metadata or a generated fact becoming the primary query.
 for(const [rs,turn] of [[rows,'.'],[[...rows,row('player','.',{is_user:true})],'']]){
  const normal=memoryRecallQuery(rs,turn),dict=memoryLinguisticQuery(rs,turn);
  const primary=buildAstralFocus(rs,turn).denseCues.primary;
  assert(primary.includes('brass compass'));assert(dict.endsWith(primary));
  assert.equal(dict.length,normal.length);assert.deepEqual(dict.split('\n').sort(),normal.split('\n').sort());
 }
});

test('dictionary still resolves the foreground at its fixed window budget with a long preceding scene',async()=>{
 const {memoryLinguisticQuery}=await import('../lib/spectrum-core.js');
 const {createLocalLinguistics,linguisticShard}=await import('../lib/linguistic-local.js');
 const {archiveHandProjection}=await import('../lib/stable-memory.js');
 const {estimate}=await import('../lib/spectrum-core.js');
 const rows=[row('now','<mobile_header location="Library"/><ru>'+Array.from({length:11},(_,i)=>'Raven observes the window, shelf, curtains, table and floor in section '+i+'.').join(' ')+'</ru>')];
 const cue='Рейвен, куда делась астролябия?';
 const lex=()=>createLocalLinguistics({verifyInstall:false,readJSON:async path=>{
  if(path==='manifest.json')return {schema:1,ruTerms:1,enTerms:0};
  return path==='ru/'+linguisticShard('астролябия')+'.json'?{'астролябия':[1,[['1','n','navigation instrument',['астролябия'],['astrolabe']]]]}:{};
 },morph:async()=>w=>[{lemma:w,pos:'N',score:1}]});
 const previous=await lex().prepare(memoryRecallQuery(rows,cue)),fixed=await lex().prepare(memoryLinguisticQuery(rows,cue));
 assert(!previous.anchors.some(a=>a.word==='астролябия'&&a.variants.some(v=>v.term==='astrolabe')));
 assert(fixed.anchors.some(a=>a.word==='астролябия'&&a.variants.some(v=>v.term==='astrolabe')));
 assert(fixed.windows.length<=6);assert(fixed.status.attemptsThisQuery<=96);
 const detail='Raven placed the old brass astrolabe beside a ceramic bowl before leaving the library [m1].';
 const text='# Narrative Chronicle\n\n- **E1 (Monday)**: '+detail+'\n\n# Hidden Knowledge\n\n- Raven privately concealed a coded note [m2].';
 const v={id:'volume',title:'History',text,from:1,to:2,source:[{id:'m1',hash:'h1'},{id:'m2',hash:'h2'}]};
 const entities=[{id:'r',en:'Raven',ru:'Рейвен'}];
 const pull=(primary,linguistic)=>archiveHandProjection({stableConfig:{living:true}},[{v,start:0,end:2}],new Map(),estimate,{primary,sceneText:'Рейвен стоит в библиотеке.',entities,linguistic}).cards.filter(c=>c.archiveFragment);
 assert(!pull(cue,previous).some(c=>c.f.text===detail));
 const result=pull(cue,fixed);assert(result.some(c=>c.f.text===detail));
 assert(result.every(c=>c.f.hidden&&c.f.knows.length===0));
 assert(!pull('Рейвен, чай будешь?',fixed).some(c=>c.f.text===detail));
});

test('focus excludes private or retired facts from lexical expansion without resurrecting earlier mutable slots',()=>{
 const rows=[row('old','<mobile_header location="Workshop"/><ru>The amber lantern was on the workshop shelf.</ru>'),row('new','<mobile_header location="Workshop"/><ru>The amber lantern was locked away.</ru>'),row('now','<mobile_header location="Library"/><ru>The sailor checks the workshop for the amber lantern.</ru>')];
 const before=fact('before','old','amber lantern was on','The amber lantern was on the workshop shelf.',{kind:'anima',category:'object',slot:'object:lantern'});
 const after=fact('after','new','amber lantern was locked','The amber lantern was locked away.',{kind:'anima',category:'object',slot:before.slot});
 const draft='Where is the amber lantern in the workshop?';
 const baseline=buildAstralFocus(rows,draft,{facts:[before,after]});
 assert.match(baseline.query,/locked away/);assert.doesNotMatch(baseline.query,/on the workshop shelf/);
 for(const next of [{...after,hidden:true,knows:['Sailor']},{...after,historyOnly:true},{...after,source:{id:'new',hash:'wrong'}}]){
  const focus=buildAstralFocus(rows,draft,{facts:[before,next]});
  assert.equal(focus.diagnostics.factHints,0);assert.doesNotMatch(focus.query,/workshop shelf/);
 }
});
