// Optional integration audit. Requires a clean SillyTavern checkout and Playwright.
// Neither the fixture nor the provider can be supplied via the network.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {mkdtemp, mkdir, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';
import {projectSillyCustom} from '../public/silly-custom.js';
import {runStar, cases, legacyCases} from './silly-fixtures.mjs';
import {createLocalTokenizer} from '../lib/local-tokenizer.js';
import {referenceMacroFixtures} from '../test/macro-reference-fixtures.js';
import {macro} from '../lib/spectrum-core.js';

const st = resolve(process.argv[2] || '../SillyTavern');
const temp = await mkdtemp(join(tmpdir(),'st-compat-'));
const received = [];
let textOnly=false;
const provider = createServer(async (req,res) => {
 const chunks = [];
 for await (const chunk of req) chunks.push(chunk);
 const body = Buffer.concat(chunks).toString();
 received.push({path:req.url,method:req.method,accept:req.headers.accept,contentType:req.headers['content-type'],body});
 const stream = JSON.parse(body).stream;
 const content='The map is ready.';
 const reply = {choices:[{index:0,...(textOnly?{text:content}:{[stream?'delta':'message']:{role:'assistant',content}}),finish_reason:'stop'}]};
 res.setHeader('Content-Type',stream?'text/event-stream':'application/json');
 res.end(stream?'data: '+JSON.stringify(reply)+'\n\ndata: [DONE]\n\n':JSON.stringify(reply));
});
async function listen(server){
 server.listen(0,'127.0.0.1');
 await once(server,'listening');
 return server.address().port;
}
let child,browser;
try {
 const endpoint = 'http://127.0.0.1:'+await listen(provider)+'/v1';
 const guard = createServer();
 const port = await listen(guard);
 const base = 'http://127.0.0.1:'+port;
 const data = join(temp,'data');
 await mkdir(join(data,'default-user'),{recursive:true});
 const settings = JSON.parse(await readFile(join(st,'default/content/settings.json'),'utf8'));
 await writeFile(join(data,'default-user/settings.json'),JSON.stringify({...settings,firstRun:false,username:'Mira',main_api:'openai'}));
 guard.close();
 child = spawn(process.execPath,['server.js','--port',String(port),'--listen','false','--browserLaunchEnabled','false','--configPath',join(temp,'config.yaml'),'--dataRoot',data],{cwd:st,stdio:['ignore','pipe','pipe']});
 let log = '';
 for(const pipe of [child.stdout,child.stderr])pipe.on('data',v=>{log=(log+v).slice(-3000)});
 for(let i=0;!log.includes('is listening on');i++){
  if(child.exitCode!==null||i>600)throw Error('Failed to launch isolated SillyTavern: '+log);
  await delay(100);
 }
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
 const page=await browser.newPage();
 const browserErrors=[],exports=[];
 page.on('request',request=>{
  if(new URL(request.url()).pathname==='/api/backends/chat-completions/generate'&&request.method()==='POST')exports.push(request.postDataJSON());
 });
 page.on('pageerror',err=>browserErrors.push(err.message));
 await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 await page.goto(base);
 await page.waitForLoadState('networkidle');
 await page.waitForFunction(()=>!document.querySelector('#preloader, .splash-screen'));
 await page.waitForFunction(async()=>!!(await import('/scripts/openai.js')).promptManager?.activeCharacter && (await import('/script.js')).name1==='Mira');
 const version=await page.evaluate(async()=>await (await fetch('/version')).json());
 console.log('SillyTavern',version.pkgVersion,version.gitRevision);
 assert.equal(version.gitRevision?.slice(0,7),'c96a1d0','Use the reference checkout documented in docs/silly-compatibility.md');
 let failed=0;
 if(process.argv.includes('--macro-engine')){
  for(const [label,input,expected] of referenceMacroFixtures){
   const reference=await page.evaluate(async input=>{
    const {MacroEngine}=await import('/scripts/macros/engine/MacroEngine.js');
    const {MacroEnvBuilder}=await import('/scripts/macros/engine/MacroEnvBuilder.js');
    return MacroEngine.evaluate(input,MacroEnvBuilder.buildFromRawEnv({content:input,name1Override:'User',name2Override:'Character'}));
   },input);
   const warnings=new Set(),actual=macro(input,{user:'User',char:'Character',group:'Character'},warnings,'fixture',new Map(),0,{chat:new Map(),global:new Map(),allowWrite:true,allowGlobalWrite:true});
   const ok=reference===actual&&reference===expected&&warnings.size===0;
   if(!ok)failed++;
   console.log(ok?'PASS':'FAIL',label,JSON.stringify({referenceMatchesExpected:reference===expected,starlightMatchesReference:actual===reference,warnings:warnings.size}));
  }
  assert.equal(failed,0,'Macro differential failures');
 }else for(const fixture of (process.argv.includes('--legacy')?legacyCases:cases)){
  const {label}=fixture;
  received.length=exports.length=0;
  textOnly=label==='text-stream';
  const before=await page.evaluate(async({fixture:f,endpoint})=>{
   const s=await import('/script.js'),o=await import('/scripts/openai.js');
   if(!o.promptManager)throw Error('Prompt manager not ready');
   const {power_user,persona_description_positions}=await import('/scripts/power-user.js');
   const {preset,rows,draft,swipe,stream,probs,note,model}=f;
   s.setCharacterName('Robin');
   s.characters[0]={...f.character,avatar:'none',data:f.character};
   s.setCharacterId(0);
   s.characters[0].chat='Map-'+f.label;
   s.setOnlineStatus('local');
   Object.assign(s.chat_metadata,{note_prompt:note?.text??'',note_depth:note?.depth??4,note_position:1,note_role:1,note_interval:1});
   s.chat.splice(0,s.chat.length,...rows);
   document.querySelector('#send_textarea').value=draft;
   if(swipe)Object.assign(s.chat.at(-1),{swipe_id:1,swipes:[s.chat.at(-1).mes]});
   const type=swipe?'swipe':'normal';
   Object.assign(power_user,{request_token_probabilities:probs,persona_description:'A cartographer.',persona_description_position:persona_description_positions.IN_PROMPT});
   for(const k of Object.keys(s.extension_prompts))delete s.extension_prompts[k];
   document.querySelector('#extension_floating_prompt').value=note?.text??'';
   Object.assign(o.oai_settings,{personality_format:'',scenario_format:''},preset,{chat_completion_source:'custom',custom_model:model,custom_url:endpoint,stream_openai:stream,temp_openai:preset.temperature,top_p_openai:preset.top_p,freq_pen_openai:preset.frequency_penalty,pres_pen_openai:preset.presence_penalty,enable_web_search:false,show_thoughts:false,n:1});
   const messages=[];
   if(s.main_api!=='openai'||o.oai_settings.custom_url!==endpoint||o.oai_settings.chat_completion_source!=='custom')throw Error('Unexpected destination');
   s.eventSource.once(s.event_types.CHAT_COMPLETION_PROMPT_READY,ev=>messages.push(...ev.chat));
   const result=await s.Generate(type);
   return {messages,answer:String(result??''),saved:s.chat.at(-1)?.mes};
  },{fixture,endpoint});
  assert.equal(received.length,1,label+' must make one reference request');
  const reference=received[0];
  if(process.argv.includes('--print-reference'))console.log('REFERENCE',JSON.stringify([label,JSON.parse(reference.body)]));
  assert.equal(reference.path,'/v1/chat/completions');
  assert.equal(reference.method,'POST');
  assert.equal(reference.accept,'*/*');
  assert.equal(reference.contentType,'application/json');
  try{
   assert.equal(exports.length,1);
   const envelope=exports[0];
   assert.equal(JSON.stringify(projectSillyCustom(envelope).body),reference.body);
   let sent;
   const actual=await runStar(temp,fixture,endpoint,(url,opts)=>{
    assert.equal(url.href,endpoint+'/chat/completions');
    sent=opts.body;
    return fetch(url,opts);
   });
   if(process.argv.includes('--legacy')){
    const referenceCounts=await page.evaluate(async messages=>{
     const t=await import('/scripts/tokenizers.js');
     const costs=[];
     for(const m of messages)costs.push(await t.countTokensOpenAIAsync({role:m.role,content:m.content,...(m.name?{name:m.name}:{})}));
     return {model:t.getTokenizerModel(),costs,total:costs.reduce((a,b)=>a+b,3)};
    },envelope.messages);
    const tokenizer=createLocalTokenizer();
    let local=null;
    try{
     const engine=await tokenizer.prepare(fixture.model);
     if(engine&&Array.isArray(actual.compiled))local=actual.compiled.map(m=>engine.count(m.name?m.name+': '+m.content:m.content)+6);
    }catch{}finally{tokenizer.close()}
    console.log('TOKEN-AUDIT',JSON.stringify({fixture:label,reference:referenceCounts,starlight:{estimatedCosts:local,actualBudget:actual.record.budget,tokenizerAvailable:local!==null},scope:'pre-transport message recount; not provider usage or full reference allocation trace'}));
   }
   assert.equal(received.length,2);
   assert.equal(received[1].body,sent);
   assert.equal(sent,actual.body);
   assert.deepEqual(received[1],reference);
   assert.deepEqual(actual.compiled,envelope.messages);
   assert.equal(before.answer,'The map is ready.');
   assert.equal(actual.reply,before.answer);
   assert.equal(actual.reply,before.saved);
   assert.equal(actual.record.finish,'stop');
   console.log('PASS',label,before.messages.length,'->',JSON.parse(reference.body).messages.length,Buffer.byteLength(reference.body),'bytes',createHash('sha256').update(reference.body).digest('hex'));
  }catch(e){failed++;console.error('FAIL',label,e.message.slice(0,2000))}
 }
 assert.deepEqual(browserErrors,[]);
 assert.equal(failed,0,'Differential failures');
}finally{
 await browser?.close();
 if(child?.exitCode===null){child.kill();await once(child,'exit')}
 provider.close();
 await rm(temp,{recursive:true,force:true});
}
