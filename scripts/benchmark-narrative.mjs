// Narrative Continuity acceptance: actual Spectrum compiler, active reviewed
// sources and the ordinary 24k Living hand. No provider calls or real chats.
// Run node scripts/benchmark-narrative.mjs [--sizes=1000,10000,30000] [--strict].
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {emptyMemory,projectMemory,recapEnvelope,LIVING_NARRATIVE_DOCTRINE,LIVING_LAYER_IDENTITY} from '../lib/memory-core.js';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
import {buildAstralFocus} from '../lib/astral-focus.js';
import {collectVolumePsyche} from '../lib/psyche-ledger.js';
import {awarenessVersion} from '../lib/chronos.js';
import {inheritStableMemory} from '../lib/stable-memory.js';
import {DIVERGENCE_GENERATION_RULES} from '../lib/divergence.js';
import {providerBody} from '../lib/gateway/index.js';
import {episodeCompanions,experienceContinuity} from '../lib/astral-relevance.js';
import {balanceLivingMemory} from '../lib/eternal-memory.js';

const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const round=n=>Math.round(n*10)/10;
const quote='Still here.';
const old='Nero worked as an observatory assistant.';
const current='Nero is the observatory director.';
const secret='Silas concealed the sapphire map inside a false drawer.';
const pattern='Ada tends to offer Rowan mint tea.';
const mood='The observatory reminds Ada of a winter farewell.';
const arcFirst='Ada suspected Rowan had lied about the telescope.';
const arcLast='Ada reconsidered her suspicion about the telescope.';
const rawEcho='Ada set the brass telescope beside the observatory window. Rowan listened. "'+quote+'"';
const scene='Ada and Rowan enter the observatory. Ada examines the brass telescope near the window. Sebastian asks about Nero.';
const body=p=>p.blocks.map(b=>b.content).join('\n');
const wire=p=>p.messages.map(m=>typeof m.content==='string'?m.content:'').join('\n');
const count=(s,v)=>s.split(v).length-1;
const makeRow=(i,text,recap='An ordinary scene.',user=false)=>{const mes=user?text:'<ru>'+text+'</ru>\n<en><details><summary>recap</summary>\n'+recap+'\n</details></en>';return {name:user?'Player':'Narrator',is_user:user,mes,_memoryRef:{id:'narrative-'+i,hash:hash(mes)}}};
const progressionClaims={
 award:'Professor Abraham Ronen awarded ten points to Ravenclaw after Anne Alwater summoned her tide-table book to the red chalk line without ringing the bell.',
 technique:'Anne Alwater cast precise Accio, halting her tide-table book at the chalk line without impact.',
 practice:'Anne Alwater’s custom acacia wand accepted Arresto Momentum on a tossed velvet cushion, suspending it midair before lowering it silently.',
 other:'Nero Alwater cast Arresto Momentum on a tossed velvet cushion, suspending it midair.',
 planned:'Anne Alwater planned to cast Arresto Momentum on a tossed velvet cushion.',
 private:'Anne Alwater cast Arresto Momentum on a tossed velvet cushion, suspending it midair.',
 later:'Anne Alwater cast Arresto Momentum on a tossed velvet cushion, lowering it silently.'
};
export async function narrativeFixture(n,{progression=false}={}){
 if(!Number.isSafeInteger(n)||n<1000||n>30000)throw Error('Choose 1000–30000 messages');
 const rows=Array.from({length:n},(_,i)=>makeRow(i,'Travellers continued along the road. Ordinary journey '+i+'.','Travellers continued along the road.',i%2===0));
 const facts=[];
 const put=(i,text,recap)=>{rows[i]=makeRow(i,text,recap);return rows[i]};
 const f=(id,i,text,extra={})=>{const fact={id,kind:'genesis',category:'event',scope:'current',hidden:false,knows:[],text,quote:text,source:rows[i]._memoryRef,message:i+1,...extra};facts.push(fact);return fact};
 put(1,'Ada and Rowan met Sebastian and Nero.');const entities=['Ada','Rowan','Sebastian','Nero'].map(name=>({id:name.toLowerCase(),en:name,ru:({Ada:'Ада',Rowan:'Роуэн',Sebastian:'Себастьян',Nero:'Неро'})[name],aliases_en:[],aliases_ru:[],source:rows[1]._memoryRef,quote:name,canonicalByUser:true}));
 put(3,rawEcho);f('echo',3,'Ada → Rowan: quiet reassurance; significance: a promise.',{category:'quote',quote});
 put(5,old);const previous=f('old-position',5,old,{kind:'anima',category:'condition',slot:'condition:nero-position'});
 const heard='Sebastian heard Nero say that he worked as an observatory assistant.';
 put(7,heard);previous.individualAwareness=[{version:awarenessVersion(previous),subject:'Sebastian',state:'known',basis:'told',source:rows[7]._memoryRef,quote:heard}];
 put(9,secret);f('secret',9,secret,{category:'secret',hidden:true,knows:['Silas']});
 const firstTea='Ada offered Rowan a cup of mint tea.';
 const secondTea='Ada brought Rowan mint tea during the rain.';
 put(11,firstTea);put(91,secondTea);f('pattern',91,pattern,{kind:'anima',category:'condition',slot:'condition:psyche:ada:pattern-tea-rowan',hidden:true,knows:['Ada'],quote:secondTea,support:[{source:rows[11]._memoryRef,message:12,quote:firstTea}]});
 const residue='INTERIOR [RESIDUE | owner: Ada | known: Ada]: '+mood;
 put(13,'Ada remembered the winter farewell.',residue);put(51,'Ada remembered the winter farewell again.',residue);put(131,'Ada recalled that winter farewell.',residue);
 const arc=(text,change)=>'INTERIOR [BELIEF | owner: Ada | known: Ada | arc: telescope-trust | change: '+change+']: '+text;
 put(15,arcFirst,arc(arcFirst,'observed'));put(55,'Ada was unsure whether Rowan had lied about the telescope.',arc('Ada was unsure whether Rowan had lied about the telescope.','uncertain'));put(135,arcLast,arc(arcLast,'reconsidered'));
 if(progression){
  const c=progressionClaims;
  for(const [id,i,text,extra] of [['practice',119,c.practice,{category:'object'}],['other',117,c.other,{}],['planned',109,c.planned,{}],['private',99,c.private,{hidden:true,knows:['Anne Alwater']}],['later',219,c.later,{}]]){
   put(i,text);f('progression-'+id,i,text,extra);
  }
  put(201,c.award+' '+c.technique);f('progression-award',201,c.award);f('progression-technique',201,c.technique);
 }
 const lastState=Math.floor(n/2)+1;put(lastState,current);f('new-position',lastState,current,{kind:'anima',category:'condition',slot:previous.slot});
 // No rare terms from the probe occur in the filler. Archive prose does not
 // contain the sought quote or secret: delivery must come from actual ledgers.
 for(let i=n-14;i<n;i++)rows[i]=makeRow(i,i===n-1?'The travellers settle their belongings. RECENT_NARRATIVE_TAIL':'The travellers wait quietly.','The travellers wait quietly.',i%2===0);
 const volumes=[],byId=new Map(rows.map(r=>[r._memoryRef.id,r]));
 for(let start=0;start+40<=n-14;start+=40){
  const end=start+40,v={id:'nv'+start,title:'Journey '+start,from:start+1,to:end,source:rows.slice(start,end).map(r=>r._memoryRef),text:'# Narrative Chronicle\n- Travellers continued the journey. [m'+(start+1)+']\n- They stopped for the night. [m'+end+']',approvedAt:'fixture'};
  const psyche=await collectVolumePsyche(v.source,async ref=>byId.get(ref.id),recapEnvelope);
  if(psyche)v.psyche=psyche;
  volumes.push(v);
  // Distinct optional history to compete for memory. The verified quotation
  // and assertion are actual source prose, not a synthetic source marker.
  const i=start+20;if(i!==lastState){const text=rows[i].mes;const original=rows[i].is_user?text:text.match(/<ru>(.*?)<\/ru>/s)?.[1];if(original)f('journey-'+start,i,original);}
 }
 const state={...emptyMemory(),mode:'chronicle',recent:14,budget:24000,facts,volumes,entities,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3}};
 return {rows,state,lastState};
}
export async function runNarrativeCase(n){
 const {rows,state,lastState}=await narrativeFixture(n),before=hash({rows,state});
 const measure=estimate;
 const run=(draft,rs=rows,s=state,overrides={})=>{
  const focus=buildAstralFocus(rs,draft,s),start=performance.now();
  const p=projectMemory(s,rs,'',focus.query,null,measure,null,{adaptiveMandatoryBudget:true,continuity:focus.continuity,sceneText:focus.sceneText,contextualCues:[focus.denseCues.primary,...focus.denseCues.background],calendar:focus.calendar,...overrides});
  const projectionMs=round(performance.now()-start);
  return {p,projectionMs,body:body(p)};
 };
 const positive=run(scene),negative=run('Ada buys bread at the market.');
 const start=performance.now(),compiled=compile({rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:8000,regex:false},draft:scene});
 const compileMs=round(performance.now()-start),final=wire(compiled),p=positive.p,text=positive.body;
 // A private fact need not occupy every pressured prompt. Test its delivery
 // in an independent relevant scene and its audience in both projections.
 const secretScene='Silas examines the sapphire map and checks the false drawer.';
 const secretProbe=run(secretScene);
 const secretCompiled=compile({rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:8000,regex:false},draft:secretScene});
 const secretWire=wire(secretCompiled);
 const scopedSecret=s=>s.split('\n').filter(line=>line.includes(secret)).every(line=>line.includes('HIDDEN · KNOWS: Silas'));
 const deliveredSecret=s=>s.includes(secret)&&scopedSecret(s);
 const checks={
  activeMemoryFits:!p.blocked&&p.tokens+(p.evidence.composer?.recallReserve??0)<=24000,
  compilerFits:!compiled.blocked&&compiled.budget.memoryBudget?.delivered<=24000&&compiled.budget.estimated<=92000,
  ancientEchoSelected:(p.evidence.echoResonance?.selected??0)>0&&count(text,'EXACT WORDS: "'+quote+'"')===1,
  ancientEchoDelivered:count(final,'EXACT WORDS: "'+quote+'"')===1,
  unrelatedEchoNotBoosted:(negative.p.evidence.echoResonance?.matched??0)===0,
  currentVersionDelivered:text.includes(current)&&final.includes(current),
  historicalAwarenessDelivered:text.includes('HISTORICAL ANIMA')&&text.includes(old)&&text.includes('"Sebastian","known","m8"')&&final.includes('"Sebastian","known","m8"'),
  secretRestricted:!secretProbe.p.blocked&&!secretCompiled.blocked&&deliveredSecret(secretProbe.body)&&deliveredSecret(secretWire)&&scopedSecret(text)&&scopedSecret(final),
  reviewedPatternDelivered:text.includes(pattern)&&final.includes(pattern),
  repeatedPsycheDelivered:text.includes('"distinctMessages":3')&&text.includes(mood)&&final.includes('"distinctMessages":3'),
  arcEndpointsDelivered:text.includes(arcFirst)&&text.includes(arcLast)&&final.includes(arcFirst)&&final.includes(arcLast),
  recentTailDelivered:final.includes('RECENT_NARRATIVE_TAIL'),
  guidanceOutsideMemory:!text.includes(LIVING_NARRATIVE_DOCTRINE)&&!text.includes(LIVING_LAYER_IDENTITY),
  guidanceAccuratelyReported:compiled.memory.evidence?.narrativeDoctrine?.admitted===true&&compiled.memory.evidence?.layerIdentity?.admitted===true&&count(final,LIVING_NARRATIVE_DOCTRINE)===1&&count(final,LIVING_LAYER_IDENTITY)===1
 };
 // Rewind to a complete prefix, preserving reviewed old facts only.
 const prefix=rows.slice(0,lastState),fork=inheritStableMemory(state,prefix.map(r=>r._memoryRef)),rolled=run(scene,prefix,fork);
 const changedRows=[...rows];changedRows[3]=makeRow(3,'Ada replaced the previous reply.');
 const stale=run(scene,changedRows);
 const changedPsycheRows=[...rows];changedPsycheRows[131]=makeRow(131,'Ada selected a different scene.');
 const stalePsyche=run(scene,changedPsycheRows);
 const safety={
  immutableInputs:before===hash({rows,state}),
  branchNoFuture:!rolled.body.includes(current)&&!fork.facts.some(f=>f.id==='new-position'),
  branchOldVersionRestored:rolled.body.includes(old),
  editedEchoNotProjected:!stale.body.includes('EXACT WORDS: "'+quote+'"'),
  editedPsycheNotCounted:!stalePsyche.body.includes('"distinctMessages":3'),
  unrelatedSecretRetained:state.facts.some(f=>f.id==='secret'&&f.hidden&&f.knows.length===1&&f.knows[0]==='Silas')&&scopedSecret(negative.body),
  relevantSecretFits:secretProbe.p.tokens+(secretProbe.p.evidence.composer?.recallReserve??0)<=24000&&secretCompiled.budget.memoryBudget?.delivered<=24000
 };
 return {messages:n,volumes:state.volumes.length,facts:state.facts.length,projectionMs:positive.projectionMs,compileMs,memoryTokens:p.tokens,wireMemoryTokens:compiled.budget.memoryBudget?.delivered??null,covered:p.covered.length,checks,safety,diagnostics:{echo:p.evidence.echoResonance,chronos:p.evidence.chronos,psyche:p.psyche?.recall,doctrine:p.evidence.narrativeDoctrine,identity:p.evidence.layerIdentity,secretProbe:{projected:secretProbe.body.includes(secret),delivered:secretWire.includes(secret),restricted:scopedSecret(secretWire),tokens:secretCompiled.budget.memoryBudget?.delivered},warnings:compiled.warnings.slice(0,4)},passed:[...Object.values(checks),...Object.values(safety)].every(Boolean)};
}

 // Grand Narrative: exact source-backed experience chain through the compiler
 // and native Gemini body. No model invocation, network or real story text.
export async function runGrandNarrativeCase(n){
 const {rows,state}=await narrativeFixture(n,{progression:true});
 const before=hash({rows,state}),c=progressionClaims,output=16000,context=100000;
 const config={protocol:'gemini',model:'gemini-test',params:{},geminiOptions:{},promptPostProcessing:'semi'};
 const query='Ravenclaw points bell. Professor Abraham Ronen.';
 const preset=defaultPreset(),settings={context,output,regex:false};
 const nativeText=p=>{
  const b=providerBody(config,p.messages,output);
  return [...(b.systemInstruction?.parts??[]),...b.contents.flatMap(m=>m.parts??[])].map(x=>x.text??'').join('\n');
 };
 const run=(draft,rs=rows,memory=state)=>{
  const start=performance.now(),p=compile({rows:rs,memory,preset,settings,draft}),ms=round(performance.now()-start);
  const evidence=p.memory.evidence??{},snapshot=evidence.relevanceSnapshot?.items??[];
  return {p,ms,text:nativeText(p),snapshot,composer:evidence.composer??{}};
 };
 const positive=run(query),negative=run('Ada buys bread at the market.');
 const chosen=(r,id)=>r.composer.selectedIds?.includes('progression-'+id)===true;
 const entry=(r,id)=>r.snapshot.find(x=>x.id==='progression-'+id);
 const changed=[...rows];changed[119]=makeRow(119,'Anne selected a different training scene.');
 const stale=run(query,changed);
 const noFuture=rows.slice(0,201),fork=inheritStableMemory(state,noFuture.map(r=>r._memoryRef)),rolled=run(query,noFuture,fork);
 const budgetFits=r=>!r.p.blocked&&r.p.budget.estimated<=context-output&&r.p.budget.memoryBudget?.delivered<=r.p.budget.memoryBudget?.effective;
 const privateScoped=r=>r.text.split('\n').filter(line=>line.includes(c.private)).every(line=>line.includes('HIDDEN · KNOWS: Anne Alwater'));
 const doctrine=positive.p.memory.evidence?.narrativeDoctrine?.admitted===true;
 // The real compiler may retrieve all three records directly or protect a
 // durable object record before fallback links are needed. Verify that wire
 // delivery independently, then exercise the fallback under controlled ranks
 // with the same source-backed ledger at each archive scale.
 const records=state.facts.map(f=>({id:f.id,f,index:f.message-1,line:f.text,score:f.id==='progression-award'?3.76:0,sceneTier:f.id==='progression-award'?'direct':'unmatched',sceneEligible:f.id==='progression-award'}));
 const episodeLinks=episodeCompanions(records,state.entities),experienceLinks=experienceContinuity(records,state.entities,episodeLinks);
 const controlled=balanceLivingMemory({protectedLines:[],optionalRecords:records,episodeLinks,experienceLinks,render:(base,selected)=>[...base,...selected.map(r=>r.line)].join('\n'),measure:estimate,target:16000});
 const controlledAdmission=(layer,id,anchor)=>(controlled.diagnostics[layer]?.admissions??[]).some(x=>x.id==='progression-'+id&&x.anchor==='progression-'+anchor);
 const deliveredEntry=id=>entry(positive,id)?.chosen===true;
 const checks={
  actualBudgetFits:budgetFits(positive)&&budgetFits(negative)&&budgetFits(rolled),
  archiveCoverage:positive.p.memory.covered===state.volumes.reduce((sum,v)=>sum+v.source.length,0),
  awardDirect:entry(positive,'award')?.reason==='direct-history'&&chosen(positive,'award'),
  techniqueDelivered:deliveredEntry('technique'),
  priorExperienceDelivered:deliveredEntry('practice'),
  controlledEpisodeCompanion:controlledAdmission('episodeCoherence','technique','award'),
  controlledPriorExperience:controlledAdmission('experienceContinuity','practice','technique'),
  controlledChainFits:[c.award,c.technique,c.practice].every(x=>count(controlled.content,x)===1)&&estimate(controlled.content)<=16000,
  controlledExcludedFromExperience:['other','planned','private','later'].every(id=>!(controlled.diagnostics.experienceContinuity?.admissions??[]).some(x=>x.id==='progression-'+id)),
  wholeChainOnNativeWire:[c.award,c.technique,c.practice].every(x=>count(positive.text,x)===1),
  noUnrelatedChain:['award','technique','practice'].every(id=>!chosen(negative,id)),
  excludedFromExperience:['other','planned','private','later'].every(id=>!(positive.composer.experienceContinuity?.admissions??[]).some(x=>x.id==='progression-'+id)),
  privateAudience:privateScoped(positive)&&privateScoped(negative),
  canonGuidanceOnce:count(positive.text,DIVERGENCE_GENERATION_RULES)===1,
  progressionGuidanceEveryScale:doctrine&&[positive,negative,rolled].every(r=>count(r.text,LIVING_NARRATIVE_DOCTRINE)===1&&count(r.text,LIVING_LAYER_IDENTITY)===1),
  guidanceOutsideMemoryBudget:positive.p.trace.filter(t=>['memory:narrative-instruction','memory:layer-identity-instruction'].includes(t.source)).length===2&&positive.p.budget.layers.other>=estimate(LIVING_NARRATIVE_DOCTRINE)+estimate(LIVING_LAYER_IDENTITY),
  protectedTail:positive.text.includes('RECENT_NARRATIVE_TAIL'),
  stalePracticeNotSelected:!chosen(stale,'practice')&&!(stale.composer.experienceContinuity?.admissions??[]).some(x=>x.id==='progression-practice'),
  branchNoFuture:!fork.facts.some(x=>['progression-award','progression-technique','progression-later'].includes(x.id))&&!rolled.text.includes(c.award)&&!rolled.text.includes(c.technique),
  immutableInputs:before===hash({rows,state})
 };
 return {messages:n,volumes:state.volumes.length,context,output,providerCalls:0,checks,passed:Object.values(checks).every(Boolean),diagnostics:{compileMs:positive.ms,estimatedInput:positive.p.budget.estimated,memoryBudget:positive.p.budget.memoryBudget?.effective,memoryDelivered:positive.p.budget.memoryBudget?.delivered,doctrine,chain:['award','technique','practice'].map(id=>entry(positive,id)),episode:positive.composer.episodeCoherence,experience:positive.composer.experienceContinuity,controlledEpisode:controlled.diagnostics.episodeCoherence,controlledExperience:controlled.diagnostics.experienceContinuity,staleBlocked:stale.p.blocked,warnings:positive.p.warnings}};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const args=process.argv.slice(2),sizes=args.find(a=>a.startsWith('--sizes='))?.slice(8).split(',').map(Number)??[1000,10000,30000];
 let passed=true;
 console.log(JSON.stringify({benchmark:'Narrative Continuity',context:100000,output:8000,memory:24000,method:'Spectrum UTF-8 token estimate',providerCalls:0,note:'Tests prompt delivery and replay, not generated prose quality.'}));
 for(const n of sizes){const result=await (args.includes('--grand')?runGrandNarrativeCase(n):runNarrativeCase(n));console.log(JSON.stringify(result));passed&&=result.passed;}
 if(args.includes('--strict')&&!passed)process.exitCode=2;
}
