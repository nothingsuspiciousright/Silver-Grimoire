import {test,expect} from '@playwright/test';
import {isolatedTest} from './isolated-server.mjs';

for(const model of ['mock','gemini-4-neon'])isolatedTest('Astral Orbit shows compiler memory guidance separately · '+model,async({page})=>{
 await page.addInitScript(model=>localStorage.setItem('starlight-connections-v1',JSON.stringify({
  profiles:[{id:'orbit-model',name:'Orbit model',endpoint:'https://example.invalid/v1',model,keyless:true}],selected:'orbit-model',stories:{}
 })),model);
 let modelRequests=0;
 await page.route('**/api/generate',route=>{modelRequests++;return route.abort()});
 await page.goto('/');
 await page.evaluate(async()=>{
  const post=async(path,body)=>{
   const response=await fetch('/api/'+path,{method:'POST',headers:{'X-Starlight-Import':'1','Content-Type':'application/json'},body:JSON.stringify(body)});
   if(!response.ok)throw Error(await response.text());return response.json();
  };
  let story=await post('stories',{title:'Orbit instructions test',text:'<ru>An ordinary opening.</ru><en><details closed><summary>recap</summary>Opening.</details></en>'});
  story=await post('stories/'+story.id,{op:'memory',revision:story.revision,action:{type:'chronicle-enable',enabled:true}});
  await (await import('/narrative.js')).openStory(story.id);
 });
 await expect(page.locator('.message .body')).toContainText('An ordinary opening.');
 // Capture the genuine compiler response through the ordinary Orbit button.
 // The mock family tests fallback; Gemini tests real local tokenization if the pack is installed.
 const response=page.waitForResponse(r=>r.url().endsWith('/api/spectrum/preview')&&r.request().method()==='POST');
 await page.locator('#orbit-toggle').click();
 const result=await (await response).json();
 const count=page.locator('#context-counter .orbit-context-line').filter({has:page.getByText('Инструкции памяти',{exact:true})});
 await expect(count).toBeVisible();
 expect(result.budget.memoryInstructionTokens).toBeGreaterThan(0);
 const value=await count.locator('.orbit-context-value').textContent();
 const blocks=result.tokenization?.status==='local-text'?result.tokenization.blocks.filter(b=>/^memory:(recap|profile|nomina|echoes|psyche|divergence|narrative|layer-identity)-instruction$/.test(b.source)):null;
 const tokens=blocks?blocks.reduce((n,b)=>n+b.tokens,0):result.budget.memoryInstructionTokens;
 expect(value.replace(/[^0-9]/g,'')).toBe(String(tokens));
 expect(modelRequests).toBe(0);
 console.log('Orbit '+model+' '+(result.tokenization?.status??'fallback')+' '+tokens+' instruction tokens');
});

isolatedTest('Astral Orbit distinguishes persisted archives from zero selected cards',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'orbit-model',name:'Orbit model',endpoint:'https://example.invalid/v1',model:'mock',keyless:true}],selected:'orbit-model',stories:{}})));
 let modelRequests=0;await page.route('**/api/generate',route=>{modelRequests++;return route.abort()});
 await page.goto('/');
 await page.evaluate(async()=>{
  const post=async(path,body)=>{const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify(body)});if(!r.ok)throw Error(await r.text());return r.json()};
  let story=await post('stories',{title:'Orbit archive counts',text:'The bell rang.'});
  story=await post('stories/'+story.id,{revision:story.revision,op:'append',role:'assistant',text:'The lantern lit.'});
  story=await post('stories/'+story.id,{revision:story.revision,op:'append',role:'user',text:'Later.'});
  const mutate=async action=>{story=await post('stories/'+story.id,{revision:story.revision,op:'memory',action})};
  const mem=async()=> (await(await fetch('/api/stories/'+story.id+'/memory',{headers:{'X-Starlight-Import':'1'}})).json()).memory;
  await mutate({type:'settings',mode:'chronicle',recent:1,budget:20000});
  for(let i=1;i<=2;i++){await mutate({type:'volume-draft',from:i,to:i});await mutate({type:'volume-apply',id:(await mem()).draft.id})}
  const s=await mem();await mutate({type:'epoch',title:'First epoch',volumes:s.volumes.map(v=>v.id)});
  await(await import('/narrative.js')).openStory(story.id);
 });
 let inventory;
 await page.route('**/api/spectrum/preview',async route=>{const response=await route.fetch(),result=await response.json();inventory=result.budget.archiveInventory;await route.fulfill({response,json:{...result,budget:{...result.budget,archiveApplied:{epochs:0,volumes:0},memoryHand:{archiveSelected:0,archiveCandidates:10,protectedSelected:0,protectedCandidates:0}}}})});
 await page.locator('#orbit-toggle').click();
 const row=label=>page.locator('#context-counter .orbit-context-line').filter({has:page.getByText(label,{exact:true})}).locator('.orbit-context-value');
 await expect(row('Тома · сохранено')).toHaveText('2');
 expect(inventory).toEqual({volumes:2,epochs:1,distilled:0});
 await expect(row('Эпохи · сжато / собрано')).toHaveText('0 / 1');
 await expect(row('Архивные блоки в контексте')).toHaveText('0 эпох · 0 томов');
 await expect(row('Карточки · вошло / доступно')).toHaveText('0 / 10');
 expect(modelRequests).toBe(0);
});


isolatedTest('closing Orbit cancels its obsolete local compiler request',async({page})=>{
 await page.addInitScript(()=>{
  localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'mock',name:'Mock',endpoint:'https://example.invalid/v1',model:'mock',keyless:true}],selected:'mock',stories:{}}));
  const network=window.fetch;window.previewProbe={calls:0,cancelled:0};
  window.fetch=(input,options)=>{
   if(input!=='/api/spectrum/preview')return network(input,options);
   window.previewProbe.calls++;
   return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>{window.previewProbe.cancelled++;reject(new DOMException('Cancelled','AbortError'))},{once:true}));
  };
 });
 await page.goto('/');
 await page.evaluate(async()=>{
  const r=await fetch('/api/stories',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({title:'Cancelled Orbit preview',text:'A scene.'})});
  const story=await r.json();await (await import('/narrative.js')).openStory(story.id);
 });
 await expect(page.locator('.message .body')).toHaveText('A scene.');
 await page.locator('#orbit-toggle').click();await expect.poll(()=>page.evaluate(()=>window.previewProbe.calls)).toBe(1);
 await page.locator('#orbit-toggle').click();await expect.poll(()=>page.evaluate(()=>window.previewProbe.cancelled)).toBe(1);
 await expect(page.getByRole('button',{name:'Сгенерировать новый вариант'})).toBeEnabled();
});

isolatedTest('one volume deletion control asks once, then removes the selected volume only',async({page})=>{
 await page.goto('/');
 const storyId=await page.evaluate(async()=>{
  const post=async(path,body)=>{const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify(body)});if(!r.ok)throw Error(await r.text());return r.json()};
  let story=await post('stories',{title:'Volume deletion fixture',text:'The blue lantern was found.'});
  story=await post('stories/'+story.id,{revision:story.revision,op:'append',role:'assistant',text:'The bell rang.'});
  story=await post('stories/'+story.id,{revision:story.revision,op:'append',role:'user',text:'Later.'});
  const mutate=async action=>{story=await post('stories/'+story.id,{revision:story.revision,op:'memory',action})};
  const mem=async()=> (await(await fetch('/api/stories/'+story.id+'/memory',{headers:{'X-Starlight-Import':'1'}})).json()).memory;
  await mutate({type:'settings',mode:'chronicle',recent:1,budget:20000});
  await mutate({type:'volume-draft',from:1,to:1,title:'First book'});
  await mutate({type:'volume-apply',id:(await mem()).draft.id});
  await mutate({type:'volume-draft',from:2,to:2,title:'Second book'});
  await mutate({type:'volume-apply',id:(await mem()).draft.id});
  await(await import('/narrative.js')).openStory(story.id);return story.id;
 });
 const mem=async()=> (await(await page.request.get('/api/stories/'+storyId+'/memory',{headers:{'X-Starlight-Import':'1'}})).json()).memory;
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel=memory]').click();
 await page.getByRole('button',{name:'Продвинутый',exact:true}).click();
 await page.getByText('Расширенные настройки',{exact:true}).click();
 await page.getByText('✧ Тома Хроники · 2',{exact:true}).click();
 const first=page.getByText('First book · #1–1',{exact:true});await first.click();
 const card=first.locator('..');const remove=card.getByRole('button',{name:'Удалить том',exact:true});
 await expect(remove).toHaveCount(1);await expect(card.getByRole('button',{name:/Убрать том|Удалить том и|Удалить кандидатов/})).toHaveCount(0);
 let dialogs=0;page.once('dialog',async d=>{dialogs++;expect(d.message()).toContain('Оригинальные сообщения');await d.dismiss()});
 await remove.click();expect((await mem()).volumes).toHaveLength(2);expect(dialogs).toBe(1);
 page.once('dialog',async d=>{dialogs++;await d.accept()});
 await remove.click();await expect.poll(async()=> (await mem()).volumes.map(v=>v.title)).toEqual(['Second book']);expect(dialogs).toBe(2);
 await page.locator('#panel-close').click();await expect(page.locator('.message .body').last()).toContainText('Later.');
});
