import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {STORY_FORMAT,FINAL_OUTPUT_REMINDER,withoutStoryFormat} from '../public/roleplay-format.js';
import {compile,defaultPreset,compileAssistant} from '../lib/spectrum-core.js';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createRoleplaySpectrum} from '../lib/spectrum-store.js';
import {createGeneration} from '../lib/generation.js';
import {memoryPresetPrefix} from '../lib/memory-preset.js';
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
