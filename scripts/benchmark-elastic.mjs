// Elastic acceptance uses the real Spectrum compiler and verified synthetic
// sources. No provider calls. Full archive scale and controlled transitions
// are distinct experiments; the latter uses a compact reviewed test volume.
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {narrativeFixture} from './benchmark-narrative.mjs';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';

const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const ceiling=24000,context=100000,output=8000;
const high={version:1,configured:ceiling,ceiling,effective:ceiling,quietTurns:0};
const quiet='Ada buys a loaf of bread at the market.';
const busy='Ada and Rowan enter the observatory. Ada examines the brass telescope near the window. Sebastian asks about Nero.';
const secret='Silas examines the sapphire map and checks the false drawer.';
const wire=r=>r.messages.map(m=>typeof m.content==='string'?m.content:'').join('\n');
const scopes=(text,claim)=>text.split('\n').filter(line=>line.includes(claim)).every(line=>line.includes('HIDDEN · KNOWS: Silas'));
const measured=(r,ms)=>{const b=r.budget.memoryBudget,e=b?.elastic;return {ms:Math.round(ms*10)/10,effective:b?.effective??null,delivered:b?.delivered??null,total:r.budget.estimated,status:e?.status??null,reason:e?.reason??null,quietTurns:e?.state?.quietTurns??null,pressure:e?.pressure??null,covered:r.memory.covered,blocked:r.blocked,warnings:r.warnings,wireHash:hash(r.messages)};};
function runSequence(rows,memory,scenes){
 const before=hash({rows,memory}),preset=defaultPreset(),settings={context,output,regex:false};
 let prior=null;const turns=[],results=[];
 for(const [name,draft] of scenes){
  const input={rows,memory,preset,settings,draft};
  const start=performance.now(),r=compile({...input,elasticPrevious:prior}),ms=performance.now()-start;
  // Independent same-scene reference at the ceiling (first quiet turn held).
  // The compiler's conservative equivalence guard should preserve wire bytes.
  const reference=compile({...input,elasticPrevious:high});
  const record=measured(r,ms),ref=measured(reference,0);
  turns.push({name,...record,referenceEffective:ref.effective,referenceDelivered:ref.delivered,referenceTotal:ref.total,wireIdentical:record.wireHash===ref.wireHash,referenceBlocked:reference.blocked,memoryTokenDelta:ref.delivered-record.delivered,totalTokenDelta:ref.total-record.total,stableCoverage:JSON.stringify(r.memory.sourceIds)===JSON.stringify(reference.memory.sourceIds)});
  results.push(r);
  if(!r.blocked)prior=r.budget.memoryBudget?.elastic?.state??null;
 }
 return {turns,results,immutable:before===hash({rows,memory})};
}
const basicChecks=turns=>({
 allFit:turns.every(t=>!t.blocked&&!t.referenceBlocked&&Number.isFinite(t.delivered)&&t.delivered<=t.effective&&t.effective<=ceiling&&t.total<=context-output),
 allReported:turns.every(t=>t.status!==null&&t.quietTurns!==null),
 sameCoverage:turns.every(t=>t.stableCoverage),
 sameSceneWire:turns.every(t=>t.wireIdentical)
});
export async function runElasticCase(n){
 const {rows,state}=await narrativeFixture(n);
 const {turns,results,immutable}=runSequence(rows,state,[['quiet',quiet],['return',busy],['private',secret],['quiet-1',quiet],['quiet-2',quiet]]);
 const claim='Silas concealed the sapphire map inside a false drawer.',privateWire=wire(results[2]),returnWire=wire(results[1]);
 const checks={...basicChecks(turns),immutable,coverage:turns.every(t=>t.covered===state.volumes.reduce((sum,v)=>sum+v.source.length,0)),recentTail:results.every(r=>wire(r).includes('RECENT_NARRATIVE_TAIL')),ancientEcho:returnWire.includes('EXACT WORDS: "Still here."'),currentState:returnWire.includes('Nero is the observatory director.'),privateAudience:privateWire.includes(claim)&&results.every(r=>scopes(wire(r),claim))};
 return {fixture:'ordinary 40-message volumes',messages:n,volumes:state.volumes.length,turns,checks,passed:Object.values(checks).every(Boolean)};
}
// Controlled load: 48 distinct, long, source-backed historical assertions
// around 12 independent topics. Quiet query shares no topic. A compact
// single-volume archive isolates demand-driven expansion from archive pressure.
export function runElasticTransition(){
 const topics=['amber','birch','cobalt','dahlia','emerald','flint','garnet','hazel','indigo','jasper','kelp','linen'];
 const n=1000,rows=[],facts=[];
 for(let i=0;i<n;i++){
  const topic=i<48?topics[i%topics.length]:null;
  const text=topic?'The '+topic+' expedition recovered specimen '+i+'. '+('The inventory recorded dimensions, texture, provenance and catalog notation. ').repeat(27)+'End of specimen '+i+'.':'Travellers rested beside the road.';
  const mes=i===n-1?'The travellers pause. ELASTIC_RECENT_TAIL':text;
  const ref={id:'elastic-'+i,hash:hash(mes)};
  rows.push({name:i%2?'Narrator':'Player',is_user:i%2===0,mes,_memoryRef:ref});
  if(topic)facts.push({id:'specimen-'+i,kind:'genesis',category:'event',scope:'current',hidden:false,knows:[],text:mes,quote:mes,source:ref,message:i+1});
 }
 const volume={id:'compact',title:'Expedition archive',from:1,to:n-14,source:rows.slice(0,-14).map(r=>r._memoryRef),text:'# Narrative Chronicle\n- Travellers continued their expedition. [m1–m986]',approvedAt:'fixture'};
 const state={...emptyMemory(),mode:'chronicle',recent:14,budget:ceiling,volumes:[volume],facts,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3}};
 const crowded='Review the expedition specimens: '+topics.join(', ')+'.';
 const {turns,results,immutable}=runSequence(rows,state,[['quiet',quiet],['crowded',crowded],['quiet-1',quiet],['quiet-2',quiet]]);
 const [a,b,c,d]=turns;
 const checks={...basicChecks(turns),immutable,recentTail:results.every(r=>wire(r).includes('ELASTIC_RECENT_TAIL')),contracted:a.effective===16000,expanded:b.effective===ceiling&&b.delivered>a.delivered,hold:c.effective===ceiling&&c.status==='hysteresis-hold',contractedAgain:d.effective===16000&&d.status==='contracted',realSceneDemand:b.delivered>16000,quietWireUnchanged:a.wireHash===c.wireHash&&a.wireHash===d.wireHash};
 return {fixture:'controlled scene demand',messages:n,volumes:1,turns,checks,passed:Object.values(checks).every(Boolean)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const args=process.argv.slice(2),sizes=args.find(a=>a.startsWith('--sizes='))?.slice(8).split(',').map(Number)??[1000,10000,30000];
 console.log(JSON.stringify({benchmark:'Elastic Memory',context,output,ceiling,providerCalls:0,method:'Spectrum token estimate; same-scene reference held at ceiling; no inference or provider cache metrics'}));
 const controlled=runElasticTransition();console.log(JSON.stringify(controlled));let passed=controlled.passed;
 for(const n of sizes){const r=await runElasticCase(n);console.log(JSON.stringify(r));passed&&=r.passed;}
 if(args.includes('--strict')&&!passed)process.exitCode=2;
}
