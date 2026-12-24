import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {emptyMemory} from '../lib/memory-core.js';
import {compile,defaultPreset,memoryRecallQuery} from '../lib/spectrum-core.js';
import {buildDenseIndex,prepareDenseMapping} from '../lib/semantic-resonance.js';
import {recallRank,verifiedDenseText} from '../lib/stable-memory.js';
const sha=s=>createHash('sha256').update(s).digest('hex');
const vector=(a,b=0)=>[a,b,...Array(382).fill(0)];
const row=(mes,i)=>({mes,_memoryRef:{id:'echo-row-'+i,hash:sha(mes)}});
const quote='I will keep the little lantern burning until dawn.';
const assertion='Iris made a quiet promise to Rowan at the window.';
const draft='Что она пообещала перед расставанием?';
const verified=c=>c.trace.map((t,i)=>t.source==='memory:verified'?c.messages[i]?.content??'':'').join('\n');
function fixture(hidden=false){
 const rows=[row('<ru>Iris turned to Rowan. "'+quote+'"</ru>',0)];
 const facts=[{id:'echo',kind:'genesis',category:'quote',scope:'current',text:assertion,quote,source:rows[0]._memoryRef,hidden,knows:hidden?['Iris','Rowan']:[],permissionProof:hidden?['Iris','Rowan'].map(name=>({name,message:1,quote:'Iris turned to Rowan.',source:rows[0]._memoryRef})):undefined}];
 for(let i=1;i<=45;i++){
  const text='Old inventory manifest '+i+' recorded ordinary supplies in different storage areas. '+('A long independent inventory entry describing storage compartments without further relevance. '.repeat(4));
  rows.push(row(text,i));
  facts.push({id:'inventory-'+i,kind:'genesis',category:'event',scope:'current',text,quote:text,source:rows[i]._memoryRef,hidden,knows:hidden?['Iris']:[]});
 }
 rows.push(row('The new scene starts in silence.',rows.length));
 return {rows,memory:{...emptyMemory(),mode:'chronicle',recent:1,budget:hidden?3500:2200,worldPulseEnabled:false,evidenceConfig:{genesis:true,anima:true},stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts}};
}
const run=(f,linguistic)=>compile({...f,draft,preset:defaultPreset(),persona:{name:'Iris'},settings:{context:100000,output:10000},linguistic});
async function prepared(f){
 const query=memoryRecallQuery(f.rows,draft,f.memory);
 const docs=await buildDenseIndex(f.memory,f.rows,{includeSources:true,embed:async xs=>xs.map(s=>s==='passage: '+quote?vector(1):vector(0,1))});
 const doc=docs.find(x=>x.id==='echo');assert(doc);assert.equal(doc.digest,sha(assertion));assert.equal(doc.sourceVectors.length,1);
 const dense=await prepareDenseMapping(query,docs,{embed:async xs=>xs.map(()=>vector(1))});
 const hit=dense.hits.find(h=>h.id==='echo');assert(hit);assert.equal(hit.digest,sha(assertion));hit.foreground=true;
 return {dense};
}
test('compiler accepts canonical ECHO dense hit from verified quote source, rejects wrong digest and altered originals',async()=>{
 for(const hidden of [false,true]){
  const f=fixture(hidden),before=JSON.stringify(f.memory),linguistic=await prepared(f);
  const baseline=run(f,null),good=run(f,linguistic),body=verified(good);
  const looked=c=>c.memory.evidence.relevanceSnapshot?.items.find(x=>x.id==='echo');
  assert(!good.blocked,good.warnings.join('\n'));
  assert.equal(looked(baseline)?.chosen,false);assert.equal(looked(good)?.chosen,true);
  assert(good.memory.evidence.composer.denseForegroundSelected.includes('echo'));
  assert(looked(good)?.score>=6);
  assert((looked(baseline)?.score??0)<looked(good).score);
  assert(body.includes(assertion));assert(body.includes('EXACT WORDS: '+JSON.stringify(quote)));
  if(hidden){const line=body.split('\n').find(l=>l.includes(assertion));assert(line.includes('HIDDEN · KNOWS: Iris, Rowan'));assert.equal(looked(good).preview,undefined)}
  assert(good.budget.memoryBudget.delivered<=f.memory.budget);assert.equal(good.budget.memoryBudget.expansion,0);
  const wrong=structuredClone(linguistic);wrong.dense.hits.find(h=>h.id==='echo').digest=sha('ECHO · '+assertion+' · EXACT WORDS: '+JSON.stringify(quote));
  assert.equal(looked(run(f,wrong))?.score,looked(baseline)?.score);
  const changed=structuredClone(f);changed.memory.facts[0].text+=' Changed.';const changedHint=await prepared(f);assert.equal(looked(run(changed,changedHint))?.score,looked(run(changed,null))?.score);
  const old=structuredClone(f);old.rows[0]=row('The original passage was replaced.',0);assert(!verified(run(old,linguistic)).includes(assertion));
  const tampered=structuredClone(f);tampered.rows[0].mes=tampered.rows[0].mes.replace(quote,'A replacement line.');assert(!verified(run(tampered,linguistic)).includes(assertion));
  assert.equal(JSON.stringify(f.memory),before);
 }
});

test('persisted lookalike properties cannot override canonical digest verification',()=>{
 const query='unrelated cue',dense={query,hits:[{id:'echo',digest:sha(assertion),score:9,similarity:.98,rank:1}]};
 const wrapped='ECHO · '+assertion+' · EXACT WORDS: '+JSON.stringify(quote);
 const serialized={id:'echo',title:'',text:wrapped,denseText:assertion,verifiedDenseText:assertion,'Symbol(verifiedDenseText)':assertion};
 assert(!recallRank(query,[JSON.parse(JSON.stringify(serialized))],[],{dense}).some(h=>h.dense));
 const internal={...serialized,[verifiedDenseText]:assertion};
 assert.equal(recallRank(query,[internal],[],{dense})[0]?.dense?.rank,1);
 assert(!recallRank(query,[JSON.parse(JSON.stringify(internal))],[],{dense}).some(h=>h.dense));
});
