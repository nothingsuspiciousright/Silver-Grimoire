// Explicit local diagnostic; no network, story data, or model calls.
import {createLocalLinguistics} from '../lib/linguistic-local.js';
import {searchNavigator} from '../lib/semantic-navigator.js';
import {performance} from 'node:perf_hooks';
const engine=createLocalLinguistics();
const cases=[
 ['Фонарь у маяка', 'The lantern stood near the beacon.'],
 ['Ключ от замка двери', 'The guard locked the oak door with a brass key.'],
 ['ежемесячное пособие', 'The monthly stipend was paid.'],
 ['financial bank account', 'The bank transferred money to the account.'],
 ['мимолетная красота', 'She felt nostalgia.'],
 ['знакомая мелодия из детства', 'A familiar childhood lullaby played.']
];
const distractors=['A river flowed past the bank.','A freshwater spring fed the forest stream.','The weekly salary was paid.','The kitchen was empty.'];
const memory=()=>{const {rss,heapUsed,external,arrayBuffers}=process.memoryUsage();return {rssMiB:round(rss/1048576),heapMiB:round(heapUsed/1048576),externalMiB:round(external/1048576),arrayBuffersMiB:round(arrayBuffers/1048576)}};
const round=x=>Math.round(x*100)/100;
const accepted=[...cases.map(([,text])=>text),...distractors].map((text,i)=>({v:{id:'v'+i,title:'Fixture '+i,text,source:[{id:'r'+i,hash:'fixture'}]},start:i,end:i+1}));
const baseline=memory(),results=[];
for(const [pass,q] of ['cold','warm'].map(x=>[x,cases[0][0]])){
 const t=performance.now(),p=await engine.prepare(q);results.push({pass,query:q,prepareMs:round(performance.now()-t),status:p.status,memory:memory()});
}
if(results[0].status.state==='not installed'){console.log(JSON.stringify({error:'Install the pinned private pack first; no real resource benchmark performed',baseline,results},null,2));process.exitCode=2}
else{
 for(const [i,[query]] of cases.entries()){
  const t=performance.now(),prepared=await engine.prepare(query),mid=performance.now(),n=searchNavigator({accepted,query,linguistic:prepared}),end=performance.now();
  results.push({query,expected:'v'+i,rank:n.hits.findIndex(h=>h.volume==='v'+i)+1||null,top:n.hits.slice(0,3).map(h=>({volume:h.volume,score:h.score})),prepareMs:round(mid-t),searchMs:round(end-mid),partial:n.partial,status:prepared.status,memory:memory()});
 }
 const scored=results.filter(x=>x.expected);console.log(JSON.stringify({note:'Synthetic smoke queries, in-process measurements, not independent recall benchmark or app worker RSS',node:process.version,platform:process.platform,baseline,top1:scored.filter(x=>x.rank===1).length,total:scored.length,results},null,2));
}
