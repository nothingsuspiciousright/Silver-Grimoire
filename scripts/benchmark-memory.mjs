// Synthetic, reproducible end-to-end memory projection + Spectrum compiler.
// No user chat, network, provider, paid API, or writes to the story store.
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {emptyMemory,projectMemory} from '../lib/memory-core.js';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
import {createLocalTokenizer} from '../lib/local-tokenizer.js';
import {buildAstralFocus} from '../lib/astral-focus.js';
import {epochSnapshot,inheritStableMemory} from '../lib/stable-memory.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

export const INFINITY_SIZES=[100,500,1000,3000,10000,30000];
export const FINAL_SIZES=[1000,3000,10000];
const round=n=>Math.round(n*10)/10;
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const memoryStats=()=>{const m=process.memoryUsage();return {rssMiB:round(m.rss/1048576),heapMiB:round(m.heapUsed/1048576)}};
const recap=(prose,ops=[])=>'<ru>'+prose+'</ru>'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->':'')+'\n<en><details><summary>recap</summary>'+prose+'</details></en>';
export function infinityFixture(n){
 if(!Number.isSafeInteger(n)||n<100||n>30000||n%2)throw Error('Choose an even size from 100 to 30000');
 const rows=Array.from({length:n},(_,i)=>{
  const source='Source '+i+'. ';
  let text=source+'The travellers crossed the courtyard, recorded an ordinary encounter and continued their journey. Дорога продолжалась.';
  if(i===1)text=source+'The city charter forbids breaking sworn sanctuary. The sapphire astrolabe was placed beneath the cedar shelf.';
  if(i===3)text=source+'Only Rowan and Iris know the sealed map identifies the hidden passage.';
  if(i===5)text=source+'The brass key lies inside the garden chest.';
  if(i===n-2)text=source+'The travellers returned to the library.';
  if(i===n-1)text=source+'The courier delivered the silver parcel. RECENT_TAIL_MARKER';
  const ops=i===1?[{op:'ADD',id:'parcel_delivery',kind:'task',text:'Deliver the silver parcel',scope:'UNSPECIFIED',known:[]}]:i===n-1?[{op:'DONE',id:'parcel_delivery',text:'The courier delivered the silver parcel.'}]:[];
  return {name:i%2?'Narrator':'Player',is_user:i%2===0,mes:i%2?recap(text,ops):text,_memoryRef:{id:'r'+i,hash:'h'+i}};
 });
 const facts=[],volumes=[];
 const fact=(id,i,text,extra={})=>({id,kind:'genesis',category:'event',scope:'current',text,quote:'Source '+i+'.',source:rows[i]._memoryRef,message:i+1,hidden:false,knows:[],...extra});
 facts.push(fact('foundation',1,'The city charter forbids breaking sworn sanctuary.',{category:'world'}),fact('secret',3,'The sealed map identifies the hidden passage.',{category:'secret',hidden:true,knows:['Rowan','Iris']}),fact('state-old',5,'The parcel is awaiting delivery.',{kind:'anima',category:'object',slot:'object:parcel'}),fact('astrolabe',1,'The sapphire astrolabe was placed beneath the cedar shelf.'),fact('key',5,'The brass key lies inside the garden chest.'));
 const end=n-14;
 for(let start=0;start+40<=end;start+=40){
  const at=start+7,last=start+40,tag='journey '+start;
  const bullets=['- The travellers arrived at the courtyard ['+(start+1)+']',
    '- '+(start===0?'The sapphire astrolabe was placed beneath the cedar shelf. ':'')+('Recorded ordinary observations of '+tag+'. ').repeat(9)+'['+(start+2)+']',
    '- '+(start===0?'The brass key lies inside the garden chest. ':'')+('The group passed the old fountain during '+tag+'. ').repeat(9)+'['+(start+6)+']',
    '- The travellers continued onward ['+last+']'];
  const text='# Narrative Chronicle\n'+bullets.join('\n')+(start===0?'\n# Hidden Knowledge\nOnly Rowan and Iris know the sealed map identifies the hidden passage.':'');
  volumes.push({id:'v'+start,title:'Volume '+(start/40+1),from:start+1,to:last,source:rows.slice(start,last).map(r=>r._memoryRef),text,approvedAt:'fixture'});
  facts.push(fact('charter-'+start,at,'The city charter forbids breaking sworn sanctuary.',{category:'world'}),fact('journey-'+start,at,('Recorded the encounter and ordinary observations of '+tag+'. ').repeat(3)));
  if(start%200===0)facts.push(fact('private-'+start,at,'Private testimony for '+tag+' remains restricted.',{category:'secret',hidden:true,knows:['Rowan','Iris']}));
 }
 facts.push(fact('state-new',n-1,'The parcel has been delivered.',{kind:'anima',category:'object',slot:'object:parcel'}));
 const state={...emptyMemory(),mode:'chronicle',budget:20000,recent:14,volumes,facts,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:6}};
 return {rows,state};
}
const textOf=p=>[...p.blocks,...p.optional].map(b=>b.content).join('\n');
export function runInfinityCase(n,counter=null){
 const {rows,state}=infinityFixture(n),measure=counter?.estimate??estimate;
 const before=hash({rows,state}),baseline=memoryStats(),queries=['Where was the sapphire astrolabe beneath the cedar shelf?','Where is the brass key inside the garden chest?'];
 const results=[];
 for(const draft of queries){
  const focus=buildAstralFocus(rows,draft,state),start=performance.now();
  const p=projectMemory(state,rows,'',focus.query,null,measure,null,{adaptiveMandatoryBudget:true,continuity:focus.continuity});
  const projectionMs=round(performance.now()-start),t=performance.now();
  const compiled=compile({rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:8000},draft},counter);
  const compileMs=round(performance.now()-t),body=textOf(p),final=compiled.messages.map(m=>typeof m.content==='string'?m.content:'').join('\n');
  const l=compiled.budget.layers,allocated=p.tokens+p.optional.reduce((sum,b)=>sum+measure(b.content),0);
  const delivered=['archive','verified','worldPulse','recall','summary'].reduce((sum,k)=>sum+(l[k]??0),0);
  const expected=draft.includes('astrolabe')?'sapphire astrolabe was placed beneath the cedar shelf':'brass key lies inside the garden chest';
  results.push({query:draft,projectionMs,compileMs,projectedMemory:allocated,deliveredMemory:delivered,overBudget:Math.max(0,allocated-state.budget),foundation:p.evidence.foundation.tokens,protectedOverflow:p.evidence.composer.protectedOverflow,archive:p.archiveTokens,recall:p.optional.length,covered:p.covered.length,skipped:p.skipped.length,blocked:compiled.blocked,projectionBlocked:p.blocked,foundationPresent:body.includes('The city charter forbids breaking sworn sanctuary.'),secretPresent:body.includes('The sealed map identifies the hidden passage.'),secretScopeExplicit:body.includes('HIDDEN · KNOWS: Rowan, Iris')||body.includes('"Rowan","Iris"')&&body.includes('HIDDEN · KNOWS GROUP:'),latestState:body.includes('The parcel has been delivered.')&&!body.includes('The parcel is awaiting delivery.'),journalCurrent:body.includes('The courier delivered the silver parcel.'),recallPresent:body.includes(expected),recallDelivered:final.includes(expected),recentTailDelivered:final.includes('RECENT_TAIL_MARKER'),warnings:compiled.warnings.slice(0,3),memory:memoryStats()});
 }
 const rollback=projectMemory({...state,facts:state.facts.filter(f=>f.id!=='state-new')},rows.slice(0,-1),'','silver parcel',null,measure,null,{adaptiveMandatoryBudget:true});
 const rollbackBody=rollback.blocks.map(b=>b.content).join('\n');
 const staleRows=[...rows];staleRows[3]={...rows[3],_memoryRef:{id:'r3',hash:'changed'}};
 const stale=projectMemory(state,staleRows,'','sealed map',null,measure,null,{adaptiveMandatoryBudget:true});
 const safety={storageUnchanged:hash({rows,state})===before,rollbackRestored:rollbackBody.includes('The parcel is awaiting delivery.')&&!rollbackBody.includes('The parcel has been delivered.')&&!rollbackBody.includes('The courier delivered the silver parcel.'),staleSecretBlocked:stale.blocked&&stale.staleFacts.includes('secret'),staleVolumeNotCovered:!stale.covered.includes('r3')};
 const goals={budget:results.every(p=>p.projectedMemory<=20000&&p.deliveredMemory<=20000),recall:results.every(p=>p.recallPresent&&p.recallDelivered),generation:results.every(p=>!p.blocked&&p.recentTailDelivered)};
 return {messages:n,volumes:state.volumes.length,facts:state.facts.length,baseline,safety,goals,results};
}

// Multi-layer synthetic story: independently sourced links, mnemonic
// allusions, cooled epoch excerpts, and exact fork/replay checks.
export function finalFixture(n){
 if(n<1000)throw Error('Combined fixture requires at least 1000 messages');
 const {rows,state}=infinityFixture(n);
 const fact=(id,i,text,extra={})=>{
  rows[i]={...rows[i],mes:recap(text)};
  return {id,kind:'genesis',category:'event',scope:'current',text,quote:text,source:rows[i]._memoryRef,message:i+1,hidden:false,knows:[],...extra};
 };
 const a=fact('graph-origin',11,'The obsidian sextant cracked during the voyage.');
 const b=fact('graph-effect',111,'Because the obsidian sextant cracked, the captain diverted to the basalt harbor.');
 const m=fact('symphony-memory',13,'The courier gave the traveler a woven scarf before the farewell.',{resonance:{anticipation:[{en:'rain on the railway platform',ru:'дождь на железнодорожном перроне',kind:'sensory',refs:[14]}]}});
 const secret=fact('private-second',17,'A concealed letter is known only to Morgan.',{category:'secret',hidden:true,knows:['Morgan']});
 state.facts.push(a,b,m,secret);
 state.memoryLinks=[{id:'reviewed-causal',kind:'causes',from:a.id,to:b.id,evidence:b.id,approval:'astral-auditor',proof:{source:b.source,quote:b.quote,fromFingerprint:auditFingerprint(a),toFingerprint:auditFingerprint(b)}}];
 const event='- The ivory orrery was recovered beneath the observatory staircase. '+('The historical expedition continued carefully. '.repeat(5))+'[m42]';
 const old='# Narrative Chronicle\n- Arrived at the old harbor. [m41]\n'+event+'\n- Departure from the observatory. [m120]\n# Unresolved Threads\nThe northern debt remains unpaid.';
 rows[41]={...rows[41],mes:recap('The ivory orrery was recovered beneath the observatory staircase.')};
 state.epochConfig={enabled:true,target:40};
 state.epochs=[{id:'old-epoch',title:'Old epoch',volumes:['v40','v80']},{id:'new-epoch',title:'Recent epoch',volumes:['v120','v160']}];
 for(const e of state.epochs){const p=epochSnapshot(state,e.id);if(!p)throw Error('Invalid fixture epoch');e.distillation={signature:p.signature,text:e.id==='old-epoch'?old:'The travellers crossed the courtyard and continued onward.',approvedAt:'fixture'};}
 return {rows,state,event,a,b,m,secret};
}
export function runFinalCase(n,counter=null){
 const {rows,state,event,a,b,m,secret}=finalFixture(n),measure=counter?.estimate??estimate,before=hash({rows,state});
 const root=mkdtempSync(join(tmpdir(),'starlight-final-')),storage={root,story:'a'.repeat(32)};
 const probes=[
  {id:'graph',draft:'obsidian sextant basalt harbor',expected:[a.text,b.text],check:p=>p.evidence.graph?.selectedLinkIds.includes('reviewed-causal')},
  {id:'symphony',draft:'rain on the railway platform',expected:[m.text],check:p=>p.evidence.mnemonic?.selectedIds.includes(m.id)},
  {id:'epoch',draft:'ivory orrery observatory staircase',expected:[event],check:p=>p.stable.living.structuredEpochs>0&&p.optional.some(b=>b.source.startsWith('memory:recall:epoch:old-epoch:'))}
 ];
 const project=(q,s=state,rs=rows,cache=null)=>projectMemory(s,rs,'',q,null,measure,cache,{adaptiveMandatoryBudget:true});
 try{
  const results=probes.map(probe=>{
   const start=performance.now(),p=project(probe.draft),projectionMs=round(performance.now()-start);
   const t=performance.now(),compiled=compile({rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:8000},draft:probe.draft},counter),compileMs=round(performance.now()-t);
   const body=textOf(p),wire=compiled.messages.map(m=>typeof m.content==='string'?m.content:'').join('\n'),layers=compiled.budget.layers;
   return {probe:probe.id,projectionMs,compileMs,projectedMemory:p.tokens+p.optional.reduce((n,b)=>n+measure(b.content),0),deliveredMemory:['archive','verified','worldPulse','recall','summary'].reduce((n,k)=>n+(layers[k]??0),0),featureSelected:!!probe.check(p),expectedProjected:probe.expected.every(s=>body.includes(s)),expectedDelivered:probe.expected.every(s=>wire.includes(s)),protectedPresent:body.includes(secret.text)&&body.includes('HIDDEN · KNOWS: Morgan')&&body.includes('The northern debt remains unpaid.'),hintsNotAsserted:!p.blocks.some(b=>b.content.includes('rain on the railway platform')),blocked:compiled.blocked,projectionBlocked:p.blocked};
  });
  const q=probes[0].draft;
  const uncached=project(q),t=performance.now(),cold=project(q,state,rows,storage),coldMs=round(performance.now()-t),u=performance.now(),warm=project(q,state,rows,storage),warmMs=round(performance.now()-u);
  const sameProjection=(x,y)=>JSON.stringify(x.blocks)===JSON.stringify(y.blocks)&&JSON.stringify(x.optional)===JSON.stringify(y.optional)&&x.tokens===y.tokens&&x.blocked===y.blocked;
  const changed={...state,facts:state.facts.map(f=>f.id===a.id?{...f,text:'An amended historical assertion.'}:f)};
  const revised=project(q,changed);
  const branchRows=rows.slice(0,100),branch=inheritStableMemory(state,branchRows.map(r=>r._memoryRef)),fork=project(q,branch,branchRows);
  const staleRows=[...rows];staleRows[17]={...rows[17],_memoryRef:{...rows[17]._memoryRef,hash:'changed'}};
  const stale=project(q,state,staleRows,storage);
  const safety={storageUnchanged:hash({rows,state})===before,cacheParity:sameProjection(uncached,cold)&&sameProjection(cold,warm),amendedEdgeNotSelected:!(revised.evidence.graph?.selectedLinkIds??[]).includes('reviewed-causal')&&!textOf(revised).includes('REVIEWED LINK causes · graph-origin → graph-effect'),forkExcludesFuture:!branch.facts.some(f=>f.id===b.id)&&!branch.memoryLinks.length&&!textOf(fork).includes(b.text),staleSecretBlocked:stale.blocked&&stale.staleFacts.includes(secret.id),staleSecretNotProjected:!stale.blocks.some(b=>b.source==='memory:verified'&&b.content.includes(secret.text)),metadataNotAsserted:results.every(x=>x.hintsNotAsserted)};
  const goals={budget:results.every(x=>x.projectedMemory<=20000&&x.deliveredMemory<=20000),recall:results.every(x=>x.featureSelected&&x.expectedProjected&&x.expectedDelivered),protected:results.every(x=>x.protectedPresent),generation:results.every(x=>!x.blocked&&!x.projectionBlocked)};
  return {messages:n,goals,safety,results,cache:{coldMs,warmMs},memory:memoryStats()};
 }finally{rmSync(root,{recursive:true,force:true})}
}
async function main(){
 const args=process.argv.slice(2),model=args.find(s=>s.startsWith('--model='))?.slice(8),sizes=args.find(s=>s.startsWith('--sizes='))?.slice(8).split(',').map(Number)??INFINITY_SIZES;
 const tokenizer=createLocalTokenizer();let counter=null;
 try{
  if(model){const engine=await tokenizer.prepare(model);if(!engine)throw Error('No supported tokenizer for '+model);counter={name:engine.name,estimate:s=>engine.count(s)+6,method:engine.name+' + 6 per block'};}
  console.log(JSON.stringify({benchmark:'Infinity',node:process.version,platform:process.platform,model:model??null,method:counter?.method??'UTF-8 bytes / 3 + 6 per block (estimate)',note:'Synthetic local compiler benchmark, no model quality or Android latency measured.'}));
  let met=true;
  for(const n of sizes){const result=runInfinityCase(n,counter);console.log(JSON.stringify({suite:'baseline',...result}));met&&=Object.values(result.safety).every(Boolean)&&Object.values(result.goals).every(Boolean);}
  if(args.includes('--final'))for(const n of sizes.filter(n=>n>=1000&&n<=10000)){const result=runFinalCase(n,counter);console.log(JSON.stringify({suite:'combined',...result}));met&&=Object.values(result.safety).every(Boolean)&&Object.values(result.goals).every(Boolean);}
  if(args.includes('--strict')&&!met)process.exitCode=2;
 }finally{tokenizer.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await main();
