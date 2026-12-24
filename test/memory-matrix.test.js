import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyMemory,LIVING_NARRATIVE_DOCTRINE,LIVING_LAYER_IDENTITY,AUDIENCE_NARRATIVE_RULES,recapEnvelope} from '../lib/memory-core.js';
import {collectVolumePsyche} from '../lib/psyche-ledger.js';
import {DIVERGENCE_GENERATION_RULES} from '../lib/divergence.js';
import {volumeSignature} from '../lib/stable-memory.js';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
function fixture(n){
 const rows=Array.from({length:n},(_,i)=>({mes:i%2?'User response '+i:'<ru>'+('A long ordinary scene unfolded. '.repeat(15))+i+'</ru><en>Recap '+i+'</en>',is_user:i%2===1,_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const volumes=[],capsules=[];const end=Math.floor((n-20)/40)*40;
 for(let i=0;i<end;i+=40){const v={id:'v'+i,title:'Volume '+i,source:rows.slice(i,i+40).map(r=>r._memoryRef),text:'History '+i+' '+('A detailed ordinary sequence. '.repeat(10)),from:i+1,to:i+40};volumes.push(v);capsules.push({volume:v.id,signature:volumeSignature(v),text:'Milestone '+i,pins:[]})}
 const memory={...emptyMemory(),mode:'chronicle',recent:14,budget:32000,chronicleConfig:{reservePercent:48},stableConfig:{enabled:true,recallBudget:4000,maxRecall:3},volumes,capsules,evidenceConfig:{genesis:true,anima:true},facts:[{id:'secret',kind:'genesis',hidden:true,knows:[],text:'SENTINEL SECRET',source:rows[0]._memoryRef}],summaryEnabled:true,summary:{manual:true,text:'OVERVIEW SENTINEL'},summaryConfig:{position:'before-history',template:'[Summary: {{summary}}]',budget:32000}};
 return {rows,memory,end,preset:defaultPreset(),draft:'CURRENT USER DRAFT'};
}
for(const n of [300,1000,3000,10000])for(const context of [48000,64000,100000])test('memory matrix '+n+' rows / '+context,()=>{
 const f=fixture(n),input={...f,settings:{context,output:4096,recapOnly:true,recapDepth:4}};
 const p=compile(input);assert.equal(p.blocked,false,p.warnings.join('; '));assert.equal(p.memory.covered,f.end);assert.equal(p.memory.skipped,0);
 assert.equal(p.messages.filter(m=>m.content.includes('SENTINEL SECRET')).length,1);assert.equal(p.messages.filter(m=>m.content.includes('OVERVIEW SENTINEL')).length,1);
 assert.equal(p.messages.findLast(m=>m.role==='user').content,f.draft);assert.equal(p.budget.estimated,p.messages.reduce((n,m)=>n+estimate(m.content),0));assert(p.budget.estimated<=p.budget.available);assert.equal(Object.values(p.budget.layers).reduce((a,b)=>a+b,0),p.budget.estimated);assert(p.budget.layers.verified>0);assert(p.budget.layers.archive>0);assert(p.budget.layers.summary>0);assert.equal(p.budget.summaryDelivery,'automatic');
 const sources=p.trace.map(x=>x.source);assert.equal(new Set(sources.filter(x=>x.startsWith('memory:'))).size,sources.filter(x=>x.startsWith('memory:')).length);
 assert(sources.indexOf('memory:v0')<sources.indexOf('memory:v40'));assert(sources.indexOf('memory:v0')<sources.indexOf('draft'));assert(p.savings.archive.estimated>0);
 for(let i=n-14;i<n;i++)assert(sources.includes('history:'+i));
 assert.deepEqual(p,compile(input));
});
test('stale volume restores surviving originals without recap-only shortening, or blocks if omitted',()=>{
 const f=fixture(300);f.rows[1]={...f.rows[1],mes:'Changed source',_memoryRef:{id:'r1',hash:'changed'}};
 const roomy=compile({...f,settings:{context:100000,output:4096,recapOnly:true,recapDepth:0}});
 assert.equal(roomy.blocked,false,roomy.warnings.join('; '));assert.equal(roomy.memory.integrity.fallbackRequired,40);assert.equal(roomy.memory.integrity.fallbackIncluded,40);assert(roomy.messages.some(m=>m.content.includes('A long ordinary scene unfolded.')));
 const tight=compile({...f,settings:{context:2048,output:1024,recapOnly:true,recapDepth:0}});assert(tight.blocked);assert(tight.memory.integrity.fallbackMissing>0);assert(tight.warnings.some(w=>w.includes('Archive continuity')));
});
test('zero reserve still protects tail; duplicate volume identity blocks',()=>{
 const f=fixture(300);f.memory.chronicleConfig={reservePercent:0};f.rows.at(-2).mes='x'.repeat(16000);
 const p=compile({...f,settings:{context:2048,output:1000}});assert(p.blocked);assert(p.warnings.some(w=>w.includes('protected history')));
 f.memory.volumes.push({...f.memory.volumes[0]});
 const q=compile({...f,settings:{context:100000,output:1000}});assert(q.blocked);assert(q.memory.integrity.archiveIssues.some(x=>x.reason==='duplicate-volume-id'));
});
test('deleted source is reported separately from surviving fallback',()=>{
 const f=fixture(300);f.rows.splice(2,1);const p=compile({...f,settings:{context:100000,output:4096}});assert.equal(p.memory.integrity.archiveIssues[0].missing,1);assert.equal(p.memory.integrity.fallbackRequired,39);
});

test('stale archive fallback bypasses destructive prompt regex and is counted exactly once',()=>{
 const f=fixture(300),sentinel='EXACT_FALLBACK_SENTINEL';f.rows[1]={...f.rows[1],mes:sentinel,_memoryRef:{id:'r1',hash:'changed'}};
 const globalRegex={enabled:true,rules:[{id:'erase',scriptName:'Erase sentinel',findRegex:'/EXACT_FALLBACK_SENTINEL/g',replaceString:'',placement:[1,2],promptOnly:true,markdownOnly:false,disabled:false}]};
 const p=compile({...f,globalRegex,settings:{context:100000,output:4096,regex:true,recapOnly:true,recapDepth:0}});
 assert(!p.blocked,p.warnings.join('; '));assert(p.messages.some(m=>m.content===sentinel));assert.equal(p.budget.layers.fallback,p.trace.filter(x=>/^history:(?:[0-9]|[12][0-9]|3[0-9])$/.test(x.source)).reduce((n,x)=>n+x.estimatedTokens,0));assert.equal(Object.values(p.budget.layers).reduce((n,v)=>n+v,0),p.budget.estimated);
});
test('oversized mandatory evidence and summary are not silently cut; optional recall cannot bypass total budget',()=>{
 const f=fixture(300);f.memory.facts[0].text='PRIVATE_SENTINEL '+('important '.repeat(1200));f.memory.summary.text='SUMMARY_SENTINEL '+('overview '.repeat(800));
 const p=compile({...f,settings:{context:4096,output:1024}});assert(p.blocked);assert(p.messages.some(m=>m.content.includes('PRIVATE_SENTINEL')));assert(p.messages.some(m=>m.content.includes('SUMMARY_SENTINEL')));assert.equal(p.budget.layers.recall,0);assert.equal(Object.values(p.budget.layers).reduce((a,b)=>a+b,0),p.budget.estimated);
});

test('verified archive skips irrelevant oversized prompt regex input while invalid archive restores it',()=>{
 const f=fixture(300);f.rows[0].mes='x'.repeat(520000);const rules={enabled:true,rules:[{id:'r',scriptName:'Tail transform',findRegex:'/Recap/g',replaceString:'Memory',placement:[2],promptOnly:true,markdownOnly:false,disabled:false}]};
 const p=compile({...f,globalRegex:rules,settings:{context:100000,output:4096,regex:true,recapOnly:false}});
 assert(!p.blocked,p.warnings.join('; '));assert.equal(p.savings.archivedRowsSkipped,f.end);assert(!p.warnings.some(x=>x.includes('oversized record')));assert(!p.trace.some(x=>x.source==='history:0'));assert(p.messages.some(x=>x.content.includes('Memory 298')));
 const changed={...f,rows:[{...f.rows[0],_memoryRef:{id:'r0',hash:'changed'}},...f.rows.slice(1)]};const q=compile({...changed,globalRegex:rules,settings:{context:100000,output:4096,regex:true,recapOnly:false}});assert(q.blocked);assert.equal(q.memory.integrity.fallbackRequired,40);assert.equal(q.savings.archivedRowsSkipped,f.end-40);
});
test('token estimator preserves UTF-8 accounting for Cyrillic, emoji and isolated surrogates',()=>{for(const s of ['','plain text','Звёзды⠀над морем','🌙✧','\\ud800','\\udc00'])assert.equal(estimate(s),Math.ceil(new TextEncoder().encode(s).length/3)+6)});

test('single injected counter governs prompt, archive, evidence, summary and savings',()=>{
 const f=fixture(300),measure=s=>Math.ceil(s.length/7)+6,counter={name:'fixture',estimate:measure,method:'fixture counter'};
 const p=compile({...f,settings:{context:48000,output:4096,recapOnly:true,recapDepth:4}},counter);
 assert(!p.blocked,p.warnings.join('; '));assert.equal(p.budget.estimated,p.messages.reduce((n,m)=>n+measure(m.content),0));// The configured input budget has no implicit percentage reserve (13ed124).
 assert.equal(p.budget.available,48000-4096);assert.equal(p.budget.safety,0);assert.equal(p.budget.tokenizer,'fixture');
 assert(p.messages.some(m=>m.content.includes('SENTINEL SECRET')));assert(p.messages.some(m=>m.content.includes('OVERVIEW SENTINEL')));assert.equal(p.memory.covered,f.end);
 assert.equal(p.budget.layers.archive,p.trace.filter(m=>/^memory:v\d+$/.test(m.source)).reduce((n,m)=>n+m.estimatedTokens,0));
 const guidance=p.trace.filter(m=>['memory:echoes-instruction','memory:divergence-instruction'].includes(m.source));assert.equal(guidance.length,2);assert(p.budget.layers.other>=guidance.reduce((n,m)=>n+m.estimatedTokens,0));assert(p.savings.archive.estimated>0);
});

// The injected counter measures characters, not provider tokens. Preserve the
// original pressure window after charging the actual mandatory Divergence text.
// 3077 = previous 3736-character window minus the old 659-character audience rule.
// Include the current audience rule explicitly, so the remaining memory window stays identical.
// All permanent generation guidance is charged separately from the memory hand.
const pressureContext=3077+AUDIENCE_NARRATIVE_RULES.length+DIVERGENCE_GENERATION_RULES.length+LIVING_NARRATIVE_DOCTRINE.length+LIVING_LAYER_IDENTITY.length;
function livingPressureFixture(){
 const rows=Array.from({length:6},(_,i)=>({mes:'Witness '+i,is_user:i%2===1,_memoryRef:{id:'p'+i,hash:'h'+i}}));
 const fact=(i,text,extra={})=>({id:'p-f'+i,kind:'genesis',category:'event',scope:'current',text,quote:rows[i].mes,source:rows[i]._memoryRef,message:i+1,hidden:false,knows:[],...extra});
 const facts=[fact(0,'PRIVATE OATH',{hidden:true,knows:['Iris'],category:'secret'}),fact(1,'Amber compass '+('compass '.repeat(110))),fact(2,'Garden rose '+('garden '.repeat(110))),fact(3,'Silver lantern '+('lantern '.repeat(110)))];
 const memory={...emptyMemory(),mode:'chronicle',recent:2,budget:6000,worldPulseEnabled:false,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts,summaryEnabled:true,summary:{manual:true,text:'SUMMARY SENTINEL'},summaryConfig:{position:'before-history',template:'[Summary: {{summary}}]',budget:6000}};
 const preset=defaultPreset();preset.prompts[0].content='PRESET '+('x'.repeat(1500));
 return {rows,memory,preset,draft:'Amber compass, garden rose, silver lantern',webSearchGuidance:'GUIDANCE '+('y'.repeat(100)),settings:{context:pressureContext,output:512,note:{enabled:true,position:'depth',text:'NOTE '+('z'.repeat(100))}}};
}
test('Living memory yields optional history to actual preset, summary, draft and protected tail without changing stored budget',()=>{
 const f=livingPressureFixture(),before=structuredClone(f),counter={name:'fixture',estimate:s=>s.length,method:'fixture'};
 const roomy=compile({...f,settings:{...f.settings,context:12000}},counter),tight=compile(f,counter);
 assert(!roomy.blocked,roomy.warnings.join('; '));assert(!tight.blocked,tight.warnings.join('; '));
 const body=p=>p.messages.map(m=>m.content).join('\n'),a=roomy.memory.budgetAllocation,b=tight.memory.budgetAllocation;
 assert.equal(a.configured,6000);assert.equal(b.configured,6000);assert(b.contextTarget<6000);assert.equal(b.contextOverflow,0);assert.equal(b.expanded,false);
 assert(b.mandatory<a.mandatory);assert.match(body(tight),/HIDDEN · KNOWS: Iris/);assert.match(body(tight),/PRIVATE OATH/);
 assert.match(body(tight),/SUMMARY SENTINEL/);assert.match(body(tight),/PRESET/);assert.match(body(tight),/GUIDANCE/);assert.match(body(tight),/NOTE/);
 assert(tight.trace.some(x=>x.source==='history:4'));assert(tight.trace.some(x=>x.source==='history:5'));assert(tight.trace.some(x=>x.source==='draft'));
 assert(tight.budget.estimated<=tight.budget.available);assert.equal(tight.budget.estimated,tight.messages.reduce((n,m)=>n+m.content.length,0));
 assert.equal(Object.values(tight.budget.layers).reduce((n,v)=>n+v,0),tight.budget.estimated);
 assert.deepEqual(f,before);
});
test('Mandatory generation guidance is charged even when the legacy pressure window cannot fit',()=>{
 const f=livingPressureFixture(),counter={estimate:s=>s.length,method:'fixture'};
 const p=compile({...f,settings:{...f.settings,context:4096}},counter);
 assert(p.blocked);assert(p.memory.budgetAllocation.contextOverflow>0);
 assert(p.messages.some(m=>m.content.includes(DIVERGENCE_GENERATION_RULES)));
 assert(p.messages.some(m=>m.content.includes(LIVING_NARRATIVE_DOCTRINE)));
 assert(p.messages.some(m=>m.content.includes(LIVING_LAYER_IDENTITY)));
 assert(p.messages.some(m=>m.content.includes('SUMMARY SENTINEL')));
 assert.equal(p.budget.layers.recall,0);
});
test('Living context pressure never trims an uncertain private record to make an impossible request fit',()=>{
 const f=livingPressureFixture(),counter={estimate:s=>s.length,method:'fixture'};
 f.memory.facts[0].text='PRIVATE OATH '+('exact secret '.repeat(400));
 f.memory.facts[0].uncertainty='The current status of the oath is unknown.';
 const p=compile(f,counter);
 assert(p.blocked);assert(p.memory.budgetAllocation.contextOverflow>0);
 assert(p.messages.some(m=>m.content.includes(f.memory.facts[0].text)));
 assert(p.messages.some(m=>m.content.includes('SUMMARY SENTINEL')));
 assert.equal(p.budget.layers.recall,0);
});

test('Living context pressure defers an independent unrelated private card whole without expanding or deleting it',()=>{
 const f=livingPressureFixture(),counter={estimate:s=>s.length,method:'fixture'};
 f.memory.facts[0].text='PRIVATE OATH '+('exact secret '.repeat(400));
 const before=structuredClone(f),p=compile(f,counter),a=p.memory.budgetAllocation;
 assert(!p.blocked,p.warnings.join('; '));assert.equal(a.expanded,false);assert.equal(a.contextOverflow,0);
 assert(p.memory.evidence.composer.deferredIds.includes(f.memory.facts[0].id));
 assert(!p.messages.some(m=>m.content.includes('PRIVATE OATH')));
 assert(p.messages.some(m=>m.content.includes('SUMMARY SENTINEL')));
 assert.deepEqual(f,before);assert(p.budget.estimated<=p.budget.available);
});

test('Summary macro is charged once during Living context pressure and diagnostics match actual allocation',()=>{
 const f=livingPressureFixture(),counter={estimate:s=>s.length,method:'fixture'};
 f.memory.summaryConfig={...f.memory.summaryConfig,position:'none'};
 f.memory.summary.text='SUMMARY MACRO '+('plot '.repeat(50));
 f.preset.prompts[0].content+=' {{summary}}';
 const p=compile(f,counter),a=p.memory.budgetAllocation;
 assert(!p.blocked,p.warnings.join('; '));assert.equal(p.budget.summaryDelivery,'macro');assert.equal(p.budget.layers.summary,0);
 assert.equal(p.messages.filter(m=>m.content.includes('SUMMARY MACRO')).length,1);
 assert.deepEqual(p.budget.memoryPressure,{configured:a.configured,target:a.contextTarget,overflow:a.contextOverflow});
 const minimum=p.trace.filter(m=>['history:4','history:5','draft'].includes(m.source)).reduce((n,m)=>n+m.estimatedTokens,0);
 assert.equal(a.contextTarget,p.budget.available-(p.budget.mandatory-a.mandatory)-minimum);
 assert.equal(Object.values(p.budget.layers).reduce((n,v)=>n+v,0),p.budget.estimated);
});

const liveSource=s=>['memory:verified','memory:world-pulse','memory:psyche'].includes(s)||s.startsWith('memory:recall:');
test('Lunar Cache places live Chronicle after the entire user turn and before Post History at any recap depth',async()=>{
 const f=fixture(241);
 f.preset.prompts.at(-1).content='Closing instruction';
 f.rows[0].mes='<ru>Past scene</ru><en><details closed><summary>recap</summary>\nHIDDEN [BELIEF | owner: Al | known: Al]: Suspected Edward preferred Munich.\n</details></en>';
 const volume=f.memory.volumes[0];
 volume.psyche=await collectVolumePsyche(volume.source,async ref=>f.rows.find(r=>r._memoryRef.id===ref.id),recapEnvelope);
 f.rows.at(-1).mes='<ru>Al returned to Munich.</ru><en>Al in Munich.</en>';
 f.draft='Ask Al about Munich and Milestone 160.';
 for(const depth of [0,2,4,8,null]){
  const p=compile({...f,storyFormat:true,settings:{context:100000,output:16000,recapOnly:depth!==null,recapDepth:depth}});
  assert(!p.blocked,p.warnings.join('; '));
  const sources=p.trace.map(x=>x.source),live=sources.filter(liveSource);
  assert.deepEqual(live.slice(0,3),['memory:verified','memory:world-pulse','memory:psyche']);
  assert(live.some(s=>s.startsWith('memory:recall:')));
  assert(sources.indexOf('memory:summary')<sources.indexOf('memory:v0'));
  assert(sources.indexOf('memory:v160')<sources.indexOf('history:200'));
  assert.deepEqual(sources.slice(sources.indexOf('history:240')),['history:240','draft',...live,'utility:final-output-reminder','preset:jailbreak']);
  assert(p.trace.filter(t=>liveSource(t.source)).every(t=>t.depth===0));
  assert.equal(p.messages.filter(m=>m.content.includes('SENTINEL SECRET')).length,1);
  assert.equal(p.messages.at(-1).content,'Closing instruction');
  assert.equal(Object.values(p.budget.layers).reduce((a,b)=>a+b,0),p.budget.estimated);
 }
});

test('Send and swipe keep the same history before changing facts, including with depth-zero Post History',async()=>{
 const {providerBody}=await import('../lib/gateway/index.js');
 const f=fixture(240),last=f.rows.at(-1);
 Object.assign(f.preset.prompts.at(-1),{content:'Post sentinel',injection_position:1,injection_depth:0,injection_order:0});
 const run=options=>compile({...f,settings:{context:100000,output:8000},storyFormat:true,...options});
 const send=run({rows:f.rows.slice(0,-1),draft:last.mes});
 f.memory.facts[0].text='REVISED SECRET';
 const swipe=run({draft:'',generationType:'swipe',replacementPending:true});
 for(const p of [send,swipe])assert(!p.blocked,p.warnings.join('; '));
 for(const mode of ['none','semi']){
  const wire=p=>providerBody({protocol:'openai',model:'mock',params:{},promptPostProcessing:mode},p.messages,8000).messages.map(m=>m.content).join('\n');
  const a=wire(send),b=wire(swipe);
  assert(a.includes('SENTINEL SECRET')&&b.includes('REVISED SECRET'));
  assert.equal(a.slice(0,a.indexOf('SENTINEL SECRET')),b.slice(0,b.indexOf('REVISED SECRET')));
  assert(b.includes(last.mes)&&b.indexOf(last.mes)<b.indexOf('REVISED SECRET'));
  assert(b.indexOf('REVISED SECRET')<b.indexOf('Post sentinel'));
 }
 const cont=run({draft:'Continue now',utilityMode:'continue',generationType:'continue'});
 assert(!cont.blocked,cont.warnings.join('; '));
 assert.deepEqual(cont.messages.slice(-2).map(m=>m.content),['Continue now','Post sentinel']);
});

test('Lunar Cache benchmark · 241–299 message history, 30 successive local compilations',async t=>{
 const {postProcessMessages}=await import('../lib/prompt-postprocessing.js');
 const f=fixture(241),rows=[...f.rows],settings={context:100000,output:16000,recapOnly:true,recapDepth:4};
 const wire=messages=>postProcessMessages(messages,'semi');
 const prefix=(a,b)=>{let units=0,bytes=0;while(units<a.length&&units<b.length&&JSON.stringify(a[units])===JSON.stringify(b[units])){bytes+=Buffer.byteLength(JSON.stringify(b[units]));units++}return {units,bytes}};
 // Reconstruct the previous boundary before the last four rows and draft.
 // Compare identical content on the wire, independently of provider cache hits.
 const oldLayout=p=>{
  const records=p.messages.map((m,i)=>({m,source:p.trace[i].source}));
  const live=records.filter(r=>liveSource(r.source));
  const kept=records.filter(r=>!live.includes(r));
  const at=kept.findIndex(r=>r.source==='history:'+(rows.length-settings.recapDepth));
  assert(at>=0);
  kept.splice(at,0,...live);return kept.map(r=>r.m);
 };
 let before=null,after=null,oldBytes=0,newBytes=0,oldUnits=0,newUnits=0;
 for(let i=0;i<30;i++){
  const at=rows.length-1,source=rows[at]._memoryRef;
  const state={id:'state-'+i,kind:'anima',category:'condition',scope:'current',slot:'condition:lantern',text:'The lantern condition is state '+i+'.',quote:rows[at].mes,source,message:at+1,hidden:false,knows:[]};
  const p=compile({...f,rows,memory:{...f.memory,facts:[...f.memory.facts,state]},settings,draft:'Next turn '+i});
  assert(!p.blocked,p.warnings.join('; '));
  assert(p.messages.some(m=>m.content.includes(state.text)));
  assert.equal(p.messages.filter(m=>m.content.includes('SENTINEL SECRET')).length,1);
  const a=wire(oldLayout(p)),b=wire(p.messages);
  if(before){const x=prefix(before,a),y=prefix(after,b);oldBytes+=x.bytes;newBytes+=y.bytes;oldUnits+=x.units;newUnits+=y.units;}
  before=a;after=b;
  for(let j=0;j<2;j++){const k=rows.length;rows.push({mes:j===0?p.storedDraft:'<ru>Scene '+k+' '+('The lantern stood nearby. '.repeat(15))+'</ru><en>Recap '+k+'</en>',is_user:j===0,_memoryRef:{id:'r'+k,hash:'h'+k}})}
 }
 const report={comparisons:29,oldMeanPrefixBytes:Math.round(oldBytes/29),newMeanPrefixBytes:Math.round(newBytes/29),oldMeanUnits:oldUnits/29,newMeanUnits:newUnits/29};
 t.diagnostic('LUNAR_CACHE_RESULT '+JSON.stringify(report));
 assert(newBytes>oldBytes,'stable wire prefix should increase in controlled fixture');
});

test('Historical cache regression: isolate the 8000 to 16000 output reserve change',async t=>{
 const {providerBody}=await import('../lib/gateway/index.js');
 const f=fixture(240);
 const config={protocol:'gemini',model:'gemini-test',params:{},geminiOptions:{},promptPostProcessing:'semi'};
 const prefix=(a,b)=>{const x=[a.systemInstruction,...a.contents],y=[b.systemInstruction,...b.contents];let n=0;while(n<x.length&&n<y.length&&JSON.stringify(x[n])===JSON.stringify(y[n]))n++;return n};
 for(const pressure of [false,true]){
  const input=structuredClone(f);
  if(pressure)for(let i=input.end;i<input.rows.length;i++)input.rows[i].mes=('Historical scene '+i+' ').repeat(500);
  input.memory.chronicleConfig.reservePercent=4;
  const old=compile({...input,settings:{context:100000,output:8000,recapOnly:false}});
  const next=compile({...input,settings:{context:100000,output:16000,recapOnly:false}});
  assert(!old.blocked,old.warnings.join('; '));assert(!next.blocked,next.warnings.join('; '));
  const a=providerBody(config,old.messages,8000),b=providerBody(config,next.messages,16000);
  assert.equal(old.budget.available,92000);assert.equal(next.budget.available,84000);
  const report={pressure,oldInput:old.budget.estimated,newInput:next.budget.estimated,oldHistory:old.trace.filter(x=>x.source.startsWith('history:')).length,newHistory:next.trace.filter(x=>x.source.startsWith('history:')).length,matchingUnits:prefix(a,b),sameSystem:JSON.stringify(a.systemInstruction)===JSON.stringify(b.systemInstruction)};
  t.diagnostic('HISTORICAL_CACHE_RESERVE '+JSON.stringify(report));
  if(!pressure){assert.deepEqual(a.contents,b.contents);assert.deepEqual(a.systemInstruction,b.systemInstruction)}
  assert(next.budget.estimated<=next.budget.available);
 }
});

test('Stable Horizon preserves anchor across growth and protects mandatory tail',async()=>{
 const {stableHorizon}=await import('../lib/silver-spectrum.js');
 const rows=Array.from({length:100},(_,i)=>({i,cost:1000}));
 const cost=r=>r.cost;
 const a=stableHorizon(rows,cost,80000,14000,14);
 assert.equal(a.reason,'rebased');assert(a.headroom>=4000);
 const b=stableHorizon([...rows,{cost:1000}],cost,80000,14000,14,a.start);
 assert.equal(b.start,a.start);assert.equal(b.reason,'retained');
 const c=stableHorizon(rows,cost,80000,80000,14);
 assert.equal(c.start,20);assert.equal(c.headroom,0);
 assert.equal(stableHorizon(rows,cost,100000,14000,14,a.start).start,0);
 assert.equal(stableHorizon(rows,cost,10000,14000,14).reason,'pressure');
});
