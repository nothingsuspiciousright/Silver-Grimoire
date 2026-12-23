import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {STORY_FORMAT,FINAL_OUTPUT_REMINDER} from '../public/roleplay-format.js';
import {cases} from '../scripts/silly-fixtures.mjs';

const reference=JSON.parse(await readFile(new URL('../test/silly-custom-bodies.json',import.meta.url),'utf8'));

for(const label of ['first-swipe','swipe-22','send']){
 test('Custom after reload · real browser to loopback · '+label,async({page})=>{
  const f=cases.find(x=>x.label===label),requests=[];
  // Preserve the original transport captures. Account for exactly two
  // Starlight-only additions before comparing the entire serialized payload.
  const expected=structuredClone(reference[label]);
  const prefix=expected.messages[0],tail=label==='first-swipe'?prefix:expected.messages.at(-1);
  const firstPost=label==='swipe-22'?'Map clue 0.':'Describe the river.';
  prefix.content=prefix.content.replace('Start here.',STORY_FORMAT.replaceAll('{{user}}','Mira')+'\n\nStart here.');
  tail.content=tail.content.replace(firstPost,FINAL_OUTPUT_REMINDER+'\n\n'+firstPost);
  const reply='Извините, у меня нет карты.';
  const provider=createServer(async(req,res)=>{
   const chunks=[];
   for await(const chunk of req)chunks.push(chunk);
   requests.push({path:req.url,method:req.method,body:Buffer.concat(chunks).toString()});
   res.writeHead(200,{'Content-Type':'text/event-stream'});
   for(const content of [reply.slice(0,10),reply.slice(10)])res.write('data: '+JSON.stringify({model:f.model,choices:[{index:0,delta:{content}}]})+'\n\n');
   res.end('data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
  });
  provider.listen(0,'127.0.0.1');
  await once(provider,'listening');
  try{
   await page.goto('/');
   const headers={Origin:new URL(page.url()).origin,'X-Starlight-Import':'1','Content-Type':'application/json'};
   async function post(url,data,extra={}){
    const response=await page.request.post('/api/'+url,{headers:{...headers,...extra},data});
    expect(response.ok(),await response.text()).toBeTruthy();
    return response.json();
   }
   const persona=await post('identity',{kind:'persona',name:'Mira',description:'A cartographer.'});
   const character=await post('identity',{kind:'character',payload:f.character});
   const preset=await post('spectrum',{name:'Map '+label,preset:f.preset});
   // Playwright projects share the server data directory. A previous Spectrum
   // UI test can explicitly save a disabled shared note, which intentionally
   // overrides imported chat notes. Set every wire fixture's effective note
   // rather than relying on a fresh server or changing production precedence.
   const note={text:f.note?.text??'',enabled:!!f.note,position:'depth',depth:f.note?.depth??4,role:'user',frequency:1};
   const shared=await post('spectrum/shared',{settings:{preset:preset.id,regex:false,note,context:f.preset.openai_max_context,output:f.preset.openai_max_tokens}});
   expect(shared.settings.note).toEqual(note);
   const chat_metadata=f.note?{note_prompt:f.note.text,note_role:1,note_position:1,note_depth:f.note.depth,note_interval:1}:{};
   const jsonl=[{chat_metadata},...f.rows].map(x=>JSON.stringify(x)).join('\n')+'\n';
   const source=await post('library/import',Buffer.from(jsonl),{'Content-Type':'application/octet-stream'});
   const story=await post('stories',{title:'Map '+label,source:source.entry.id,binding:{character:character.id,persona:persona.id}});
   if(f.note){const imported=await page.request.get('/api/stories/'+story.id);expect(imported.ok()).toBeTruthy();expect((await imported.json()).spectrum.note).toEqual(note)}
   const endpoint='http://127.0.0.1:'+provider.address().port+'/v1';
   const profile={id:'fixture',name:'Local',model:f.model,endpoint,stream:true,keyless:true,promptPostProcessing:'preset',requestTokenProbabilities:f.probs};
   await page.evaluate(p=>localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[p],selected:p.id})),profile);
   await page.reload();
   await page.evaluate(async id=>(await import('/narrative.js')).openStory(id),story.id);
   if(f.swipe){
    await page.evaluate(async()=>{
     const {mountPayloadComparison}=await import('/payload-comparison.js');
     const {currentStory,macroRuntime}=await import('/narrative.js');
     const {selectedConnection}=await import('/connections.js');
     const {previewSwipeMagic}=await import('/narrative-magic.js');
     const host=document.createElement('dialog');host.id='wire-comparison';
     document.body.append(host);host.showModal();
     mountPayloadComparison(host,null,async()=>{
      const active=currentStory(),connection=selectedConnection(active.id),{magic,random}=previewSwipeMagic(active);
      const response=await fetch('/api/observatory/preview-swipe',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({story:active.id,revision:active.revision,connection,magic,macroRuntime:macroRuntime()})});
      if(!response.ok)throw Error('Swipe preview unavailable');
      return JSON.stringify({...await response.json(),random});
     },[]);
    });
    const host=page.locator('#wire-comparison');
    await host.getByText('Сверить с SillyTavern',{exact:true}).click();
    await host.getByRole('button',{name:'Собрать следующий свайп без отправки'}).click();
    const result=host.getByLabel('Звёздочка',{exact:true});
    await expect(result).toHaveValue(/providerSent/);
    const local=JSON.parse(await result.inputValue());
    expect(local.providerSent).toBe(false);
    expect(JSON.parse(local.body)).toEqual(expected);
    const a=await page.request.get('/api/observatory?story='+story.id,{headers:{'X-Starlight-Import':'1'}});
    expect((await a.json()).retained).toBe(0);
    const snapshot=await page.request.get('/api/stories/'+story.id);
    expect((await snapshot.json()).revision).toBe(story.revision);
    expect(requests).toHaveLength(0);
    const client={...reference[label],messages:local.compiled,chat_completion_source:'custom',user_name:'Mira',char_name:'Robin',custom_prompt_post_processing:f.preset.custom_prompt_post_processing};
    delete client.top_logprobs;
    if(f.probs)client.logprobs=5;
    await host.getByLabel('Силли',{exact:true}).fill(JSON.stringify(client));
    await host.getByRole('button',{name:'Сравнить запросы'}).click();
    await expect(host.getByLabel('Отчёт без текста')).toHaveValue(/поля и значения JSON\) · совпадает/);
    await host.evaluate(el=>el.remove());
   }
   if(f.swipe)await page.getByRole('button',{name:'Сгенерировать новый вариант',exact:true}).click();
   else{
    await page.getByLabel('Черновик сообщения').fill(f.draft);
    await page.getByRole('button',{name:'Отправить модели',exact:true}).click();
   }
   await expect(page.locator('.message .body').last()).toHaveText(reply);
   const ledger=await page.request.get('/api/observatory?story='+story.id,{headers:{'X-Starlight-Import':'1'}});
   expect((await ledger.json()).latest).toMatchObject({status:'saved',httpStatus:200,finish:'stop',reportedModel:'same',swipe:f.swipe});
   if(label==='swipe-22'){
    // After restart the same persisted row remains, while the RAM capture is gone.
    // Exercise the historical-record reader independently of the live payload.
    await page.evaluate(async()=>{
     const {mountPayloadComparison}=await import('/payload-comparison.js');
     const {currentStory}=await import('/narrative.js');
     const story=currentStory(),response=await fetch('/api/observatory?story='+encodeURIComponent(story.id),{headers:{'X-Starlight-Import':'1'}});
     if(!response.ok)throw Error('Journal unavailable');
     const data=await response.json(),rows=data.rows.filter(r=>['send','reply','regenerate','continue','opening'].includes(r.mode));
     const host=document.createElement('dialog');host.id='history-comparison';
     document.body.append(host);host.showModal();mountPayloadComparison(host,null,null,rows);
    });
    const host=page.locator('#history-comparison');
    await host.getByText('Сверить с SillyTavern',{exact:true}).click();
    await host.getByRole('button',{name:'Взять запись журнала'}).click();
    await expect(host.getByLabel('Звёздочка',{exact:true})).toHaveValue(/journal-compare/);
    await host.getByLabel('Силли',{exact:true}).fill(JSON.stringify(reference[label]));
    await host.getByRole('button',{name:'Сравнить запросы'}).click();
    await expect(host.getByLabel('Отчёт без текста')).toHaveValue(/finish · stop[\s\S]*HTTP 200/);
    await expect(host.getByLabel('Отчёт без текста')).not.toHaveValue(/Previous Reader|река/);
    await host.evaluate(el=>el.remove());
   }
   expect(requests).toEqual([{path:'/v1/chat/completions',method:'POST',body:JSON.stringify(expected)}]);
  }finally{provider.close();provider.closeAllConnections()}
 });
}
