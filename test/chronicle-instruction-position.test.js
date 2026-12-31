import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {compile,compileAssistant,defaultPreset,chronicleInstructionBlocks,chronicleInstructionPreview} from '../lib/spectrum-core.js';
import {storyLayout,formatScope} from '../public/roleplay-format.js';
import {emptyMemory} from '../lib/memory-core.js';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createRoleplaySpectrum} from '../lib/spectrum-store.js';
import {createGeneration} from '../lib/generation.js';
import {captureFormat,restoreFormat} from '../public/settings-checkpoints.js';

const prompt=(identifier,content,extra={})=>({identifier,name:identifier,role:'system',enabled:true,content,...extra});
const preset={prompts:[prompt('pre','Before.'),prompt('unused','Disabled.',{enabled:false}),prompt('chatHistory','',{marker:true}),prompt('mid','Mid.'),prompt('jailbreak','After.')]};
const rows=[{mes:'<ru>Ada opened a window.</ru><en><details closed><summary>recap</summary>Ada opened a window.</details></en>'}];
const memory={...emptyMemory(),mode:'chronicle',worldPulseEnabled:true,sharedAllocatorEnabled:true,psycheEnabled:true,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},budget:24000,recent:2,evidenceConfig:{genesis:true,anima:true}};
const input={preset,storyFormat:true,rows,memory,persona:{name:'Mira'},draft:'Hello.',settings:{context:100000,output:16000}};
const relevant=t=>/^memory:(?:recap|profile|nomina|echoes|psyche|divergence|narrative|layer-identity)-instruction$/.test(t.source);
const sourceTexts=c=>c.trace.map((t,i)=>({source:t.source,content:c.messages[i]?.content})).filter(relevant);
const index=(c,source)=>c.trace.findIndex(t=>t.source===source);
const run=(positions={},extra={})=>compile({...input,storyInstructions:{positions},...extra});
const group=chronicleInstructionBlocks({player:'Mira'});

test('factory placement retains existing sources; explicit movement changes position only, never text or budget',()=>{
 const base=run();
 assert(!base.blocked);
 assert.deepEqual(sourceTexts(base),group.map(({source,content})=>({source,content})));
 assert(index(base,'utility:story-format')<index(base,'memory:recap-instruction'));
 assert(index(base,'memory:layer-identity-instruction')<index(base,'history:0'));
 for(const [positions,before,after] of [[{chronicle:0},'','preset:pre'],[{chronicle:5},'preset:jailbreak',''],[{chronicle:3},'draft','preset:mid'],[{chronicle:2,format:2,order:['chronicle','format','reminder']},'preset:pre','utility:story-format']]){
  const c=run(positions);assert(!c.blocked,c.warnings.join('\n'));
  assert.deepEqual(sourceTexts(c),sourceTexts(base));assert.deepEqual(c.budget.memoryBudget,base.budget.memoryBudget);
  const a=index(c,group[0].source),b=index(c,group.at(-1).source);
  assert.equal(b-a+1,group.length);
  if(before)assert(index(c,before)<a,before);
  if(after)assert(b<index(c,after),after);
  assert.equal(c.trace.filter(relevant).length,group.length);
  assert.equal(c.messages.filter(m=>m.content?.includes('PSYCHOLOGICAL DELTA GATE')).length,1);
 }
 assert.equal(index(base,'memory:world-pulse')>=0,true);
 const shifted=run({chronicle:5});
 assert.equal(index(shifted,'memory:world-pulse')<index(shifted,'history:0'),index(base,'memory:world-pulse')<index(base,'history:0'));
 assert.equal(shifted.messages[index(shifted,'memory:world-pulse')].content,base.messages[index(base,'memory:world-pulse')].content);
});

test('disabled history, memory off, assistant and draft-only utilities never acquire instructions by moving the row',()=>{
 const positions={chronicle:0};
 for(const extra of [{memory:{...memory,mode:'none'}},{preset:{prompts:[prompt('pre','Before.'),prompt('chatHistory','',{marker:true,enabled:false})]}},{utilityMode:'continue',generationType:'continue'},{utilityMode:'impersonate'}]){
  const c=run(positions,extra);assert.equal(c.trace.filter(relevant).length,0);
  assert.doesNotMatch(JSON.stringify(c.messages),/chronicleSlot|chronicle-instructions/);
 }
 assert.doesNotMatch(JSON.stringify(compileAssistant(rows,'Hello.',input.settings).messages),/PSYCHOLOGICAL DELTA GATE/);
 const paused=run(positions,{memory:{...memory,psycheEnabled:false,evidenceConfig:{genesis:false,anima:false}}});
 assert.equal(paused.trace.filter(t=>/^memory:(?:psyche|profile|echoes|nomina)-instruction$/.test(t.source)).length,0);
 assert(index(paused,'memory:recap-instruction')>=0);
});

test('three tied placements round trip in visible ordinary slots and old reminderFirst stays compatible',()=>{
 const order=['reminder','chronicle','format'];
 assert.deepEqual(storyLayout(preset.prompts,{format:2,chronicle:2,reminder:2,order},true).map(p=>p.key),order);
 assert.deepEqual(storyLayout(preset.prompts,{format:2,reminder:2,reminderFirst:true},true).map(p=>p.key),['reminder','format','chronicle']);
 assert.deepEqual(storyLayout(preset.prompts,{format:2,reminder:2,reminderFirst:true}).map(p=>p.key),['reminder','format']);
});

test('position-only setting survives checkpoint and preset copy, restart, and matches provider payload; no prompt editing or disabling',async t=>{
 const root=await mkdtemp(join(tmpdir(),'chronicle-placement-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity),s=createRoleplaySpectrum(root,n,identity);
 const a=await s.save({name:'A',preset}),b=await s.save({name:'B',preset});
 let story=await n.create({title:'Move',text:'First'});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:2,budget:24000}});
 await s.saveShared({settings:{preset:a.id,context:100000,output:16000}});
 const scope=formatScope(a.id,'100001'),positions={[scope]:{chronicle:5,order:['format','reminder','chronicle']}};
 const cfg=await s.readFormat();
 await s.saveFormat({...cfg,positions});
 for(const bad of [{texts:{chronicle:'Custom'}},{states:{[scope]:{chronicle:false}}},{positions:{[scope]:{chronicle:-1}}},{positions:{[scope]:{order:['chronicle','chronicle','format']}}}]){
  await assert.rejects(s.saveFormat({...cfg,revision:1,positions,...bad}),e=>e.status===400);
 }
 const stored=await s.readFormat();
 const checkpoint={presets:[{id:a.id,preset}],shared:{preset:a.id}};
 checkpoint.format=captureFormat(checkpoint,stored);
 assert.deepEqual(checkpoint.format.orders[scope].positions,positions[scope]);
 assert.equal(Object.hasOwn(checkpoint.format.texts,'chronicle'),false);
 const restored=restoreFormat(checkpoint,{...stored,positions:{}},new Map([[a.id,b.id]]));
 assert.deepEqual(restored.positions[formatScope(b.id,'100001')],positions[scope]);
 const again=createRoleplaySpectrum(root,n,identity);
 const same=await again.readFormat();
 assert.deepEqual(same.positions,positions);
 const copy=await again.duplicate({id:a.id,revision:a.revision,formatRevision:same.revision});
 assert.deepEqual(copy.format.positions[formatScope(copy.id,'100001')],positions[scope]);
 assert.deepEqual((await again.get(a.id)).preset,a.preset);
 assert.deepEqual((await again.get(b.id)).preset,b.preset);
 const body={story:story.id,revision:story.revision,draft:'Hello.'};
 const preview=await again.preview(body);
 assert(index(preview,'memory:recap-instruction')>index(preview,'preset:jailbreak'));
 const other=await again.preview({...body,settings:{preset:b.id,context:100000,output:16000}});
 assert(index(other,'memory:recap-instruction')<index(other,'history:0'));
 assert.deepEqual(sourceTexts(preview),sourceTexts(other));
 let actual;
 const generate=createGeneration(n,again,identity,async(_,options)=>{
  actual=JSON.parse(options.body);return Response.json({choices:[{message:{content:'Answer'},finish_reason:'stop'}]});
 });
 await generate({...body,connection:{endpoint:'https://example.invalid/v1',key:'',keyless:true,stream:false,model:'mock'}},new AbortController().signal,()=>{});
 assert.deepEqual(actual.messages,preview.messages);
 assert.equal(actual.messages.filter(m=>m.content.includes('PSYCHOLOGICAL DELTA GATE')).length,1);
 assert.match(chronicleInstructionPreview(),/PSYCHOLOGICAL DELTA GATE/);
 assert.doesNotMatch(chronicleInstructionPreview(),/Review ALL fictional candidates|Synthesize the approved historical volumes/);
});
