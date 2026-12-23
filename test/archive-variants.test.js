import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {emptyMemory} from '../lib/memory-core.js';
import {epochSnapshot} from '../lib/stable-memory.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {archiveVariants} from '../lib/archive-variants.js';
import {balanceLivingMemory} from '../lib/eternal-memory.js';
import {searchNavigator} from '../lib/semantic-navigator.js';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const row=(id,mes,is_user=false)=>({is_user,name:is_user?'Player':'Narrator',mes,_memoryRef:{id,hash:hash(mes)}});
const entities=[['Nora','Нора'],['Viktor','Виктор'],['Oscar','Оскар'],['Mira','Мира']].map(([en,ru])=>({id:en,en,ru,canonicalByUser:true}));
function archive(texts){
 const rows=[],volumes=[],epochs=[];
 for(const [i,text] of texts.entries()){
  rows.push(row('u'+i,'An earlier day.',true),row('a'+i,'<ru>'+text+'</ru><en>'+text+'</en>'));
  volumes.push({id:'v'+i,title:'History',text,from:rows.length-1,to:rows.length,source:rows.slice(-2).map(r=>r._memoryRef),approvedAt:'fixture'});
 }
 for(let i=0;i<16;i++)rows.push(row('now'+i,'The air was still.',i%2===0));
 const memory={...emptyMemory(),mode:'chronicle',worldPulseEnabled:false,recent:14,entities,volumes,epochs,epochConfig:{enabled:true,target:40}};
 for(let i=0;i<volumes.length;i+=4){
  const group={id:'group-'+i,title:'Earlier',volumes:volumes.slice(i,i+4).map(v=>v.id)};
  epochs.push(group);
  group.distillation={signature:epochSnapshot(memory,group.id).signature,text:'Another day passed.',approvedAt:'fixture'};
 }
 return {rows,memory};
}

function request(fixture,query,{budget=10000,slots=3,mode='send',astral}={}){
 const rows=fixture.rows.slice(),memory={...fixture.memory,budget,stableConfig:{enabled:true,living:true,maxRecall:slots,recallBudget:slots?4000:0}};
 if(mode!=='send')rows[rows.length-1]=row('scene','<mobile_header location="Town"/><ru>'+query+'</ru>');
 if(mode==='swipe')rows.push(row('dot','.',true));
 const c=compile({rows,memory,astral,preset:defaultPreset(),settings:{context:100000,output:8000},
  draft:mode==='send'?query:mode==='dot'?'.':'',generationType:mode==='swipe'?'swipe':'normal'});
 assert.equal(c.blocked,false,c.warnings.join(', '));
 assert.ok(c.budget.memoryBudget.delivered<=budget);
 assert.ok(c.memory.stable.included<=slots);
 assert.ok(c.budget.layers.recall<=memory.stableConfig.recallBudget);
 if(mode!=='send')assert.equal(c.messages.filter(m=>m.role==='user').at(-1).content,'.');
 return c.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
}

// One explicit change per alternative. Both source order and which version
// the player asks about vary, so an unconditional preference cannot pass.
const scenes=[
 ['Нора подарила Виктору медное кольцо на мосту.', 'Nora gave Viktor a copper ring on the bridge.',
  'Viktor gave Nora a copper ring on the bridge.','Nora gave Viktor a silver ring on the bridge.','Nora gave Viktor a copper compass on the bridge.'],
 ['Виктор подарил Норе медное кольцо на мосту.', 'Viktor gave Nora a copper ring on the bridge.',
  'Nora gave Viktor a copper ring on the bridge.','Viktor gave Nora a silver ring on the bridge.','Viktor gave Nora a copper compass on the bridge.'],
 ['Стеклянная чашка на полке в погребе.', 'Mira placed a glass cup on the shelf in the cellar.',
  'Mira placed a porcelain cup on the shelf in the cellar.','Mira placed a glass cup on the shelf in the attic.','Mira placed a glass lantern on the shelf in the cellar.'],
 ['Oscar kept the red notebook in room 308.', 'Oscar kept the red notebook in room 308.',
  'Oscar kept the red notebook in room 803.','Oscar kept the blue notebook in room 308.','Oscar kept the red envelope in room 308.'],
 ['Осенний концерт, флейта на сцене.', 'Mira played the flute on the stage during the autumn concert.',
  'Mira played the violin on the stage during the autumn concert.','Mira played the flute on the stage during the springtime concert.','Mira played the flute on the stage during the autumn rehearsal.'],
 ['The parcel at the harbor cost 42 euros.', 'The parcel at the harbor cost 42 euros.',
  'The parcel at the harbor cost 24 euros.','The parcel at the harbor cost 42 dollars.','The parcel at the station cost 42 euros.']
];
test('archive variants through compilation at one and three slots, including punctuation replies',t=>{
 const root=mkdtempSync(join(tmpdir(),'starlight-variants-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const results=[];
 for(const [i,[query,target,...others]] of scenes.entries()){
  const texts=i%2?[target,...others]:[...others,target],fixture=archive(texts),before=hash(fixture);
  const astral={root,story:hash(texts).slice(0,32)};
  const off=request(fixture,query,{slots:0,astral});
  assert.ok(texts.every(text=>!off.includes(text)));
  for(const slots of [1,3])for(const mode of ['send','dot','swipe'])for(const budget of [10000,30000]){
   const wire=request(fixture,query,{budget,slots,mode,astral});
   results.push({i,mode,budget,slots,target:wire.includes(target),competing:others.filter(text=>wire.includes(text)).length});
  }
  assert.equal(hash(fixture),before);
 }
 for(const slots of [1,3]){
  const set=results.filter(x=>x.slots===slots);
  t.diagnostic(JSON.stringify({slots,queries:set.length,targets:set.filter(r=>r.target).length,competing:set.reduce((n,r)=>n+r.competing,0)}));
 }
 assert.deepEqual(results.filter(x=>!x.target||x.competing),[]);
});

test('different memories remain available for a broad cue, an explicit comparison and manual browsing',()=>{
 const [q,copper,reverse,silver,compass]=scenes[0];
 const companion='After the crossing Nora left the copper ring beside a photograph of the bridge.';
 const fixture=archive([silver,reverse,copper,companion]);
 const visible=request(fixture,q,{mode:'dot'});
 assert.ok(visible.includes(copper)&&visible.includes(companion));
 assert.ok(!visible.includes(silver)&&!visible.includes(reverse));
 for(const query of ['Кольцо на мосту.','На мосту было медное кольцо и серебряное кольцо.']){
  const wire=request(archive([silver,copper]),query);
  assert.ok(wire.includes(copper)&&wire.includes(silver),query);
 }
 const accepted=fixture.memory.volumes.map(v=>({v,start:v.from-1,end:v.to}));
 const all=searchNavigator({accepted,query:q,entities,manual:true}).hits;
 assert.ok([copper,silver,reverse].every(text=>all.some(hit=>hit.text===text)));
 const pool=new Map([['a',copper],['b',compass]]);
 for(const query of ['Медное кольцо. На мосту.', 'Медное кольцо и медный компас на мосту.',
  'Не медное кольцо на мосту.', 'Сравни медное кольцо на мосту с остальными подарками.']){
  assert.equal(archiveVariants(query,entities,pool).size,0,query);
 }
});

test('an unavailable alternative cannot suppress a fitting passage or displace independent evidence',()=>{
 const variants=archiveVariants(scenes[2][0],entities,new Map([['cup',scenes[2][1]],['other',scenes[2][2]]]));
 assert.deepEqual(variants.get('other'),new Set(['cup']));
 const input={protectedLines:[],optionalRecords:[],render:()=>'',measure:s=>s.length,recallBudget:80,maxRecall:3,
  recalls:[{id:'cup',score:15,cost:40},{id:'other',score:14,cost:18,moreSpecific:variants.get('other')},{id:'witness',score:13,cost:9}]};
 assert.deepEqual(balanceLivingMemory({...input,target:30}).recallIds,['other','witness']);
 const fit=balanceLivingMemory({...input,target:80});
 assert.deepEqual(fit.recallIds,['cup','witness']);
 assert.equal(fit.diagnostics.parallelDeferred,1);
 assert.deepEqual(balanceLivingMemory({...input,target:80,recallBudget:30}).recallIds,['other','witness']);
 const extra=new Map([['a',scenes[2][1]],['b',scenes[2][2]+' A messenger arrived.']]);
 assert.equal(archiveVariants(scenes[2][0],entities,extra).size,0);
 const repeated=new Map([['a','Nora put the silver ring in the silver box.'],['b','Nora put the copper ring in the silver box.']]);
 assert.equal(archiveVariants('Nora put the ring in a silver box.',entities,repeated).size,0);
});

// Separate measurement only. Includes free paraphrases, more than one
// change, and additional context that a conservative matcher should keep.
const evaluation=[
 ['Фарфоровая кукла на скамье в саду.', 'Nora left the porcelain doll on the bench in the garden.',
  'Nora left the wooden doll on the bench in the garden.','Nora left the porcelain doll on the bench in the forest.','A child found a porcelain figurine among the garden flowers.'],
 ['Oscar lit the brass lantern before midnight.', 'Oscar lit the brass lantern before midnight.',
  'Oscar lit the iron lantern before midnight.','Oscar lit the brass lantern after midnight.','Oscar lit the brass lantern before sunset.'],
 ['У причала Мира ждала письмо в 08:45.', 'Mira waited for a letter at the quay at 08:45.',
  'Mira waited for a letter at the quay at 08:15.','Mira waited for a parcel at the quay at 08:45.','She waited for a letter on the pier until noon.'],
 ['Нора одолжила Оскару шерстяной шарф на вокзале.', 'Nora lent Oscar a wool scarf at the station.',
  'Oscar lent Nora a wool scarf at the station.','Nora lent Oscar a silk scarf at the station.','Nora took back the wool scarf after leaving the station.'],
 ['Blue ribbon around a photograph inside a drawer.', 'Inside the drawer Viktor tied a blue ribbon around a photograph.',
  'Inside the drawer Viktor tied a blue ribbon around a notebook.','Viktor put a photograph and a green ribbon in the drawer.','Inside the drawer Viktor tied a blue ribbon around a photograph. The ribbon had a date on it.'],
 ['Жёлтая лилия на могиле зимой.', 'In winter Mira put a yellow lily on the grave.',
  'In autumn Mira put a yellow lily on the grave.','In winter Mira put a yellow rose on the grave.','In winter Mira put a purple lily on the grave.'],
 ['The injured bird beneath the bridge at dawn.', 'An injured bird was found beneath the bridge at dawn.',
  'An injured bird was found beneath the tower at dawn.','An injured bird was found beneath the bridge at dusk.','A bird flew over the bridge shortly after dawn.'],
 ['Чек за посылку на 80 долларов в кармане.', 'Oscar kept the receipt for an 80 dollar parcel in his pocket.',
  'Oscar kept the receipt for an 80 euro parcel in his pocket.','Oscar kept the receipt for an 18 dollar parcel in his pocket.','An 80 dollar receipt remained in a cloak.']
];

test('archive variants · separate delivery measurement under one and three slots',t=>{
 const root=mkdtempSync(join(tmpdir(),'starlight-measure-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const results=[];
 for(const [i,[query,target,...rest]] of evaluation.entries()){
  const texts=[target,...rest].sort((a,b)=>hash(a).localeCompare(hash(b)));
  const fixture=archive(texts),astral={root,story:hash(texts).slice(0,32)};
  for(const slots of [1,3])for(const mode of ['send','dot']){
   const wire=request(fixture,query,{slots,mode,astral,budget:i%2?10000:30000});
   const selected=texts.filter(text=>wire.includes('\n'+text+'\n[/DEEP ARCHIVE]'));
   assert.equal(selected.length,wire.split('[/DEEP ARCHIVE]').length-1);
   results.push({i,slots,mode,delivered:selected.includes(target),other:rest.filter(x=>selected.includes(x)).length});
  }
 }
 t.diagnostic('ARCHIVE_VARIANTS '+JSON.stringify(results));
});
