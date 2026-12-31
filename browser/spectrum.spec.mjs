import {closePanels,openLegacyArchive} from './fixtures.mjs';
import {isolatedTest} from './isolated-server.mjs';
import {test,expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
isolatedTest('import preset, save story settings and preview actual payload',async({page})=>{
 await page.goto('/');await openLegacyArchive(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Spectrum '+randomUUID());await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();await expect(page.locator('.message .body')).toHaveText('Opening');
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click();
 for(const label of ['Включить Author’s Note']){
  const toggle=page.getByRole('checkbox',{name:label,exact:true});
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveCSS('background-size','29px 17px');
  await expect(toggle).toHaveCSS('height','28px');
  await expect(toggle).toHaveCSS('background-image',/data:image\/svg\+xml/);
  const initial=await toggle.isChecked(),before=await toggle.evaluate(e=>getComputedStyle(e).backgroundImage);
  await toggle.setChecked(!initial);
  expect(await toggle.evaluate(e=>getComputedStyle(e).backgroundImage)).not.toBe(before);
  await toggle.setChecked(initial);
 }
 for(const label of ['Summary · память истории','Включить Prompt Regex','Сжимать старые ответы до рекапа','Глубина сохранения полного ответа'])await expect(page.getByLabel(label,{exact:true})).toHaveCount(0);
 const preset={prompts:[{identifier:'main',name:'Main',role:'system',content:'Hello {{user}}',enabled:true},{identifier:'chatHistory',name:'History',role:'system',marker:true,enabled:true}],prompt_order:[{character_id:100001,order:[{identifier:'main',enabled:true},{identifier:'chatHistory',enabled:true}]}]};
 await page.getByLabel('Импорт пресета SillyTavern').setInputFiles({name:'Spectrum-'+randomUUID()+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(preset))});
 await expect(page.locator('.spectrum-block')).toHaveCount(5);await expect(page.locator('.prompt-row input[type=checkbox]').first()).toHaveCSS('background-size','29px 17px');await page.getByLabel('Контекст',{exact:true}).fill('48000');await expect(page.getByRole('button',{name:'Сохранить для всех RP-историй'})).toHaveCount(0);await expect.poll(async()=>(await (await page.request.get('/api/spectrum/shared')).json()).settings?.context).toBe(48000);
 const common=await (await page.request.get('/api/spectrum/shared')).json();expect(common.settings.context).toBe(48000);expect(common.settings.preset).toBe(await page.getByLabel('Пресет',{exact:true}).inputValue());
 await page.getByLabel('Контекст',{exact:true}).fill('52000');await expect(page.getByLabel('Сценарий этой истории',{exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'Сохранить настройки истории'})).toHaveCount(0);await expect.poll(async()=>(await (await page.request.get('/api/spectrum/shared')).json()).settings?.context).toBe(52000);await expect(page.locator('.spectrum-view .library-status')).toContainText('✧ Сохранено');await page.getByLabel('Контекст',{exact:true}).fill('48000');
 await page.locator('.spectrum-inspector > summary').click();await page.getByRole('button',{name:'Собрать запрос'}).click();await expect(page.locator('.spectrum-result')).toContainText('Снимок собран');
 const native=page.locator('.native-injections');
 const rows=native.locator(':scope > details > summary');
 const sources=async()=> (await rows.allTextContents()).map(text=>text.split(' · ')[0]);
 // Fresh RP stories now have Chronicle enabled. Keep verifying the exact
 // built-in utility blocks, and check its actual memory instructions separately.
 const utilities=['utility:story-format','utility:final-output-reminder'];
 await native.locator(':scope > summary').click();
 const active=await sources();
 expect(active.filter(source=>source.startsWith('utility:'))).toEqual(utilities);
 expect(active.filter(source=>source.startsWith('memory:')).sort()).toEqual([
  'memory:divergence-instruction','memory:echoes-instruction','memory:layer-identity-instruction',
  'memory:narrative-instruction','memory:nomina-instruction','memory:profile-instruction',
  'memory:psyche-instruction','memory:recap-instruction','memory:world-pulse'
 ]);
 await expect(native.locator(':scope > summary')).toHaveText('Native Injections · '+active.length);
 await expect(native).toContainText('Локальный снимок до преобразования ролей');await expect(native).toContainText('Observatory');await page.locator('.spectrum-result summary').filter({hasText:'JSON запроса'}).click();await expect(page.locator('.spectrum-result textarea')).toHaveValue(/Hello You/);await expect(page.locator('.spectrum-result textarea')).toHaveValue(/Opening/);
 // Explicitly turn memory off for this chat and recompile. No memory
 // annotations may remain, but the standard story-format contract stays.
 await closePanels(page);await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="memory"]').click();
 const enabled=page.getByRole('checkbox',{name:'Память включена',exact:true});await expect(enabled).toBeChecked();
 await enabled.uncheck();await expect(page.getByText('Вся память отключена · 0 токенов памяти в новых запросах.',{exact:true})).toBeVisible();
 await closePanels(page);await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click();
 const inspector=page.locator('.spectrum-inspector');if(!await inspector.evaluate(e=>e.open))await inspector.locator(':scope > summary').click();
 await page.getByRole('button',{name:'Собрать запрос'}).click();await expect(page.locator('.spectrum-result')).toContainText('Снимок собран');
 await expect(native.locator(':scope > summary')).toHaveText('Native Injections · 2');
 await native.locator(':scope > summary').click();
 await expect(rows).toHaveText([/^utility:story-format · system/,/^utility:final-output-reminder · system/]);
 expect(await sources()).toEqual(utilities);
});

test('prompt rows reorder using pointer drag and keyboard, then persist',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click();
 const preset={prompts:['Alpha','Beta','Gamma'].map(name=>({identifier:name,name,role:'system',content:name,enabled:true})),prompt_order:[{character_id:100001,order:['Alpha','Beta','Gamma'].map(identifier=>({identifier,enabled:true}))}]};
 await page.getByLabel('Импорт пресета SillyTavern').setInputFiles({name:'Drag-'+randomUUID()+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(preset))});
 const list=page.locator('.spectrum-block:not(.prompt-builtin)');await expect(list).toHaveCount(3);
 const from=page.getByRole('button',{name:'Переместить Alpha',exact:true}),to=page.locator('[data-prompt-id="Gamma"] .prompt-row');
 await from.scrollIntoViewIfNeeded();const a=await from.boundingBox(),b=await to.boundingBox();
 await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height-3,{steps:10});await page.mouse.up();
 await expect.poll(()=>list.evaluateAll(nodes=>nodes.map(n=>n.dataset.promptId))).toEqual(['Beta','Gamma','Alpha']);
 await page.getByRole('button',{name:'Переместить Alpha',exact:true}).press('ArrowUp');await expect.poll(()=>list.evaluateAll(nodes=>nodes.map(n=>n.dataset.promptId))).toEqual(['Beta','Alpha','Gamma']);
 await expect(page.getByRole('button',{name:'Сохранить пресет',exact:true})).toHaveCount(0);await expect(page.locator('.spectrum-view .library-status')).toContainText('✧ Сохранено');await expect.poll(()=>list.evaluateAll(nodes=>nodes.map(n=>n.dataset.promptId))).toEqual(['Beta','Alpha','Gamma']);
});

isolatedTest('preset keeps imported regex metadata without duplicate editor or tester',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click();
 const choose=page.getByLabel('Пресет',{exact:true}),file=page.getByLabel('Импорт пресета SillyTavern'),status=page.locator('.spectrum-view .library-status');
 await expect(choose).toBeEnabled();
 // A previously selected preset must not be mistaken for an import in flight.
 await file.setInputFiles({name:'Previous.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({prompts:[{identifier:'main',name:'Previous',role:'system',content:'Previous',enabled:true}]}))});
 await expect(status).toContainText('Пресет импортирован');const previous=await choose.inputValue();expect(previous).not.toBe('');
 await page.route('**/api/spectrum',async route=>{if(route.request().method()==='POST')await new Promise(resolve=>setTimeout(resolve,300));await route.continue()});
 const rule={id:'fixture-script',scriptName:'Fixture Regex',findRegex:'/moon/g',replaceString:'star',placement:[2],promptOnly:true,markdownOnly:false,disabled:false,trimStrings:[],futureField:{preserve:true}};
 await file.setInputFiles({name:'Regex-'+randomUUID()+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({prompts:[{identifier:'main',name:'Main',role:'system',content:'Main',enabled:true}],extensions:{regex_scripts:[rule]}}))});
 await expect(choose).not.toHaveValue(previous);await expect(choose).toBeEnabled();await expect(status).toContainText('Пресет импортирован');
 await expect(page.getByRole('button',{name:'Test preset chain'})).toHaveCount(0);
 await expect(page.locator('.spectrum-editor .regex-list')).toHaveCount(0);
 const id=await page.getByLabel('Пресет',{exact:true}).inputValue();const v=await (await page.request.get('/api/spectrum/'+id)).json();expect(v.preset.extensions.regex_scripts[0]).toEqual(rule);

});


 test('imported display HTML renders isolated cards, styles and SVG without active content',async({page})=>{
 const rule={id:'rich',scriptName:'Rich card',findRegex:'/guardfixture/g',replaceString:'<style>.fixture-card{color:rgb(12, 34, 56)}body{color:red}</style><details class="fixture-card"><summary>Card</summary><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/></svg><div onclick="window.fixtureExecuted=1" style="background-image:url(https://example.invalid/a)">Inside</div><script>window.fixtureExecuted=1</script><img src="https://example.invalid/b"></details>',placement:[2],markdownOnly:true,promptOnly:false,disabled:false};
 await page.route('**/api/regex/global',route=>route.fulfill({json:{revision:0,enabled:true,rules:[rule]}}));
 await page.goto('/');await page.locator('#file').setInputFiles({name:'rich.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes:'guardfixture'})+'\n')});
 const card=page.locator('.message .imported-markup .fixture-card');await expect(card).toBeVisible();await expect(card).toHaveCSS('color','rgb(12, 34, 56)');await card.locator('summary').click();await expect(card.locator('circle')).toHaveCount(1);await expect(card.locator('div')).toHaveText('Inside');await expect(card.locator('div')).not.toHaveAttribute('onclick',/./);await expect(card.locator('div')).toHaveCSS('background-image','none');await expect(card.locator('script,img')).toHaveCount(0);expect(await page.evaluate(()=>window.fixtureExecuted)).toBeUndefined();await expect(page.locator('.regex-compat-notice')).toBeHidden();
 await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('raw');await expect(page.locator('.message .body')).toHaveText('guardfixture');
 });

test('utility prompts are editable and persisted as preset extension',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click();
 const preset={prompts:[{identifier:'main',name:'Main',role:'system',content:'Main',enabled:true}],extensions:{unrelated:'preserve'}};
 await page.getByLabel('Импорт пресета SillyTavern').setInputFiles({name:'Utility-'+randomUUID()+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(preset))});
 await expect(page.locator('.spectrum-view .library-status')).toContainText('Пресет импортирован');
 await page.locator('.utility-prompts summary').click();await expect(page.getByLabel('Opening Swipe',{exact:true})).toHaveValue(/alternative opening scene/);
 await page.getByLabel('Opening Swipe',{exact:true}).fill('Custom opening swipe');
 await expect(page.getByRole('button',{name:'Сохранить пресет',exact:true})).toHaveCount(0);
 await expect(page.locator('.spectrum-view .library-status')).toContainText('✧ Сохранено');
 await expect(page.getByLabel('Opening Swipe',{exact:true})).toHaveValue('Custom opening swipe');
 const id=await page.getByLabel('Пресет',{exact:true}).inputValue();const v=await (await page.request.get('/api/spectrum/'+id)).json();expect(v.preset.extensions.starlight_utility_prompts.openingSwipe).toBe('Custom opening swipe');expect(v.preset.extensions.unrelated).toBe('preserve');
});

test('Regex Studio opens all saved scopes, native implementation and individual export',async({page})=>{await page.goto('/');const id='a'.repeat(32),rule={id:'one',scriptName:'Active preset fixture',findRegex:'/moon/g',replaceString:'star',placement:[2],promptOnly:true};await page.route('**/api/spectrum/shared',r=>r.fulfill({json:{settings:{preset:id}}}));await page.route('**/api/spectrum',r=>r.fulfill({json:{items:[{id,name:'Active fixture'}]}}));await page.route('**/api/spectrum/'+id,r=>r.fulfill({json:{id,name:'Active fixture',revision:0,preset:{prompts:[],extensions:{regex_scripts:[]},regex_scripts:[rule]}}}));await page.route('**/api/regex/global',r=>r.fulfill({json:{revision:0,enabled:true,rules:[{...rule,id:'global',scriptName:'Global fixture'}]}}));await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="regex"]').click();const studio=page.locator('.regex-studio');await expect(studio).toContainText('Активный RP-пресет · Active fixture');await expect(studio.locator('.regex-list > summary')).toHaveText([/Native Scripts/,/Глобальные скрипты · 1 скриптов/,/Скрипты пресета · Active fixture · 1 скриптов/]);await expect(studio.getByRole('button',{name:'Открыть: Active preset fixture'})).toBeVisible();await expect(studio.getByRole('button',{name:'Открыть: Global fixture'})).toBeVisible();await studio.getByRole('button',{name:'Открыть: Active preset fixture'}).click();await expect(studio.getByLabel('Найти по Regex',{exact:true})).toHaveValue('/moon/g');const native=studio.locator('[data-native-rule="header"]');await native.getByRole('button',{name:'Открыть: Scene Header'}).click();await expect(native.getByLabel('Пример текста')).toHaveValue(/mobile_header/);await native.locator('.native-regex-source summary').click();await expect(native.locator('.native-regex-source')).toContainText('function splitMessage');const downloading=page.waitForEvent('download');await native.getByRole('button',{name:'Экспортировать: Scene Header'}).click();expect((await downloading).suggestedFilename()).toBe('native-header.json')});

test('prompt list shows honest character size and retains scroll/focus on expansion',async({page})=>{
 await page.setViewportSize({width:360,height:720});await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click();
 const prompts=Array.from({length:32},(_,i)=>({identifier:'p'+i,name:'Module '+i,role:'system',content:'Привет',enabled:true}));
 await page.getByLabel('Импорт пресета SillyTavern').setInputFiles({name:'Polish-'+randomUUID()+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({prompts}))});
 const list=page.locator('.spectrum-editor .spectrum-blocks'),row=list.locator('[data-prompt-id="p18"]'),title=row.locator('.prompt-row-title');await expect(row.locator('.prompt-amount')).toHaveText(/^≈?\s*\d+\s*t$/);
 await title.scrollIntoViewIfNeeded();const before=await list.evaluate(e=>e.scrollTop);expect(before).toBeGreaterThan(0);await title.click();await expect(title).toHaveAttribute('aria-expanded','true');await expect(title).toBeFocused();
 await expect(row.getByLabel('Текст модуля')).toBeInViewport();
 const search=page.getByLabel('Поиск модулей',{exact:true});
 const text='Привет мир'+'\nДлинный текст'.repeat(30)+' {{persona}}';
 await row.getByLabel('Текст модуля').fill(text);
 await search.fill('persona}}');await expect(row).toBeVisible();
 await search.clear();await expect(list.locator('.spectrum-block')).toHaveCount(35);
 await expect(row.getByLabel('Текст модуля')).toHaveValue(text);
 await expect(title).toHaveAttribute('aria-expanded','true');
 expect(await list.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
 await row.getByLabel('Текст модуля').fill('Привет мир');await expect(row.locator('.prompt-amount')).toHaveText(/^≈?\s*\d+\s*t$/);
});

test('Velvet keeps the old preset visible but inert during a delayed switch',async({page})=>{
 await page.goto('/');const headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const make=async(name)=>{const r=await page.request.post('/api/spectrum',{headers,data:{name,preset:{prompts:[{identifier:'main',name,role:'system',content:name,enabled:true}]}}});expect(r.ok()).toBeTruthy();return r.json()};
 const a=await make('Velvet A '+randomUUID()),b=await make('Velvet B '+randomUUID());
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click();const pick=page.getByLabel('Пресет',{exact:true});await pick.selectOption(a.id);await expect(page.getByLabel('Название пресета',{exact:true})).toHaveValue(a.name);
 let release,requested=false;const gate=new Promise(r=>release=r);await page.route('**/api/spectrum/'+b.id,async route=>{requested=true;await gate;await route.continue()});
 await pick.selectOption(b.id);try{await expect.poll(()=>requested).toBe(true);await expect(page.locator('.spectrum-editor')).toHaveAttribute('aria-busy','true');await expect(page.locator('.spectrum-editor input[aria-label="Название пресета"]')).toHaveValue(a.name);expect(await page.locator('.spectrum-editor').evaluate(e=>e.inert)).toBe(true)}finally{release()}
 await expect(page.getByLabel('Название пресета',{exact:true})).toHaveValue(b.name);await expect(page.locator('.spectrum-editor')).not.toHaveAttribute('aria-busy','true');expect(await page.locator('.spectrum-editor').evaluate(e=>e.inert)).toBe(false);
});

 test('preset selection and unsaved module change survive immediate close',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click();
 const preset={prompts:[{identifier:'main',name:'Main',role:'system',content:'before',enabled:true}]};
 await page.getByLabel('Импорт пресета SillyTavern').setInputFiles({name:'Auto-'+randomUUID()+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(preset))});
 await expect(page.locator('.spectrum-view .library-status')).toContainText('активен');
 const id=await page.getByLabel('Пресет',{exact:true}).inputValue();
 await page.locator('.prompt-row-title').first().click();await page.getByLabel('Текст модуля').fill('after');
 await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();
 await expect.poll(async()=> (await (await page.request.get('/api/spectrum/'+id)).json()).preset.prompts[0].content).toBe('after');
 await expect.poll(async()=> (await (await page.request.get('/api/spectrum/shared')).json()).settings.preset).toBe(id);
});

 test('preset manager selects matching old presets and restores them without changing active choice',async({page})=>{
 await page.goto('/');const suffix=randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const make=async name=>(await (await page.request.post('/api/spectrum',{headers,data:{name,preset:{prompts:[{identifier:'main',name:'Main',role:'system',content:'Test'}]}}})).json());
 const a=await make('Active '+suffix),b=await make('Old B '+suffix),c=await make('Old C '+suffix);
 await page.request.post('/api/spectrum/shared',{headers,data:{settings:{preset:a.id}}});
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click();await page.locator('.preset-manager summary').click();await page.getByLabel('Поиск пресетов',{exact:true}).fill(suffix);
 await expect(page.getByLabel('Выбрать '+a.name,{exact:true})).toBeDisabled();await page.getByRole('button',{name:'Выбрать все найденные'}).click();
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'В корзину (2)',exact:true}).click();await expect(page.getByLabel('Пресет',{exact:true})).toHaveValue(a.id);await expect(page.getByLabel('Пресет',{exact:true}).locator('option[value="'+b.id+'"]')).toHaveCount(0);
 await page.getByRole('button',{name:'Корзина',exact:true}).click();await page.getByLabel('Поиск пресетов',{exact:true}).fill(suffix);await page.getByRole('button',{name:'Выбрать все найденные'}).click();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Восстановить (2)',exact:true}).click();await expect(page.getByLabel('Пресет',{exact:true}).locator('option[value="'+c.id+'"]')).toHaveCount(1);await expect(page.getByLabel('Пресет',{exact:true})).toHaveValue(a.id);
 });

 test('preset transfer icons export the latest saved revision without visible labels',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click();
 const name='Transfer-'+randomUUID(),preset={prompts:[{identifier:'main',name:'Main',role:'system',content:'Original',enabled:true}]};
 const upload=page.getByRole('button',{name:'Импорт пресета',exact:true}),download=page.getByRole('button',{name:'Экспорт пресета',exact:true});
 await expect(upload).toBeVisible();await expect(upload).toHaveText('');await expect(download).toHaveText('');
 const chooser=page.waitForEvent('filechooser');await upload.click();await (await chooser).setFiles({name:name+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(preset))});
 await expect(page.getByLabel('Название пресета',{exact:true})).toHaveValue(name);
 await expect(download).toBeEnabled();await page.getByLabel('Название пресета',{exact:true}).fill(name+'-edited');
 const event=page.waitForEvent('download');await download.click();const saved=await event;expect(saved.suggestedFilename()).toBe(name+'-edited.json');
 const chunks=[];for await(const chunk of await saved.createReadStream())chunks.push(chunk);expect(JSON.parse(Buffer.concat(chunks).toString()).prompts[0].content).toBe('Original');
 });


test('Regex Studio saves native, global and preset toggles automatically before closing',async({page})=>{
 await page.goto('/');
 const id='b'.repeat(32),rule={id:'fixture',scriptName:'Toggle fixture',findRegex:'/moon/g',replaceString:'star',placement:[2],promptOnly:true,disabled:false};
 let g={revision:0,enabled:true,rules:[{...rule,scriptName:'Global toggle'}],native:{header:true}},p={id,name:'Toggle preset',revision:0,preset:{prompts:[],extensions:{regex_scripts:[{...rule,scriptName:'Preset toggle'}]}}};
 await page.route('**/api/spectrum/shared',r=>r.fulfill({json:{settings:{preset:id}}}));
 await page.route('**/api/spectrum',r=>r.fulfill({json:{items:[{id,name:p.name}]}}));
 await page.route('**/api/regex/global',async r=>{if(r.request().method()==='POST'){const body=r.request().postDataJSON();expect(body.revision).toBe(g.revision);g={...body,revision:g.revision+1}}await r.fulfill({json:g})});
 await page.route('**/api/spectrum/'+id,async r=>{if(r.request().method()==='POST'){const body=r.request().postDataJSON();expect(body.revision).toBe(p.revision);p={...body,id,revision:p.revision+1}}await r.fulfill({json:p})});
 await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="regex"]').click();
 const studio=page.locator('.regex-studio');
 await expect(studio.getByRole('button',{name:/^Save (native|global|preset) scripts$/})).toHaveCount(0);
 await studio.getByLabel('Scene Header',{exact:true}).uncheck();await studio.getByLabel('Включить: Global toggle',{exact:true}).uncheck();await studio.getByLabel('Включить: Preset toggle',{exact:true}).uncheck();
 await page.locator('#panel-close').click();await expect(page.locator('#panel-title')).toHaveText('Silver Control Atlas');
 expect(g.native.header).toBe(false);expect(g.rules[0].disabled).toBe(true);expect(p.preset.extensions.regex_scripts[0].disabled).toBe(true);
 await page.locator('[data-section-key="regex"]').click();await expect(studio.getByLabel('Scene Header',{exact:true})).not.toBeChecked();await expect(studio.getByLabel('Включить: Global toggle',{exact:true})).not.toBeChecked();await expect(studio.getByLabel('Включить: Preset toggle',{exact:true})).not.toBeChecked();
});


test('native dialogue before and after a display-regex letter retains its styling',async({page})=>{
 const rule={id:'mixed-letter',scriptName:'Letter card',findRegex:'/\\[LETTER\\]\\s*\\{letter\\|[^}]+\\}/g',replaceString:'<style>.letter-card{color:rgb(12, 34, 56)}</style><details class="letter-card"><summary>2 сентября 1890</summary><div>Письмо из дома.</div></details>',placement:[2],markdownOnly:true,promptOnly:false,disabled:false};
 await page.route('**/api/regex/global',route=>route.fulfill({json:{revision:0,enabled:true,rules:[rule]}}));
 await page.goto('/');
 const mes='<ru>"До письма," — сказала Энн.\n\n[TIMESKIP - ВЕЧЕР]\n\n[LETTER]\n{letter|2 сентября 1890|Письмо из дома.|Ферма|Семья}\n\nЭнн⠀прижала⠀лист.⠀"Письмо⠀из⠀дома?"⠀—⠀спросила⠀Саманта. Никакая «Теория притяжения» на столе не лежала.\n\n"От⠀дедушки⠀и⠀мамы,"⠀—⠀ответила⠀Энн.</ru>';
 await page.locator('#file').setInputFiles({name:'mixed-letter.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:false}))});
 const row=page.locator('.message[data-id="0"]'),card=row.locator('.letter-card'),speech=row.locator('.celestial-whisper');
 await expect(card).toBeVisible();await expect(card).toHaveCSS('color','rgb(12, 34, 56)');
 await expect(speech).toHaveCount(3);
 await expect(speech.nth(1)).toHaveText('"Письмо из дома?"');
 await expect(speech.nth(2)).toHaveText('"От дедушки и мамы,"');
 expect(await speech.evaluateAll(nodes=>nodes.every(n=>n.getRootNode()===document))).toBe(true);
 const style=await speech.evaluateAll(nodes=>nodes.map(n=>({background:getComputedStyle(n).backgroundImage,border:getComputedStyle(n).borderLeftStyle,padding:getComputedStyle(n).paddingLeft})));
 expect(style[1]).toEqual(style[0]);expect(style[2]).toEqual(style[0]);
 await expect(row.locator('.body')).toContainText('Никакая «Теория притяжения» на столе не лежала.');
 await card.locator('summary').click();await expect(card.locator('div')).toBeVisible();
 await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('raw');await expect(row.locator('.body')).toHaveText(mes);
});

test('legacy letter marker plus regex HTML never disables Celestial Whisper after the card',async({page})=>{
 const rule={id:'legacy-letter-boundary',scriptName:'Letter card',findRegex:'/\\{letter\\|[^}]+\\}/g',replaceString:'<div class="sola-doc-card" data-sola-document="letter"><style>.sola-doc-card{color:rgb(12,34,56)}</style><div>Письмо.</div><div><div>Подпись.</div></div></div>',placement:[2],markdownOnly:true,promptOnly:false,disabled:false};
 await page.route('**/api/regex/global',route=>route.fulfill({json:{revision:0,enabled:true,rules:[rule]}}));
 await page.goto('/');
 const mes='<ru>"До письма."\n\n[LETTER]\n{letter|Дата|Текст|Место|Подпись}\n\nОн⠀улыбнулся.\n\n"Точнее⠀некуда,"⠀—⠀отозвался⠀он.⠀"Спасибо⠀тебе."\n\n[LOCATION CHANGE - Коридор]\n"Идём."</ru>';
 await page.locator('#file').setInputFiles({name:'legacy-letter-boundary.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:false}))});
 const row=page.locator('.message[data-id="0"]'),speech=row.locator('.celestial-whisper');
 await expect(row.locator('.sola-doc-card')).toBeVisible();
 await expect(speech).toHaveCount(4);
 await expect(speech.nth(1)).toHaveText('"Точнее некуда,"');
 await expect(speech.nth(2)).toHaveText('"Спасибо тебе."');
 await expect(speech.nth(3)).toHaveText('"Идём."');
 expect(await speech.evaluateAll(nodes=>nodes.every(n=>n.getRootNode()===document&&!n.closest('.imported-markup,.manuscript-paper')))).toBe(true);
});


test('prompt library supports reversible removal, restore, rename and confirmed empty-block cleanup',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click();
 await page.getByLabel('Импорт пресета SillyTavern').setInputFiles({name:'Library-'+randomUUID()+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({prompts:[{identifier:'main',name:'Main',role:'system',content:'Main'},{identifier:'extra',name:'Extra',role:'system',content:'Extra'}]}))});
 await expect(page.locator('.spectrum-block')).toHaveCount(5);await expect(page.locator('.grimoire-title')).toHaveText('✧ SILVER GRIMOIRE ✧');expect(await page.locator('.grimoire-toolbar').evaluate(n=>!!(n.compareDocumentPosition(document.querySelector('.silver-grimoire'))&Node.DOCUMENT_POSITION_FOLLOWING))).toBeTruthy();
 const library=page.getByLabel('Библиотека модулей',{exact:true});await expect(library.locator('option')).toHaveCount(3);await expect(library.locator('option[value="main"]')).toHaveText('Main');await expect(library.locator('optgroup[label="В списке"] option')).toHaveCount(2);await library.selectOption('main');await expect(page.getByRole('button',{name:'Добавить выбранный модуль'})).toBeDisabled();await expect(page.getByRole('button',{name:'Удалить выбранный модуль из библиотеки'})).toBeDisabled();
 await page.getByRole('button',{name:'Переименовать пресет'}).click();await expect(page.getByLabel('Название пресета')).toBeFocused();await page.getByLabel('Название пресета').fill('Restorable-'+randomUUID());
 await page.getByRole('button',{name:'Редактировать: Extra'}).click();await page.getByRole('button',{name:'Убрать из списка: Extra'}).click();await expect(page.locator('[data-prompt-id="extra"]')).toHaveCount(0);
 await expect(library.locator('optgroup[label="Вне списка"] option[value="extra"]')).toHaveCount(1);await expect(library.locator('option')).toHaveCount(3);await library.selectOption('extra');await page.getByRole('button',{name:'Добавить выбранный модуль'}).click();await expect(page.locator('[data-prompt-id="extra"]')).toHaveCount(1);await expect(library.locator('optgroup[label="В списке"] option[value="extra"]')).toHaveCount(1);await expect(page.getByRole('button',{name:'Добавить выбранный модуль'})).toBeDisabled();
 await page.getByRole('button',{name:'Добавить модуль',exact:true}).click();await page.getByRole('button',{name:'Добавить модуль',exact:true}).click();
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Удалить пустые новые модули (2)',exact:true}).click();
 await expect(page.locator('.spectrum-block')).toHaveCount(5);await expect(page.locator('.spectrum-view .library-status')).toContainText('✧ Сохранено');
 const id=await page.getByLabel('Пресет',{exact:true}).inputValue(),v=await (await page.request.get('/api/spectrum/'+id)).json();expect(v.preset.prompts.map(p=>p.identifier)).toEqual(['main','extra']);expect(v.name).toMatch(/^Restorable-/);
});


test('preset keeps transport options without exposing redundant toggles',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click();
 const key='starlight_generation_options',preset={prompts:[{identifier:'main',name:'Main',role:'system',content:'Main'}],extensions:{[key]:{stream:false,usage:true,media:true,reasoning:'high'}}};
 await page.getByLabel('Импорт пресета SillyTavern').setInputFiles({name:'Transport-'+randomUUID()+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(preset))});
 const generation=page.locator('.preset-generation-settings');await expect(generation.getByLabel('Уровень рассуждений',{exact:true})).toHaveValue('high');
 for(const label of ['Потоковая генерация','Запрашивать usage в SSE','Разрешить inline media'])await expect(generation.getByLabel(label,{exact:true})).toHaveCount(0);
 await generation.getByLabel('Temperature',{exact:true}).fill('0.8');
 const id=await page.getByLabel('Пресет',{exact:true}).inputValue();await expect.poll(async()=>{const v=await (await page.request.get('/api/spectrum/'+id)).json();return v.preset.extensions[key]}).toMatchObject({stream:false,usage:true,media:true,reasoning:'high',temperature:0.8});
});


test('same section icon across shortcuts, Astral Orbit, desktop and Control Atlas',async({page})=>{
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();await expect(page.locator('[data-section-key="prompt"] .menu-section-icon')).toBeVisible();
 const result=await page.evaluate(()=>{const keys=['prompt','providers','atmosphere','character','persona','gallery','memory','observatory','appearance','arcana','luminance','backup','search'];return keys.map(key=>{const icons=[...document.querySelectorAll('[data-menu-icon="'+key+'"]')];return {key,count:icons.length,unique:new Set(icons.map(n=>n.innerHTML)).size}})});
 for(const row of result){expect(row.count,row.key).toBeGreaterThanOrEqual(2);expect(row.unique,row.key).toBe(1)}
 await expect(page.locator('#preset-shortcut [data-menu-icon="prompt"] svg')).toHaveCount(1);await expect(page.locator('.header-actions > [data-panel="providers"] [data-menu-icon="providers"] svg')).toHaveCount(1);
});


test('Connection Profiles opens with legacy preset transport settings and no detached controls',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('starlight-connections-v1',JSON.stringify({selected:'fixture',profiles:[{id:'fixture',name:'Fixture',endpoint:'https://example.test',model:'gemini-fixture',keyless:true,stream:false,selection:{id:'gemini-fixture',name:'Fixture',protocol:'gemini',base:'https://example.test',label:'Native',route:'gemini',key:'fixture'}}]})));
 await page.route('**/api/models/health',r=>r.fulfill({json:{status:'unsupported',rows:[],local:[]}}));
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="providers"]').click();
 await expect(page.getByLabel('ID модели',{exact:true})).toHaveValue('gemini-fixture');await expect(page.getByLabel('ID модели',{exact:true})).toBeVisible();await expect(page.locator('#panel-content')).not.toHaveAttribute('aria-busy','true');await expect(page.locator('.model-selection')).toContainText('/models/gemini-fixture');await expect(page.getByLabel('Потоковая генерация',{exact:true})).toHaveCount(0);
});


test('module search matches stored text, disabled modules and library entries without changing preset',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click();
 const prompts=[{identifier:'alpha',name:'Alpha',role:'system',content:'The silver\\ncompass.'},{identifier:'beta',name:'Beta',role:'system',content:'Звёздный ветер'},{identifier:'spare',name:'Spare',role:'system',content:'The amber lantern.'}];
 prompts[0].content='The silver\ncompass.'+'\nLine'.repeat(16)+'\n{{persona}} {{Summary}} {{user}} {{persona}}';
 const preset={prompts,prompt_order:[{character_id:100001,order:[{identifier:'alpha',enabled:true},{identifier:'beta',enabled:false}]}]};
 await page.getByLabel('Импорт пресета SillyTavern').setInputFiles({name:'Search-'+randomUUID()+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(preset))});
 const list=page.locator('.spectrum-blocks'),search=page.getByLabel('Поиск модулей',{exact:true}),library=page.getByLabel('Библиотека модулей',{exact:true});
 await expect(list.locator('.spectrum-block')).toHaveCount(5);
 const id=await page.getByLabel('Пресет',{exact:true}).inputValue(),before=await (await page.request.get('/api/spectrum/'+id)).json();
 await search.fill('SILVER compass');await expect(list.locator('.spectrum-block')).toHaveCount(1);await expect(list.locator('.spectrum-block')).toHaveAttribute('data-prompt-id','alpha');
 const alpha=list.locator('[data-prompt-id="alpha"]'),tokens=alpha.locator('.prompt-macros button');
 await alpha.locator('.prompt-row-title').click();
 await expect(tokens).toHaveText(['{{persona}}','{{Summary}}','{{user}}']);
 await tokens.first().click();
 const area=alpha.getByLabel('Текст модуля');
 expect(await area.evaluate(t=>t.value.slice(t.selectionStart,t.selectionEnd))).toBe('{{persona}}');
 const node=await area.elementHandle();
 for(const query of ['persona}}','persona','персона','persona}}','']){
  await search.fill(query);
 }
 await expect(alpha.locator('.prompt-row-title')).toHaveAttribute('aria-expanded','true');
 expect(await area.evaluate((t,old)=>t===old,node)).toBe(true);
 await expect(area).toHaveValue(prompts[0].content);
 await expect(list.locator('.spectrum-block')).toHaveCount(5);
 await search.fill('звездный ветер');await expect(list.locator('.spectrum-block')).toHaveAttribute('data-prompt-id','beta');await expect(list.getByLabel('Активен: Beta')).not.toBeChecked();
 await search.fill('amber lantern');await expect(list.locator('.spectrum-block')).toHaveCount(0);await expect(library.locator('option[value="spare"]')).toHaveCount(1);await expect(page.getByText('Совпадения есть в библиотеке модулей, вне текущего порядка.',{exact:true})).toBeVisible();
 await search.fill('nonexistent phrase');await expect(page.getByText('Ничего не найдено',{exact:false})).toBeVisible();
 await search.fill('Alpha');await expect(list.locator('.spectrum-block')).toHaveAttribute('data-prompt-id','alpha');
 await search.fill('');await expect(list.locator('.spectrum-block')).toHaveCount(5);await expect(library.locator('option[value="spare"]')).toHaveCount(1);
 const after=await (await page.request.get('/api/spectrum/'+id)).json();expect(after.preset).toEqual(before.preset);
});

test('built-in prompts edit both ways, stay global and move per preset without revising it',async({page})=>{
 await page.goto('/');
 const headers={Origin:new URL(page.url()).origin,'Content-Type':'application/json','X-Starlight-Import':'1'};
 const api=async path=>(await page.request.get('/api/spectrum/'+path)).json();
 const initial=await api('format');
 const preset={prompts:[
  {identifier:'pre',name:'Intro',content:'Intro',role:'system'},
  {identifier:'chatHistory',name:'History',marker:true,role:'system'},
  {identifier:'jailbreak',name:'Post History',content:'Post.',role:'system'}
 ]};
 const create=async()=>{const r=await page.request.post('/api/spectrum',{headers,data:{name:randomUUID(),preset}});expect(r.ok()).toBeTruthy();return r.json()};
 const first=await create(),second=await create();
 const open=async()=>{await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click()};
 const select=page.getByLabel('Пресет',{exact:true}),view=page.locator('.spectrum-editor');
 const rows=view.locator('.silver-grimoire .spectrum-block'),ids=()=>rows.evaluateAll(list=>list.map(e=>e.dataset.promptId));
 const format=view.locator('[data-builtin="format"]'),reminder=view.locator('[data-builtin="reminder"]');
 const fold=view.locator('.story-format'),heading=fold.locator('summary');
 const full=fold.getByLabel('Формат ролевого ответа'),last=fold.getByLabel('Напоминание перед Post History');
 const expected=['pre','utility:story-format','utility:chronicle-instructions','chatHistory','utility:final-output-reminder','jailbreak'];
 const moved=['utility:story-format','pre','utility:chronicle-instructions','chatHistory','jailbreak','utility:final-output-reminder'];
 const text='Global fixture '+randomUUID(),ending='Ending '+randomUUID();
 try{
  await open();await select.selectOption(first.id);
  await expect(page.getByLabel('Название пресета')).toHaveValue(first.name);
  await expect.poll(ids).toEqual(expected);
  await expect(view.locator('.prompt-builtin input[type=checkbox]')).toHaveCount(2);
  const toggle=format.getByRole('checkbox');
  await expect(toggle).toBeChecked();
  await toggle.uncheck();await expect(reminder.getByRole('checkbox')).toBeChecked();
  await expect(format).toHaveCSS('background-image',/linear-gradient/);
  await format.locator('.prompt-edit-icon').click();
  await expect(format.locator('.prompt-remove')).toHaveCount(0);
  await heading.click();await full.fill(text);
  await expect(format.locator('textarea')).toHaveValue(text);
  await format.locator('textarea').fill(text+' {{user}}');
  await expect(full).toHaveValue(text+' {{user}}');
  await last.fill(ending);
  await reminder.locator('.prompt-row-title').click();
  await expect(reminder.locator('textarea')).toHaveValue(ending);
  await reminder.locator('textarea').fill(' ⠀ ');
  await reminder.locator('textarea').blur();
  await expect(reminder.locator('textarea')).toHaveValue(ending);
  await reminder.getByRole('button',{name:'Опустить Напоминание'}).click();
  await format.locator('.prompt-grip').press('ArrowUp');
  await expect.poll(ids).toEqual(moved);
  await select.selectOption(second.id);
  await expect(page.getByLabel('Название пресета')).toHaveValue(second.name);
  await expect(toggle).toBeChecked();
  await expect.poll(ids).toEqual(expected);
  await heading.click();await expect(full).toHaveValue(text+' {{user}}');await expect(last).toHaveValue(ending);
  await select.selectOption('');await expect(page.getByLabel('Название пресета')).toHaveCount(0);
  await heading.click();await expect(full).toHaveValue(text+' {{user}}');
  await select.selectOption(first.id);await expect.poll(ids).toEqual(moved);
  await expect(page.locator('.spectrum-view .library-status')).toContainText('Сохранено');
  await page.reload();await open();await expect.poll(ids).toEqual(moved);
  await expect(toggle).not.toBeChecked();await toggle.check();
  await format.locator('.prompt-row-title').click();
  await expect(format.locator('textarea')).toHaveValue(text+' {{user}}');
  await format.getByRole('button',{name:/Положение/}).click();
  await expect.poll(ids).toEqual(['pre','utility:story-format','utility:chronicle-instructions','chatHistory','jailbreak','utility:final-output-reminder']);
  await expect(format.locator('textarea')).toHaveValue(text+' {{user}}');
  await format.getByRole('button',{name:/Исходный текст/}).click();
  await expect(format.locator('textarea')).toHaveValue(/sola_recap_contract/);
  await heading.click();await expect(last).toHaveValue(ending);
  await expect(full).toHaveValue(/sola_recap_contract/);
  await fold.locator('[data-reset-text="reminder"]').click();
  await expect(last).toHaveValue(/final_output_reminder/);
  await reminder.locator('.prompt-row-title').click();
  await reminder.getByRole('button',{name:/Положение/}).click();
  await expect.poll(ids).toEqual(expected);
  await page.locator('#panel-close').click();
  await expect.poll(async()=>(await api('format')).texts).toEqual({});
  expect((await api('format')).positions).toEqual(initial.positions);
  expect((await api('format')).states).toEqual(initial.states);
  expect(await api(first.id)).toEqual(first);expect(await api(second.id)).toEqual(second);
 }finally{
  // Both Playwright projects share one test server.
  const current=await api('format');
  if(current.revision!==initial.revision)await page.request.post('/api/spectrum/format',{headers,data:{revision:current.revision,texts:initial.texts,positions:initial.positions,states:initial.states}});
 }
});

test('switching a preset survives immediate close even if its editor cannot load',async({page})=>{
 await page.goto('/');
 const headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const create=async name=>(await page.request.post('/api/spectrum',{headers,data:{name,preset:{prompts:[{identifier:'main',name,role:'system',content:name}]}}})).json();
 const a=await create(randomUUID()),b=await create(randomUUID());
 await page.request.post('/api/spectrum/shared',{headers,data:{settings:{preset:a.id}}});
 const open=async()=>{await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click()};
 const pick=page.getByLabel('Пресет',{exact:true}),close=page.getByRole('button',{name:'Закрыть меню',exact:true});
 await open();await expect(pick).toHaveValue(a.id);
 await page.route('**/api/spectrum/'+b.id,r=>r.fulfill({status:503,json:{error:'Editor offline'}}));
 await pick.selectOption(b.id);await close.click();await expect(page.locator('#panel')).not.toBeVisible();
 expect((await (await page.request.get('/api/spectrum/shared')).json()).settings.preset).toBe(b.id);
 await page.unroute('**/api/spectrum/'+b.id);
 await open();await expect(pick).toHaveValue(b.id);await expect(page.getByLabel('Название пресета',{exact:true})).toHaveValue(b.name);
 await page.route('**/api/spectrum/shared',r=>r.request().method()==='POST'?r.fulfill({status:409,json:{error:'Selection rejected'}}):r.continue());
 await pick.selectOption(a.id);await expect(page.locator('.spectrum-view .library-status')).toContainText('Selection rejected');
 await expect(pick).toHaveValue(b.id);
 expect((await (await page.request.get('/api/spectrum/shared')).json()).settings.preset).toBe(b.id);
});

// This test changes the shared preset and response budget; isolate the server
// so built-in generation options cannot leak into subsequent connection tests.
isolatedTest('Assistant inherits shared output and editing it preserves independent context and RP limit',async({page})=>{
 await page.goto('/');
 const headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const post=async(path,data)=>{const r=await page.request.post(path,{headers,data});expect(r.ok(),await r.text()).toBeTruthy();return r.json()};
 const shared=(await (await page.request.get('/api/spectrum/shared')).json()).settings??{};
 await post('/api/spectrum/shared',{settings:{...shared,preset:null,context:100000,output:15000}});
 const created=await post('/api/stories',{title:'Assistant Output '+randomUUID(),assistant:true});
 const assistant=await post('/api/stories/'+created.id,{revision:created.revision,op:'spectrum',settings:{context:64000,output:4096}});
 await page.evaluate(async id=>{const {openStory}=await import('/narrative.js');return openStory(id)},assistant.id);
 const openPrompt=async()=>{await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт',exact:true}).click()};
 const output=page.getByLabel('Резерв ответа / лимит генерации',{exact:true}),context=page.getByLabel('Контекст',{exact:true});
 await openPrompt();await expect(output).toHaveValue('15000');await expect(context).toHaveValue('64000');
 await output.fill('12000');
 await expect.poll(async()=>(await (await page.request.get('/api/spectrum/shared')).json()).settings.output).toBe(12000);
 const unchangedAssistant=await (await page.request.get('/api/stories/'+assistant.id)).json();
 expect(unchangedAssistant.revision).toBe(assistant.revision);expect(unchangedAssistant.spectrum.context).toBe(64000);
 const saved=(await (await page.request.get('/api/spectrum/shared')).json()).settings;
 expect(saved.context).toBe(100000);expect(saved.output).toBe(12000);
 await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();
 const rp=await post('/api/stories',{title:'RP Output '+randomUUID(),text:'Opening'});
 await page.evaluate(async id=>{const {openStory}=await import('/narrative.js');return openStory(id)},rp.id);
 await openPrompt();await expect(output).toHaveValue('12000');await expect(context).toHaveValue('100000');
 await output.fill('16000');
 await expect.poll(async()=>(await (await page.request.get('/api/spectrum/shared')).json()).settings.output).toBe(16000);
 await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();
 await page.evaluate(async id=>{const {openStory}=await import('/narrative.js');return openStory(id)},assistant.id);
 await openPrompt();await expect(output).toHaveValue('16000');await expect(context).toHaveValue('64000');
});

isolatedTest('copy preset from Prompt Manager preserves latest edits, switches, layout and regex without activating the copy',async({page})=>{
 await page.goto('/');const headers={Origin:new URL(page.url()).origin,'Content-Type':'application/json','X-Starlight-Import':'1'};
 const get=async path=>(await page.request.get('/api/spectrum'+path)).json();
 const post=async(path,data)=>{const r=await page.request.post('/api/spectrum'+path,{headers,data});expect(r.ok(),await r.text()).toBeTruthy();return r.json()};
 const name='Copy-'+randomUUID(),preset={temperature:.72,prompts:[{identifier:'main',name:'Main',role:'system',content:'Before',enabled:true},{identifier:'chatHistory',name:'History',role:'system',marker:true}],prompt_order:[{character_id:100001,order:[{identifier:'main',enabled:true},{identifier:'chatHistory',enabled:true}]}],extensions:{regex_scripts:[{id:'rx',scriptName:'Keep',findRegex:'moon',replaceString:'star',placement:[2],promptOnly:true}],starlight_regex_enabled:false,custom:{value:['keep']}}};
 const original=await post('',{name,preset}),scope=JSON.stringify([original.id,'100001']);await post('/shared',{settings:{preset:original.id,context:64000}});
 const format=await get('/format');await post('/format',{revision:format.revision,texts:format.texts,positions:{...format.positions,[scope]:{format:0}},states:format.states});
 const open=async()=>{await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click()};
 await open();const choose=page.getByLabel('Пресет',{exact:true}),copy=page.getByRole('button',{name:'Копировать пресет',exact:true}),status=page.locator('.spectrum-view .library-status'),formatToggle=page.locator('[data-builtin="format"]').getByRole('checkbox');
 await expect(choose).toHaveValue(original.id);await expect(copy).toBeEnabled();await expect(copy).toBeVisible();await expect(copy).toHaveText('');
 expect(await page.locator('.preset-transfer-bar').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
 await page.getByRole('button',{name:'Редактировать: Main',exact:true}).click();await page.locator('[data-prompt-id="main"]').getByLabel('Текст модуля').fill('Latest pending edit');await formatToggle.uncheck();
 await copy.click();await expect(status).toContainText('Оригинал не переключён');await expect(choose).toHaveValue(original.id);expect((await get('/shared')).settings.preset).toBe(original.id);
 const entries=(await get('')).items,first=entries.find(e=>e.name===name+' — копия');expect(first).toBeTruthy();
 const source=await get('/'+original.id),clone=await get('/'+first.id);expect(clone.preset).toEqual(source.preset);expect(clone.preset.prompts[0].content).toBe('Latest pending edit');expect(clone.revision).toBe(0);
 const cloneScope=JSON.stringify([first.id,'100001']),after=await get('/format');expect(after.positions[cloneScope]).toEqual(after.positions[scope]);expect(after.states[cloneScope]).toEqual(after.states[scope]);
 await copy.click();await expect(choose.locator('option').filter({hasText:name+' — копия 2'})).toHaveCount(1);await expect(choose).toHaveValue(original.id);
 await choose.selectOption(first.id);await expect(page.getByLabel('Название пресета')).toHaveValue(first.name);await expect(formatToggle).not.toBeChecked();await formatToggle.check();
 await page.getByRole('button',{name:'Редактировать: Main',exact:true}).click();await page.locator('[data-prompt-id="main"]').getByLabel('Текст модуля').fill('Experimental copy only');
 await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();expect(await get('/'+original.id)).toEqual(source);expect((await get('/'+first.id)).preset.prompts[0].content).toBe('Experimental copy only');expect((await get('/format')).states[scope]).toEqual({format:false});
 await open();await expect(choose).toHaveValue(first.id);await choose.selectOption('');await expect(copy).toBeDisabled();
});

isolatedTest('Chronicle instructions are a movable read-only native group with persistent preset placement',async({page})=>{
 await page.goto('/');await openLegacyArchive(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 const title='Position '+randomUUID();await page.locator('#narrative-name').fill(title);await page.locator('#narrative-text').fill('Ada opened the window.');await page.locator('#narrative-confirm').click();await expect(page.locator('.message .body')).toHaveText('Ada opened the window.');
 const open=async()=>{await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Промпт'}).click()};
 await open();
 const preset={prompts:[{identifier:'pre',name:'Intro',content:'Before.',role:'system'},{identifier:'chatHistory',name:'History',marker:true,role:'system'},{identifier:'jailbreak',name:'Post History',content:'After.',role:'system'}]};
 await page.getByLabel('Импорт пресета SillyTavern').setInputFiles({name:'Chronicle-order-'+randomUUID()+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(preset))});
 const select=page.getByLabel('Пресет',{exact:true}),view=page.locator('.spectrum-editor'),group=view.locator('[data-builtin="chronicle"]');
 const ids=()=>view.locator('.silver-grimoire .spectrum-block').evaluateAll(rows=>rows.map(r=>r.dataset.promptId));
 const initial=['pre','utility:story-format','utility:chronicle-instructions','chatHistory','utility:final-output-reminder','jailbreak'];
 const moved=['pre','utility:story-format','chatHistory','utility:final-output-reminder','jailbreak','utility:chronicle-instructions'];
 await expect.poll(ids).toEqual(initial);
 const id=await select.inputValue(),snapshot=await (await page.request.get('/api/spectrum/'+id)).json();
 await group.locator('.prompt-row-title').click();
 await expect(group.locator('textarea')).toHaveValue(/PSYCHOLOGICAL DELTA GATE/);
 await expect(group.locator('textarea')).toHaveAttribute('readonly','');
 await expect(group.getByRole('checkbox')).toHaveCount(0);
 await expect(group.locator('.prompt-remove')).toHaveCount(0);
 await group.getByRole('button',{name:'Опустить Инструкции Хроники'}).click();
 await group.getByRole('button',{name:'Опустить Инструкции Хроники'}).click();
 const tied=['pre','utility:story-format','chatHistory','utility:final-output-reminder','utility:chronicle-instructions','jailbreak'];
 await expect.poll(ids).toEqual(tied);
 await group.getByRole('button',{name:'Опустить Инструкции Хроники'}).click();
 await expect.poll(ids).toEqual(moved);
 await expect.poll(async()=>{const c=await (await page.request.get('/api/spectrum/format')).json();return c.positions[JSON.stringify([id,'100001'])]?.chronicle}).toBe(3);
 await expect(page.locator('.spectrum-view .library-status')).toContainText('Сохранено');
 expect(await (await page.request.get('/api/spectrum/'+id)).json()).toEqual(snapshot);
 await page.reload();await openLegacyArchive(page);await page.locator('.working-list article').filter({has:page.getByRole('heading',{name:title,exact:true})}).getByRole('button',{name:'Открыть историю',exact:true}).click();await expect(page.locator('.message .body')).toHaveText('Ada opened the window.');await open();await expect.poll(ids).toEqual(moved);
 const inspector=page.locator('.spectrum-inspector');if(!await inspector.evaluate(e=>e.open))await inspector.locator(':scope > summary').click();
 await page.getByRole('button',{name:'Собрать запрос'}).click();await expect(page.locator('.spectrum-result')).toContainText('Снимок собран');
 const native=page.locator('.native-injections');await native.locator(':scope > summary').click();
 const sources=(await native.locator(':scope > details > summary').allTextContents()).map(x=>x.split(' · ')[0]);
 expect(sources.indexOf('memory:recap-instruction')).toBeGreaterThan(sources.indexOf('utility:final-output-reminder'));
 expect(sources.filter(x=>x==='memory:recap-instruction')).toHaveLength(1);
 await group.locator('.prompt-row-title').click();
 await group.getByRole('button',{name:/Положение/}).click();await expect.poll(ids).toEqual(initial);
 await expect.poll(async()=>{const c=await (await page.request.get('/api/spectrum/format')).json();return c.positions[JSON.stringify([id,'100001'])]?.chronicle}).toBeUndefined();
 expect(await (await page.request.get('/api/spectrum/'+id)).json()).toEqual(snapshot);
});
