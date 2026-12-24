// Local HTTP acceptance: imported ST preset and original STscript, no paid provider.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createSpectrum} from '../lib/spectrum-store.js';
import {createGeneration} from '../lib/generation.js';
import {createObservatory} from '../lib/observatory.js';
import {createQuickReplyStore} from '../lib/quick-reply-store.js';
import {createStoryScriptService} from '../lib/stscript-story-service.js';

test('imported ST preset, persisted script variable, depth regex, tokenizer and send/swipe meet at the actual HTTP request',{timeout:45000},async t=>{
 const root=await mkdtemp(join(tmpdir(),'cross-layer-wire-')),requests=[];
 const provider=createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;
  requests.push({path:req.url,method:req.method,body:JSON.parse(raw)});
  const reply={choices:[{index:0,message:{role:'assistant',content:'Fictional local reply '+requests.length},finish_reason:'stop'}]};
  res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(reply));
 });
 await new Promise(r=>provider.listen(0,'127.0.0.1',r));const endpoint='http://127.0.0.1:'+provider.address().port+'/v1';
 t.after(async()=>{provider.closeAllConnections();await new Promise(r=>provider.close(r));await rm(root,{recursive:true,force:true})});
 const library=createLibrary(root),identity=createIdentity(root),narrative=createNarrative(root,library,identity),spectrum=createSpectrum(root,narrative,identity),audit=createObservatory(root);
 const persona=await identity.save({kind:'persona',name:'Iris',description:'A fictional cartographer.'}),character=await identity.save({kind:'character',payload:{name:'Robin',description:'A fictional librarian.'}});
 const prompts=[{identifier:'main',role:'system',content:'SCRIPT={{getvar::fixtureMap}}; {{char}} meets {{user}}. {{// {{incglobalvar::NEVER_WRITE}}}}'},{identifier:'chatHistory',role:'system',marker:true,content:''}];
 const preset={prompts,prompt_order:[{character_id:100001,order:prompts.map(p=>({identifier:p.identifier,enabled:true}))}],custom_prompt_post_processing:'semi',openai_max_context:100000,openai_max_tokens:8000,extensions:{regex_scripts:[{findRegex:'/OLDRAW/g',replaceString:'OLDRENAMED',placement:[2],minDepth:4,promptOnly:true},{findRegex:'/RECENT_RAW/g',replaceString:'DISPLAY_ONLY',placement:[2],markdownOnly:true}]}};
 const storedPreset=await spectrum.save({name:'Synthetic import',preset});
 await spectrum.saveShared({settings:{preset:storedPreset.id,regex:true,recapOnly:true,recapDepth:4,context:100000,output:8000}});
 const rawRows=[{name:'Iris',is_user:true,mes:'START_USER'},{name:'Robin',is_user:false,mes:'<ru>FULL_OLD_PROSE</ru><en><details closed><summary>recap</summary>OLDRAW⠀gate</details></en>'},{name:'Iris',is_user:true,mes:'MIDDLE_USER'},{name:'Robin',is_user:false,mes:'MIDDLE_ASSISTANT'},{name:'Iris',is_user:true,mes:'FINAL_USER'},{name:'Robin',is_user:false,mes:'RECENT_RAW reads {{char}}.'}];
 const jsonl=[{chat_metadata:{}},...rawRows].map(x=>JSON.stringify(x)).join('\n')+'\n';
 const imported=await library.importStream(Readable.from([Buffer.from(jsonl)]),'fixture.jsonl');
 let story=await narrative.create({source:imported.entry.id,title:'Fixture',binding:{character:character.id,persona:persona.id}});
 const runScript=createStoryScriptService(narrative,identity,spectrum.variableStore,createQuickReplyStore(root),undefined,spectrum);
 const script=await runScript({story:story.id,revision:story.revision,source:'/setvar key=fixtureMap Blue | /echo {{getvar::fixtureMap}}'});assert.equal(script.pipe,'Blue');assert.equal(script.committed,'local');
 story=await narrative.snapshot(story.id);assert.equal(story.macroVariables.fixtureMap,'Blue');
 const connection={endpoint,model:'gemini-4-neon',key:'',keyless:true,stream:false,promptPostProcessing:'preset',protocol:'openai'};
 const preview=await spectrum.preview({story:story.id,revision:story.revision,draft:'NEW_USER',tokenizerModel:connection.model,localTokenizer:true,promptPostProcessing:'preset',generationMode:'send'});
 assert.equal(preview.blocked,false,preview.warnings.join(';'));assert.equal(preview.budget.tokenizerStatus,'local');assert.ok(preview.budget.estimated<=preview.budget.available);
 const generate=createGeneration(narrative,spectrum,identity,fetch,audit,()=>{});
 await generate({story:story.id,revision:story.revision,draft:'NEW_USER',connection},new AbortController().signal,()=>{});
 story=await narrative.snapshot(story.id);
 await generate({story:story.id,revision:story.revision,mode:'regenerate',swipe:true,draft:'',connection},new AbortController().signal,()=>{});
 assert.equal(requests.length,2);
 for(const req of requests){assert.equal(req.method,'POST');assert.equal(req.path,'/v1/chat/completions');const wire=req.body.messages.map(x=>x.content).join('\n');
  for(const marker of ['SCRIPT=Blue','Robin meets Iris','OLDRENAMED','gate','START_USER','MIDDLE_USER','FINAL_USER','RECENT_RAW reads {{char}}.','NEW_USER'])assert.ok(wire.includes(marker),marker+' missing: '+wire);
  for(const marker of ['FULL_OLD_PROSE','OLDRAW','DISPLAY_ONLY','NEVER_WRITE','Fictional local reply 1'])assert.ok(!wire.includes(marker),marker+' unexpectedly sent');
  assert.equal(wire.split('NEW_USER').length,2);
 }
 const current=await narrative.snapshot(story.id);const rows=[];for await(const row of narrative.contextRows(story.id,current.revision))rows.push(row);
 assert.deepEqual(rows.slice(0,rawRows.length).map(x=>x.mes),rawRows.map(x=>x.mes));
 assert.equal(rows.at(-1).mes,'Fictional local reply 2');assert.deepEqual(rows.at(-1).swipes,['Fictional local reply 1','Fictional local reply 2']);
 assert.equal(current.macroVariables.fixtureMap,'Blue');assert.equal((await spectrum.variableStore.get()).values.NEVER_WRITE,undefined);
});
