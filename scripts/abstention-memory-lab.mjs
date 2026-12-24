// Independent fictional narratives, human-authored diverse evidence. Actual
// archive, reviewed links, Awakening and final compiler; no model answer.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {emptyMemory,memoryAction} from '../lib/memory-core.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {awaken} from '../lib/astral-awakening.js';
import {localE5} from '../lib/semantic-resonance.js';
import {localRerank} from '../lib/semantic-reranker.js';
import {createLocalTokenizer} from '../lib/local-tokenizer.js';
import {activeLinks} from '../lib/stable-memory.js';
import {evidenceRowMap} from '../lib/evidence-sources.js';
const fixtures=JSON.parse(readFileSync(new URL('./abstention-worlds.json',import.meta.url),'utf8'));
const sha=s=>createHash('sha256').update(s).digest('hex'),preset=defaultPreset(),settings={context:100000,output:8000};
const memoryText=p=>p.trace.map((t,i)=>t.source.startsWith('memory:')&&typeof p.messages[i]?.content==='string'?p.messages[i].content:'').filter(Boolean).join('\n');
const verifiedText=p=>p.trace.map((t,i)=>t.source==='memory:verified'&&typeof p.messages[i]?.content==='string'?p.messages[i].content:'').filter(Boolean).join('\n');
const idleScenes=[
 ['Iona looked through the window at a damp cobbled lane.','A dog barked in the courtyard.','She added another log to the fire.','Daylight faded behind the rooftops.','The room smelled of black tea and wool.','Someone shut the distant door.'],
 ['Вера подняла взгляд к серой линии гор.','В переулке погас фонарь.','Она поправила ремешок сумки.','За окном прошуршал дождь.','Едва слышно звякнула чашка.','На веранде погас свет.']
];
async function build(w,k){
 const TOTAL=480,RECENT=12,slots=new Map(),facts=[],chainIds=new Map();
 // Two unrelated records between distant chain points. All indexed distractors
 // are distinct authored assertions; idle prose is not a reviewed fact.
 const positions=[21,187,362];
 for(let c=0;c<w.chains.length;c++){
  const chain=w.chains[c];chainIds.set(chain.id,chain.events.map(([id])=>w.id+':'+id));
  for(let j=0;j<chain.events.length;j++){
   const [id,text]=chain.events[j],previous=chain.events[j-1]?.[1];
   const original=previous?(k?'Причина: '+previous+' Следствие: '+text:'Cause: '+previous+' Consequence: '+text):text;
   slots.set(positions[j]+c*17,{id:w.id+':'+id,text,original,chain:chain.id});
  }
 }
 let at=4;for(const [id,text] of w.other){while(slots.has(at))at++;slots.set(at,{id:w.id+':other:'+id,text,original:text});at+=10;}
 const secret=k?'Вера наедине сказала Феде, что её личный пароль — «снежный дрозд».':'Iona privately told Celia that the personal password was “winter heron.”';
 const knows=k?['Вера','Федя']:['Iona','Celia'],secretId=w.id+':secret';
 slots.set(449,{id:secretId,text:secret,original:secret,hidden:true,knows});
 const rows=Array.from({length:TOTAL},(_,i)=>{
  const f=slots.get(i),prose=f?.original??(i>=TOTAL-RECENT?w.scene:idleScenes[k][i%idleScenes[k].length]);
  const mes='<ru>'+prose+'</ru>\n<en><details closed><summary>recap</summary>'+ (f?'Earlier recorded event.':'An ordinary interval passed.')+'</details></en>';
  const r={mes,extra:{generation_identity:{user:w.player}},_memoryRef:{id:w.id+'-row-'+i,hash:sha(mes)}};
  if(f)facts.push({id:f.id,kind:'genesis',category:f.hidden?'secret':'event',scope:'current',text:f.text,quote:f.original,source:r._memoryRef,message:i+1,hidden:!!f.hidden,knows:f.knows??[]});
  return r;
 });
 const refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(r=>r._memoryRef.id===ref.id&&r._memoryRef.hash===ref.hash);
 let s={...emptyMemory(),mode:'chronicle',recent:RECENT,budget:24000,worldPulseEnabled:false,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts,entities:w.entities??[]};
 // Original selected rows remain addressable under compressed volumes.
 for(let from=1;from<=TOTAL-RECENT;from+=78){
  const to=Math.min(from+77,TOTAL-RECENT);
  s=await memoryAction(s,{type:'volume-draft',from,to},refs,read);
  const ordinary=[...slots.entries()].filter(([i,f])=>i>=from-1&&i<to&&!f.chain&&!f.hidden).map(([,f])=>f.text);
  const summary='# Archive '+from+'–'+to+'\n'+(ordinary.length?ordinary.join('\n'):'Ordinary intervals in the narrative.');
  s=await memoryAction(s,{type:'draft-edit',id:s.draft.id,text:summary},refs,read);
  s=await memoryAction(s,{type:'volume-apply',id:s.draft.id},refs,read);
 }
 // Gold links are explicitly reviewed from exact causal source pairs. This
 // tests retrieval, not the separate model auditor's inference.
 for(const ids of chainIds.values())for(let j=1;j<ids.length;j++)s=await memoryAction(s,{type:'stable-link',kind:'causes',from:ids[j-1],to:ids[j],evidence:ids[j]},refs,read);
 const links=activeLinks(s,s.facts,evidenceRowMap(rows));
 if(links.length!==w.chains.length*2)throw Error('Invalid fixture causal links '+w.id);
 return {s,rows,chainIds,secret,knows};
}
export async function runAbstentionLab({useTokenizer=true,embed=null,rerank=null,denseTimeout=120000,worlds=fixtures}={}){
 let tokenizer=null;if(useTokenizer)try{const e=await createLocalTokenizer().prepare('gemini-4-neon');if(e)tokenizer={estimate:s=>e.count(s)+6,memoize:true,method:e.name,name:e.name}}catch{}
 const results=[],safety=[];
 for(const w of worlds){const k=w.language?Number(w.language==="ru"):fixtures.findIndex(x=>x.id===w.id),{s,rows,chainIds,secret,knows}=await build(w,k),before=JSON.stringify(s);
  for(const budget of [6000,24000])for(const [id,draft,expected,other] of w.queries){
   const input={rows,memory:{...s,budget},preset,persona:{name:w.player},settings,draft};
   const a=embed?await awaken(input,{enabled:true,embed,timeout:denseTimeout,bge:!!rerank,...(rerank?{rerank}:{})}):null;
   const p=compile(a?.input??input,tokenizer),mem=memoryText(p),verified=verifiedText(p);
   const selected=new Set(p.memory.evidence.graph?.selectedFactIds??[]);
   const chains=[...chainIds].filter(([,ids])=>ids.some(id=>selected.has(id))).map(([chain])=>chain);
   const hit=expected?(chainIds.get(expected)??[]).every(id=>selected.has(id)):null;
   const falseChains=chains.filter(c=>c!==expected);
   const otherRecord=other?s.facts.find(f=>f.id===w.id+':other:'+other):null;
   const hiddenLines=verified.split('\n').filter(l=>l.includes(secret));
   const privacy=hiddenLines.every(l=>l.includes('HIDDEN')&&knows.every(name=>l.includes(name)));
   const rankings=a?.ranking?.items??[];
   results.push({world:w.id,budget,id,draft,expected,other,chains,hit,falseChains,otherHit:otherRecord?mem.includes(otherRecord.text):null,privacy,blocked:p.blocked,tokens:p.budget.memoryBudget?.delivered??0,...(a?{awakening:{status:a.status,rerankState:a.rerankState,ms:a.ms,admitted:rankings.filter(x=>x.admitted).map(x=>({id:x.id,e5Rank:x.e5Rank,similarity:x.similarity,bgeScore:x.bgeScore,foreground:x.lane==='primary',bgeRank:x.bgeRank})),chainRanks:rankings.filter(x=>[...chainIds.values()].flat().includes(x.id))}}:{})});
  }
  safety.push({world:w.id,rows:rows.length,facts:s.facts.length,volumes:s.volumes.length,unchanged:before===JSON.stringify(s)});
 }
 const positives=results.filter(r=>r.expected),negatives=results.filter(r=>!r.expected);
 return {tokenizer:tokenizer?.name??'estimate',results,safety,summary:{queries:results.length,positive:positives.length,hit:positives.filter(r=>r.hit).length,negative:negatives.length,negativeClean:negatives.filter(r=>!r.chains.length).length,falseChainQueries:results.filter(r=>r.falseChains.length).length,extraChains:results.reduce((n,r)=>n+r.falseChains.length,0),otherTargets:results.filter(r=>r.other).length,otherHits:results.filter(r=>r.otherHit).length,blocked:results.filter(r=>r.blocked).length,overBudget:results.filter(r=>r.tokens>r.budget).length,privacyErrors:results.filter(r=>!r.privacy).length}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const worlds=process.argv.includes('--identity-holdout')?JSON.parse(readFileSync(new URL('./identity-holdout.json',import.meta.url),'utf8')):process.argv.includes('--identity')?JSON.parse(readFileSync(new URL('./identity-worlds.json',import.meta.url),'utf8')):fixtures;
 console.log(JSON.stringify(await runAbstentionLab({worlds,useTokenizer:!process.argv.includes('--estimate'),embed:process.argv.includes('--dense')?localE5:null,rerank:process.argv.includes('--bge')?localRerank:null}),null,2));
}
