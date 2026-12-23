import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {emptyMemory} from '../lib/memory-core.js';
import {epochSnapshot} from '../lib/stable-memory.js';
import {buildAstralFocus} from '../lib/astral-focus.js';
import {searchNavigator} from '../lib/semantic-navigator.js';
import {astralCandidates} from '../lib/astral-index.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
// Independent scenes, not the three previously missed Hall of Mirrors cases.
// These are authored near-miss retrieval probes, not evaluations of truth or
// generated prose. Do not use the results to tune this same held-out set.
const cases=[
 ['glove','Dorian found a silk glove inside the empty piano bench.',['Dorian found a leather glove inside the empty piano bench.','Dorian found a silk scarf inside the empty piano bench.','Dorian found a silk glove underneath the stage.'],['silk перчатка inside piano bench','Дориан нашёл шёлковую перчатку в пустой скамье для пианино']],
 ['bells','Marta heard three bells from the monastery before sunrise.',['Marta heard three bells from the cathedral at noon.','Marta heard a bell from the monastery before sunrise.','Marta watched the monastery from the hill before sunrise.'],['Marta три колокола monastery before sunrise','Три колокола монастыря перед рассветом']],
 ['pendant','Cora gave Finn a bronze pendant during the autumn harvest.',['Finn gave Cora a bronze pendant during the autumn harvest.','Cora gave Finn a silver pendant during the autumn harvest.','Cora found a bronze pendant during the autumn harvest.'],['Cora gave Finn бронзовый кулон autumn урожай','Подарок Коры Финну во время осеннего урожая']],
 ['scarf','Hugo left his wool scarf on the wooden railing near the quay.',['Hugo left his wool scarf on the stone railing near the quay.','Hugo left his leather gloves on the wooden railing near the quay.','Hugo left his wool scarf in the cottage.'],['Hugo шерстяной шарф wooden railing quay','Шарф Хьюго на деревянных перилах у причала']],
 ['funeral','Elin laid a yellow rose beside the grave after the funeral.',['Elin laid a red rose beside the grave after the funeral.','Elin laid a yellow rose beside the garden bench.','Elin carried a yellow rose before the funeral but kept it.'],['Elin yellow rose могила похороны','Жёлтая роза Элин у могилы после похорон']],
 ['portrait','Oren hung a miniature portrait in the attic above the old chest.',['Oren hung a miniature portrait in the hall above the old chest.','Oren hung a large portrait in the attic above the old chest.','Oren hung a clock in the attic above the old chest.'],['Oren miniature портрет attic chest','Миниатюрный портрет Орена на чердаке над старым сундуком']],
 ['receipt','Tessa kept the receipt for 27 euros in a blue notebook.',['Tessa kept the receipt for 27 dollars in a blue notebook.','Tessa kept the receipt for 72 euros in a blue notebook.','Tessa kept the receipt for 27 euros in a red notebook.'],['Tessa чек 27 евро blue тетрадь','Тесса сохранила чек на 27 евро в синей тетради']],
 ['brooch','Nils lent Vera a pearl brooch for the springtime concert.',['Vera lent Nils a pearl brooch for the springtime concert.','Nils lent Vera a gold brooch for the springtime concert.','Nils lent Vera a pearl brooch for the autumn concert.'],['Nils Vera pearl брошь springtime концерт','Нильс одолжил Вере жемчужную брошь на весенний концерт']]
];
const digest=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex');
const names=[['Dorian','Дориан'],['Marta','Марта'],['Cora','Кора'],['Finn','Финн'],['Hugo','Хьюго'],['Elin','Элин'],['Oren','Орен'],['Tessa','Тесса'],['Nils','Нильс'],['Vera','Вера']];
const entities=names.map(([en,ru],i)=>({id:'holdout-name-'+i,en,ru,aliases_en:[],aliases_ru:[],canonicalByUser:true}));
function fixture(){
 const docs=cases.flatMap(([id,target,decoys])=>[{id:'target-'+id,text:target},...decoys.map((text,i)=>({id:id+'-decoy-'+i,text}))]);
 for(let i=0;i<16;i++)docs.push({id:'background-'+i,text:'The household inventory was checked after the evening meal. The guests walked through the corridor, looked out of the window and returned to their rooms.'});
 docs.sort((a,b)=>digest(a.id).localeCompare(digest(b.id)));
 const rows=[],volumes=[],epochs=[];
 const add=(mes,is_user)=>{rows.push({mes,is_user,name:is_user?'Player':'Narrator',_memoryRef:{id:'holdout-row-'+rows.length,hash:digest(mes)}})};
 for(const d of docs){const from=rows.length+1;add('The historical scene continued.',true);add('<ru>'+d.text+'</ru><en>'+d.text+'</en>',false);const to=rows.length;volumes.push({id:d.id,title:'Earlier chapter',text:d.text,from,to,source:rows.slice(from-1,to).map(r=>r._memoryRef),approvedAt:'fixture'})}
 for(let i=0;i<16;i++)add('The present scene was quiet.',i%2===0);
 const state={...emptyMemory(),mode:'chronicle',budget:20000,recent:14,worldPulseEnabled:false,volumes,entities,epochs,epochConfig:{enabled:true,target:40},stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3}};
 for(let i=0;i<volumes.length;i+=4){const e={id:'epoch-'+i,title:'Historical group '+i,volumes:volumes.slice(i,i+4).map(v=>v.id)};epochs.push(e);const snap=epochSnapshot(state,e.id);assert(snap);e.distillation={signature:snap.signature,text:'The household continued its ordinary routine.',approvedAt:'fixture'}}
 return {rows,state};
}
const contents=c=>c.messages.map(m=>typeof m.content==='string'?m.content:'').join('\n');
test('Living World Trials V · independent bilingual Navigator holdout through prompt delivery',{timeout:180000},t=>{
 const {rows,state}=fixture(),before=digest({rows,state}),root=mkdtempSync(join(tmpdir(),'navigator-holdout-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const astral={root,story:'d'.repeat(32)},accepted=state.volumes.map(v=>({v,start:v.from-1,end:v.to})),records=[];
 const run=(query,memory=state)=>compile({rows,memory,preset:defaultPreset(),settings:{context:100000,output:8000},draft:query,astral});
 for(const [id,target,decoys,queries] of cases)for(const [i,query] of queries.entries()){
  const focus=buildAstralFocus(rows,query,state).query,short=astralCandidates(accepted,focus,null,entities,astral,{manual:false}),nav=searchNavigator({accepted,entities,query:focus,manual:false,limit:24,astral});
  const c=run(query),wire=contents(c),off=run(query,{...state,stableConfig:{...state.stableConfig,maxRecall:0,recallBudget:0}});
  assert.equal(contents(off).includes(target),false,'Control target leaked '+id);
  assert.equal(c.memory.covered,state.volumes.length*2);assert.equal(c.blocked,false,c.warnings.join('; '));assert(c.memory.stable.included<=3);assert(c.budget.layers.recall<=4000);
  const a=short.hits.findIndex(h=>h.id==='target-'+id),b=nav.hits.findIndex(h=>h.volume==='target-'+id&&h.text.includes(target));
  records.push({id:id+'-'+i,shortlist:a<0?null:a+1,navigator:b<0?null:b+1,delivered:wire.includes(target),decoyOnly:!wire.includes(target)&&decoys.some(x=>wire.includes(x)),decoyCount:decoys.filter(x=>wire.includes(x)).length,recallTokens:c.budget.layers.recall,eligibility:nav.eligibility,partial:nav.partial});
 }
 const negatives=['A platinum submarine sank below the desert','Кто украл алмазный телескоп с Марса?','A dragon paid 913 yen for a crown'].map(query=>{const c=run(query);return {query,blocks:c.memory.stable.included,recallTokens:c.budget.layers.recall}});
 assert.equal(digest({rows,state}),before);
 t.diagnostic('LIVING_WORLD_NAVIGATOR_HOLDOUT '+JSON.stringify({queries:records.length,documents:state.volumes.length,shortlistFound:records.filter(x=>x.shortlist!==null).length,navigatorFound:records.filter(x=>x.navigator!==null).length,delivered:records.filter(x=>x.delivered).length,decoyOnly:records.filter(x=>x.decoyOnly).length,meanRecallTokens:Math.round(records.reduce((n,x)=>n+x.recallTokens,0)/records.length),negatives,records}));
});
