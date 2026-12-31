import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {psycheSemanticPool,rankPsycheSemantic,validPsycheSemanticHit,psycheVolumeCandidates} from '../lib/psyche-semantic.js';
import {psycheHistory} from '../lib/psyche-history.js';import {linkMetamorphosis} from '../lib/metamorphosis.js';
import {awaken} from '../lib/astral-awakening.js';import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {effectiveChronicle} from '../lib/chronicle-settings.js';import {emptyMemory,recapEnvelope,prevolumeNotesCatalog} from '../lib/memory-core.js';import {collectVolumePsyche} from '../lib/psyche-ledger.js';
const actors=[['Mira Vale','Мира Вейл'],['Ilya Frost','Илья Фрост'],['Sofia Reed','Софья Рид']].map(([en,ru],i)=>({id:'person-'+i,en,ru,canonicalByUser:true}));
const a='Mira Vale resented Ilya Frost for locking the rehearsal room. She feared he would report her errors.';
const b='Mira Vale understood that Ilya Frost had locked the rehearsal room to protect her sheet music during the storm. She regretted the accusation and trusted him with the spare key.';
const c='Mira Vale still distrusted Sofia Reed after Sofia deliberately destroyed the rehearsal schedule.';
const d='Mira Vale admired Sofia Reed for rescuing the broken violin during rehearsal.';
const q='Мира Вейл улыбнулась Илье Фросту. «Я могу оставить ноты у тебя? Закроешь зал?»';
const entries=[a,b,c,d].map((text,i)=>({id:'r'+i,owner:'Mira Vale',text,arcKey:i<2?'rehearsal-trust':'other-'+i,declaredChange:i===1?'reconsidered':'observed',kind:'belief',status:'attributed',source:{id:'s'+i,hash:'h'+i},message:i+1,line:1,scope:'unknown',hidden:true,declaredAudience:['Mira Vale'],confirmedKnows:[]}));
const history=linkMetamorphosis(psycheHistory(entries),{segments:Array(100).fill(1)});
const vector=v=>[v,Math.sqrt(1-v*v),...Array(382).fill(0)];
const score=(s)=>s.includes(b)?0.89:s.includes(a)?0.86:0.82;
const callbacks={embed:async xs=>xs.map(s=>vector(s.startsWith('query: ')?1:score(s))),rerank:async(q,docs)=>docs.map(s=>s.includes(a)?-1:s.includes(b)?-2:-8)};
const digest=s=>createHash('sha256').update(s).digest('hex');
async function fixture({chest=false}={}){
 const row=(i,t,recap=t,user=false,notes=[])=>{const mes=user?t:'<ru>'+t+'</ru>'+ (notes.length?'\n<!--SC_MEMORY\n'+notes.join('\n')+'\n-->\n':'')+'<en><details><summary>recap</summary>'+recap+'</details></en>';return {name:user?'Player':'Narrator',is_user:user,mes,_memoryRef:{id:'story-'+i,hash:digest(mes)}}};
 const rows=Array.from({length:100},(_,i)=>row(i,'Ordinary quiet journey through the countryside; the visitors walked home.'));
 for(const [j,e] of entries.entries()){const i=5+j*10;rows[i]=row(i,e.text,'INTERIOR [BELIEF | owner: '+e.owner+' | known: '+e.owner+' | arc: '+e.arcKey+' | change: '+e.declaredChange+']: '+e.text)}
 const volume={id:'volume',title:'Historical chapter',from:1,to:40,source:rows.slice(0,40).map(r=>r._memoryRef),text:'# Narrative Chronicle\n- Ordinary journey [m1]\n- The visitors returned home. [m40]'};const byId=new Map(rows.map(r=>[r._memoryRef.id,r]));volume.psyche=await collectVolumePsyche(volume.source,async ref=>byId.get(ref.id),recapEnvelope);
 if(chest){for(let j=0;j<2;j++){const text=j?'Mira Vale enjoyed the garden bench.':'Mira Vale worried about the new blue notebook.';rows[50+j]=row(50+j,text,'A quiet event.',false,['INTERIOR [BELIEF | owner: Mira Vale | known: Mira Vale]: '+text])}}
 const memory=effectiveChronicle({...emptyMemory(),mode:'chronicle',recent:14,budget:24000,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3,awakening:true},volumes:[volume],entities:actors},null);
 return {rows,row,memory,preset:defaultPreset(),persona:{name:'Reader'},settings:{context:100000,output:16000,recapOnly:true,recapDepth:4,regex:false},draft:q,storyFormat:true};
}
const psy=p=>p.messages.filter((m,i)=>p.trace[i]?.source==='memory:psyche').map(m=>m.content).join('\n');
test('archived semantic pool is owner-gated, small, contrast-only for unrelated counterpart and never newest-only',()=>{
 const pool=psycheSemanticPool(history,q,actors);assert.equal(pool.entries.length,4);assert.deepEqual(pool.entries.filter(e=>e.admissible).map(e=>e.id),['r0','r1']);assert.equal(pool.entries[0].text,a);
 for(const cue of ['Мира Вейл.','Мира Вейл отсутствует, Илья Фрост закрывает репетиционный зал.', 'Софья Рид осматривает зал.', 'The name Mira Vale is printed on the stationery.'])assert.equal(psycheSemanticPool(history,cue,actors).entries.length,0,cue);
 assert.equal(psycheSemanticPool(history,q,[...actors,{...actors[0],id:'duplicate'}]).entries.length,0);
 const tooMany={...history,episodes:Array.from({length:13},(_,i)=>({...history.episodes[0],id:'wide-'+i,source:{id:'s'+i,hash:'h'+i},message:i+1,arcKey:'x'+i,evolution:undefined}))};
 assert.equal(psycheSemanticPool(tooMany,q,actors).reason,'pool-too-large');
 const eligible=[{v:{psyche:{records:entries}}},{v:{psyche:{records:[{...entries[0],owner:'Other Person'}]}}},{v:{}}];
 assert.deepEqual(psycheVolumeCandidates(eligible,q,actors).accepted,[eligible[0]]);
 assert.equal(psycheVolumeCandidates([{v:{psyche:{records:tooMany.episodes}}}],q,actors).reason,'pool-too-large');
});
test('E5 and BGE agree by attributed arc, not endpoint, and abstain on discord or low margin',async()=>{
 const pool=psycheSemanticPool(history,q,actors),r=await rankPsycheSemantic(pool,callbacks);assert.equal(r.hits[0].id,'r0');assert.equal(r.hits[0].group,'arc:rehearsal-trust');assert.equal(validPsycheSemanticHit(r,q,history.episodes[0],actors),true);
 for(const altered of [{...r,query:'Another scene.'},{...r,hits:[{...r.hits[0],digest:'bad'}]},{...r,hits:[{...r.hits[0],source:{id:'s0',hash:'changed'}}]}])assert.equal(validPsycheSemanticHit(altered,q,history.episodes[0],actors),false);
 assert.equal((await rankPsycheSemantic(pool,{...callbacks,rerank:async(q,docs)=>docs.map(t=>t.includes(c)?10:0)})).hits.length,0);
 assert.equal((await rankPsycheSemantic(pool,{...callbacks,rerank:async(q,docs)=>docs.map(()=>-9)})).hits.length,0);
 assert.equal((await rankPsycheSemantic(pool,{...callbacks,rerank:async(q,docs)=>docs.map(t=>t.includes(a)?0:-1)})).hits.length,0);
 let calls=0;await assert.rejects(rankPsycheSemantic(pool,{...callbacks,deadline:performance.now(),embed:async()=>{calls++;return []}}),/deadline/);assert.equal(calls,0);
});
test('same Awakening window delivers only the original source-bound arc in send and swipe; stale and unavailable models abstain',async()=>{
 const input=await fixture(),before=JSON.stringify(input);delete input.row;const p0=compile(input);assert(!psy(p0).includes(a));
 for(const mode of ['send','swipe']){
  const source=mode==='swipe'?{...input,rows:[...input.rows,{mes:q,is_user:true,_memoryRef:{id:'user',hash:digest(q)}}],draft:'',generationType:'swipe',replacementPending:true}:{...input,generationType:'send'};
  const w=await awaken(source,{...callbacks,enabled:true,bge:true,timeout:14000});assert.equal(w.psycheDenseHits,1,JSON.stringify(w));
  const p=compile(w.input);assert(!p.blocked);assert(psy(p).includes(a));assert(psy(p).includes(b));assert(!psy(p).includes(c));assert.match(psy(p),/"confirmedKnows":\[\]/);assert(p.budget.memoryBudget.delivered<=24000);
  const stale=structuredClone(w.input);stale.linguistic.psycheDense.hits[0].source.hash='changed';assert(!psy(compile(stale)).includes(a));
  const wrong=structuredClone(w.input);wrong.linguistic.psycheDense.query='wrong';assert(!psy(compile(wrong)).includes(a));
  const shifted=structuredClone(w.input);shifted.rows.push({mes:'<ru>[FLASHBACK - Earlier]\nAnother scene.</ru>',is_user:false,_memoryRef:{id:'flash',hash:digest('flash')}});assert(!psy(compile(shifted)).includes(a));
 }
 const fallback=await awaken(input,{...callbacks,enabled:true,bge:true,rerank:async()=>{throw Error('offline')}});assert.equal(fallback.psycheDenseState,'fallback');assert(!psy(compile(fallback.input)).includes(a));
 assert.equal(JSON.stringify(input),before);
});
test('completed ordinary chest admission suppresses archived semantic fallback',async()=>{
 const input=await fixture({chest:true});delete input.row;let archivedCalls=0;
 const result=await awaken(input,{enabled:true,bge:true,embed:async xs=>{archivedCalls+=xs.filter(s=>s.includes(a)||s.includes(b)).length;return xs.map(()=>vector(1));},rerank:async(q,docs)=>docs.map(t=>t.includes('blue notebook')?5:-9)});
 assert.equal(result.noteChestHits,1);assert.equal(result.psycheDenseHits,0);assert.equal(archivedCalls,0);
});
