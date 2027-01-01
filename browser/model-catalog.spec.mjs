import {test,expect} from '@playwright/test';
import {isolatedTest} from './isolated-server.mjs';
test('sync, search and pinned route persist with chosen model',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Модели'}).click();
 const models=[{id:'same',name:'A model',route:'moonshot',label:'Moonshot',protocol:'openai',base:'https://proxy.example/proxy/moonshot/v1',key:'moonshot/same'},{id:'same',name:'Z model',route:'google-ai',label:'Google AI',protocol:'gemini',base:'https://proxy.example/proxy/google-ai/v1beta',key:'google/same'}];
 await page.route('**/api/models/sync',route=>route.fulfill({json:{models,updatedAt:new Date().toISOString(),errors:[]}}));
 await page.getByLabel('Базовый URL API').fill('https://proxy.example');await page.getByLabel('API ключ').fill('fixture');await page.getByRole('button',{name:'Sync'}).click();
 await expect(page.locator('.model-row')).toHaveCount(2);await page.getByRole('button',{name:'Закрепить Z model · Google AI'}).click();await expect(page.locator('.model-row').first()).toContainText('Z model');
 await page.getByLabel('Поиск моделей').fill('moonshot');await expect(page.locator('.model-row')).toHaveCount(1);await page.getByLabel('Поиск моделей').fill('');
 await page.getByRole('button',{name:'Выбрать Z model · Google AI'}).click();await expect(page.getByLabel('ID модели')).toHaveValue('same');await expect(page.getByRole('button',{name:'Сохранить подключение',exact:true})).toHaveCount(0);
 await expect(page.locator('.connection-save-status')).toContainText('сохранён');const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('starlight-connections-v1')));expect(saved.profiles[0].selection.protocol).toBe('gemini');await expect(page.getByLabel(/Запрашивать logprobs/)).toBeHidden();expect(JSON.stringify(saved)).not.toContain('fixture');
 await expect(page.locator('.model-row').first()).toContainText('Z model');
});

test('connection survives panel reopen, refresh, scope change and route selection',async({page})=>{
 const open=async()=>{await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Модели'}).click()};
 const close=()=>page.getByRole('button',{name:'Закрыть меню',exact:true}).click();
 await page.goto('/');await open();
 const models=[{id:'carbon-test',name:'Carbon Test',route:'google-ai',label:'Google AI',protocol:'openai',base:'https://proxy.example/proxy/google-ai/v1',key:'carbon-route'}];
 await page.route('**/api/models/sync',route=>route.fulfill({json:{models,updatedAt:new Date().toISOString(),errors:[]}}));
 await page.getByLabel('Базовый URL API').fill('https://proxy.example');await page.getByLabel('API ключ').fill('secret-test-only');await page.getByRole('button',{name:'Sync'}).click();
 await page.getByRole('button',{name:'Выбрать Carbon Test · Google AI'}).click();
 await expect(page.locator('.connection-save-status')).toContainText('сохранён');
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('starlight-connections-v1')));expect(saved.selected).toBe(saved.profiles[0].id);expect(saved.profiles[0].selection.key).toBe('carbon-route');expect(JSON.stringify(saved)).not.toContain('secret-test-only');
 await close();await open();
 await expect(page.getByLabel('ID модели')).toHaveValue('carbon-test');await expect(page.locator('.credential-status')).toContainText('Ключ сохранён');await expect(page.getByLabel('API ключ')).toHaveValue('');
 await expect(page.getByLabel('Temperature',{exact:true})).toHaveCount(0);
 const id=saved.profiles[0].id;
 await page.getByLabel('Профиль подключения',{exact:true}).selectOption('');
 await expect.poll(async()=>page.evaluate(()=>JSON.parse(localStorage.getItem('starlight-connections-v1')).selected)).toBeNull();
 await page.getByLabel('Профиль подключения',{exact:true}).selectOption(id);
 await expect.poll(async()=>page.evaluate(()=>JSON.parse(localStorage.getItem('starlight-connections-v1')).selected)).toBe(id);
 await page.reload();await open();await expect(page.getByLabel('ID модели')).toHaveValue('carbon-test');await expect(page.getByLabel('API ключ')).toHaveValue('');
 await expect(page.locator('.model-selection')).toContainText('Carbon Test');await expect(page.locator('.credential-status')).toContainText('Ключ сохранён');
 await expect(page.getByRole('button',{name:'Очистить ключ',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Сохранить и использовать',exact:true})).toHaveCount(0);
 const remove=page.getByRole('button',{name:'Удалить профиль',exact:true});
 page.once('dialog',d=>d.dismiss());await remove.click();await expect(page.locator('.credential-status')).toContainText('Ключ сохранён');await expect(page.getByLabel('ID модели')).toHaveValue('carbon-test');
 page.once('dialog',d=>d.accept());await remove.click();
 await expect(page.getByText(/Профиль удалён\. Ключи в пуле сохранены/)).toBeVisible();
 const final=await page.evaluate(()=>JSON.parse(localStorage.getItem('starlight-connections-v1')));
 expect(final.profiles).toEqual([]);expect(final.selected).toBeNull();
 await expect(remove).toBeHidden();

});


test('Stellar Pulse preserves semantic colors despite silver theme and displays actual HTTP codes',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Модели'}).click();
 const ids=['available','error','unavailable','unknown'],models=ids.map(id=>({id,name:id,route:'',label:'Direct',protocol:'openai',base:'https://pestcore.org/v1',key:id}));
 await page.route('**/api/models/sync',route=>route.fulfill({json:{models,updatedAt:new Date().toISOString(),errors:[]}}));
 await page.route('**/api/models/health',route=>route.fulfill({json:{provider:'pestcore',status:'ok',checked:new Date().toISOString(),rows:[{id:'available',healthy:true,lastStatus:200},{id:'error',healthy:true,lastStatus:503},{id:'unavailable',healthy:false,lastStatus:422}],local:[]}}));
 await page.getByLabel('Базовый URL API').fill('https://pestcore.org/v1');await page.getByLabel('API ключ').fill('fixture');await page.getByRole('button',{name:'Sync'}).click();
 const row=id=>page.locator('.model-row').filter({has:page.getByRole('button',{name:'Выбрать '+id+' · Direct · OpenAI-compatible',exact:true})});
 for(const [id,code,color] of [['available','HTTP 200','rgb(131, 188, 154)'],['error','HTTP 503','rgb(216, 180, 117)'],['unavailable','HTTP 422','rgb(212, 119, 119)'],['unknown','HTTP —','rgb(147, 147, 153)']]){
  await expect(row(id).locator('.model-health-code')).toHaveText(code);
  await expect.poll(()=>row(id).locator('.model-health-dot').evaluate(e=>getComputedStyle(e,'::before').backgroundColor)).toBe(color);
 }
});


test('compact model rows show distinct IDs only and expand health details inline',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Модели'}).click();
 const models=[{id:'neon',name:'neon',route:'',label:'Direct',protocol:'openai',base:'https://pestcore.org/v1',key:'neon'},{id:'carbon',name:'Carbon Display',route:'',label:'Direct',protocol:'openai',base:'https://pestcore.org/v1',key:'carbon'}];
 await page.route('**/api/models/sync',r=>r.fulfill({json:{models,updatedAt:new Date().toISOString(),errors:[]}}));
 await page.route('**/api/models/health',r=>r.fulfill({json:{provider:'pestcore',status:'ok',checked:new Date().toISOString(),rows:[{id:'neon',healthy:true,lastStatus:200}],local:[]}}));
 await page.getByLabel('Базовый URL API').fill('https://pestcore.org/v1');await page.getByLabel('API ключ').fill('fixture');await page.getByRole('button',{name:'Sync'}).click();
 const row=page.locator('.model-row').filter({has:page.getByRole('button',{name:'Выбрать neon · Direct · OpenAI-compatible',exact:true})});
 await expect(row.locator('.model-health-code')).toHaveText('HTTP 200');await expect(row.locator('.model-id')).toHaveCount(0);
 await expect(page.locator('.model-row .model-id')).toHaveText('carbon');
 const dot=row.getByRole('button',{name:'Статус neon'});await dot.click();await expect(row.locator('.model-health-detail')).toContainText('HTTP 200');await expect(dot).toHaveAttribute('aria-expanded','true');await dot.click();await expect(row.locator('.model-health-detail')).toBeHidden();
});

test('Prompt Post-Processing is one global choice across profiles, auxiliary requests, new drafts and reload',async({page})=>{
 const first='10000000-0000-4000-8000-000000000011',second='10000000-0000-4000-8000-000000000012';
 await page.addInitScript(([first,second])=>{if(!localStorage.getItem('starlight-connections-v1'))localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:first,name:'First',model:'fixture-one',endpoint:'https://example.invalid/v1',keyless:true,promptPostProcessing:'merge'},{id:second,name:'Second',model:'fixture-two',endpoint:'https://example.invalid/v1',keyless:true,promptPostProcessing:'none'}],selected:first,stories:{}}))},[first,second]);
 await page.goto('/');await page.locator('.header-actions > [data-panel="providers"]').click();
 const mode=page.getByLabel('Prompt Post-Processing',{exact:true}),pick=page.getByLabel('Профиль подключения',{exact:true});
 await expect(mode).toHaveValue('merge');await mode.selectOption('strict');
 await expect.poll(()=>page.evaluate(()=>localStorage.getItem('starlight-prompt-post-processing-v1'))).toBe('strict');
 await pick.selectOption(second);await expect(page.getByLabel('ID модели')).toHaveValue('fixture-two');await expect(mode).toHaveValue('strict');
 const actual=await page.evaluate(async first=>{const c=await import('/connections.js');return [c.selectedConnection().promptPostProcessing,c.auxiliaryConnection(first).promptPostProcessing,c.chronicleConnection('@current').promptPostProcessing]},first);expect(actual).toEqual(['strict','strict','strict']);
 await pick.selectOption('__new__');await expect(mode).toHaveValue('strict');await mode.selectOption('semi'); // even an incomplete profile does not make the global save depend on its key
 await pick.selectOption(first);await expect(mode).toHaveValue('semi');await page.reload();await page.locator('.header-actions > [data-panel="providers"]').click();await expect(mode).toHaveValue('semi');
});

isolatedTest('Generation options persist in the built-in preset rather than connection profiles',async({page})=>{
 await page.goto('/');const open=async()=>{await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="prompt"]').click()};
 await open();const choose=page.getByLabel('Пресет',{exact:true});await expect(choose).toBeEnabled();
 // Seed both scopes; switching must not edit the inert, previous editor.
 const settings=page.locator('.preset-generation-settings'),temp=settings.getByLabel('Temperature',{exact:true}),top=settings.getByLabel('Top P',{exact:true});
 await temp.fill('0');await expect.poll(async()=>(await (await page.request.get('/api/spectrum/shared')).json()).settings?.generationOptions?.temperature).toBe(0);
 await page.getByLabel('Импорт пресета SillyTavern').setInputFiles({name:'Prior.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({prompts:[{identifier:'main',name:'Previous',role:'system',content:'Previous'}],extensions:{starlight_generation_options:{temperature:0}}}))});
 await expect(page.locator('.spectrum-view .library-status')).toContainText('Пресет импортирован');const prior=await choose.inputValue();expect(prior).not.toBe('');
 await page.route('**/api/spectrum/shared',async route=>{if(route.request().method()==='POST'&&route.request().postDataJSON().selectPreset===null)await new Promise(resolve=>setTimeout(resolve,300));await route.continue()});
 await choose.selectOption('');await expect(choose).toBeEnabled();await expect(page.locator('.spectrum-editor')).not.toHaveAttribute('aria-busy','true');await expect(page.getByLabel('Название пресета')).toHaveCount(0);
 await temp.fill('0.85');await top.fill('0.95');await settings.locator('details > summary').click();await settings.getByLabel(/Запрашивать logprobs/).check();
 const read=()=>page.evaluate(async()=>{const r=await fetch('/api/spectrum/shared');return (await r.json()).settings?.generationOptions});
 await expect.poll(async()=>{const v=await read();return [v?.temperature,v?.top_p,v?.requestTokenProbabilities]}).toEqual([.85,.95,true]);
 const savedPrior=await (await page.request.get('/api/spectrum/'+prior)).json();expect(savedPrior.preset.extensions.starlight_generation_options.temperature).toBe(0);
 await temp.fill('0');await expect.poll(async()=>(await read())?.temperature).toBe(0);await page.locator('#panel-close').click();await page.reload();await open();
 await expect(temp).toHaveValue('0');await expect(top).toHaveValue('0.95');await settings.locator('details > summary').click();await expect(settings.getByLabel(/Запрашивать logprobs/)).toBeChecked();
});

test('editing connection URL preserves saved API key, including a port change and confirmed new host',async({page})=>{
 await page.goto('/');await page.locator('.header-actions > [data-panel="providers"]').click();
 await page.route('**/api/models/health',r=>r.fulfill({json:{status:'unsupported',rows:[],local:[]}}));
 const address=page.getByLabel('Базовый URL API'),model=page.getByLabel('ID модели'),secret=page.getByLabel('API ключ',{exact:true});
 await page.getByLabel('Название подключения').fill('Retained key fixture');await address.fill('https://proxy.example/v1');await secret.fill('synthetic-edit-fixture');await model.fill('fixture-model');await model.blur();
 await expect(page.locator('.connection-save-status')).toContainText('сохранён');await expect(secret).toHaveValue('');await expect(page.locator('.credential-status')).toContainText('Ключ сохранён');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('starlight-connections-v1')).profiles[0]);const id=(await read()).id;
 // Change only the path, then the port. Neither should require entering the key.
 for(const value of ['https://proxy.example/v2','https://proxy.example:8443/v3']){await address.fill(value);await address.blur();await expect.poll(async()=>(await read()).endpoint).toBe(value);await expect(page.locator('.credential-status')).toContainText('Ключ сохранён');await expect(secret).toHaveValue('')}
 // A different host is not authorized until the user finishes editing and confirms.
 const next='https://other.invalid/v1';await address.fill(next);await expect(page.locator('.credential-status')).toContainText('Прежний ключ сохранён');expect((await read()).endpoint).toBe('https://proxy.example:8443/v3');
 page.once('dialog',d=>d.dismiss());await address.blur();await expect(page.locator('.connection-save-status')).toContainText('Прежний ключ сохранён');expect((await read()).endpoint).toBe('https://proxy.example:8443/v3');await page.getByRole('button',{name:'Оставить прежний ключ'}).click();await expect.poll(async()=>(await read()).endpoint).toBe(next);await expect(page.locator('.credential-status')).toContainText('Ключ сохранён');await expect(secret).toHaveValue('');expect((await read()).id).toBe(id);expect(JSON.stringify(await read())).not.toContain('synthetic-edit-fixture');
 const saved=await page.evaluate(async({id,endpoint})=>{const r=await fetch('/api/credentials',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({op:'status',id,endpoint})});return r.json()},{id,endpoint:next});expect(saved.saved).toBe(true);
 await page.reload();await page.locator('.header-actions > [data-panel="providers"]').click();await expect(address).toHaveValue(next);await expect(page.locator('.credential-status')).toContainText('Ключ сохранён');await expect(secret).toHaveValue('');
});

test('selecting an edited connection activates it and deleting it resets to manual mode',async({page})=>{
 const first='10000000-0000-4000-8000-000000000001',second='10000000-0000-4000-8000-000000000002';
 await page.addInitScript(([first,second])=>localStorage.setItem('starlight-connections-v1',JSON.stringify({
  profiles:[first,second].map((id,i)=>({id,name:'Model '+i,model:'model-'+i,endpoint:'https://example.test',keyless:true})),selected:first,stories:{}
 })),[first,second]);
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel=providers]').click();
 const active=page.getByLabel('Профиль подключения',{exact:true});
 await page.getByLabel('Профиль подключения',{exact:true}).selectOption(second);
 await expect(page.getByLabel('ID модели')).toHaveValue('model-1');await expect(active).toHaveValue(second);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('starlight-connections-v1')).selected)).toBe(second);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Удалить профиль',exact:true}).click();
 await expect(active).toHaveValue('');await expect(active.locator('option[value="'+second+'"]')).toHaveCount(0);
});
