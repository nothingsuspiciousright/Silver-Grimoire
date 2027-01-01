import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {auditFingerprint} from '../lib/astral-auditor.js';

test('changing the target replans without API generation and deleting a draft pauses it',async({page})=>{
 await page.goto('/');
 const id=await page.evaluate(async()=>{
  async function post(path,body){
   const res=await fetch('/api/'+path,{method:'POST',headers:{'X-Starlight-Import':'1','Content-Type':'application/json'},body:JSON.stringify(body)});
   if(!res.ok)throw Error(await res.text());return res.json();
  }
  const settings=await (await fetch('/api/chronicle/settings',{headers:{'X-Starlight-Import':'1'}})).json();
  await post('chronicle/settings',{revision:settings.revision,settings:{recent:1,budget:16000,autoPrepare:true,autoGenerate:false,recapsPerVolume:2,volumesPerEpoch:5,reservePercent:0,context:100000,maxOutput:8192}});
  let v=await post('stories',{title:'Resize',text:'First'});
  for(const text of ['Second','Tail'])v=await post('stories/'+v.id,{op:'append',revision:v.revision,text});
  v=await post('stories/'+v.id,{op:'memory',revision:v.revision,action:{type:'chronicle-enable',enabled:true}});
  await (await import('/narrative.js')).openStory(v.id);return v.id;
 });
 const requests=[];
 page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/chronicle'))requests.push(r.postDataJSON().op)});
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel=memory]').click();
 const compress=page.locator('.chronicle-dashboard').getByRole('button',{name:/Сжать готовый том/});
 await expect(compress).toBeVisible();
 await page.getByText('Расширенные настройки',{exact:true}).click();
 const target=page.getByLabel('Рекапов в томе',{exact:true});
 const estimate=page.locator('#recap-volume-estimate');
 await expect(estimate).toContainText('2 рекапа ≈ 4 сообщения');
 const samples=await target.evaluate(input=>{const original=input.value,result=[];for(const value of ['20','60','', '201', '1']){input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));result.push(document.getElementById(input.getAttribute('aria-describedby')).textContent)}input.value=original;input.dispatchEvent(new Event('input',{bubbles:true}));return result});
 expect(samples[0]).toContain('20 рекапов ≈ 40 сообщений');expect(samples[1]).toContain('60 рекапов ≈ 120 сообщений');expect(samples[2]).not.toContain('≈');expect(samples[3]).not.toContain('≈');expect(samples[4]).toContain('1 рекап ≈ 2 сообщения');
 await target.fill('3');await target.blur();
 await expect(page.getByText(/2\/3 готово/)).toBeVisible();await expect(estimate).toContainText('3 рекапа ≈ 6 сообщений');
 await expect(compress).toHaveCount(0);
 expect(requests).toEqual(['resize-draft']);
 await target.fill('1');await target.blur();
 await expect(page.getByText(/Черновик готов · #1–1/)).toBeVisible();
 await expect(compress).toBeVisible();
 expect(requests).toEqual(['resize-draft','resize-draft']);
 const d=page.locator('.memory-draft-panel');
 if(!await d.evaluate(e=>e.open))await d.locator(':scope > summary').click();
 page.once('dialog',dialog=>dialog.accept());
 await d.getByText('Удалить черновик тома').click();
 await expect(d).toHaveCount(0);
 await expect(page.getByText(/Черновик удалён/)).toBeVisible();
 expect(requests).toEqual(['resize-draft','resize-draft','discard-draft']);
 const data=await page.evaluate(async id=>(await fetch('/api/stories/'+id+'/memory',{headers:{'X-Starlight-Import':'1'}})).json(),id);
 expect(data.messages).toBe(3);expect(data.memory.chronicleHold).toBe(true);
});

async function openChat(page,stream=true){
 await page.addInitScript(stream=>localStorage.setItem('starlight-connections-v1',JSON.stringify({
  profiles:[{id:'mock',name:'Mock',endpoint:'https://example.invalid/v1',model:'mock',stream,keyless:true}],selected:'mock',stories:{}
 })),stream);
 await page.goto('/');
 await page.evaluate(async()=>{
  let v;
  async function save(body){
   const r=await fetch('/api/stories'+(v?'/'+v.id:''),{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({...body,revision:v?.revision})});
   if(!r.ok)throw Error(await r.text());v=await r.json();
  }
  await save({title:'Swipe',text:'First'});
  const {rowIds}=await (await fetch('/api/stories/'+v.id)).json();
  await save({op:'alternate',message:rowIds[0],text:'Second'});
  await save({op:'append',role:'user',text:'Question'});
  await (await import('/narrative.js')).openStory(v.id);
 });
 await expect(page.locator('.message[data-id="1"] .body')).toHaveText('Question');
}
test('removing the next message immediately restores swipe actions and clears the empty-send hint',async({page})=>{
 await openChat(page);
 const first=page.locator('.message[data-id="0"]'),last=page.locator('.message[data-id="1"]');
 await last.getByLabel('Действия сообщения').click();await last.getByLabel('Удалить',{exact:true}).click();
 const dialog=page.locator('#narrative-dialog');
 await expect(dialog).toBeVisible();
 const bounds=await dialog.boundingBox();
 expect(bounds.height).toBeLessThan(330);expect(bounds.width).toBeLessThanOrEqual(402);
 await page.locator('#narrative-cancel').click();await expect(dialog).toBeHidden();
 await expect(last.locator('.body')).toHaveText('Question');
 await last.getByLabel('Действия сообщения').click();await last.getByLabel('Удалить',{exact:true}).click();
 await page.locator('#narrative-confirm').click();
 await expect(first.getByLabel('Сгенерировать новый вариант')).toBeEnabled();
 await expect(first.locator('.swipes span')).toHaveText('2 / 2');
 await page.getByLabel('Отправить модели',{exact:true}).click();
 await expect(page.locator('#status')).toContainText('Напиши сообщение');
 await first.getByLabel('Предыдущий вариант').click();
 await expect(first.locator('.body')).toHaveText('First');await expect(page.locator('#status')).not.toContainText('Напиши сообщение');
 await first.getByLabel('Следующий вариант').click();
 await expect(first.locator('.body')).toHaveText('Second');await expect(first.getByLabel('Сгенерировать новый вариант')).toBeEnabled();
});

for(const stream of [true,false])test('a pending earlier edit cannot interrupt generation, stream='+stream,async({page})=>{
 await openChat(page,stream);
 const row=page.locator('.message[data-id="1"]');
 await row.getByLabel('Править текст').click();
 const input=row.getByLabel('Исходный текст сообщения'),save=row.locator('.inline-edit-save');
 await input.fill('Corrected');
 let release;const gate=new Promise(resolve=>{release=resolve});
 await page.route('**/api/generate',async route=>{
  const {story,revision,connection}=route.request().postDataJSON();expect(connection.stream).toBe(stream);
  await gate;
  const origin=new URL(route.request().url()).origin;
  const response=await page.request.post(origin+'/api/stories/'+story,{headers:{Origin:origin,'X-Starlight-Import':'1'},data:{op:'append',role:'assistant',text:'Answer',revision}});
  const saved=await response.json();expect(response.ok()).toBeTruthy();
  await route.fulfill({contentType:'application/x-ndjson',body:[{type:'delta',text:'Answer'},{type:'saved',story,revision:saved.revision}].map(x=>JSON.stringify(x)).join('\n')+'\n'});
 });
 await page.getByLabel('Отправить модели',{exact:true}).click();
 await expect(page.locator('#generation-stop')).toBeVisible();await expect(save).toBeDisabled();
 await input.press('Control+Enter');release();
 const answer=page.locator('.message[data-id="2"] .body');await expect(answer).toHaveText('Answer');
 await expect(input).toHaveValue('Corrected');await expect(save).toBeEnabled();await save.click();
 await expect(row.locator('.body')).toHaveText('Corrected');await expect(answer).toHaveText('Answer');
});

test('Regex Studio flushes valid edits on close and restores invalid input separately',async({page})=>{
 let g={revision:0,enabled:true,rules:[{id:'original',scriptName:'Moon',findRegex:'/moon/g',replaceString:'star',placement:[2],promptOnly:true,foreign:'keep'}]};
 await page.route('**/api/regex/global',async r=>{
  if(r.request().method()==='POST'){
   const body=r.request().postDataJSON();expect(body.revision).toBe(g.revision);
   g={...body,revision:g.revision+1};
  }
  await r.fulfill({json:g});
 });
 await page.goto('/');await page.locator('.header-actions [data-panel=settings]').click();
 const studio=page.locator('.regex-studio'),open=async()=>{
  await page.locator('[data-section-key=regex]').click();
  await studio.getByLabel('Открыть: Moon',{exact:true}).click();
 };
 const close=async()=>{await page.locator('#panel-close').click();await expect(page.locator('#panel-title')).toHaveText('Silver Control Atlas')};
 await open();await expect(studio.getByText(/Apply script edits|Test this script|Regex Tester|Test script/i)).toHaveCount(0);
 await studio.getByLabel('Заменить на',{exact:true}).fill('saved');await close();
 expect(g.rules[0]).toMatchObject({replaceString:'saved',foreign:'keep'});
 await open();const find=studio.getByLabel('Найти по Regex',{exact:true});await find.fill('/[broken/g');await close();
 expect(g.rules[0].findRegex).toBe('/moon/g');
 await open();await expect(find).toHaveValue('/[broken/g');await find.fill('/sun/i');await close();
 expect(g.rules[0].findRegex).toBe('/sun/i');
});

test('slow home widgets never reopen the full-screen loader after startup, update or reload',async({page})=>{
 await page.addInitScript(()=>{
  window.loaderChanges=0;
  new MutationObserver(records=>{
   for(const record of records)if(record.target.id==='starlight-loading')window.loaderChanges++;
  }).observe(document,{attributes:true,attributeFilter:['open'],subtree:true});
 });
 let pending,requested=0;
 await page.route(/\/api\/stories\/recent$/,async route=>{requested++;await pending;await route.continue()});
 for(const step of ['initial','update','reload']){
  if(step==='update')await page.evaluate(()=>sessionStorage.setItem('starlight-updater-handoff-v1',document.querySelector('meta[name="starlight-instance"]').content));
  let release;const before=requested;pending=new Promise(resolve=>{release=resolve});
  const finished=page.waitForResponse(r=>r.url().endsWith('/api/stories/recent')&&r.ok());
  try{
   if(step==='initial')await page.goto('/');else await page.reload();
   await expect.poll(()=>requested).toBeGreaterThan(before);
   await expect(page.locator('#canvas .demo .grimoire-home')).toBeVisible();
   await page.waitForTimeout(450); // Exceed the shared dialog's 350ms threshold while the request is held.
   await expect(page.locator('#starlight-loading')).toBeHidden();
  }finally{release()}
  await finished;
  await expect(page.locator('#canvas .demo .grimoire-home')).toBeVisible();
  expect(await page.evaluate(()=>window.loaderChanges)).toBe(0);
 }
});

async function openManualQuarantine(page){
 const direct=page.locator('.chronicle-dashboard').getByRole('button',{name:/Разобрать карантин/});
 const recovery=page.locator('.chronicle-dashboard').getByRole('button',{name:/Проверить карантин/});
 await expect(direct.or(recovery)).toBeVisible();
 if(await recovery.isVisible()){
  await expect(direct).toHaveCount(0);
  const drawer=page.getByText('Расширенные настройки',{exact:true}).first();
  if(!await drawer.evaluate(el=>el.parentElement.open))await drawer.click();
 }
 await page.getByRole('button',{name:/Разобрать карантин/}).click();
}
async function openQuarantine(page){
 await page.goto('/');
 const request=async(path,data)=>page.evaluate(async({path,data})=>{
  const r=await fetch('/api/'+path,{headers:{'X-Starlight-Import':'1','Content-Type':'application/json'},...(data?{method:'POST',body:JSON.stringify(data)}:{})});
  if(!r.ok)throw Error(await r.text());return r.json();
 },{path,data});
 let story=await request('stories',{title:'Quarantine',text:'<ru>The key was found.</ru><en><details closed><summary>recap</summary>The key reappears.</details></en>'});
 const path='stories/'+story.id;
 const action=async action=>story=await request(path,{op:'memory',revision:story.revision,action});
 await action({type:'chronicle-enable',enabled:true});
 await action({type:'evidence-batch',origin:'model',kind:'both',from:1,to:1,items:['The key was found.','The key reappears.'].map((quote,i)=>({kind:'genesis',message:1,quote,text:i?'In recap':'Found key',category:'event',scope:'current'}))});
 const read=async()=>(await request(path+'/memory')).memory;
 const {candidates}=await read();
 expect(candidates).toHaveLength(2);
 await action({type:'evidence-audit',items:candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Needs review'}))});
 expect((await read()).evidenceQuarantine).toHaveLength(2);
 await page.evaluate(async id=>{await (await import('/narrative.js')).openStory(id)},story.id);
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel=memory]').click();
 await openManualQuarantine(page);
 const status=page.locator('.chronicle-dashboard .chronicle-status');
 await expect(status).toContainText('Ручная проверка');
 await expect(status).toBeInViewport();
 await expect(page.locator('.chronicle-dashboard [data-memory-view-key="quarantine"]')).toHaveJSProperty('open',true);
 return {read,candidates,story};
}
test('local approval moves the original into facts and lets the user correct a recap-only citation',async({page})=>{
 const requests=[];
 page.on('request',r=>{if(r.url().endsWith('/api/evidence/extract'))requests.push(r.url())});
 const {read,candidates}=await openQuarantine(page);
 const card=text=>page.locator('[data-memory-view-key="quarantine"] [data-memory-view-key="record:'+candidates.find(c=>c.text===text).id+'"]');
 const approve=async d=>{
  page.once('dialog',dialog=>dialog.accept());
  await d.getByRole('button',{name:'Подтвердить',exact:true}).click();
 };
 const direct=card('Found key'),recap=card('In recap');
 await direct.locator('summary').first().click();await approve(direct);
 await expect(direct).toHaveCount(0);
 await expect.poll(async()=>(await read()).facts.length).toBe(1);
 await recap.locator('summary').first().click();await approve(recap);
 await expect(recap.locator('.quarantine-feedback')).toContainText('осталась в карантине');
 await recap.getByRole('button',{name:'Выбрать цитату из оригинала'}).click();
 await expect(recap.getByLabel('Оригинал #1')).toHaveValue(/The key was found/);
 await recap.getByLabel('Цитата #1').fill('The key was found.');
 await approve(recap);
 await expect(recap).toHaveCount(0);
 const saved=await read();expect(saved.facts).toHaveLength(2);expect(saved.evidenceQuarantine).toEqual([]);
 expect(requests).toEqual([]);
});

test('three global checkpoints survive reload, migrate legacy safely and restore across stories',async({page})=>{
 await openChat(page);
 const story=await page.evaluate(async()=>(await import('/narrative.js')).currentStory().id);
 const headers={Origin:new URL(page.url()).origin,'X-Starlight-Import':'1'};
 const api='/api/spectrum/format',config=async()=>(await page.request.get(api)).json(),initial=await config();
 const second=await (await page.request.post('/api/stories',{headers,data:{title:'Checkpoint other story',text:'Other content'}})).json();
 const checkpoint=page.locator('#panel details.settings-checkpoint'),entries=checkpoint.locator('.checkpoint-entry');
 const save=checkpoint.getByRole('button',{name:'✧ Сохранить сейчас',exact:true});
 const open=async()=>{await page.locator('.header-actions [data-panel="settings"]').click();await checkpoint.locator('summary').click()};
 const snapshot=(convert=false)=>page.evaluate(async({story,convert})=>{
  const scope=document.querySelector('meta[name="starlight-draft-scope"]').content,key=scope+':global',legacyKey=scope+':'+story;
  const db=await new Promise((ok,fail)=>{const q=indexedDB.open('starlight-settings-checkpoints',1);q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error)});
  try{return await new Promise((ok,fail)=>{
   const t=db.transaction('checkpoints',convert?'readwrite':'readonly'),store=t.objectStore('checkpoints'),read=store.get(key),old=store.get(legacyKey);
   let result,legacy;read.onsuccess=()=>{
    result=read.result;
    if(convert){
     const value={...result.saved,schema:1,story,local:{preset:null,scenario:'DO NOT MOVE'},memory:{mode:'chronicle'}};
     delete value.format;
     value.browser.values['starlight-story-appearance-v1']='{"old":"snapshot"}';
     legacy={saved:value,previous:value};store.put(legacy,legacyKey);store.delete(key);
    }
   };
   old.onsuccess=()=>{if(!convert)legacy=old.result};
   t.oncomplete=()=>ok({result,legacy});t.onabort=()=>fail(t.error);
  })}finally{db.close()}
 },{story,convert});
 try{
  await open();await save.click();await expect(entries).toHaveCount(1);
  const old=await snapshot(true);
  await page.reload();await page.evaluate(async id=>(await import('/narrative.js')).openStory(id),second.id);
  await page.evaluate(()=>localStorage.setItem('starlight-story-appearance-v1','{"live":"preserve"}'));
  await open();await expect(entries).toHaveCount(2);
  const migrated=(await snapshot()).result;
  expect(migrated.saved.schema).toBe(2);expect(migrated.saved.story).toBeUndefined();expect(migrated.saved.local).toBeUndefined();expect(migrated.saved.browser.values['starlight-story-appearance-v1']).toBeUndefined();
  await save.click();await expect(entries).toHaveCount(3);
  await save.click();await expect(entries).toHaveCount(4);
  const before=(await snapshot()).result;
  expect(before.older[1]).toEqual(migrated.saved);expect(before.previous).toEqual(migrated.previous);
  const scopes=Object.keys(before.saved.format.orders);expect(scopes.length).toBeGreaterThan(0);
  const storyBefore=await (await page.request.get('/api/stories/'+second.id)).json();
  page.once('dialog',d=>d.accept());
  await Promise.all([page.waitForEvent('load'),entries.nth(2).getByRole('button').click()]);
  const restored=await config();
  for(const scope of scopes)expect(restored.states[scope]).toEqual({format:null,reminder:null});
  const after=await snapshot();
  expect(after.result.saved).toEqual(before.saved);expect(after.result.older).toEqual(before.older);
  expect(after.result.previous.format).toEqual(before.saved.format);
  expect(after.legacy).toEqual(old.legacy);
  expect(await page.evaluate(()=>localStorage.getItem('starlight-story-appearance-v1'))).toBe('{"live":"preserve"}');
  expect(await (await page.request.get('/api/stories/'+second.id)).json()).toEqual(storyBefore);
 }finally{
  const cur=await config();if(cur.revision!==initial.revision)expect((await page.request.post(api,{headers,data:{revision:cur.revision,texts:initial.texts,positions:initial.positions,states:initial.states}})).ok()).toBe(true);
 }
});

test('global settings checkpoint can be saved on the home page and restores shared configuration',async({page})=>{
 await page.goto('/');
 expect(await page.evaluate(async()=>(await import('/narrative.js')).currentStory())).toBeNull();
 const headers={Origin:new URL(page.url()).origin,'X-Starlight-Import':'1'},api='/api/spectrum/shared';
 const shared=async()=>(await (await page.request.get(api)).json()).settings;
 const original=await shared();
 const set=async(settings,expected=undefined)=>{const data=expected===undefined?{settings}:{checkpointRestore:true,settings,expected};expect((await page.request.post(api,{headers,data})).ok()).toBe(true)};
 const checkpoint=page.locator('#panel details.settings-checkpoint');
 try{
  await set({...original,context:64000,output:4000});
  const target=await shared();
  await page.locator('.header-actions [data-panel="settings"]').click();await checkpoint.locator('summary').click();
  const save=checkpoint.getByRole('button',{name:'✧ Сохранить сейчас',exact:true});await expect(save).toBeEnabled();await save.click();
  await expect(checkpoint.locator('.checkpoint-entry')).toHaveCount(1);
  await set({...target,context:32000,output:2000});
  page.once('dialog',d=>d.accept());await Promise.all([page.waitForEvent('load'),checkpoint.getByRole('button',{name:'Восстановить',exact:true}).click()]);
  expect(await shared()).toEqual(target);
  expect(await page.evaluate(async()=>(await import('/narrative.js')).currentStory())).toBeNull();
 }finally{await set(original,await shared())}
});

test('Nomina quarantine confirmation adds the two spelling variants to the existing card without API',async({page})=>{
 await page.goto('/');
 const request=async(path,data)=>page.evaluate(async({path,data})=>{
  const r=await fetch('/api/'+path,{headers:{'X-Starlight-Import':'1','Content-Type':'application/json'},...(data?{method:'POST',body:JSON.stringify(data)}:{})});
  if(!r.ok)throw Error(await r.text());return r.json();
 },{path,data});
 let story=await request('stories',{title:'Nomina short spelling',text:'<ru>Мира кивнула.</ru><en><details closed><summary>recap</summary>Mira nodded.</details></en>'});
 const path='stories/'+story.id,action=async action=>story=await request(path,{op:'memory',revision:story.revision,action});
 const read=async()=>(await request(path+'/memory')).memory;
 await action({type:'chronicle-enable',enabled:true});
 await action({type:'nomina-import',text:'Mira Vale — Мира Вейл'});
 await action({type:'evidence-batch',origin:'model',kind:'both',from:1,to:1,items:[{kind:'entity',nomina:true,message:1,en:'Mira',ru:'Мира',quote:'Mira',ruQuote:'Мира',category:'other',scope:'current'}]});
 const before=await read(),c=before.candidates[0];expect(before.candidates).toHaveLength(1);
 await action({type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Nomina: name overlap'}]});
 await page.evaluate(async id=>{await (await import('/narrative.js')).openStory(id)},story.id);
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel=memory]').click();
 await openManualQuarantine(page);
 const card=page.locator('[data-memory-view-key="quarantine"] [data-memory-view-key="record:'+c.id+'"]');
 await card.locator('summary').first().click();
 const calls=[];page.on('request',r=>{if(/^\/api\/(evidence|chronicle)$/.test(new URL(r.url()).pathname)&&r.method()==='POST')calls.push(r.url())});
 page.once('dialog',d=>d.accept());await card.getByRole('button',{name:'Подтвердить',exact:true}).click();
 await expect(card).toHaveCount(0);
 await expect.poll(async()=>(await read()).entities[0].aliasProofs?.map(x=>x.name)).toEqual(['Mira','Мира']);
 const after=await read();expect(after.entities).toHaveLength(1);expect(after.entities[0].id).toBe(before.entities[0].id);expect(after.evidenceQuarantine).toEqual([]);expect(calls).toEqual([]);
});

test('Verdict Repair automatically promotes an audited name on the same short card without a second confirmation',async({page})=>{
 await page.goto('/');
 const request=async(path,data)=>page.evaluate(async({path,data})=>{
  const r=await fetch('/api/'+path,{headers:{'X-Starlight-Import':'1','Content-Type':'application/json'},...(data?{method:'POST',body:JSON.stringify(data)}:{})});
  if(!r.ok)throw Error(await r.text());return r.json();
 },{path,data});
 let story=await request('stories',{title:'Nomina full spelling repair',text:'<ru>Мира кивнула.</ru><en><details closed><summary>recap</summary>Mira nodded.</details></en>'});
 const path='stories/'+story.id,action=async action=>story=await request(path,{op:'memory',revision:story.revision,action});
 const read=async()=>(await request(path+'/memory')).memory;
 await action({type:'chronicle-enable',enabled:true});
 await action({type:'evidence-batch',origin:'model',kind:'both',from:1,to:1,items:[{kind:'entity',nomina:true,message:1,en:'Mira',ru:'Мира',quote:'Mira',ruQuote:'Мира',category:'other',scope:'current'}]});
 let c=(await read()).candidates[0];
 await action({type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Exact names verified.',privacy:'public'}]});
 const id=(await read()).entities[0].id;
 story=await request(path,{op:'append',role:'assistant',revision:story.revision,text:'<ru>Мира Вейл кивнула.</ru><en><details closed><summary>recap</summary>Mira Vale nodded.</details></en>'});
 await action({type:'evidence-batch',origin:'model',kind:'both',from:2,to:2,items:[{kind:'entity',nomina:true,message:2,en:'Mira Vale',ru:'Мира Вейл',quote:'Mira Vale',ruQuote:'Мира Вейл',category:'other',scope:'current'}]});
 c=(await read()).candidates[0];
 // Simulate a legacy stored quarantine produced AFTER the prior public audit.
 await action({type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Nomina: name overlap · Both spellings verified.'}]});
 await page.evaluate(async id=>{await (await import('/narrative.js')).openStory(id)},story.id);
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel=memory]').click();
 const calls=[];page.on('request',r=>{if(/^\/api\/(evidence|chronicle)$/.test(new URL(r.url()).pathname)&&r.method()==='POST')calls.push(r.url())});
 await expect(page.getByRole('button',{name:/Astral Verdict Repair/})).toHaveCount(0);
 await expect.poll(async()=>(await read()).entities.map(e=>[e.id,e.en,e.ru])).toEqual([[id,'Mira Vale','Мира Вейл']]);
 expect((await read()).evidenceQuarantine).toEqual([]);expect(calls).toEqual([]);
});

test('offline reviewed proof file applies on the dashboard without a paid request',async({page})=>{
 const requests=[];page.on('request',r=>{if(r.url().endsWith('/api/evidence/extract'))requests.push(r.url())});
 const {read,candidates,story}=await openQuarantine(page);
 const x=await page.evaluate(async({id,revision})=>(await fetch('/api/stories/'+id+'/history-export?revision='+revision+'&format=json&memory=1',{headers:{'X-Starlight-Import':'1'}})).json(),story);
 const refs=x.rows.map(r=>r._memoryRef),c=candidates.find(c=>c.text==='Found key');
 const pack={schema:'starlight-offline-evidence-review-v1',story:story.id,sourceDigest:createHash('sha256').update(JSON.stringify(refs.map(r=>[r.id,r.hash]))).digest('hex'),items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Offline source review',privacy:'public'}]};
 await expect(page.getByRole('button',{name:'✦ Импорт проверенных решений · без API'})).toBeVisible();
 page.once('dialog',d=>d.accept());
 await page.locator('input[data-offline-review]').setInputFiles({name:'review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});
 await expect.poll(async()=>{const m=await read();return [m.facts.length,m.evidenceQuarantine.length]}).toEqual([1,1]);
 expect(requests).toEqual([]);
});
