import test from 'node:test';
import assert from 'node:assert/strict';
import {conceptHits,cognitionTags,cognitionRelation,expandConcepts} from '../lib/navigator-concepts.js';
import {searchNavigator,verifiedNavigatorFacts} from '../lib/semantic-navigator.js';
import {emptyMemory,inspectNavigator,projectMemory} from '../lib/memory-core.js';
import {volumeSignature} from '../lib/stable-memory.js';
const ref=i=>({id:'r'+i,hash:'h'+i}),row=(i,mes)=>({mes,_memoryRef:ref(i)}),vol=(i,text)=>({id:'v'+i,title:'Archive '+i,text,source:[ref(i)],from:i+1,to:i+1});
const entities=[{id:'ada',en:'Ada',ru:'Ада',aliases_en:[],aliases_ru:[]},{id:'noah',en:'Noah',ru:'Ноа',aliases_en:[],aliases_ru:[]}];
test('original cognition rivals distinguish physical key from water spring; contrast never expands',()=>{
 const q=cognitionTags('ключ от замка двери'),wrong=cognitionTags('лесной ключ с водой');assert(q.has('physical key'));assert(wrong.has('water spring'));assert(cognitionRelation(q,wrong).rivals.includes('water spring'));
 assert(conceptHits('яркие вещи остаются в прошлом').has('fleeting_beauty'));assert(expandConcepts(new Set(['fleeting_beauty'])).has('nostalgia'));assert(!expandConcepts(new Set(['trust'])).has('betrayal'));
});
test('navigator returns literal passage and source range with competing sense lower',()=>{
 const volumes=[vol(0,'The guard locked the oak door with a brass key.'),vol(1,'A freshwater spring fed the forest stream.')],accepted=volumes.map((v,i)=>({v,start:i,end:i+1}));
 const n=searchNavigator({accepted,query:'Ключ от замка двери'});assert.equal(n.hits[0].volume,'v0');assert.equal(n.hits[0].text,volumes[0].text);assert.deepEqual(n.hits[0].offset,[0,volumes[0].text.length]);assert.equal(n.hits[0].scope,'unknown');assert.equal(n.hits[0].from,1);
});
test('manual graph association is retrieval only, not an automatic candidate',()=>{
 const accepted=[{v:vol(0,'She felt nostalgia.'),start:0,end:1}];
 assert(!expandConcepts(new Set(['fleeting_beauty'])).has('photography')); // Three hops; original graph deliberately stops after two.
 const manual=searchNavigator({accepted,query:'мимолетная красота'});assert(manual.hits.some(h=>h.reasons.some(r=>r.startsWith('association only:'))));
 assert.equal(searchNavigator({accepted,query:'мимолетная красота',manual:false}).hits.length,0);
});
test('explicit direction requires unique approved aliases, matching direction and exact evidence',()=>{
 const rows=[row(0,'Ada gave her trust.'),row(1,'Noah trusted Ada.'),row(2,'Future record')];
 const facts=[{id:'a',kind:'genesis',category:'relationship',scope:'current',text:'Ada → Noah: trust',quote:'Ada gave her trust.',source:ref(0),hidden:true,knows:['Ada']},{id:'b',kind:'genesis',category:'relationship',scope:'current',text:'Noah → Ada: trust',quote:'Noah trusted Ada.',source:ref(1)},{id:'stale',kind:'genesis',category:'relationship',text:'Ada → Noah: trust',quote:'Not present',source:ref(2)}];
 const verified=verifiedNavigatorFacts(facts,rows);assert.equal(verified.length,2);
 const n=searchNavigator({facts:verified,entities,query:'Ада → Ноа: доверие'});assert.deepEqual(n.hits.map(h=>h.id),['fact:a']);assert.equal(n.hits[0].hidden,true);assert.deepEqual(n.hits[0].knows,['Ada']);assert.equal(n.hits[0].quote,rows[0].mes);
 const ambiguous=searchNavigator({facts:verified,entities:[...entities,{...entities[0],id:'other'}],query:'Ада → Ноа: доверие'});assert.equal(ambiguous.hits.length,0);assert.match(ambiguous.direction,/ambiguous/);
});
test('manual scope excludes unknown passages and preserves dream label and stale-source omission',()=>{
 const rows=[row(0,'An old key'),row(1,'A dream of a key'),row(2,'Tail')],v=vol(0,'An old key');
 const facts=[{id:'dream',kind:'genesis',scope:'dream',text:'A dream of a key',quote:'A dream of a key',source:ref(1)}];
 const state={...emptyMemory(),mode:'chronicle',recent:1,volumes:[v],facts};
 const n=inspectNavigator(state,rows,'key',null,'dream');assert.deepEqual(n.hits.map(h=>h.id),['fact:dream']);assert.equal(n.hits[0].scope,'dream');
 const stale=inspectNavigator(state,[row(0,'changed'),{...rows[1],_memoryRef:{...ref(1),hash:'new'}},rows[2]].map((x,i)=>i===0?{...x,_memoryRef:{...ref(0),hash:'new'}}:x),'key');assert.equal(stale.hits.length,0);assert.equal(stale.archiveIssues[0].reason,'changed-source');
});
test('automatic navigator only changes optional volume ranking; original text and hidden mandatory facts remain',()=>{
 const text='The guard locked the oak door with a brass key. '+('Ordinary history. '.repeat(100)),v=vol(0,text),rows=[row(0,text),row(1,'Ключ от замка двери')];
 const state={...emptyMemory(),mode:'chronicle',recent:1,budget:16000,volumes:[v],capsules:[{volume:v.id,signature:volumeSignature(v),text:'An encounter.',pins:[]}],stableConfig:{enabled:true,recallBudget:4000,maxRecall:3},facts:[{id:'h',kind:'genesis',hidden:true,knows:[],text:'Narrator-only evidence',quote:'The guard',source:ref(0)}]};
 const before=JSON.stringify(state),p=projectMemory(state,rows,'','Ключ от замка двери');assert.equal(JSON.stringify(state),before);assert(p.blocks.some(x=>x.content.includes('HIDDEN · KNOWS: NONE CONFIRMED')));assert(p.optional.some(x=>x.content.includes(text)));assert(!p.optional.some(x=>x.content.includes('cognition:')));assert.equal(p.stable.navigator.matches>=1,true);
});

test('automatic direction never reverses participants or falls back on ambiguous aliases',()=>{
 const v0=vol(0,'Ada trusted Noah.'),v1=vol(1,'Noah trusted Ada.'),accepted=[{v:v0,start:0,end:1},{v:v1,start:1,end:2}],rows=[row(0,v0.text),row(1,v1.text)];
 const facts=verifiedNavigatorFacts([{id:'forward',kind:'genesis',category:'relationship',scope:'current',text:'Ada → Noah: trust',quote:v0.text,source:ref(0)},{id:'reverse',kind:'genesis',category:'relationship',scope:'current',text:'Noah → Ada: trust',quote:v1.text,source:ref(1)}],rows);
 const n=searchNavigator({accepted,facts,entities,query:'Ada → Noah: trust',manual:false});assert.deepEqual(n.hits.map(h=>h.id),['fact:forward']);
 const amb=searchNavigator({accepted,facts,entities:[...entities,{...entities[0],id:'other'}],query:'Ada → Noah: trust',manual:false});assert.equal(amb.hits.length,0);assert.match(amb.direction,/ambiguous/);
});
test('dream and alternate evidence stays available to author but cannot alone trigger automatic recall',()=>{
 const accepted=[{v:vol(0,'Unrelated archive passage.'),start:0,end:1}];const rows=[row(0,'A dream of a brass key behind the oak door.')];
 for(const scope of ['dream','alternate','flashback','meanwhile','interlude']){
  const facts=verifiedNavigatorFacts([{id:scope,kind:'genesis',scope,text:rows[0].mes,quote:rows[0].mes,source:ref(0)}],rows);
  const args={accepted,facts,query:'brass key oak door'};assert(searchNavigator({...args,scope}).hits.some(h=>h.id==='fact:'+scope));assert(!searchNavigator({...args,manual:false}).hits.some(h=>h.id==='fact:'+scope));
 }
});

test('Navigator labels superseded Anima as historical and never uses it to trigger automatic recall',()=>{
 const rows=[row(0,'Ada owns the sapphire compass.'),row(1,'Ada returned the sapphire compass.'),row(2,'Ada secretly recovered the sapphire compass.')];
 const accepted=rows.map((r,i)=>({v:vol(i,'A quiet afternoon.'),start:i,end:i+1}));
 const state=(id,i,extra={})=>({id,kind:'anima',category:'object',scope:'current',slot:'object:compass',text:rows[i].mes,quote:rows[i].mes,source:ref(i),hidden:false,knows:[],...extra});
 const old=state('old',0),current=state('current',1);
 const verified=verifiedNavigatorFacts([old,current],rows);
 const args={accepted,facts:verified,query:'sapphire compass'};
 const manual=searchNavigator(args);
 assert.match(manual.hits.find(h=>h.id==='fact:old').text,/HISTORICAL ONLY/);
 assert.doesNotMatch(manual.hits.find(h=>h.id==='fact:current').text,/HISTORICAL ONLY/);
 assert.deepEqual(searchNavigator({...args,manual:false}).hits.filter(h=>h.kind==='fact').map(h=>h.id),['fact:current']);
 const privateState=state('private',2,{hidden:true,knows:['Ada']});
 const restricted=verifiedNavigatorFacts([old,current,privateState],rows);
 assert.equal(searchNavigator({...args,facts:restricted,manual:false}).hits.filter(h=>h.kind==='fact').length,0);
 const stale=verifiedNavigatorFacts([old,{...current,source:{...current.source,hash:'changed'}}],rows);
 assert.equal(searchNavigator({...args,facts:stale,manual:false}).hits.filter(h=>h.kind==='fact').length,0);
 assert.equal(old.navigatorHistorical,undefined);
});

test('mixed literal and bilingual local evidence admits a real passage, not name-only or distant hits',()=>{
 const accepted=[vol(0,'The silver glove lay on the shelf.'),vol(1,'The silver tray was empty.'),vol(2,'A glove lay in the drawer.'),vol(3,'Silver. '+('Unrelated ordinary history. '.repeat(35))+'A glove lay on the shelf.')].map((v,i)=>({v,start:i,end:i+1}));
 const n=searchNavigator({accepted,query:'silver перчатка',manual:false});
 assert.deepEqual(n.hits.map(h=>h.volume),['v0']);assert.equal(n.eligibility.mixedAdmitted,1);
 const namesOnly=searchNavigator({accepted:[{v:vol(0,'Ada wore a glove.'),start:0,end:1}],entities,query:'Ada перчатка',manual:false});
 assert.equal(namesOnly.hits.length,0);
});
test('cross-language phrase recall does not conflate broad object or color classes',()=>{
 const accepted=[vol(0,'An injured bird landed beside the mirror.'),vol(1,'A bird crossed the garden.'),vol(2,'The mirror was polished.')].map((v,i)=>({v,start:i,end:i+1}));
 const n=searchNavigator({accepted,query:'injured bird looking glass',manual:false});assert.equal(n.hits[0].volume,'v0');
 const negative=searchNavigator({accepted:[{v:vol(0,'A white raven perched on a roof.'),start:0,end:1}],query:'бледная птица',manual:false});assert.equal(negative.hits.length,0);
});

test('Polyglot: Russian-only declined nouns and adjectives yield independent content anchors',()=>{
 const accepted=[vol(0,'A wool glove fell beside the wooden railing.'),vol(1,'A wool blanket was folded.'),vol(2,'The wooden railing was polished.'),vol(3,'A silk glove fell beside the stone railing.')].map((v,i)=>({v,start:i,end:i+1}));
 const n=searchNavigator({accepted,query:'Шерстяными перчатками у деревянных перил',manual:false});assert.equal(n.hits[0].volume,'v0');
 const absent=searchNavigator({accepted:[{v:vol(0,'The wooden railing was polished.'),start:0,end:1}],query:'бронзовый кулон у перил',manual:false});assert.equal(absent.hits.length,0);
});

test('distinctive evidence reaches local validation despite repeated archive boilerplate',()=>{
 const target='The violinist kept a faded slip marked «Билет на автобус».';
 const volumes=Array.from({length:144},(_,i)=>vol(i,i===143?target:'A ticket for the morning bus was left on desk '+i+'.'));
 const accepted=volumes.map((v,i)=>({v,start:i,end:i+1}));
 const before=structuredClone(accepted);
 for(const astral of [null,{}]){
  const search=query=>searchNavigator({accepted,query,manual:false,limit:3,astral});
  const result=search('The violinist left a crimson bus ticket on the desk.');
  assert.equal(result.shortlisted,96);
  assert.equal(result.hits[0]?.text,target);
  assert.equal(result.hits[0]?.volume,volumes.at(-1).id);
  assert.equal(result.hits[0]?.autoEligible,true);
  // A distinctive single word still cannot establish automatic eligibility.
  assert.equal(search('The violinist arrived.').hits.length,0);
 }
 assert.deepEqual(accepted,before);
});

test('literal matches before the last twelve clauses reach scoring without relaxing automatic evidence',()=>{
 const v=vol(0,'The cartographer repaired a sextant during his voyage.');
 const accepted=[{v,start:0,end:1}];
 const search=(words,manual)=>searchNavigator({accepted,query:words+'. '+'Silence fell. '.repeat(12),manual}).hits;
 assert.equal(search('Cartographer sextant',false)[0]?.volume,v.id);
 assert.equal(search('Cartographer',true)[0]?.volume,v.id);
 assert.equal(search('Cartographer',false).length,0);
});
