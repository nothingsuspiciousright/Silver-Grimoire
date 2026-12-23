import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';

// Real server, original Custom worker, original SSE, actual browser lifecycle.
// All fixtures and HTTP traffic are local; no external provider or user data.
test('Ascension: saved revision, exact wire audit and recoverable partial',async({page})=>{
 const requests=[];let interrupt=false;
 const provider=createServer(async(req,res)=>{
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  requests.push(Buffer.concat(chunks).toString('utf8'));
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  const data=x=>'data: '+JSON.stringify(x)+'\n\n';
  res.write(data({model:'fixture',choices:[{delta:{content:interrupt?'Unfinished garden':'A silver garden.'}}]}));
  if(interrupt){res.end();return}
  res.end(data({choices:[{delta:{},finish_reason:'stop'}],usage:{prompt_tokens:20,completion_tokens:4,total_tokens:24}})+'data: [DONE]\n\n');
 });
 provider.listen(0,'127.0.0.1');await once(provider,'listening');
 try{
  await page.goto('/');
  const headers={Origin:new URL(page.url()).origin,'X-Starlight-Import':'1','Content-Type':'application/json'};
  const response=await page.request.post('/api/stories',{headers,data:{title:'Ascension '+randomUUID(),text:'An open gate.',role:'assistant'}});
  expect(response.ok(),await response.text()).toBeTruthy();const story=await response.json();
  const profile={id:'ascension',name:'Local fixture',model:'fixture',endpoint:'http://127.0.0.1:'+provider.address().port+'/v1',stream:true,keyless:true};
  await page.evaluate(p=>localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[p],selected:p.id,stories:{}})),profile);
  await page.reload();
  await page.evaluate(async id=>{
   const {eventSource,nexus_events}=await import('/nexus.js');
   window.ascensionEvents=[];
   for(const name of [nexus_events.REVISION_COMMITTED,nexus_events.GENERATION_SETTLED])eventSource.on(name,d=>window.ascensionEvents.push({name,detail:d}));
   return (await import('/narrative.js')).openStory(id);
  },story.id);
  const send=page.getByRole('button',{name:'Отправить модели',exact:true}),draft=page.getByLabel('Черновик сообщения');
  const read=async path=>{const r=await page.request.get(path,{headers:{'X-Starlight-Import':'1'}});expect(r.ok(),await r.text()).toBeTruthy();return r.json()};
  await draft.fill('Look at the flowers.');await send.click();
  await expect(page.locator('.message .body').last()).toHaveText('A silver garden.');
  await expect.poll(async()=> (await read('/api/stories/'+story.id)).revision).toBe(story.revision+1);
  await expect.poll(async()=> (await read('/api/observatory?story='+story.id)).latest?.status).toBe('saved');
  const wire=await read('/api/observatory/payload?story='+story.id);
  expect(wire.transport).toBe('silly-custom-wire');expect(wire.body).toBe(requests[0]);
  await expect.poll(()=>page.evaluate(()=>window.ascensionEvents.some(e=>e.name==='starlight:generation-settled'&&e.detail.outcome==='committed'&&e.detail.adopted))).toBe(true);
  expect((await read('/api/recovery?story='+story.id)).entries).toHaveLength(0);
  interrupt=true;await expect(send).toBeEnabled();await draft.fill('What is beyond the gate?');await send.click();
  await expect.poll(async()=> (await read('/api/recovery?story='+story.id)).entries.some(e=>e.status==='interrupted'&&e.canRestore)).toBe(true);
  expect((await read('/api/stories/'+story.id)).revision).toBe(story.revision+1);
  const entries=(await read('/api/recovery?story='+story.id)).entries;
  expect((await read('/api/recovery?id='+entries[0].id)).text).toBe('Unfinished garden');
  await expect.poll(async()=> (await read('/api/observatory?story='+story.id)).latest?.status).toBe('error');
  expect(requests).toHaveLength(2);
 }finally{provider.close();provider.closeAllConnections()}
});
