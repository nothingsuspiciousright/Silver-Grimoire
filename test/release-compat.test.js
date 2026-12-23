// Offline release laboratory: actual compiler and gateway, no outgoing network.
// Run with NODE_TEST_CONTEXT default portable, and STARLIGHT_MACRO_ENGINE=original.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {compile} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';
import {connection,requestCompletion} from '../lib/generation.js';
import {providerBody} from '../lib/gateway/index.js';

const p=(identifier,content,options={})=>({identifier,name:identifier,role:'system',content,...options});
const order=['main','personaDescription','worldInfoBefore','chatHistory','worldInfoAfter','late'];
const preset={prompts:[p('main','{{setvar::mood::quiet}}PREFIX_FIXED {{char}} meets {{user}}; {{getvar::mood}}'),p('personaDescription','',{marker:true}),p('worldInfoBefore','',{marker:true}),p('chatHistory','',{marker:true}),p('worldInfoAfter','',{marker:true}),p('late','TAIL_AT_DEPTH {{user}}',{injection_position:1,injection_depth:1}),p('disabled','DISABLED_NEVER')],prompt_order:[{character_id:100001,order:[...order.map(identifier=>({identifier,enabled:true})),{identifier:'disabled',enabled:false}]}],extensions:{regex_scripts:[{findRegex:'/OLDRAW/g',replaceString:'OLDRENAMED',placement:[2],minDepth:4,promptOnly:true},{findRegex:'/CURRENT_RAW/g',replaceString:'BAD_DISPLAY_SCRIPT',placement:[2],markdownOnly:true}]}};
const prose=(p,r)=>'<ru>'+p+'</ru>\n<en><details closed><summary>recap</summary>'+r+'</details></en>';
const rows=[{is_user:true,mes:'OPENING_USER'},{mes:prose('NEVER_OLD_BODY','OLDRAW')},{is_user:true,mes:'MID_USER'},{mes:prose('MID_BODY','MID_RECAP')},{is_user:true,mes:'USER_FOUR'},{mes:prose('CURRENT_RAW','NEVER_CURRENT_RECAP')}];
const config={endpoint:'https://example.invalid/v1',model:'mock-model',key:'synthetic-key',usage:true};
const input={preset,rows,draft:'NEXT_USER map trigger',seed:'fixture',persona:{name:'Iris',description:'PERSONA_LABEL'},character:{payload:{data:{name:'Ronan'}}},settings:{recapOnly:true,recapDepth:4,context:100000,output:4096,note:{enabled:true,text:'AUTHOR_NOTE',depth:0,role:'system'}},books:[{id:'map',payload:{entries:{0:{key:['map trigger'],content:'LORE_ACTIVE',position:0},1:{key:['unmatched'],content:'LORE_INACTIVE',position:0}}}}]};
const r=compile(input);
const required=['PREFIX_FIXED Ronan meets Iris; quiet','PERSONA_LABEL','LORE_ACTIVE','OPENING_USER','OLDRENAMED','MID_USER','MID_BODY','USER_FOUR','CURRENT_RAW','TAIL_AT_DEPTH Iris','NEXT_USER map trigger','AUTHOR_NOTE'];
const absent=['NEVER_OLD_BODY','OLDRAW','BAD_DISPLAY_SCRIPT','LORE_INACTIVE','DISABLED_NEVER'];
const response=protocol=>protocol==='gemini'?{candidates:[{content:{parts:[{text:'OK'}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:100,candidatesTokenCount:2,cachedContentTokenCount:40}}:protocol==='anthropic'?{content:[{type:'text',text:'OK'}],stop_reason:'end_turn',usage:{input_tokens:100,output_tokens:2,cache_read_input_tokens:40}}:{choices:[{message:{content:'OK'},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:2,prompt_tokens_details:{cached_tokens:40}}};
const canned=(protocol,stream)=>stream?new Response('data: '+JSON.stringify(response(protocol))+'\n\n',{headers:{'content-type':'text/event-stream'}}):Response.json(response(protocol));
const onceInOrder=(payload,markers)=>{const wire=JSON.stringify(payload);let previous=-1;for(const marker of markers){const index=wire.indexOf(marker);assert(index>previous,marker);assert.equal(wire.lastIndexOf(marker),index,'Duplicated '+marker);previous=index;}for(const marker of absent)assert(!wire.includes(marker),marker)};

test('ST preset, macros, recap depth, regex isolation, lore and notes survive every supported transport',async()=>{
 assert(!r.blocked,r.warnings.join('; '));const original=JSON.stringify(input),snapshot=JSON.stringify(r.messages);
 assert.deepEqual(compile(input).messages,r.messages);
 assert.deepEqual(r.trace.filter(x=>x.source.startsWith('lore:')).map(x=>x.source),['lore:map:0']);
 assert.equal(r.trace.find(x=>x.source==='history:1')?.recapChanged,true);
 assert.equal(r.trace.find(x=>x.source==='history:1')?.regexChanged,true);
 let calls=0,expectedRejections=0;
 for(const protocol of ['openai','gemini','anthropic'])for(const mode of ['none','merge','semi','strict','single'])for(const stream of [false,true]){
  const c={...connection({...config,promptPostProcessing:mode,stream}),protocol,params:{},adaptSystem:false,promptNames:r.promptNames};
  const fetcher=async(_url,o)=>{calls++;const payload=JSON.parse(o.body);
   // Native JSON serializers put leading systems in a separate top-level field.
   // Reorder the view only for assertion of conversation order; content is untouched.
   const ordered=protocol==='openai'?payload:protocol==='gemini'?[payload.systemInstruction,payload.contents]:[payload.system,payload.messages];
   onceInOrder(ordered,required);
   assert.equal(new Headers(o.headers).get('authorization'),'Bearer synthetic-key');
   assert.equal(new Headers(o.headers).get('accept'),stream?'text/event-stream':'application/json');
   assert.deepEqual(payload,JSON.parse(JSON.stringify(providerBody(c,r.messages,4096))));
   return canned(protocol,stream);
  };
  if(protocol!=='openai'&&['none','merge'].includes(mode)){
   const count=calls;
   await assert.rejects(requestCompletion(c,r.messages,4096,new AbortController().signal,()=>{},fetcher),/cannot preserve interleaved system roles/);
   assert.equal(calls,count);expectedRejections++;c.adaptSystem=true;
  }
  const out=await requestCompletion(c,r.messages,4096,new AbortController().signal,()=>{},fetcher);
  assert.equal(out.text,'OK');assert.equal(out.usage.cached_tokens,40);
 }
 assert.equal(calls,30);assert.equal(expectedRejections,8);
 assert.equal(JSON.stringify(input),original);assert.equal(JSON.stringify(r.messages),snapshot);
});

test('chronicle send/swipe keeps old content in the same wire prefix and late recall after retained history',()=>{
 const memory={...emptyMemory(),mode:'chronicle',budget:24000,recent:4,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},evidenceConfig:{genesis:true,anima:true},worldPulseEnabled:true};
 const expandedRows=Array.from({length:140},(_,i)=>i%2?{is_user:true,mes:'User '+i}:{mes:prose('Narration '+i+' '+('The traveler saw the old road. '.repeat(20)),'Recap '+i+' '+('The road led toward the lighthouse. '.repeat(25)))});
 const common={...input,preset,rows:expandedRows,memory,settings:{...input.settings,context:100000,output:8000}};
 const a=compile(common);
 const b=compile({...common,rows:[...expandedRows,{is_user:true,mes:common.draft}],draft:'',generationType:'swipe',replacementPending:true});
 assert(!a.blocked,a.warnings.join('; '));assert(!b.blocked,b.warnings.join('; '));
 const historical=x=>x.trace.flatMap((t,i)=>t.source.startsWith('history:')&&t.source!=='history:'+expandedRows.length?[x.messages[i]]:[]);
 assert.deepEqual(historical(a),historical(b));
 for(const protocol of ['openai','gemini','anthropic'])for(const promptPostProcessing of ['none','merge','semi','strict','single']){
  // Anthropic first history role is assistant in this fixture, so choose strict
  // or single; other permutations are explicitly rejected (rather than silently
  // inserting a synthetic user turn).
  if(protocol==='anthropic'&&!['strict','single'].includes(promptPostProcessing))continue;
  const c={protocol,model:'mock-model',stream:false,params:{},adaptSystem:true,promptPostProcessing,promptNames:a.promptNames};
  const first=JSON.stringify(providerBody(c,a.messages,8000)),second=JSON.stringify(providerBody(c,b.messages,8000));
  let prefix=0;while(prefix<first.length&&prefix<second.length&&first[prefix]===second[prefix])prefix++;
  assert(prefix/Math.min(first.length,second.length)>.85,protocol+'/'+promptPostProcessing+' prefix='+prefix);
 }
});

function compileComments(mode){
 const source=`
 import {compile} from './lib/spectrum-core.js';
 const p=(identifier,content,options={})=>({identifier,name:identifier,role:'system',content,...options});
 const rows=[{is_user:true,mes:'Read'}], globalVariables={fixture:'1'};
 const cases=[
 '{{setvar::flag::yes}}{{// fixture {{setvar::flag::no}}}}{{getvar::flag}}',
 '{{setvar::flag::yes}}{{ // }}{{setvar::flag::no}}{{ /// }}{{getvar::flag}}',
 '{{// text {{incglobalvar::fixture}}}}Visible',
 '{{ // }}{{incglobalvar::fixture}}{{ /// }}Visible',
 '{{// ignored {{unknown}}}}Visible',
 '{{ // }}{{unknown}}{{ /// }}Visible'
 ];
 const out=cases.map(src=>{const r=compile({preset:{prompts:[p('a',src),p('chatHistory','',{marker:true})]},rows,globalVariables});return {mode:r.macroEngine,blocked:r.blocked,warnings:r.warnings,content:r.messages[0]?.content,changes:r.globalVariableChanges}});
 console.log(JSON.stringify(out));
 `;
 const child=spawnSync(process.execPath,['--input-type=module','-e',source],{cwd:fileURLToPath(new URL('..',import.meta.url)),env:{...process.env,STARLIGHT_MACRO_ENGINE:mode},encoding:'utf8',timeout:10000});
 assert.equal(child.status,0,child.stderr);return JSON.parse(child.stdout.trim());
}
test('portable comments are inert and cannot change variables',()=>{
 const output=compileComments('portable');
 assert.deepEqual(output.map(o=>o.content),['yes','yes','Visible','Visible','Visible','Visible']);
 assert(output.every(o=>!o.blocked&&!o.warnings.length&&o.changes===null));
});
test('normal original macro engine must make nested inline/scoped comments inert',{todo:'Observed release blocker: hidden writes/unknown macros inside comments are evaluated by original runtime'},()=>{
 const output=compileComments('original');
 assert.deepEqual(output.map(o=>o.content),['yes','yes','Visible','Visible','Visible','Visible']);
 assert(output.every(o=>!o.blocked&&!o.warnings.length&&o.changes===null));
});
