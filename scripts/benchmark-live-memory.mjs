// Read-only local replay of a real story's memory engine. Never call a provider,
// write a story mutation, or print story text, secret contents, or queries.
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import {createLibrarySelection} from '../lib/library-selection.js';
import {createLibrary} from '../lib/library-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {projectMemory} from '../lib/memory-core.js';
import {buildAstralFocus} from '../lib/astral-focus.js';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
import {createLocalTokenizer} from '../lib/local-tokenizer.js';

const args=process.argv.slice(2);
const arg=k=>args.find(s=>s.startsWith('--'+k+'='))?.slice(k.length+3);
const story=arg('story'),model=arg('model');
if(!story||!/^[a-f0-9]{32}$/.test(story))throw Error('Use --story=STORY_ID (32 hexadecimal characters)');
const selector=await createLibrarySelection(arg('data')??process.env.STARLIGHT_DATA??fileURLToPath(new URL('../.starlight-data/',import.meta.url)));
const {root}=await selector.current({ignore:process.env.STARLIGHT_LIBRARY_BASE_ONLY==='1'});
const narrative=createNarrative(root,createLibrary(root),createIdentity(root));
const snap=await narrative.snapshot(story),state=(await narrative.memory(story,snap.revision)).memory;
const rows=[];for await(const row of narrative.contextRows(story,snap.revision))rows.push(row);
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const original=hash({state,rows}),tokenizer=createLocalTokenizer();
const stop=new Set('the and was were has have had with from into that this their they them there when which while only after before about would could should under over upon been being also said says then than where what whose knows known remains remained record records fact facts current historical hidden secret narrator она его ему они это что как был была были уже еще ещё только после перед когда где который которая знала знает знал'.split(' '));
const words=s=>[...new Set(String(s??'').toLowerCase().normalize('NFKC').match(/[\p{L}]{4,}/gu)??[])].filter(w=>!stop.has(w));
const df=new Map();for(const f of state.facts??[])for(const w of words(f.text))df.set(w,(df.get(w)??0)+1);
const cue=f=>words(f.text).sort((a,b)=>(df.get(a)??0)-(df.get(b)??0)||b.length-a.length||a.localeCompare(b)).slice(0,4).join(' ');
const body=p=>p.blocks.map(b=>b.content).join('\n')+'\n'+p.optional.map(b=>b.content).join('\n');
const contains=(p,f)=>body(p).includes(f.text);
try{
 let counter=null;
 if(model){const engine=await tokenizer.prepare(model);if(!engine)throw Error('Local tokenizer unavailable for the chosen model');counter={name:engine.name,estimate:s=>engine.count(s)+6,method:engine.name+' + 6 per block'};}
 const measure=counter?.estimate??estimate,opts={adaptiveMandatoryBudget:true};
 const focus=buildAstralFocus(rows,'',state);
 const run=(q,o={})=>{const t=performance.now(),p=projectMemory(state,rows,'',q,null,measure,null,{...opts,...o});return {p,ms:Math.round(performance.now()-t)}};
 const summary=({p,ms})=>({ms,blocked:p.blocked,tokens:p.tokens+p.optional.reduce((n,b)=>n+measure(b.content),0),budget:p.budgetAllocation?.configured,expanded:p.budgetAllocation?.expanded===true,covered:p.covered.length,archiveIssues:p.archiveIssues.length,selected:p.evidence?.factSelection??null,archiveCards:p.evidence?.hand?{selected:p.evidence.hand.archiveSelected,total:p.evidence.hand.archiveCandidates}:null});
 const initial=run(focus.query,{sceneText:focus.sceneText,calendar:focus.calendar,continuity:focus.continuity});
 const baseline=summary(initial),deferred=new Set(initial.p.evidence?.composer?.deferredIds??[]);
 const candidates=(state.facts??[]).filter(f=>deferred.has(f.id)&&f.scope==='current'&&!f.historyOnly&&!f.lifecycle&&!f.uncertainty&&!contains(initial.p,f)&&typeof f.text==='string'&&f.text.length>25&&cue(f).split(' ').length>=2);
 // Rotate among early/mid/late records and both audiences. Never use full
 // assertions as retrieval queries. No private material in the report.
 const chosen=[],seen=new Set();
 for(const pool of [candidates.filter(f=>!f.hidden),candidates.filter(f=>f.hidden)]){
  const ordered=[...pool].sort((a,b)=>(a.message??0)-(b.message??0)||String(a.id).localeCompare(String(b.id)));
  for(const i of [0,Math.floor(ordered.length/2),ordered.length-1]){const f=ordered[i];if(f&&!seen.has(f.id)){seen.add(f.id);chosen.push(f)}}
 }
 const probes=[];
 for(const f of chosen){
  const replay=run(cue(f)),s=summary(replay);
  const returned=contains(replay.p,f);
  const selectedIds=new Set(replay.p.evidence?.composer?.selectedIds??[]);
  const returnedThroughRecord=selectedIds.has(f.id)||(replay.p.evidence?.foundation?.selectedIds??[]).includes(f.id)||(replay.p.evidence?.graph?.selectedFactIds??[]).includes(f.id);
  probes.push({id:f.id,sourceMessage:f.message??null,kind:f.kind,category:f.category,restricted:!!f.hidden,returned,returnedThroughRecord,...s});
 }
 const repeated=run(focus.query,{sceneText:focus.sceneText,calendar:focus.calendar,continuity:focus.continuity});
 const compiled=compile({rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:16000},draft:''},counter);
 const layers=compiled.budget.layers,delivered=compiled.budget.memoryBudget?.delivered??['archive','verified','worldPulse','recall','psyche'].reduce((n,k)=>n+(layers[k]??0),0);
 const latest=await narrative.snapshot(story);
 const report={benchmark:'Live Memory Replay',revision:snap.revision,messages:rows.length,volumes:state.volumes.length,epochs:state.epochs.length,facts:state.facts.length,configuredBudget:state.budget,method:counter?.method??'compiler estimate',baseline,probes,compiled:{blocked:compiled.blocked,delivered,expansion:compiled.budget.memoryBudget?.expansion??null,preset:'synthetic default; actual story memory and original source rows'},checks:{budget:[baseline,...probes].every(x=>x.tokens<=state.budget&&!x.expanded)&&delivered<=state.budget,unblocked:[baseline,...probes].every(x=>!x.blocked)&&!compiled.blocked,sourceCoverage:[baseline,...probes].every(x=>x.covered===baseline.covered&&x.archiveIssues===0),recalled:probes.length?probes.filter(p=>p.returned).length:null,probes:probes.length,repeatStable:hash(initial.p.blocks)===hash(repeated.p.blocks)&&hash(initial.p.optional)===hash(repeated.p.optional),inputUnchanged:hash({state,rows})===original,storyRevisionUnchanged:latest.revision===snap.revision},note:'Offline retrieval/assembly check, not an LLM quality score. Missed cues require inspection, not automatic evidence deletion.'};
 console.log(JSON.stringify(report,null,2));
}finally{tokenizer.close();}
