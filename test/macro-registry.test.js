import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compile,macro} from '../lib/spectrum-core.js';
import {originalMacroEnabled,expandOriginalMacros} from '../lib/macro-engine-runtime.js';
const reference=JSON.parse(readFileSync(new URL('./macro-registry-reference.json',import.meta.url),'utf8'));
const now=Date.UTC(2026,0,2,12),local=new Date(now),pad=v=>String(v).padStart(2,'0');
const env={macroNow:now,user:'User',char:'Character',group:'Character',groupnotmuted:'Character',charifnotgroup:'Character',notchar:'User',charprompt:'Prompt',charinstruction:'Instruction',description:'Description',personality:'Personality',scenario:'Scenario',persona:'Persona',mesexamplesraw:'Raw',mesexamples:'Examples',chardepthprompt:'Depth',charcreatornotes:'Notes',charfirstmessage:'Greeting',macroGreetings:['Alternate'],charversion:'2',model:'fixture',original:'Original',ismobile:'true',lastmessage:'Message',lastmessageid:'4',lastusermessage:'Question',lastcharmessage:'Answer',firstincludedmessageid:'1',firstdisplayedmessageid:'2',lastswipeid:'3',currentswipeid:'2',allchatrange:'0-4',lastgenerationtype:'normal',input:'Input',maxprompt:'92000',maxprompttokens:'92000',maxcontext:'100000',maxcontexttokens:'100000',maxresponse:'8000',maxresponsetokens:'8000',systemprompt:'Default',defaultsystemprompt:'Default',instructsystem:'Default',instructsystemprompt:'Default',exampleseparator:'---',chatseparator:'---',chatstart:'Start'};
const aliases={chardescription:'description',charpersonality:'personality',charscenario:'scenario',creatornotes:'charcreatornotes',version:'charversion',char_version:'charversion',greeting:'charfirstmessage',varexists:'hasvar',globalvarexists:'hasglobalvar',flushvar:'deletevar',flushglobalvar:'deleteglobalvar',setvarindex:'setvarkey',getvarindex:'getvarkey',setglobalvarindex:'setglobalvarkey',getglobalvarindex:'getglobalvarkey',idle_duration:'idleduration'};
const examples={
 space:['::2','  '],newline:['::2','\n\n'],noop:['',''],trim:['',''],reverse:['::abc','cba'],roll:['::1d1','1'],random:[':Green::Green','Green'],pick:['::Blue','Blue'],banned:['::word',''],outlet:['::garden','Flowers'],hasextension:['::not-installed','false'],
 time:['::UTC+2','2:00 PM'],date:['',local.toLocaleString('en-US',{month:'long'})+' '+local.getDate()+', '+local.getFullYear()],weekday:['',local.toLocaleString('en-US',{weekday:'long'})],isotime:['',pad(local.getHours())+':'+pad(local.getMinutes())],isodate:['',local.getFullYear()+'-'+pad(local.getMonth()+1)+'-'+pad(local.getDate())],datetimeformat:['::X',String(now/1000)],idleduration:['','just now'],timediff:['::2026-01-02T00:00:00Z::2026-01-02T01:00:00Z','an hour ago'],
 setvar:['::sample::8',''],addvar:['::sample::3',''],incvar:['::sample','8'],decvar:['::sample','6'],getvar:['::sample','7'],hasvar:['::sample','true'],deletevar:['::sample',''],setvarkey:['::obj::gate::Green',''],getvarkey:['::obj::gate','Blue'],setglobalvar:['::sample::8',''],addglobalvar:['::sample::3',''],incglobalvar:['::sample','8'],decglobalvar:['::sample','6'],getglobalvar:['::sample','7'],hasglobalvar:['::sample','true'],deleteglobalvar:['::sample',''],setglobalvarkey:['::obj::gate::Green',''],getglobalvarkey:['::obj::gate','Blue'],
};
export function registryInvocation(name){
 const lower=name.toLowerCase(),key=aliases[lower]??lower;
 if(key==='if'||key==='else')return {input:'{{if false}}A{{else}}B{{/if}}',expected:'B'};
 if(key==='//'||key==='comment')return {input:'A{{'+name+' comment}}B',expected:'AB'};
 if(key==='charfirstmessage')return {input:'{{'+name+'::1}}',expected:'Alternate'};
 if(Object.hasOwn(examples,key)){const [args,expected]=examples[key];return {input:'{{'+name+args+'}}',expected}}
 if(Object.hasOwn(env,key))return {input:'{{'+name+'}}',expected:env[key]};
 // Instruct-mode macros exist but are empty when instruct mode is not enabled.
 if(key.startsWith('instruct'))return {input:'{{'+name+'}}',expected:''};
 throw Error('Missing registry fixture: '+name);
}
export function runRegistryFixture(name){
 const {input,expected}=registryInvocation(name),warnings=new Set(),vars=new Map(),initial=[['sample','7'],['obj','{"gate":"Blue"}']],persistent={chat:new Map(initial),global:new Map(initial),allowWrite:true,allowGlobalWrite:true,resolveOutlet:key=>key==='garden'?'Flowers':''};
 const actual=originalMacroEnabled()?expandOriginalMacros(input,env,warnings,'fixture',vars,persistent,{systemEnabled:true,preferCharacterPrompt:false}):macro(input,env,warnings,'fixture',vars,0,persistent);
 return {actual,expected,warnings:[...warnings]};
}
const entries=Object.entries(reference.groups).flatMap(([group,x])=>[...x.names,...x.aliases].map(name=>({group,name})));
test('reference inventory contains 93 official macros and 31 aliases without duplicates',()=>{
 assert.equal(entries.length,124);assert.equal(new Set(entries.map(x=>x.name.toLowerCase())).size,124);
});
for(const {group,name} of entries)test((originalMacroEnabled()?'Original registry':'Portable registry')+' · '+group+' · '+name,()=>{
 const result=runRegistryFixture(name);
 assert.equal(result.actual,result.expected);
 assert.deepEqual(result.warnings,[]);
});
test('formatted and raw dialogue examples are distinct in ST preset mode',()=>{
 const preset={prompts:[{identifier:'x',name:'X',role:'system',content:'{{mesExamples}}|{{mesExamplesRaw}}'},{identifier:'chatHistory',name:'History',role:'system',marker:true}],prompt_order:[{character_id:100001,order:[{identifier:'x',enabled:true},{identifier:'chatHistory',enabled:true}]}]};
 const result=compile({preset,promptPostProcessing:'preset',rows:[{mes:'Garden.'}],character:{payload:{name:'Guide',mes_example:'Guide: Welcome.'}}});
 assert.equal(result.blocked,false,result.warnings.join(';'));assert.equal(result.messages[0].content,'<START>\nGuide: Welcome.\n|Guide: Welcome.');
});

// Match the original ST instruct-macros.js contract, rather than supplying an
// impossible precomputed active system prompt with character preference off.
test('systemPrompt selects the default, explicit character override, or disabled value',{skip:!originalMacroEnabled()},()=>{
 const expand=(systemEnabled,preferCharacterPrompt,charprompt='Character override')=>{
  const warnings=new Set(),persistent={chat:new Map(),global:new Map(),allowWrite:false,allowGlobalWrite:false};
  const actual=expandOriginalMacros('{{systemPrompt}}|{{defaultSystemPrompt}}',{...env,charprompt},warnings,'fixture',new Map(),persistent,{systemEnabled,preferCharacterPrompt});
  assert.deepEqual([...warnings],[]);return actual;
 };
 assert.equal(expand(true,false),'Default|Default');
 assert.equal(expand(true,true),'Character override|Default');
 assert.equal(expand(true,true,''),'Default|Default');
 assert.equal(expand(false,true),'|');
});
