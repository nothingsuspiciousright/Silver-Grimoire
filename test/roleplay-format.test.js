import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {STORY_FORMAT,FINAL_OUTPUT_REMINDER,withoutStoryFormat,formatScope,storyLayout} from '../public/roleplay-format.js';
import {compile,defaultPreset,compileAssistant} from '../lib/spectrum-core.js';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createRoleplaySpectrum} from '../lib/spectrum-store.js';
import {createGeneration} from '../lib/generation.js';
import {memoryPresetPrefix} from '../lib/memory-preset.js';
import {emptyMemory} from '../lib/memory-core.js';
import {postProcessMessages} from '../lib/prompt-postprocessing.js';

const prompt=(identifier,content,extra={})=>({identifier,role:'system',enabled:true,content,...extra});
const history=prompt('chatHistory','',{marker:true});
const order={prompts:[prompt('intro','Keep me.'+STORY_FORMAT+'Other text.'),history,prompt('jailbreak',FINAL_OUTPUT_REMINDER+'After.'),prompt('extra',STORY_FORMAT)]};
const format=STORY_FORMAT.replaceAll('{{user}}','Mira');
function check(content){
 for(const tag of ['sola_recap_contract','independent_pose_statblock','headers','final_output_reminder'])assert.equal(content.split('<'+tag+'>').length,2,tag);
 assert(content.includes(format));assert(content.includes(FINAL_OUTPUT_REMINDER));
}
const joinText=v=>v.messages.map(m=>m.content).join('\n');
const input={storyFormat:true,rows:[{mes:'Text.'}],persona:{name:'Mira'},draft:'Hello.',settings:{context:100000,output:5000}};

test('built-in format is charged, stable, before history and immediately before Post History, independent of preset',()=>{
 const original=structuredClone(order);
 for(const preset of [order,defaultPreset(),{prompts:[history]},{prompts:[history,prompt('jailbreak','off',{enabled:false})]}]){
  for(const generationType of ['normal','swipe','regenerate']){
   const v=compile({...input,preset,generationType});
   assert(!v.blocked,v.warnings.join('\n'));check(joinText(v));
   const where=source=>v.trace.findIndex(x=>x.source===source);
   assert(where('utility:story-format')<where('history:0'));
   assert(where('utility:final-output-reminder')>where('draft'));
   if(preset===order){
    assert.equal(where('utility:final-output-reminder')+1,where('preset:jailbreak'));
    assert.equal(v.messages.at(-1).content,'After.');
    assert.match(joinText(v),/Keep me\.\s*Other text\./);
   }
   for(const mode of ['none','merge','semi','strict','single'])check(postProcessMessages(v.messages,mode).map(x=>x.content).join('\n'));
  }
 }
 assert.deepEqual(order,original);
 const small=compile({...input,settings:{context:2048,output:1024}});
 assert(small.blocked);assert(small.budget.mandatory>1024);
});

test('continuations, assistant and auxiliary preset guidance do not ask for another shell',async()=>{
 const continued=compile({...input,preset:order,utilityMode:'continue',generationType:'continue'});
 const assistant=compileAssistant(input.rows,input.draft,input.settings);
 const id='a'.repeat(32);
 const guide=await memoryPresetPrefix({shared:async()=>({preset:id}),get:async()=>({preset:order})},{},{chronicleAux:{includePreset:true}});
 for(const text of [joinText(continued),joinText(assistant),guide])assert.doesNotMatch(text,/sola_recap_contract|independent_pose_statblock|<headers>|final_output_reminder/);
 assert.match(guide,/Keep me\.\s*Other text\./);
 assert.equal(withoutStoryFormat('<headers>custom</headers>'),'<headers>custom</headers>');
 assert.equal(withoutStoryFormat(FINAL_OUTPUT_REMINDER.replaceAll('\n','\r\n')),'');
 check(joinText(compile({...input,utilityMode:'opening'})));
 const deep=compile({...input,preset:{prompts:[history,prompt('jailbreak','Post.',{injection_position:1,injection_depth:0})]}});
 check(joinText(deep));assert(joinText(deep).includes(FINAL_OUTPUT_REMINDER+'\n\nPost.'));
});

test('preview and provider request use the same mandatory blocks, with no request-level opt-out',async t=>{
 const root=await mkdtemp(join(tmpdir(),'format-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity),s=createRoleplaySpectrum(root,n,identity);
 const v=await n.create({title:'Format',text:'First'}),p=await s.save({name:'Imported',preset:order});
 await s.saveShared({settings:{preset:p.id,context:100000,output:8000,storyFormat:false}});
 const body={story:v.id,revision:v.revision,draft:'Hello.',storyFormat:false};
 const preview=await s.preview(body);
 assert(!preview.blocked,preview.warnings.join('\n'));
 assert.equal(preview.messages.filter(m=>m.content===FINAL_OUTPUT_REMINDER).length,1);
 let payload;
 const generate=createGeneration(n,s,identity,async(_,options)=>{
  payload=JSON.parse(options.body);return Response.json({choices:[{message:{content:'Answer'},finish_reason:'stop'}]});
 });
 await generate({...body,connection:{endpoint:'https://example.invalid/v1',key:'',keyless:true,stream:false,model:'mock'}},new AbortController().signal,()=>{});
 assert.deepEqual(payload.messages,preview.messages);assert.equal((await s.get(p.id)).preset.prompts[0].content,order.prompts[0].content);
});

test('the first Chronicle turn separates literary prose from optional Psyche, Lacuna and ECHO records',()=>{
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:20000};
 const run=(extra={})=>compile({...input,rows:[],memory:{...memory,...extra}});
 const v=run(),text=source=>v.messages[v.trace.findIndex(t=>t.source===source)]?.content;
 assert.equal(v.blocked,false);
 assert.match(text('utility:story-format'),/временно́й период/);
 assert.match(text('utility:final-output-reminder'),/literary prose only/);
 for(const part of [STORY_FORMAT,FINAL_OUTPUT_REMINDER]){
  assert.doesNotMatch(part,/HIDDEN|INTERIOR|Lacuna|typed entries|union of both|PSYCHOLOGICAL DELTA GATE/);
  assert.match(part,/World Pulse delta.*before <en>/);
 }
 assert.match(text('memory:recap-instruction'),/after .*pose|After .*pose/);
 assert.match(text('memory:recap-instruction'),/<!--SC_MEMORY.*SC_WORLD_DELTA.*before <en>/);
 const psyche=text('memory:psyche-instruction');
 for(const part of ['Reader’s Veil','PSYCHOLOGICAL DELTA GATE','SC_MEMORY','Lacuna','UNRESOLVED [subject: topic | thread: stable-key]','UPDATE [subject: topic | thread: stable-key]'])assert(psyche.includes(part));
 assert.match(text('memory:echoes-instruction'),/single hidden SC_MEMORY before recap/);
 assert.match(text('memory:nomina-instruction'),/NOMINA/);
 assert.match(text('memory:profile-instruction'),/PROFILE/);
 const paused=run({psycheEnabled:false,evidenceConfig:{genesis:false,anima:false}});
 assert(!paused.trace.some(t=>/^memory:(?:psyche|echoes|nomina|profile)-instruction$/.test(t.source)));
 // Ordinary literary recap guidance survives disabled annotation modules;
 // it must no longer solicit a hidden note envelope or any disabled marker.
 const plainRecap=paused.messages[paused.trace.findIndex(t=>t.source==='memory:recap-instruction')]?.content;
 assert.match(plainRecap,/Keep permissions and withheld information rules intact/);
 assert.doesNotMatch(plainRecap,/<!--SC_MEMORY|NOMINA|PROFILE|INTERIOR|UNRESOLVED/);
 check(joinText(paused));
});

test('both movable prompts use the editor slots, including disabled rows, tied slots and depth Post History',()=>{
 const preset={prompts:[prompt('one','First'),prompt('skip','Disabled',{enabled:false}),history,prompt('tail','End'),prompt('jailbreak','Post')]};
 const texts={format:'GLOBAL {{user}} {{char}}',reminder:'LAST {{user}}'};
 const run=(positions,extra={})=>compile({...input,preset,storyInstructions:{texts,positions},...extra});
 assert.deepEqual(storyLayout(preset.prompts),[{key:'format',slot:2},{key:'reminder',slot:4}]);
 const unchanged=structuredClone(preset);
 const sources=v=>v.trace.map(t=>t.source);
 const before='utility:story-format',last='utility:final-output-reminder';
 const v=run({format:5,reminder:0});
 assert.deepEqual(sources(v),[last,'preset:one','history:0','draft','preset:tail','preset:jailbreak',before]);
 assert.equal(v.messages.at(-1).content,'GLOBAL Mira Narrator');
 assert.equal(v.messages[0].content,'LAST Mira');
 assert.deepEqual(sources(run({format:2,reminder:2,reminderFirst:true})).slice(1,3),[last,before]);
 assert.deepEqual(sources(run({format:0})),[before,'preset:one','history:0','draft','preset:tail',last,'preset:jailbreak']);
 const deep={prompts:[history,prompt('jailbreak','Post',{injection_position:1,injection_depth:0})]};
 assert.match(joinText(run({},{preset:deep})),/LAST Mira\n\nPost/);
 const moved=run({reminder:0},{preset:deep});
 assert.equal(moved.messages.filter(m=>m.content.includes('LAST Mira')).length,1);
 assert.equal(sources(moved)[1],last);
 assert.doesNotMatch(joinText(run({},{utilityMode:'continue',generationType:'continue'})),/GLOBAL|LAST/);
 assert.deepEqual(preset,unchanged);
});

test('global text and per-preset order survive restart, preview and provider send with zero preset writes',async t=>{
 const root=await mkdtemp(join(tmpdir(),'format-global-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity);
 const s=createRoleplaySpectrum(root,n,identity),story=await n.create({title:'Global',text:'Hi'});
 const a=await s.save({name:'A',preset:order}),b=await s.save({name:'B',preset:order});
 const settings={context:100000,output:8000,preset:a.id};
 await s.saveShared({settings});
 const body={story:story.id,revision:story.revision,draft:'Hello.'};
 const prior=await s.preview(body),initial=await s.readFormat();
 assert.equal(initial.revision,0);
 const texts={format:'EDITED RULE {{user}}',reminder:'EDITED REMINDER'};
 const positions={[formatScope(a.id,'100001')]:{format:4,reminder:0}};
 const saved=await s.saveFormat({revision:0,texts,positions});
 await assert.rejects(s.saveFormat(initial),e=>e.status===409);
 for(const bad of [{texts:{format:' ⠀\n'}},{texts:{reminder:null}},{texts:{other:'x'}},{positions:{[formatScope(a.id,'100001')]:{format:-1}}},{positions:{arbitrary:{}}}]){
  await assert.rejects(s.saveFormat({...saved,texts,positions,...bad}),e=>e.status===400);
 }
 await s.saveShared({runtimeSettings:{regex:false}});
 const again=createRoleplaySpectrum(root,n,identity);
 assert.deepEqual((await again.readFormat()).texts,texts);
 const preview=await again.preview({...body,settings,storyInstructions:{texts:{format:'override'}}});
 assert(!preview.blocked,preview.warnings.join('\n'));
 assert.notEqual(prior.seed,preview.seed);
 assert.equal(preview.messages[0].content,texts.reminder);
 assert.equal(preview.messages.at(-1).content,'EDITED RULE You');
 assert.doesNotMatch(joinText(preview),/sola_recap_contract|final_output_reminder|override/);
 assert.match(joinText(preview),/Keep me\.\s*Other text\./);
 for(const id of [b.id,null]){
  const other=await again.preview({...body,settings:{...settings,preset:id}});
  assert.equal(other.messages.filter(m=>m.content==='EDITED RULE You').length,1);
  assert.equal(other.messages.at(-1).content===texts.reminder||other.messages.at(-2).content===texts.reminder,true);
  assert(other.trace.findIndex(t=>t.source==='utility:story-format')<other.trace.findIndex(t=>t.source==='history:0'));
 }
 const guide=await memoryPresetPrefix(again,{}, {chronicleAux:{includePreset:true}});
 assert.doesNotMatch(guide,/EDITED|sola_recap_contract|final_output_reminder/);
 const requests=[];
 const generate=createGeneration(n,again,identity,async(_,options)=>{
  requests.push(JSON.parse(options.body));return Response.json({choices:[{message:{content:'Answer'},finish_reason:'stop'}]});
 });
 await generate({...body,connection:{endpoint:'https://example.invalid/v1',key:'',keyless:true,stream:false,model:'mock'}},new AbortController().signal,()=>{});
 assert.equal(requests.length,1);assert.deepEqual(requests[0].messages,preview.messages);
 const next=await again.saveFormat({...saved,texts:{reminder:texts.reminder},positions});
 const reset=await again.preview({...body,revision:(await n.snapshot(story.id)).revision});
 assert.equal(reset.messages[0].content,texts.reminder);assert.match(reset.messages.at(-1).content,/sola_recap_contract/);
 await again.saveFormat({...next,texts:{},positions:{}});
 assert.deepEqual(await again.get(a.id),a);assert.deepEqual(await again.get(b.id),b);
 assert.equal((await again.readFormat()).revision,3);
});

test('per-preset switches and legacy absence survive restart, stay out of provider messages and never rewrite presets',async t=>{
 const root=await mkdtemp(join(tmpdir(),'format-switch-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity);
 const s=createRoleplaySpectrum(root,n,identity),story=await n.create({title:'Switches',text:'Hi'});
 const a=await s.save({name:'A',preset:order}),b=await s.save({name:'B',preset:order});
 const key=formatScope(a.id,'100001'),settings={context:100000,output:8000,preset:a.id};
 await s.saveShared({settings});
 const body={story:story.id,revision:story.revision,draft:'Hello.'};
 const initial=await s.readFormat();
 for(const states of [null,{bad:{}},{[key]:{unknown:false}},{[key]:{format:1}},{[key]:null}])await assert.rejects(s.saveFormat({...initial,states}),e=>e.status===400);
 await s.saveFormat({...initial,states:{[key]:{format:false}}});
 const again=createRoleplaySpectrum(root,n,identity);
 const v=await again.preview({...body,storyInstructions:{states:{format:true}}});
 assert.doesNotMatch(joinText(v),/sola_recap_contract|independent_pose_statblock/);assert.match(joinText(v),/final_output_reminder/);
 assert.match(joinText(await again.preview({...body,settings:{...settings,preset:b.id}})),/sola_recap_contract/);
 const legacyEdit={revision:1,texts:{},positions:{}};
 await again.saveFormat(legacyEdit);
 assert.deepEqual((await again.readFormat()).states[key],{format:false});
 await again.saveFormat({...legacyEdit,revision:2,states:{[key]:{format:null,reminder:false}}});
 const none=await again.preview(body);
 assert.doesNotMatch(joinText(none),/sola_recap_contract|final_output_reminder|independent_pose_statblock/);
 assert.match(joinText(none),/Keep me\.\s*Other text\./);
 const requests=[];
 const generate=createGeneration(n,again,identity,async(_,options)=>{
  requests.push(JSON.parse(options.body));return Response.json({choices:[{message:{content:'Answer'},finish_reason:'stop'}]});
 });
 await generate({...body,connection:{endpoint:'https://example.invalid/v1',key:'',keyless:true,stream:false,model:'mock'}},new AbortController().signal,()=>{});
 assert.equal(requests.length,1);assert.deepEqual(requests[0].messages,none.messages);
 assert.deepEqual(await again.get(a.id),a);assert.deepEqual(await again.get(b.id),b);
 const deep={prompts:[history,prompt('jailbreak','Post',{injection_position:1,injection_depth:0})]};
 const out=compile({...input,preset:deep,storyInstructions:{states:{reminder:false}}});
 assert.match(joinText(out),/sola_recap_contract/);assert.doesNotMatch(joinText(out),/final_output_reminder/);
});

test('factory story format teaches one complete written-document envelope without modifying custom instructions',()=>{
 const rule='A closing brace already ends a braced document; never repeat [NOTE] as its closing marker.';
 assert.ok(STORY_FORMAT.includes(rule));
 const v=compile({...input,preset:defaultPreset()});
 assert.equal(joinText(v).split(rule).length,2);
 const custom=compile({...input,preset:defaultPreset(),storyInstructions:{texts:{format:'My own document format.'}}});
 assert.ok(joinText(custom).includes('My own document format.'));
 assert.ok(!joinText(custom).includes(rule));
});
