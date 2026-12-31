import {openLegacyArchive} from './fixtures.mjs';
import {test,expect} from '@playwright/test';
test('shell navigation, live appearance and saved settings',async({page})=>{
 await page.goto('/');await expect(page.locator('.demo')).toBeVisible();await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="appearance"]').click();
 await expect(page.locator('#panel')).toBeVisible();await expect(page.locator('#panel-title')).toHaveText('Appearance Studio');
 await page.getByLabel('Размер текста',{exact:true}).fill('20');await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--prose-size').trim())).toBe('20px');
 await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();await page.reload();await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--prose-size').trim())).toBe('20px');
 await page.locator('.header-actions [data-panel="settings"]').click();await expect(page.locator('#panel-title')).toHaveText('Silver Control Atlas');await expect(page.locator('#panel-content')).toContainText('Celestial Gallery');
});
test('demo stays separate from reader and returns after close',async({page})=>{
 await page.goto('/');const raw=Buffer.from(JSON.stringify({mes:'Actual story'}));await page.locator('#file').setInputFiles({name:'one.jsonl',mimeType:'text/plain',buffer:raw});await expect(page.locator('.message .body')).toHaveText('Actual story');await expect(page.locator('.demo')).toHaveCount(0);await page.locator('#cancel').click();await expect(page.locator('.demo')).toBeVisible();
});
for(const width of [320,360,390,430])test('narrow shell '+width,async({page})=>{await page.setViewportSize({width,height:720});await page.goto('/');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();await expect(page.locator('.mobile-nav')).toHaveCount(0);await page.locator('.header-actions [data-panel="settings"]').click();await expect(page.locator('#panel-title')).toHaveText('Silver Control Atlas');await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="appearance"]').click();await expect(page.locator('#panel')).toBeVisible();expect(await page.locator('#panel').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBeTruthy()});

test('Velvet has bounded motion and respects reduced motion',async({page})=>{
 await page.goto('/');await expect(page.locator('.demo')).toBeVisible();
 const b=page.locator('#preset-shortcut');const duration=await b.evaluate(e=>getComputedStyle(e).transitionDuration);expect(duration).not.toBe('0s');
 await b.click();await expect(page.locator('#panel')).toBeVisible();
 await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();await expect(page.locator('#panel')).toBeHidden();
 await page.emulateMedia({reducedMotion:'reduce'});expect(await b.evaluate(e=>getComputedStyle(e).transitionDuration)).toBe('0s');
 await b.click();await expect(page.locator('#panel')).toBeVisible();await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();await expect(page.locator('#panel')).toBeHidden();
});

test('native updater checks configured branch and requires explicit confirmation',async({page})=>{
 let calls=0;
 await page.route('**/api/update/status',r=>r.fulfill({json:{version:'0.5.0-dev.10',instance:'old',supervised:true,updating:false}}));
 await page.route('**/api/update/check',r=>{calls++;return r.fulfill({json:{version:'0.5.0-dev.10',instance:'old',supervised:true,branch:'dev/first-light-0.0.2',head:'a'.repeat(40),target:'b'.repeat(40),behind:2,available:true,blocked:null}})});
 let applied=0;await page.route('**/api/update/apply',r=>{applied++;return r.fulfill({status:409,json:{error:'fixture only'}})});
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();
 await expect(page.getByText('✧ Starlight Updater',{exact:true})).toBeVisible();
 const apply=page.getByRole('button',{name:'Обновить и перезапустить',exact:true});await expect(apply).toBeDisabled();
 await page.getByRole('button',{name:'Проверить обновления',exact:true}).click();
 await expect(apply).toBeEnabled();await expect(page.getByText(/Доступно обновление · 2/)).toBeVisible();expect(calls).toBe(1);
 page.once('dialog',d=>d.dismiss());await apply.click();expect(applied).toBe(0);
 page.once('dialog',d=>d.accept());await apply.click();await expect(page.getByText('fixture only')).toBeVisible();expect(applied).toBe(1);
});

test('settings utility cards stay miniature without affecting other sections',async({page})=>{
 await page.route('**/api/update/status',r=>r.fulfill({json:{version:'0.5.0-dev.10',instance:'old',supervised:true,updating:false}}));
 await page.route('**/api/linguistic-pack*',r=>r.fulfill({json:{state:'ready',files:534,bytes:1000,running:false}}));
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();
 const updater=page.locator('#panel .updater-card'),ling=page.locator('#panel .linguistic-pack-card');
 await expect(updater).toBeVisible();await expect(ling).toHaveCount(0);
 expect((await updater.boundingBox()).height).toBeLessThan(130);
 const buttons=await updater.locator('button').evaluateAll(bs=>bs.map(b=>({top:b.offsetTop,height:b.offsetHeight})));
 expect(buttons[0].top).toBe(buttons[1].top);expect(buttons[0].height).toBeGreaterThanOrEqual(32);
 expect(await updater.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBeTruthy();
});

test('settings service cards follow all workspace sections when dictionary setup is needed',async({page})=>{
 await page.route('**/api/linguistic-pack*',r=>r.fulfill({json:{state:'missing',files:0,bytes:1000,running:false}}));await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();
 const content=page.locator('#panel-content'),updater=content.locator('.updater-card'),ling=content.locator('.linguistic-pack-card');
 await expect(updater).toBeAttached();await expect(ling).toBeAttached();
 expect(await content.evaluate(e=>{const backup=e.querySelector('[data-section-key="backup"]');const u=e.querySelector('.updater-card'),l=e.querySelector('.linguistic-pack-card');return !!backup&&!!(backup.compareDocumentPosition(u)&Node.DOCUMENT_POSITION_FOLLOWING)&&!!(u.compareDocumentPosition(l)&Node.DOCUMENT_POSITION_FOLLOWING)&&e.lastElementChild===l})).toBeTruthy();
});

test('winter home prologue has eight poem lines without fabricated chat metadata',async({page})=>{await page.addInitScript(()=>localStorage.setItem('starlight-gentle-wonders-v1',JSON.stringify({letters:false})));await page.goto('/');const demo=page.locator('.demo-message');await expect(demo.locator('.demo-author')).toHaveText('Ви');await expect(demo.locator('.demo-header-time')).toHaveText('Поздний вечер');await expect(demo.locator('.demo-header-weather')).toContainText('снегопад');await expect(demo.locator('.demo-header-atmosphere')).toContainText('Старая бумага');await expect(demo.locator('.demo-poem > span')).toHaveCount(8);await expect(demo.locator('.manuscript-stat,.manuscript-recap,.demo-header-temperature')).toHaveCount(0)});

test('browser session pin blocks stale API writes and reads but permits restart probes',async({page})=>{
 await page.goto('/');const instance=await page.locator('meta[name="starlight-instance"]').getAttribute('content');expect(instance).toMatch(/^[a-f0-9-]{36}$/);
 const current=await page.evaluate(async()=>{const r=await fetch('/api/stories/page?limit=1');return r.status});expect(current).toBe(200);
 const headers={'X-Starlight-Import':'1','X-Starlight-Instance':'stale','Content-Type':'application/json',Origin:new URL(page.url()).origin};
 const stale=await page.request.post('/api/stories',{headers,data:{title:'Must not be written',assistant:true}});expect(stale.status()).toBe(409);expect((await stale.json()).code).toBe('STALE_LIBRARY_SESSION');
 const read=await page.request.get('/api/stories',{headers});expect(read.status()).toBe(409);
 const probe=await page.request.get('/api/migration/libraries',{headers});expect(probe.status()).toBe(200);
 const missing=await page.request.post('/api/stories',{headers:{'Sec-Fetch-Dest':'empty','X-Starlight-Import':'1','Content-Type':'application/json',Origin:new URL(page.url()).origin},data:{title:'Old unpinned tab',assistant:true}});expect(missing.status()).toBe(409);
});

test('control atlas does not label functional panels as mockups',async({page})=>{
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();
 const panel=page.locator('#panel-content');
 for(const key of ['search','character','persona','gallery','lore','memory','summary','prompt','providers','observatory','appearance','migration','luminance','backup','atmosphere','arcana']){
  const tile=panel.locator('[data-section-key="'+key+'"]');await expect(tile).toBeVisible();await expect(tile.locator('small')).toHaveCount(0);
 }
 await expect(panel.locator('[data-section-key="orbits"]')).toHaveCount(0);

 await expect(panel.locator('[data-section-key="regex"] small')).toHaveCount(0);
 const persona=panel.locator('[data-section-key="persona"] .atlas-section-label');await expect(persona).toHaveCSS('flex-direction','row');await expect(persona).toHaveText('Персоны');
 await expect(panel.locator('.backup-manager')).toHaveCount(0);await panel.locator('[data-section-key="backup"]').click();await expect(panel.locator('.backup-manager')).toBeVisible();await page.locator('#panel-close').click();
 await panel.locator('[data-section-key="search"]').click();await expect(page.locator('#panel-kicker')).toHaveText('STARLIGHT CONSTELLATIONS');
});

 test('Atmosphere settings persist, chime starts opt-in',async({page})=>{
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="atmosphere"]').click();await expect(page.getByLabel('Звук завершения генерации')).not.toBeChecked();await page.getByLabel('Погодные эффекты в заголовках').uncheck();await expect(page.locator('body')).toHaveAttribute('data-weather-effects','off');await page.getByLabel('Звук завершения генерации').check();await page.getByLabel('Громкость звона').fill('37');await page.reload();await expect(page.locator('body')).toHaveAttribute('data-weather-effects','off');await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="atmosphere"]').click();await expect(page.getByLabel('Звук завершения генерации')).toBeChecked();await expect(page.getByLabel('Громкость звона')).toHaveValue('37');
 });
 test('native Arcana spreads and independent Corvus HUD controls',async({page})=>{await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="arcana"]').click();await expect(page.locator('.native-arcana .st-tarot-card-slot')).toHaveCount(1);await page.getByRole('button',{name:'🔮 Триплет (3)',exact:true}).click();await expect(page.locator('.native-arcana .st-tarot-card-slot')).toHaveCount(3);await page.getByRole('button',{name:'Перевернуть карту'}).first().click();await expect(page.locator('.native-arcana .st-tarot-card-slot.flipped')).toHaveCount(1);await expect(page.getByLabel('Показывать HUD Mens Sana')).toBeChecked();await page.getByLabel('Показывать HUD Mens Sana').uncheck();await page.getByLabel('Corvus включён').check();await expect(page.getByLabel('Corvus включён')).toBeChecked();await expect(page.getByLabel('Показывать HUD Mens Sana')).not.toBeChecked()});

test('presets occupy the old library slot; legacy archive is lazy and has no standalone navigation',async({page})=>{
 await page.setViewportSize({width:390,height:740});await page.goto('/');
 const shortcut=page.locator('.masthead > #preset-shortcut');
 await expect(shortcut).toBeVisible();await expect(shortcut).toHaveAttribute('data-panel','prompt');
 await expect(page.locator('.masthead > #preset-shortcut + .brand')).toHaveCount(1);
 await expect(page.locator('.header-actions > [data-panel="prompt"],.horizon-nav > [data-panel="prompt"],[data-panel="library"],[data-home="library"],[data-shortcut="library"]')).toHaveCount(0);
 await shortcut.click();await expect(page.locator('#panel-title')).toHaveText('Prompt Engine');await expect(page.locator('.spectrum-view')).toBeVisible();await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();
 await page.locator('.header-actions [data-panel="settings"]').click();await expect(page.locator('[data-section-key="library"]')).toHaveCount(0);
 await page.locator('[data-section-key="migration"]').click();
 await expect(page.locator('.migration-legacy-archive')).toBeVisible();await expect(page.locator('.library-view')).toHaveCount(0);
 await page.locator('.migration-legacy-archive > summary').click();await expect(page.locator('.migration-legacy-content .library-view')).toBeVisible();
 await expect(page.getByRole('button',{name:/Заполнить тестовыми историями/})).toHaveCount(0);
 await page.locator('.migration-legacy-archive > summary').click();await expect(page.locator('.library-view')).toHaveCount(0);
});

test('Celestial Polish: compact settings at 320px with keyboard focus and no sideways overflow',async({page})=>{
 await page.setViewportSize({width:320,height:680});await page.goto('/');
 await page.locator('.header-actions [data-panel="settings"]').click();
 const grid=page.locator('#panel .panel-grid');await expect(grid).toBeVisible();
 expect(await grid.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
 const first=grid.locator('button').first();await first.focus();
 await page.keyboard.press('Tab');expect(await page.evaluate(()=>document.activeElement?.closest('#panel')!==null)).toBe(true);
 await expect(page.locator('#panel-title')).toHaveText('Silver Control Atlas');
 expect(await page.locator('#panel-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
});

test('Scene Finder initial state and panel switches remain quiet and accessible',async({page})=>{
 await page.setViewportSize({width:360,height:720});await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');
 await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="search"]').click();
 await expect(page.locator('#panel-title')).toHaveText('Scene Finder');await expect(page.locator('#panel-title')).toBeFocused();
 await expect(page.locator('.scene-finder .panel-empty')).toContainText('Введи фразу');await expect(page.locator('.scene-finder .library-status')).toHaveText('');
 expect(await page.locator('#panel-content').evaluate(e=>e.getAnimations().length)).toBe(0);
 await page.locator('#panel-close').click();await expect(page.locator('#panel-title')).toHaveText('Silver Control Atlas');
});

test('home recent stories reports catalog failure and allows retry without a fake story',async({page})=>{
 let fail=true;await page.route('**/api/stories/recent',r=>r.fulfill(fail?{status:503,contentType:'application/json',body:'{}'}:{json:{stories:[]}}));await page.goto('/');
 const recent=page.locator('.home-recent');await expect(recent.getByText('Не удалось загрузить недавние истории.')).toBeVisible();await expect(recent.locator('.home-story-title')).toHaveCount(0);
 fail=false;await recent.getByRole('button',{name:'Повторить',exact:true}).click();await expect(recent.getByText('Не удалось загрузить недавние истории.')).toBeHidden();await expect(recent.getByRole('button',{name:'Повторить',exact:true})).toHaveCount(0);
});
test('story-specific Arcana controls are disabled without an open RP story',async({page})=>{
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="arcana"]').click();
 await expect(page.getByRole('button',{name:'Сбросить колоду этого чата'})).toBeDisabled();await expect(page.getByLabel('Рассудок',{exact:true})).toBeDisabled();await expect(page.getByRole('button',{name:'Предпросмотр эффектов'})).toBeEnabled();
});

test('dictionary status failure offers retry in settings',async({page})=>{
 let fail=true;await page.route('**/api/linguistic-pack*',r=>r.fulfill(fail?{status:503,contentType:'application/json',body:'{}'}:{json:{state:'ready',files:3,bytes:100,running:false}}));await page.goto('/');await page.getByRole('button',{name:'Меню',exact:true}).click();
 const pack=page.locator('#panel .linguistic-pack-card');await expect(pack.getByRole('button',{name:'Повторить проверку'})).toBeVisible();fail=false;await pack.getByRole('button',{name:'Повторить проверку'}).click();await expect(pack).toHaveCount(0);
});

test('closing settings releases mounted panel DOM',async({page})=>{await page.route('**/api/linguistic-pack*',r=>r.fulfill({json:{state:'missing',files:0,bytes:1000,running:false}}));await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();await expect(page.locator('#panel .linguistic-pack-card')).toHaveCount(1);await page.locator('#panel-close').click();await expect(page.locator('#panel .linguistic-pack-card')).toHaveCount(0);await page.locator('.header-actions [data-panel="settings"]').click();await expect(page.locator('#panel .linguistic-pack-card')).toHaveCount(1)});

test('Velvet reduced motion and asynchronous scroll restoration',async({page})=>{
 await page.goto('/');await page.emulateMedia({reducedMotion:'reduce'});await page.locator('.header-actions [data-panel="settings"]').click();
 const result=await page.evaluate(async()=>{const {settleContent,panelPaint,restorePanelPosition}=await import('/loading.js');const host=document.createElement('div');const panel=document.getElementById('panel-content');panel.replaceChildren(host);host.style.height='100px';panel.dataset.velvetScroll='180';restorePanelPosition(panel);const pending=panel.dataset.velvetScroll==='180';const finish=panelPaint(host);host.style.height='2000px';finish();settleContent(host);return {pending,top:panel.scrollTop,restored:!Object.hasOwn(panel.dataset,'velvetScroll'),animations:host.getAnimations().length}});
 expect(result.pending).toBe(true);expect(result.top).toBe(180);expect(result.restored).toBe(true);expect(result.animations).toBe(0);
});

test('header prioritizes prompts and models; Observatory and Appearance remain in Astral Orbit',async({page})=>{
 await page.setViewportSize({width:360,height:720});await page.goto('/');const header=page.locator('.header-actions');
 await expect(header.locator(':scope > button[data-panel="appearance"],:scope > button[data-panel="observatory"]')).toHaveCount(0);
 await page.locator('#preset-shortcut').click();await expect(page.locator('#panel-title')).toHaveText('Prompt Engine');await page.locator('#panel-close').click();
 await header.locator(':scope > button[data-panel="providers"]').click();await expect(page.locator('#panel-title')).toHaveText('Connection Profiles');await page.locator('#panel-close').click();
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu button.arcana-action[data-panel="observatory"]').click();await expect(page.locator('#panel-title')).toHaveText('Observatory');await page.locator('#panel-close').click();
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="appearance"]').click();await expect(page.locator('#panel-title')).toHaveText('Appearance Studio');
});

for(const width of [320,360,390,430,1280])test('masthead glyphs stay within their own buttons '+width,async({page})=>{
 await page.setViewportSize({width,height:720});await page.goto('/');
 const check=()=>page.locator('.masthead .header-actions > button:visible').evaluateAll(nodes=>nodes.every(b=>{const icon=b.querySelector('svg');if(!icon)return true;const a=b.getBoundingClientRect(),r=icon.getBoundingClientRect();return r.width>0&&r.height>0&&r.width<=19.5&&r.height<=19.5&&r.left>=a.left-1&&r.right<=a.right+1&&r.top>=a.top-1&&r.bottom<=a.bottom+1&&Math.abs((r.left+r.right-a.left-a.right)/2)<=1&&Math.abs((r.top+r.bottom-a.top-a.bottom)/2)<=1}));
 expect(await check()).toBe(true);await page.evaluate(()=>{for(const id of ['cancel','character-chats','character-defs'])document.getElementById(id).hidden=false});expect(await check()).toBe(true);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});


test('panel astrolabe mirrors close button for direct and nested navigation',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 const panel=page.locator('#panel'),orbit=page.locator('#panel-orbit-close');
 await page.locator('#preset-shortcut').click();await expect(page.locator('#panel-title')).toHaveText('Prompt Engine');
 await orbit.click();await expect(panel).toBeHidden();
 await page.locator('.header-actions [data-panel="settings"]').click();await expect(page.locator('#panel-title')).toHaveText('Silver Control Atlas');
 await panel.locator('[data-section-key="search"]').click();await expect(page.locator('#panel-title')).toHaveText('Scene Finder');
 await orbit.click();await expect(page.locator('#panel-title')).toHaveText('Silver Control Atlas');
 await orbit.focus();await page.keyboard.press('Enter');await expect(panel).toBeHidden();
});

test('checkpoint controls are hidden until explicitly expanded and updater remains available',async({page})=>{
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();
 const checkpoint=page.locator('#panel details.settings-checkpoint'),save=checkpoint.getByRole('button',{name:'✧ Сохранить сейчас',exact:true});
 await expect(checkpoint.locator('summary')).toBeVisible();await expect(save).toBeHidden();
 await expect(page.getByRole('button',{name:'Проверить обновления',exact:true})).toBeVisible();
 await checkpoint.locator('summary').click();await expect(save).toBeVisible();
 await checkpoint.locator('summary').click();await expect(save).toBeHidden();
 await page.locator('#panel-close').click();await page.locator('.header-actions [data-panel="settings"]').click();
 await expect(save).toBeHidden();
});
test('cinematic weather module is served and reader entrypoint starts',async({page})=>{
 const response=await page.request.get('/cinematic-weather.js');
 expect(response.ok()).toBe(true);expect(response.headers()['content-type']).toContain('text/javascript');
 await page.goto('/');
 const result=await page.evaluate(async()=>{const m=await import('/cinematic-weather.js');return typeof m.createCinematicWeather});
 expect(result).toBe('function');
 await expect(page.locator('.demo-message')).toBeVisible();
});


test('settings omit Silver Constellations extension registry card',async({page})=>{
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();
 await expect(page.locator('#panel')).toBeVisible();
 await expect(page.getByText('✧ Silver Constellations',{exact:true})).toHaveCount(0);
 await expect(page.getByText('Quick Replies · Automation · 1',{exact:true})).toHaveCount(0);
});


test('Smooth Streaming preference has a compact toggle without the explanatory paragraph',async({page})=>{
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();
 const row=page.locator('.smooth-streaming-preference');await expect(row.getByRole('checkbox')).toBeVisible();
 await expect(row.locator('.recent-limit-hint')).toBeHidden();
 await expect(page.getByText('Плавное отображение крупных порций текста · не задерживает завершение ответа',{exact:true})).toHaveCount(0);
 await expect(page.locator('.quick-reply-preference')).toHaveCount(0);
});

test('Celestial Simplicity exposes six daily memory switches and keeps advanced controls reachable',async({page})=>{
 await page.goto('/');await openLegacyArchive(page);
 await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Celestial UI regression');
 await page.locator('#narrative-text').fill('The stars are quiet.');
 await page.locator('#narrative-confirm').click();
 await expect(page.locator('.message .body')).toHaveText('The stars are quiet.');
 await page.locator('.header-actions [data-panel="settings"]').click();
 await page.locator('#panel-content').getByRole('button',{name:/Chronicle · Anima/}).click();
 const memory=page.locator('#panel-content .memory-view');
 const switches=memory.locator('.celestial-memory-switches');
 await expect(switches).toBeVisible();
 await expect(switches.getByRole('checkbox')).toHaveCount(6);
 for(const name of ['Память включена','Автоматическая хроника','Умный контекст','✧ Astral Awakening','✧ Путешествия во времени','Включать пресет при запросе'])await expect(switches.getByRole('checkbox',{name,exact:true})).toBeVisible();
 const drawer=memory.locator('details').filter({has:page.getByText('Расширенные настройки',{exact:true})}).first();
 await expect(drawer).toBeVisible();
 await expect(drawer).not.toHaveAttribute('open','');
 const budget=memory.getByLabel('Базовый бюджет памяти (оценка)',{exact:true});
 await expect(budget).toBeHidden();
 const psyche=memory.getByRole('checkbox',{name:'✧ Psyche · психологическая память',exact:true});
 await expect(psyche).toBeHidden();
 await drawer.locator(':scope > summary').click();
 await drawer.getByText('✧ Psyche · психологическая память',{exact:true}).first().click();
 await expect(psyche).toBeVisible();await expect(psyche).toBeChecked();
 await drawer.getByText('✧ Memory Foundation',{exact:true}).click();
 await expect(budget).toBeVisible();
 await expect(memory.getByRole('button',{name:'Применить профиль 100k / 20k памяти',exact:true})).toBeVisible();
 await drawer.locator(':scope > summary').click();
 await expect(budget).toBeHidden();
 await expect(switches.getByRole('checkbox')).toHaveCount(6);
 const travel=switches.getByRole('checkbox',{name:'✧ Путешествия во времени',exact:true});
 await expect(travel).not.toBeChecked();
 await travel.check();
 await expect(memory.getByText('✧ Путешествия во времени включены для этой истории',{exact:true})).toBeVisible();
 await expect(travel).toBeChecked();
 await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();
 await expect(page.locator('#panel-title')).toHaveText('Silver Control Atlas');
 await page.locator('#panel-content').getByRole('button',{name:/Chronicle · Anima/}).click();
 await expect(travel).toBeChecked();
 await travel.uncheck();
 await expect(memory.getByText('✧ Путешествия во времени выключены для этой истории',{exact:true})).toBeVisible();
 await expect(travel).not.toBeChecked();
});
test('Gentle Fortune keeps the same unopened envelope through reload and archives it on opening',async({page})=>{
 await page.addInitScript(()=>{
  if(!sessionStorage.getItem('fortune-fixture')){
   localStorage.setItem('starlight-v-fortune-v1',JSON.stringify({misses:0,pending:1}));
   localStorage.setItem('starlight-v-letters-v1','[]');
   localStorage.setItem('starlight-gentle-wonders-v1',JSON.stringify({letters:true}));
   sessionStorage.setItem('fortune-fixture','1');
  }
 });
 await page.goto('/');
 const envelope=page.getByRole('button',{name:'Открыть письмо от Ви'});
 await expect(envelope).toBeVisible();
 const id=await page.evaluate(()=>JSON.parse(localStorage.getItem('starlight-v-fortune-v1')).pending);
 expect(id).toBeGreaterThan(0);
 await page.reload();
 await expect(envelope).toBeVisible();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('starlight-v-fortune-v1')).pending)).toBe(id);
 await envelope.click();
 await expect(page.locator('.wonder-paper')).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('starlight-v-letters-v1')))).toContain(id);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('starlight-v-fortune-v1')).pending)).toBeNull();
});


test('Console Trace belongs to Observatory rather than connection profiles',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu button.arcana-action[data-panel="providers"]').click();
 await expect(page.locator('.connection-diagnostics')).toHaveCount(0);await expect(page.getByRole('checkbox',{name:/Console Trace/})).toHaveCount(0);
 await page.locator('#panel-close').click();await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu button.arcana-action[data-panel="observatory"]').click();
 await expect(page.getByLabel('Включить Console Trace',{exact:true})).toBeVisible();await expect(page.getByLabel('Включить Console Trace',{exact:true})).not.toBeChecked();
});


test('Observatory keeps technical exports and older requests collapsed',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu button.arcana-action[data-panel="observatory"]').click();
 const obs=page.locator('.obs-view');await expect(obs.locator('.obs-history')).toBeVisible();await expect(obs.locator('.obs-history')).not.toHaveAttribute('open','');await expect(obs.locator('.obs-advanced')).not.toHaveAttribute('open','');await expect(obs.locator('.obs-exports')).not.toHaveAttribute('open','');
 await expect(obs.getByRole('button',{name:/Экспорт диагностики кеша/})).toBeHidden();
 await expect(obs.getByText('Сверить с SillyTavern',{exact:true})).toHaveCount(0);await expect(obs.getByText('Проверки кеша · API',{exact:true})).toHaveCount(0);
 await obs.locator('.obs-exports > summary').click();await expect(obs.getByRole('button',{name:/Экспорт диагностики кеша/})).toBeVisible();await expect(obs.locator('[data-report="cache"]')).toContainText('ИИ поможет');
});


test('Observatory always shows payload above context and reveals actual capture directly below its button',async({page})=>{
 await page.goto('/');
 let available=false;const payload='{"messages":[{"role":"user","content":"Fixture"}]}';
 await page.route('**/api/observatory?story=*',route=>route.fulfill({json:{retained:0,rows:[],totals:{},payloadAvailable:available}}));
 await page.route('**/api/observatory/payload?story=*',route=>route.fulfill({json:{body:payload}}));
 await page.evaluate(async()=>{const {mountObservatory}=await import('/observatory.js');const host=document.createElement('dialog');host.id='payload-inline-test';document.body.append(host);host.showModal();await mountObservatory(host,{id:'a'.repeat(32),revision:1});});
 const host=page.locator('#payload-inline-test'),group=host.locator('.obs-payload-inline');
 const show=group.getByRole('button',{name:'Показать последний payload',exact:true});
 await expect(show).toBeVisible();await expect(group.getByRole('status')).toContainText('ещё нет сохранённого');
 await expect(group.locator('.obs-payload-result')).toBeHidden();
 available=true;await host.getByRole('button',{name:'↻ Обновить',exact:true}).click();
 await expect(group.getByRole('status')).toBeHidden();
 await show.click();await expect(group.getByLabel('Фактическое тело запроса')).toHaveValue(payload);
 await expect(group.getByRole('button',{name:'Скачать payload JSON',exact:true})).toBeVisible();
 await expect(group.locator('[data-report="payload"]')).toContainText('Содержит текст истории');
 await expect(host.locator('[data-report="raw"]')).toContainText('ИИ поможет');
 await host.locator('.obs-exports > summary').click();
 await expect(host.locator('[data-report="http"]')).toContainText('без текста');
 await host.locator('.obs-advanced > summary').click();
 await expect(host.locator('[data-report="journal"]')).toContainText('Цена зависит');

 await expect(group.locator('button:first-child + .obs-payload-result')).toBeVisible();
 await group.getByRole('button',{name:'Скрыть последний payload',exact:true}).click();await expect(group.locator('.obs-payload-result')).toBeHidden();
});


test('Chronicle locks settings while a local operation waits for autosave and retains the saved budget',async({page})=>{
 await page.goto('/');await openLegacyArchive(page);
 await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Chronicle autosave acceptance');
 await page.locator('#narrative-text').fill('The observatory is quiet.');
 await page.locator('#narrative-confirm').click();await expect(page.locator('.message .body')).toHaveText('The observatory is quiet.');
 const open=async()=>{await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu button.arcana-action[data-panel="memory"]').click();const drawer=page.locator('.chronicle-native details').filter({has:page.getByText('Расширенные настройки',{exact:true})}).first();await drawer.locator(':scope > summary').click();await drawer.getByText('✧ Memory Foundation',{exact:true}).click()};
 await open();const budget=page.getByLabel('Базовый бюджет памяти (оценка)',{exact:true});await expect(budget).toBeVisible();const prior=await budget.inputValue(),next=prior==='20000'?'21000':'20000';
 let release;const gate=new Promise(resolve=>{release=resolve});let held=false;
 await page.route('**/api/chronicle/settings',async route=>{if(route.request().method()==='POST'&&!held){held=true;await gate}await route.continue()});
 const read=()=>page.evaluate(async()=>{const r=await fetch('/api/chronicle/settings',{headers:{'X-Starlight-Import':'1'}});return (await r.json()).settings?.budget});
 try{
  await budget.fill(next);await page.getByRole('button',{name:'Проверить бюджет и источники',exact:true}).click();
  await expect.poll(()=>held).toBe(true);await expect(budget).toBeDisabled();
 }finally{release()}
 await expect.poll(read).toBe(Number(next));await expect(budget).toBeEnabled();
 await page.locator('#panel-close').click();await expect(page.locator('#panel')).toBeHidden();await open();await expect(budget).toHaveValue(next);
 await budget.fill(prior);await expect.poll(read).toBe(Number(prior));await page.locator('#panel-close').click();
});

test('Starbridge exposes full move, preserves browser connection settings, and displays local QR',async({page})=>{
 const profile='11111111-1111-4111-8111-111111111111';
 await page.addInitScript(id=>localStorage.setItem('starlight-connections-v1',JSON.stringify({selected:id,profiles:[{id,endpoint:'https://fixture.example/v1',model:'fixture'}]})),profile);
 let payload;await page.route('**/api/starbridge/prepare',async route=>{
  payload=route.request().postDataJSON();await route.fulfill({json:{files:3,bytes:1234,ticket:'fixture-ticket',key:'fixture-key',codes:[{ip:'192.168.1.2',code:'SB1.fixture-code'}]}});
 });
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();
 await page.locator('[data-section-key="starbridge"]').click();await expect(page.locator('.starbridge')).toBeVisible();
 page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Переехать по Wi-Fi'}).click();
 await expect(page.locator('.starbridge-qr')).toBeVisible();
 await expect(page.locator('.starbridge-qr')).toHaveAttribute('src',/^data:image\/gif;base64,/);
 await expect(page.getByRole('link',{name:'Скачать .starlight'})).toBeVisible();
 expect(payload.consent).toBe(true);expect(payload.network).toBe(true);
 const settings=JSON.parse(payload.browser.local.find(([k])=>k==='starlight-connections-v1')[1]);expect(settings.selected).toBe(profile);
});


test('successful updater does not reveal the old menu while the new document is loading',async({page})=>{
 let applied=false,realInstance='',releaseReload,notifyReload,closed=0;
 const hold=new Promise(resolve=>{releaseReload=resolve}),reloadStarted=new Promise(resolve=>{notifyReload=resolve});
 await page.exposeFunction('recordOldUpdaterCoverClose',()=>{closed++});
 await page.route('**/api/update/status',r=>r.fulfill({json:{version:'fixture',instance:applied?realInstance:'old-fixture',supervised:true,updating:false}}));
 await page.route('**/api/update/check',r=>r.fulfill({json:{version:'fixture',branch:'fixture',head:'a'.repeat(40),target:'b'.repeat(40),behind:1,available:true,supervised:true}}));
 await page.route('**/api/update/apply',r=>{applied=true;return r.fulfill({json:{instance:'old-fixture',restarting:true}})});
 await page.goto('/');realInstance=await page.locator('meta[name="starlight-instance"]').getAttribute('content');
 await page.route(page.url(),async r=>{if(applied&&r.request().isNavigationRequest()){notifyReload();await hold}await r.continue()});
 await page.locator('.header-actions [data-panel="settings"]').click();await page.getByRole('button',{name:'Проверить обновления',exact:true}).click();
 const apply=page.getByRole('button',{name:'Обновить и перезапустить',exact:true});await expect(apply).toBeEnabled();
 await page.evaluate(()=>{const loader=document.getElementById('starlight-loading');new MutationObserver(records=>{if(records.some(r=>r.oldValue!==null)&&!loader.open)window.recordOldUpdaterCoverClose()}).observe(loader,{attributes:true,attributeFilter:['open'],attributeOldValue:true})});
 page.once('dialog',d=>d.accept());await apply.click();
 try{await reloadStarted;await page.waitForTimeout(200);expect(closed).toBe(0)}finally{releaseReload()}
 await page.waitForLoadState('domcontentloaded');await expect(page.locator('#panel')).toBeHidden();await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('starlight-updater-handoff-v1'))).toBeNull();
});


test('updater preserves falling stars and adds a separate quiet silver sky with motion settings',async({page})=>{
 let release;const held=new Promise(resolve=>{release=resolve});
 await page.route('**/api/update/status',r=>r.fulfill({json:{version:'fixture',instance:'old',supervised:true,updating:false}}));
 await page.route('**/api/update/check',async r=>{await held;return r.fulfill({json:{version:'fixture',branch:'fixture',head:'a'.repeat(40),target:'b'.repeat(40),behind:1,available:true,supervised:true}})});
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();
 const loader=page.locator('#starlight-loading'),star=loader.locator('.updater-star').first(),falling=loader.locator('.loading-star').first();
 await page.getByRole('button',{name:'Проверить обновления',exact:true}).click();
 try{
  await expect(loader).toBeVisible();await expect(loader).toHaveAttribute('data-sky','updater');
  await expect(star).toHaveCSS('animation-name','starlight-updater-twinkle');
  await expect(star).toHaveCSS('transform','none');
  await expect(falling).toHaveCSS('animation-name','silver-fall');
  expect(await falling.evaluate(n=>getComputedStyle(n,'::before').display)).not.toBe('none');
  expect(await loader.locator('.updater-star').count()).toBe(12);
  expect(await loader.locator('.loading-star').count()).toBe(12);
  await page.emulateMedia({reducedMotion:'reduce'});await expect(star).toHaveCSS('animation-name','none');await expect(falling).toHaveCSS('animation-name','none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  const prior=await page.evaluate(()=>{const value=document.body.dataset.motion;document.body.dataset.motion='off';return value??null});
  await expect(star).toHaveCSS('animation-name','none');await expect(falling).toHaveCSS('animation-name','none');
  await page.evaluate(v=>{if(v===null)delete document.body.dataset.motion;else document.body.dataset.motion=v},prior);
 }finally{release()}
 await expect(loader).toBeHidden();await expect(loader).not.toHaveAttribute('data-sky','updater');
 await page.evaluate(async()=>{const {beginLoading}=await import('/loading.js');window.testNormalLoader=beginLoading('Other operation')});
 try{await expect(loader).toBeVisible();await expect(loader).not.toHaveAttribute('data-sky','updater');await expect(star).toBeHidden();await expect(falling).toHaveCSS('animation-name','silver-fall')}
 finally{await page.evaluate(()=>window.testNormalLoader.end())}
 await expect(loader).toBeHidden();
});

test('Lyric of the Stars presentation preference is independent and persists',async({page})=>{
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();
 const checkbox=page.locator('.poetic-streaming-preference input');
 await expect(checkbox).not.toBeChecked();await checkbox.check();await expect(checkbox).toBeChecked();
 await page.reload();await page.locator('.header-actions [data-panel="settings"]').click();
 await expect(checkbox).toBeChecked();await checkbox.uncheck();await expect(checkbox).not.toBeChecked();
});

test('Awakening displays independent local model readiness below its switch',async({page})=>{
 let calls=0,state={e5:'ready',bge:'loading'};
 const actual=await page.request.get('/api/awakening/status',{headers:{'X-Starlight-Import':'1'}});expect(actual.ok()).toBeTruthy();expect(await actual.json()).toEqual(expect.objectContaining({e5:expect.any(String),bge:expect.any(String)}));
 await page.route('**/api/awakening/status*',r=>{calls++;return r.fulfill({json:state})});
 await page.goto('/');await openLegacyArchive(page);
 await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Awakening readiness fixture');
 await page.locator('#narrative-text').fill('The harbor was quiet.');
 await page.locator('#narrative-confirm').click();
 await expect(page.locator('.message .body')).toHaveText('The harbor was quiet.');
 await page.locator('.header-actions [data-panel="settings"]').click();
 await page.locator('#panel-content').getByRole('button',{name:/Chronicle · Anima/}).click();
 const line=page.locator('.awakening-readiness');
 await expect(line).toHaveText(/E5 · готов.*BGE · загрузка/);
 const order=await line.evaluate(e=>e.previousElementSibling?.textContent);expect(order).toContain('Astral Awakening');
 expect(calls).toBeGreaterThan(0);
 state={e5:'unavailable',bge:'ready'};
 await expect(line).toHaveText(/E5 · недоступен.*BGE · готов/,{timeout:15000});
 expect(calls).toBeGreaterThan(1);
 const settledCalls=calls;await page.locator('#panel-close').click();
 await page.locator('#panel-content').getByRole('button',{name:/Chronicle · Anima/}).click();
 await expect(line).toHaveText(/E5 · недоступен.*BGE · готов/);
 expect(calls).toBe(settledCalls);
 state={e5:'ready',bge:'ready'};
 await page.locator('#panel-content').getByRole('button',{name:'Проверить модели',exact:true}).click();
 await expect(line).toHaveText(/E5 · готов.*BGE · готов/);
 expect(calls).toBe(settledCalls+1);
});

test('Scene Finder groups lineage across cursor pages and keeps alternate branch destinations',async({page})=>{
 const rootId='a'.repeat(32),branchId='b'.repeat(32),branch2Id='c'.repeat(32),independentId='d'.repeat(32);
 const hit=(story,title,index,sharedKey,snippet,lineageId=rootId,lineageTitle='Fixture Original')=>({story,title,revision:1,index,sharedKey,snippet,lineageId,lineageTitle,role:'assistant',name:'Narrator',highlight:{start:0,length:7}});
 const first=Array.from({length:40},(_,i)=>hit(rootId,'Fixture Original',i,'key-'+i,'Fixture '+i));
 const duplicate=hit(branchId,'Branch One',0,'key-0','Fixture 0');
 const variant=hit(branchId,'Branch One',1,'changed-key','Fixture changed version');
 const secondDuplicate=hit(branch2Id,'Branch Two',0,'key-0','Fixture 0');
 const independent=hit(independentId,'Independent chat',0,'key-0','Fixture 0',independentId,'Independent chat');
 let calls=[],jumped=[];
 await page.route('**/api/stories/search',async route=>{
  const {cursor,limit}=route.request().postDataJSON();calls.push({cursor,limit});
  const payload=cursor==='page-2'?{hits:[duplicate,variant,independent],next:'page-3'}:cursor==='page-3'?{hits:[secondDuplicate],next:null}:{hits:first,next:'page-2'};
  await route.fulfill({json:{...payload,visited:payload.hits.length,indexed:0,errors:[]}});
 });
 // A changed revision must still be refused rather than opening a stale result.
 for(const id of [branchId,branch2Id])await page.route('**/api/stories/'+id,route=>{jumped.push(id);return route.fulfill({json:{revision:2}})});
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="search"]').click();
 const finder=page.locator('.scene-finder'),groups=finder.locator('.scene-group');
 await finder.getByLabel('Фраза Scene Finder').fill('Fixture');await finder.getByRole('button',{name:'Найти',exact:true}).click();
 await expect(finder.locator('.library-status')).toContainText('Найдено 40 сообщений');
 await expect(groups).toHaveCount(1);await expect(groups.first().locator('summary').first()).toContainText('Fixture Original');
 await expect(groups.first().locator('.scene-hit')).toHaveCount(0);await groups.first().locator('summary').first().click();
 await expect(groups.first().locator('.scene-hit')).toHaveCount(40);
 await finder.getByRole('button',{name:'Показать ещё',exact:true}).click();
 await expect(finder.locator('.library-status')).toContainText('Найдено 42 сообщений');
 await expect(finder.locator('.library-status')).toContainText('поиск завершён');await expect(groups).toHaveCount(2);
 expect(calls).toEqual([{cursor:null,limit:40},{cursor:'page-2',limit:40},{cursor:'page-3',limit:40}]);
 const original=groups.filter({hasText:'Fixture Original'}),other=groups.filter({hasText:'Independent chat'});
 await expect(original.locator('.scene-group-count')).toHaveText('41 сообщ.');await expect(other.locator('.scene-group-count')).toHaveText('1 сообщ.');
 // Shared prefix appears once. Its branch destinations remain available.
 await expect(original.locator('.scene-hit')).toHaveCount(40);
 const shared=original.locator('.scene-hit').first();await expect(shared.locator('.scene-snippet')).toHaveText('Fixture 0');
 await shared.locator('.scene-occurrences summary').click();
 await expect(shared.getByRole('button',{name:'Branch One · #1'})).toBeVisible();
 await expect(shared.getByRole('button',{name:'Branch Two · #1'})).toBeVisible();
 await shared.getByRole('button',{name:'Branch Two · #1'}).click();
 await expect(finder.locator('.library-status')).toContainText('История изменилась');expect(jumped).toEqual([branch2Id]);
 await original.getByRole('button',{name:'Сообщения ›',exact:true}).click();
 await expect(original.locator('.scene-hit')).toHaveCount(1);
 await expect(original.locator('.scene-hit h3')).toHaveText('Ветка: Branch One');
 await expect(original.locator('.scene-snippet')).toHaveText('Fixture changed version');
 await original.getByRole('button',{name:'К сообщению',exact:true}).click();
 await expect.poll(()=>jumped).toEqual([branch2Id,branchId]);
 // The same text in an unrelated chat is not merged, and collapsed groups free the card DOM.
 await other.locator('summary').first().click();await expect(original.locator('.scene-hit')).toHaveCount(0);
 await expect(other.locator('.scene-snippet')).toHaveText('Fixture 0');
 // New search clears prior grouping, deduplication and destination state.
 calls=[];await finder.getByRole('button',{name:'Найти',exact:true}).click();await expect(groups).toHaveCount(1);await expect(finder.locator('.library-status')).toContainText('Найдено 40 сообщений');
});

test('Scene Finder negative search can stop between cursor pages; index reports exact-only blocks',async({page})=>{
 let requests=0;
 await page.route('**/api/stories/search',async route=>{
  const {mode,cursor}=route.request().postDataJSON();requests++;
  if(mode==='index')return route.fulfill({json:{hits:[],next:null,visited:64,indexed:0,unindexed:64,errors:[]}});
  // Keep many negative pages available; Stop must cancel instead of holding UI indefinitely.
  await new Promise(resolve=>setTimeout(resolve,100));
  try{await route.fulfill({json:{hits:[],next:String(Number(cursor??0)+1),visited:300,indexed:0,errors:[]}})}catch{}
 });
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="search"]').click();
 const finder=page.locator('.scene-finder');
 await finder.getByLabel('Фраза Scene Finder').fill('Missing fixture');await finder.getByRole('button',{name:'Найти',exact:true}).click();
 await expect.poll(()=>requests).toBeGreaterThan(0);
 await finder.getByRole('button',{name:'Остановить',exact:true}).click();
 await expect(finder.locator('.library-status')).toContainText('Поиск остановлен');
 const stopped=requests;await page.waitForTimeout(250);expect(requests).toBe(stopped);
 await finder.getByRole('button',{name:'✧ Индексировать всю библиотеку',exact:true}).click();
 await expect(finder.locator('.library-status')).toContainText('без индекса 64 (доступны поиску)');
 await expect(finder.locator('.library-status')).toContainText('индекс готов');
});

test('Scene Finder bounds chat pages and does not infer shared messages from incomplete metadata',async({page})=>{
 const oldHit=(story,index)=>({story,title:'Chat '+story,revision:1,index,sharedKey:'unverified-key',snippet:'Same snippet',role:'assistant',name:'Narrator'});
 const first=[oldHit('story-0',0),oldHit('story-0',1),...Array.from({length:38},(_,i)=>oldHit('story-'+(i+1),0))];
 const last=[oldHit('story-39',0),oldHit('story-40',0),oldHit('story-41',0)];
 await page.route('**/api/stories/search',route=>{const next=route.request().postDataJSON().cursor,items=next?last:first;return route.fulfill({json:{hits:items,next:next?null:'second',visited:items.length,indexed:0,errors:[]}})});
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="search"]').click();
 const finder=page.locator('.scene-finder'),groups=finder.locator('.scene-group');
 await finder.getByLabel('Фраза Scene Finder').fill('Same');await finder.getByRole('button',{name:'Найти',exact:true}).click();
 await expect(finder.locator('.library-status')).toContainText('Найдено 40 сообщений');
 await expect(groups).toHaveCount(39);await expect(groups.first().locator('.scene-group-count')).toHaveText('2 сообщ.');
 await finder.getByRole('button',{name:'Показать ещё',exact:true}).click();await expect(finder.locator('.library-status')).toContainText('Найдено 43 сообщений · чатов 42');
 await expect(groups).toHaveCount(40);
 await finder.getByRole('button',{name:'Следующие ›',exact:true}).click();await expect(groups).toHaveCount(2);
 await expect(groups.first().locator('.scene-group-title')).toHaveText('Chat story-40');
 await finder.getByRole('button',{name:'‹ Предыдущие',exact:true}).click();await expect(groups).toHaveCount(40);
});

test('updater names active work and explains safe search cancellation without bypassing a save',async({page})=>{
 let blocking=true;
 await page.route('**/api/update/status',r=>r.fulfill({json:{version:'fixture',instance:'old',supervised:true,updating:false,operations:{blocking:[{label:'Автосохранение черновика',count:1,seconds:5}],searches:0,passive:1}}}));
 await page.route('**/api/update/check',r=>r.fulfill({json:{version:'fixture',instance:'old',branch:'fixture',supervised:true,available:true,head:'a'.repeat(40),target:'b'.repeat(40),behind:1,operations:{blocking:blocking?[{label:'Автосохранение черновика',count:1,seconds:5}]:[],searches:1,passive:0}}}));
 await page.route('**/api/update/apply',r=>r.fulfill({status:409,json:{error:'Обновление пока невозможно: Автосохранение черновика (5 с). Заверши операции и повтори.'}}));
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();
 const updater=page.locator('.updater-card');
 await expect(updater.getByRole('status')).toContainText('Сейчас выполняется: Автосохранение черновика');
 await updater.getByRole('button',{name:'Проверить обновления'}).click();await expect(updater.getByRole('status')).toContainText('Автосохранение черновика');
 page.once('dialog',d=>d.accept());await updater.getByRole('button',{name:'Обновить и перезапустить'}).click();
 await expect(updater.getByRole('status')).toContainText('Обновление пока невозможно: Автосохранение черновика');
 blocking=false;await updater.getByRole('button',{name:'Проверить обновления'}).click();
 await expect(updater.getByRole('status')).toContainText('Поиск будет остановлен перед обновлением.');
});

test('Observatory report guides distinguish numerical diagnostics from private content',async({page})=>{
 await page.goto('/');
 const story='a'.repeat(32),audit='1700000000000-aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 const row={id:audit,story,model:'fixture',protocol:'openai',mode:'send',status:'saved',startedAt:1700000000000,usage:{prompt_tokens:100},shape:{parameters:{},roles:{user:1}}};
 await page.route('**/api/observatory?story=*',route=>route.fulfill({json:{retained:1,rows:[row],totals:{},payloadAvailable:true,payloadId:audit}}));
 await page.route('**/api/observatory/payload?story=*',route=>route.fulfill({json:{id:audit,body:'{"messages":[{"role":"user","content":"Fixture"}]}',protocol:'openai'}}));
 await page.route('**/api/stories/'+story,route=>route.fulfill({json:{id:story,title:'Fixture'}}));
 await page.route('**/api/memory-delivery?*',route=>route.fulfill({json:{delivery:null}}));
 let providerCalls=0;await page.route('**/api/generate*',route=>{providerCalls++;return route.abort()});
 await page.evaluate(async id=>{const {mountObservatory}=await import('/observatory.js');const host=document.createElement('dialog');host.id='guide-test';document.body.append(host);host.showModal();await mountObservatory(host,{id,revision:1})},story);
 const panel=page.locator('#guide-test');await panel.locator('.obs-request > summary').click();await expect(panel.locator('[data-report="request"]')).toContainText('рекапа');
 await panel.locator('.obs-advanced > summary').click();await panel.locator('.obs-advanced details > summary').click();await expect(panel.locator('[data-report="ab"]')).toContainText('Текущие настройки не доказывают прошлое');
 await expect(panel.locator('[data-report="journal"]')).toContainText('Цена зависит');await panel.locator('.obs-exports > summary').click();
 for(const key of ['cache','http'])await expect(panel.locator('[data-report="'+key+'"]')).toContainText('ИИ поможет');
 await panel.getByRole('button',{name:'Показать последний payload',exact:true}).click();await expect(panel.locator('[data-report="payload"]')).toContainText('Проверь перед передачей');
 await expect(panel.locator('[data-report="raw"]')).toContainText('Проверь файл');
 await page.evaluate(async ({story,audit})=>{const {openPromptView}=await import('/observatory.js');openPromptView({id:story,revision:1},{auditId:audit},()=>({id:story,revision:1}));},{story,audit});
 await expect(page.locator('#quick-prompt-view [data-report="prompt"]')).toContainText('Содержит приватный текст');await page.locator('#quick-prompt-view').getByRole('button',{name:'Закрыть',exact:true}).click();
 await page.evaluate(async story=>{const {openMemoryDelivery}=await import('/observatory.js');openMemoryDelivery({id:story,revision:1},{id:0,valid:[0],chosen:0,model:'fixture'},'b'.repeat(32))},story);
 await expect(page.locator('#memory-delivery [data-report="swipes"]')).toContainText('скрытую память');expect(providerCalls).toBe(0);
});

test('Spectrum automation is discoverable only in Atlas, with isolated tools and no ordinary chat clutter',async({page})=>{
 await page.goto('/');
 const content=page.locator('#panel-content');
 let variableReads=0;
 page.on('request',r=>{if(new URL(r.url()).pathname==='/api/variables/global')variableReads++});
 await expect(page.locator('[data-shortcut="automation"],[data-panel="automation"]')).toHaveCount(0);
 await expect(page.locator('#quick-replies-toggle')).toBeHidden();
 await page.locator('.header-actions [data-panel="settings"]').click();
 await expect(content.locator('[data-section-key="automation"]')).toHaveCount(1);
 await content.locator('[data-section-key="regex"]').click();
 await expect(page.locator('#panel-title')).toHaveText('Regex Studio');
 await expect(content.locator('.regex-studio')).toBeVisible();
 await expect(content.locator('.variable-studio,.quick-reply-studio')).toHaveCount(0);
 expect(variableReads).toBe(0);
 await page.locator('#panel-orbit-close').click();
 await content.locator('[data-section-key="automation"]').click();
 await expect(page.locator('#panel-title')).toHaveText('Spectrum · Макросы и автоматизация');
 await expect(content.locator(':scope > details > summary')).toHaveText([
  '✧ Macros & Variables','✧ Quick Replies & Commands','✧ Celestial Workshop · STscript','✧ Celestial Library','✧ Cognitive Tools · Function Calling'
 ]);
 await expect(content.locator(':scope > details[open]')).toHaveCount(0);
 expect(variableReads).toBe(0);
 await content.locator('.variable-studio > summary').click();
 await expect(content.locator('.variable-studio')).toHaveAttribute('open','');
 await expect(content.getByText('Global Variables · библиотека',{exact:true})).toBeAttached();
 await expect(content.getByRole('button',{name:'＋ Переменная'})).toBeVisible();
 expect(variableReads).toBe(1);
 await content.getByText('Native Macros · справочник',{exact:true}).click();
 await expect(content.locator('.variable-reference[open]')).toContainText('{{char}} · {{user}} · {{original}} · {{lastMessage}}');
 await content.locator('.variable-studio > summary').click();
 await content.locator('.quick-reply-studio > summary').click();
 await expect(content.getByRole('button',{name:'Импорт ST Quick Replies'})).toBeVisible();
 await content.locator('.quick-reply-studio > summary').click();
 await content.getByText('✧ Celestial Workshop · STscript',{exact:true}).click();
 await content.getByLabel('STscript',{exact:true}).fill('/pass Hello | /echo');
 await content.getByRole('button',{name:'Выполнить в песочнице'}).click();
 await expect(content.locator('details').filter({has:page.getByLabel('STscript',{exact:true})}).locator(':scope > pre.panel-note')).toContainText('Hello');
 await content.getByText('✧ Celestial Workshop · STscript',{exact:true}).click();
 await content.getByText('✧ Cognitive Tools · Function Calling',{exact:true}).click();
 await expect(content.getByLabel('Разрешить инструменты в текущем чате')).toBeDisabled();
 expect(await content.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBeTruthy();
 await page.locator('#panel-close').click();
 await page.evaluate(()=>document.dispatchEvent(new Event('starlight:quick-reply-settings')));
 await expect(page.locator('#panel-title')).toHaveText('Spectrum · Макросы и автоматизация');
});

test('unified memory and annotation chest are permanent and survive reopening without changing shared settings',async({page})=>{
 await page.goto('/');await openLegacyArchive(page);
 await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Unified allocator fixture');
 await page.locator('#narrative-text').fill('A quiet scene.');await page.locator('#narrative-confirm').click();
 await expect(page.locator('.message .body')).toHaveText('A quiet scene.');
 const story=await page.evaluate(async()=>(await import('/narrative.js')).currentStory());
 const shared=await (await page.request.get('/api/chronicle/settings',{headers:{'X-Starlight-Import':'1'}})).json();
 const assertPermanent=async()=>{
  const memory=page.locator('#panel-content .memory-view'),drawer=memory.locator('details').filter({has:page.getByText('Расширенные настройки',{exact:true})}).first();
  await drawer.locator(':scope > summary').click();await drawer.getByText('✧ Eternal Memory',{exact:true}).click();
  await expect(memory.getByText(/Шкатулка аннотаций. Штатная часть/)).toBeVisible();
  await expect(memory.getByText(/Единый отбор памяти. При включённом/)).toBeVisible();
  await expect(memory.getByRole('checkbox',{name:/Единый отбор памяти|Шкатулка аннотаций/})).toHaveCount(0);
  await expect(memory.getByText('unified is not defined',{exact:true})).toHaveCount(0);
  await expect(memory.getByText('✧ Подробности памяти · Genesis / Anima',{exact:true})).toBeVisible();
  const response=await page.request.get('/api/stories/'+story.id+'/memory',{headers:{'X-Starlight-Import':'1'}});expect(response.ok()).toBe(true);const data=await response.json();
  expect(data.memory.sharedAllocatorEnabled).toBe(true);expect(data.memory.prevolumeNotesEnabled).toBe(true);
 };
 await page.locator('.header-actions [data-panel="settings"]').click();
 await page.locator('#panel-content').getByRole('button',{name:/Chronicle · Anima/}).click();
 await assertPermanent();
 await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();
 await expect(page.locator('#panel-title')).toHaveText('Silver Control Atlas');
 await page.locator('#panel-content').getByRole('button',{name:/Chronicle · Anima/}).click();
 await assertPermanent();
 expect(await (await page.request.get('/api/chronicle/settings',{headers:{'X-Starlight-Import':'1'}})).json()).toEqual(shared);
});

test('shadow search keys opt-in is story-local and diagnostic export triggers no generation',async({page})=>{
 await page.goto('/');await openLegacyArchive(page);
 await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Shadow keys fixture');
 await page.locator('#narrative-text').fill('A quiet scene.');await page.locator('#narrative-confirm').click();
 let paid=0;
 await page.route('**/api/generate',route=>{paid++;return route.abort()});
 await page.locator('.header-actions [data-panel="settings"]').click();
 await page.locator('#panel-content').getByRole('button',{name:/Chronicle · Anima/}).click();
 const memory=page.locator('#panel-content .memory-view'),drawer=memory.locator('details').filter({has:page.getByText('Расширенные настройки',{exact:true})}).first();
 const reveal=async()=>{await drawer.locator(':scope > summary').click();await drawer.getByText('✧ Eternal Memory',{exact:true}).click()};
 await reveal();
 const toggle=memory.getByRole('checkbox',{name:'✧ Теневые ключи · проверка',exact:true});
 const unified=memory.getByRole('checkbox',{name:'✧ Единый отбор памяти · эксперимент',exact:true});
 const story=await page.evaluate(async()=>(await import('/narrative.js')).currentStory());
 const assertUnified=async()=>{await expect(unified).toHaveCount(0);const response=await page.request.get('/api/stories/'+story.id+'/memory',{headers:{'X-Starlight-Import':'1'}});expect(response.ok()).toBe(true);const data=await response.json();expect(data.memory.sharedAllocatorEnabled).toBe(true);expect(data.memory.prevolumeNotesEnabled).toBe(true)};
 await expect(toggle).not.toBeChecked();await toggle.check();
 await expect(memory.getByText('✧ Теневой сбор включён',{exact:true})).toBeVisible();
 await assertUnified();
 const save=page.waitForEvent('download');await memory.getByRole('button',{name:'Скачать теневые ключи',exact:true}).click();
 const download=await save;
 expect(download.suggestedFilename()).toBe('starlight-shadow-keys.json');
 const {readFile}=await import('node:fs/promises');
 const file=JSON.parse(await readFile(await download.path(),'utf8'));
 expect(file.version).toBe(1);expect(file.records).toEqual([]);
 await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();
 await page.locator('#panel-content').getByRole('button',{name:/Chronicle · Anima/}).click();
 await reveal();await expect(toggle).toBeChecked();
 await toggle.uncheck();await expect(memory.getByText('✧ Теневой сбор выключен',{exact:true})).toBeVisible();
 await assertUnified();expect(paid).toBe(0);
});

test('installed dictionaries are checked once across home, settings and Chronicle mounts, with manual recheck',async({page})=>{
 let checks=0,explicit=0;
 await page.route('**/api/linguistic-pack*',r=>{checks++;if(new URL(r.request().url()).searchParams.get('refresh')==='1')explicit++;return r.fulfill({json:{state:'ready',files:534,bytes:1000,running:false}})});
 await page.goto('/');await expect.poll(()=>checks).toBe(1);
 const menu=page.locator('.header-actions [data-panel="settings"]');
 for(let i=0;i<2;i++){await menu.click();await expect(page.locator('#panel .updater-card')).toBeVisible();await expect(page.locator('#panel .linguistic-pack-card')).toHaveCount(0);await page.locator('#panel-close').click();}
 // The same component is mounted by the Chronicle and general settings.
 await page.evaluate(async()=>{const {mountLinguisticInstall}=await import('/linguistic-install.js');const h=document.createElement('div');h.id='dictionary-fixture';document.body.append(h);await mountLinguisticInstall(h);await mountLinguisticInstall(h)});
 const panels=page.locator('#dictionary-fixture .linguistic-pack-card');await expect(panels).toHaveCount(2);await expect(panels.first()).toContainText('Словари установлены');
 expect(checks).toBe(1);
 await panels.first().getByRole('button',{name:'Повторить проверку'}).click();await expect.poll(()=>explicit).toBe(1);expect(checks).toBe(2);
});

test('a stalled update check can be cancelled without waiting for the server or enabling apply',async({page})=>{
 let release,seen;const entered=new Promise(r=>seen=r),hold=new Promise(r=>release=r);
 await page.route('**/api/update/status',r=>r.fulfill({json:{version:'fixture',instance:'old',supervised:true,updating:false}}));
 await page.route('**/api/update/check',async r=>{seen();await hold;await r.fulfill({json:{version:'fixture',instance:'old',supervised:true,branch:'dev',head:'a'.repeat(40),target:'b'.repeat(40),behind:1,available:true,blocked:null}}).catch(()=>{})});
 try{
  await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();
  const check=page.getByRole('button',{name:'Проверить обновления',exact:true});await check.click();await entered;
  const cancel=page.getByRole('button',{name:'Отменить проверку',exact:true});await expect(cancel).toBeVisible();await cancel.click();
  await expect(page.locator('#starlight-loading')).toBeHidden();
  await expect(check).toBeEnabled();await expect(page.getByRole('button',{name:'Обновить и перезапустить',exact:true})).toBeDisabled();
  await expect(page.getByText('Проверка отменена. Код не изменён.',{exact:true})).toBeVisible();
 }finally{release()}
});

test('Observatory controls appear while the journal is stalled and refresh recovers',async({page})=>{
 await page.goto('/');
 let causeReply,first=true;
 const gate=new Promise(resolve=>{causeReply=resolve});
 await page.route('**/api/observatory?story=*',async route=>{
  if(first){first=false;await gate;}
  try{await route.fulfill({json:{retained:0,rows:[],totals:{}}})}catch{}
 });
 await page.locator('#orbit-toggle').click();
 await page.locator('#orbit-menu button.arcana-action[data-panel="observatory"]').click();
 const obs=page.locator('.obs-view');
 await expect(obs.getByRole('button',{name:'↻ Обновить',exact:true})).toBeVisible();
 await expect(obs.getByText('Чтение локального журнала…',{exact:true})).toBeVisible();
 await expect(obs.locator('.obs-exports > summary')).toBeVisible();
 await obs.getByRole('button',{name:'↻ Обновить',exact:true}).click();
 await expect(obs.locator('.obs-history')).toBeVisible();
 causeReply();
 await expect(obs.getByText('Чтение локального журнала…',{exact:true})).toHaveCount(0);
});

test('saved request usage is visible before a stalled historical snapshot returns',async({page})=>{
 await page.goto('/');
 let release;
 const gate=new Promise(resolve=>{release=resolve});
 await page.route('**/api/observatory/record?audit=*',async route=>{
  await gate;try{await route.fulfill({json:{id:'fixture',status:'saved',usage:{completion_tokens:6354,reasoning_tokens:75}}})}catch{}
 });
 await page.evaluate(async()=>{
  const {openMessageItemization}=await import('/observatory.js');
  openMessageItemization({id:9,model:'gemini-4-carbon',auditId:'fixture',usage:{completion_tokens:6354,reasoning_tokens:75}});
 });
 const d=page.locator('#message-itemization');
 await expect(d.getByText('Расход из сохранённого сообщения.',{exact:false})).toBeVisible();
 await expect(d.getByText((6354).toLocaleString('ru-RU'),{exact:true})).toBeVisible();
 await expect(d.getByText('75',{exact:true})).toBeVisible();
 release();
 await expect(d.getByText('Исторический снимок выбранного запроса.',{exact:false})).toBeVisible();
});
