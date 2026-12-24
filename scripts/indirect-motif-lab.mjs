import {createHash} from 'node:crypto';
import {emptyMemory,memoryAction} from '../lib/memory-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {inheritStableMemory} from '../lib/stable-memory.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
const hash=s=>createHash('sha256').update(s).digest('hex');
const worlds=[
 {id:'harbor',owner:'Sera',other:'Tom',target:'Sera kept a tiny copper knot from Tom beside her bed. She explained aloud to the entire crew that it meant somebody would wait for her even if the last ship left without her.',answer:'tiny copper knot',meaning:'somebody would wait for her even if the last ship left without her',direct:'What did Sera do with the tiny copper knot?', indirect:'Sera fears being abandoned by the last ship. What earlier reminder suggested that someone would wait for her?',foil:'Sera bought a copper knot at the market for the netting repair.',negative:'How long did the lighthouse run on electric power?'},
 {id:'orchard',owner:'Miro',other:'Jules',target:'Miro touched two fingertips against the window frame whenever Jules departed. He explained aloud to the entire group that the gesture recalled their promise to forgive each other instead of demanding an apology.',answer:'two fingertips against the window frame',meaning:'their promise to forgive each other instead of demanding an apology',direct:'Why did Miro touch two fingertips against the window frame?',indirect:'What old custom reminded Miro that reconciliation need not require an apology?',foil:'Miro tapped two fingertips against the window frame to measure loose glass.',negative:'Which fruit variety has bright yellow flesh?'},
 {id:'railway',owner:'Anya',other:'Denis',target:'Anya folded a worn railway ticket into a triangle. She told the entire group aloud that the shape reminded her of Denis saying that choosing a different path was not betrayal.',answer:'railway ticket into a triangle',meaning:'choosing a different path was not betrayal',direct:'Why did Anya fold a railway ticket into a triangle?',indirect:'Что помогало Ане помнить, что другой жизненный выбор — не предательство?',foil:'Anya put a railway ticket into a triangle holder to pin it to the noticeboard.',negative:'How many kilometres of track did the council finance?'}
];
const settings={context:100000,output:15000},preset=defaultPreset();
const run=(rows,memory,draft)=>compile({rows,memory,settings,preset,persona:{name:'Narrator'},draft});
const wire=c=>c.trace.map((t,i)=>({source:t.source,text:c.messages[i]?.content??''})).filter(x=>x.source?.startsWith('memory:')).map(x=>x.text).join('\n');
for(const w of worlds){
 const N=208,old=12,foil=151,secret=30,secretText=w.owner+' and '+w.other+' privately agreed that the attic held a violet ledger.';
 const fill=i=>w.owner+' examined the routine station inventory item '+i+' beside the old wooden shelf. '+w.other+' recorded its condition and returned it to storage without comment.';
 const at=i=>i===old?w.target:i===foil?w.foil:i===secret?secretText:i>200?'A neutral afternoon; the clock ticked and rain began.':fill(i);
 const rows=Array.from({length:N},(_,j)=>{const i=j+1,mes='<ru>'+at(i)+'</ru>';return {mes,name:'Narrator',_memoryRef:{id:w.id+'-'+i,hash:hash(mes)}}});
 const refs=rows.map(r=>r._memoryRef),map=new Map(rows.map(r=>[r._memoryRef.id,r]));
 const read=async ref=>map.get(ref.id)?._memoryRef.hash===ref.hash?map.get(ref.id):undefined;
 let state={...emptyMemory(),mode:'chronicle',recent:8,budget:1600,worldPulseEnabled:false,evidenceConfig:{genesis:true,anima:true},stableConfig:{enabled:true,living:true,recallBudget:500,maxRecall:3}};
 const apply=async a=>state=await memoryAction(state,a,refs,read);
 for(let from=1;from<=200;from+=40){
  const to=from+39;
  await apply({type:'volume-draft',from,to});
  const lines=['# Narrative Chronicle','### Sunday, September 7, 1890'];
  for(let i=from;i<=to;i++)if(i!==secret)lines.push('* **E'+(i-from+1)+' (Scene)**: '+at(i)+' [m'+i+']');
  if(secret>=from&&secret<=to)lines.push('# Hidden Knowledge','- '+secretText+' [m'+secret+']');
  let items=secret>=from&&secret<=to?[{kind:'genesis',category:'secret',scope:'current',message:secret,text:secretText,quote:secretText,hidden:true,knows:[w.owner,w.other]}]:[];
  if(process.argv.some(x=>['--reviewed','--resonance'].includes(x))&&old>=from&&old<=to){const motifs={harbor:{en:'waiting despite departure',ru:'ожидание несмотря на отъезд'},orchard:{en:'forgiveness without an apology',ru:'прощение без извинения'},railway:{en:'choosing a different path was not betrayal',ru:'выбрать другой путь не предательство'}};items.push({kind:'genesis',category:'event',scope:'current',message:old,text:w.target,quote:w.target,hidden:false,knows:[],...(process.argv.includes('--resonance')?{resonance:{motifs:[{...motifs[w.id],role:'symbol',participants:[w.owner,w.other],refs:[old]}],cues:[motifs[w.id]]}}:{})});}
  await apply({type:'volume-generated-apply',id:state.draft.id,sourceFrom:from,jobId:w.id+'-'+from,finish:'stop',text:lines.join('\n'),bundledEvidence:{kind:'both',items,questions:[],questionUpdates:[]}});
  if(state.candidates.length)await apply({type:'evidence-audit',items:state.candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Original proves the statement.',privacy:c.hidden?'restricted':'public',...(c.hidden?{confirmedKnows:c.knows,permissionProof:c.knows.map(name=>({name,message:c.message,quote:c.quote}))}:{})}))});
 }
 const snapshot=JSON.stringify(state);
 if(process.argv.includes("--debug")) console.error(w.id,JSON.stringify(state.facts.map(f=>({text:f.text,scope:f.scope,hidden:f.hidden,knows:f.knows,resonance:f.resonance,proof:f.permissionProof}))));
 for(const type of ['direct','indirect','negative','private']){
  const c=run(rows,state,type==='private'?'What is the violet ledger hidden in the attic, and who knows about it?':w[type]),m=wire(c);
  console.log(JSON.stringify({world:w.id,type,hit:m.includes(w.target),foil:m.includes(w.foil),secret:m.includes(secretText),secretRestricted:m.split('\n').filter(l=>l.includes(secretText)&&/GENESIS/.test(l)).some(l=>l.includes('HIDDEN')&&l.includes('KNOWS: '+w.owner+', '+w.other)),budget:c.budget.memoryBudget?.delivered,blocked:c.blocked,audienceError:m.split('\n').filter(l=>l.includes(secretText)&&/GENESIS/.test(l)).some(l=>!l.includes('HIDDEN')||!l.includes('KNOWS: '+w.owner+', '+w.other)),hand:c.memory.evidence?.hand,episodes:c.memory.evidence?.relevanceSnapshot?.constellations?.episodes?.map(x=>({id:x.id,selected:x.selected,reason:x.reason})),nonmutating:JSON.stringify(state)===snapshot}));
 }
 const edited=rows.map((r,j)=>j===old-1?{...r,mes:'<ru>A variant without the symbol.</ru>',_memoryRef:{...r._memoryRef,hash:hash('replacement')}}:r);
 const next=inheritStableMemory(state,edited.map(r=>r._memoryRef));
 console.log(JSON.stringify({world:w.id,type:'edited-source',hit:wire(run(edited,next,w.direct)).includes(w.target)}));
}
