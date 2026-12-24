import {seedFixtures,closePanels,openLegacyArchive} from './fixtures.mjs';
import {test,expect} from '@playwright/test';
const settings=async page=>{await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="appearance"]').click()};
const close=page=>page.getByRole('button',{name:'Закрыть меню',exact:true}).click();
async function firstPost(page){await expect(page.locator('#panel')).toBeHidden();await expect(page.locator('body')).toHaveAttribute('data-reader','open');await expect(page.locator('#first')).toBeEnabled();await page.locator('#orbit-toggle').click();await page.locator('#first').click();await expect(page.locator('.message[data-id="0"]')).toBeVisible()}
test('Horizon and desktop workspace, Astral Orbit and portable profiles',async({page})=>{
 await page.goto('/');await expect(page.locator('body')).toHaveAttribute('data-layout','horizon');await expect(page.locator('.rail')).toBeHidden();
 await page.locator('#orbit-toggle').click();await expect(page.locator('#orbit-menu')).toBeVisible();
 await page.locator('#orbit-menu').getByRole('button',{name:'Референсы'}).click();await expect(page.locator('#panel-title')).toHaveText('Celestial Gallery');await close(page);
 await settings(page);await page.getByLabel('Рабочее пространство').selectOption('workspace');await expect(page.locator('body')).toHaveAttribute('data-layout','workspace');
 await page.getByRole('slider',{name:'Промежуток между сообщениями'}).fill('18');await page.getByLabel('Название темы',{exact:true}).fill('Silver custom');await page.getByRole('button',{name:'Сохранить как новую',exact:true}).click();
 await page.getByLabel('Рабочее пространство').selectOption('horizon');await page.getByLabel('Сохранённые темы').selectOption({label:'Silver custom'});await page.getByRole('button',{name:'Применить',exact:true}).click();await expect(page.locator('body')).toHaveAttribute('data-layout','workspace');
 await page.getByLabel('Импорт темы',{exact:true}).setInputFiles({name:'theme.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schema:1,type:'starlight-theme',theme:{layout:'horizon',size:21,gap:16}}))});
 await expect(page.locator('body')).toHaveAttribute('data-layout','horizon');await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--prose-size').trim())).toBe('21px');
 await close(page);await page.reload();await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--message-gap').trim())).toBe('16px');
});
test('Grimoire covers, actual message portraits and independent story appearance',async({page})=>{
 await page.goto('/');await openLegacyArchive(page);await seedFixtures(page);
 await page.getByLabel('Поиск в библиотеке').fill('[ДЕМО] Серебряный маяк');
 const card=page.locator('.working-list article').filter({has:page.getByRole('heading',{name:'[ДЕМО] Серебряный маяк',exact:true})});
 await expect(card.locator('.grimoire-cover-image')).toBeVisible();await card.getByRole('button',{name:'Открыть историю',exact:true}).click();
 await firstPost(page);await expect(page.locator('.message[data-id="0"] .message-portrait')).toBeVisible();
 await settings(page);await page.getByRole('button',{name:'Для этого чата',exact:true}).click();
 await page.getByLabel('Фон',{exact:true}).selectOption('forest');await expect(page.locator('body')).toHaveAttribute('data-background','forest');await close(page);
 await page.locator('#cancel').click();await expect(page.locator('body')).toHaveAttribute('data-background','moonlight');
 await openLegacyArchive(page);await page.getByLabel('Поиск в библиотеке').fill('[ДЕМО] Серебряный маяк');await card.getByRole('button',{name:'Открыть историю',exact:true}).click();await expect(page.locator('body')).toHaveAttribute('data-background','forest');await firstPost(page);await expect(page.locator('.message[data-id="0"] .message-portrait')).toBeVisible();
 await settings(page);await page.getByRole('button',{name:'Для всех чатов',exact:true}).click();await expect(page.locator('body')).toHaveAttribute('data-background','moonlight');
});
for(const width of [320,360,390,430])test('Horizon narrow orbit and keyboard geometry '+width,async({page})=>{
 await page.setViewportSize({width,height:720});await page.goto('/');await page.locator('#orbit-toggle').click();await expect(page.locator('#orbit-menu')).toBeVisible();expect(await page.locator('#orbit-menu').evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0})).toBeTruthy();
 await page.locator('#orbit-toggle').click();await page.setViewportSize({width,height:420});expect(await page.locator('#viewport').evaluate(e=>e.clientHeight)).toBeGreaterThan(40);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});

test('mobile polish: clean composer and tarot ornaments',async({page})=>{
 await page.setViewportSize({width:390,height:720});await page.goto('/');await openLegacyArchive(page);await seedFixtures(page);
 await page.getByLabel('Поиск в библиотеке').fill('[ДЕМО] Театр стеклянных звёзд');
 await page.locator('.working-list article').filter({has:page.getByRole('heading',{name:'[ДЕМО] Театр стеклянных звёзд',exact:true})}).getByRole('button',{name:'Открыть историю',exact:true}).click();
 await firstPost(page);const card=page.locator('.message[data-id="0"] .tarot-card');await expect(card).toBeVisible();
 expect(await card.evaluate(e=>{const r=e.getBoundingClientRect();return Math.abs(r.height/r.width-144/92)<.05})).toBeTruthy();
 expect(await card.evaluate(e=>getComputedStyle(e,'::after').backgroundImage)).toContain('data:image/svg+xml');
 await expect(page.locator('#narrative-tools')).toBeHidden();await expect(page.locator('.reader-footer')).toBeHidden();await expect(page.locator('#composer-status')).toBeHidden();
 await page.locator('#orbit-toggle').click();await expect(page.locator('#narrative-tools')).toBeVisible();await page.locator('#orbit-toggle').click();
 await settings(page);await page.getByRole('slider',{name:'Верхний фейд чата'}).fill('24');await page.getByRole('slider',{name:'Нижний фейд чата'}).fill('0');await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--edge-fade-top').trim())).toBe('24px');await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--edge-fade-bottom').trim())).toBe('0px');await close(page);
 await expect(page.locator('.message[data-id="0"] .post-tokens')).toContainText('recap: ≈');
});

test('chat portrait opens uncropped original and closes',async({page})=>{
 await page.goto('/');await openLegacyArchive(page);await seedFixtures(page);
 await page.getByLabel('Поиск в библиотеке').fill('[ДЕМО] Серебряный маяк');
 await page.locator('.working-list article').filter({has:page.getByRole('heading',{name:'[ДЕМО] Серебряный маяк',exact:true})}).getByRole('button',{name:'Открыть историю',exact:true}).click();
 await firstPost(page);const card=page.locator('.message[data-id="0"] .tarot-card');await card.click();await expect(page.locator('#portrait-dialog')).toBeVisible();
 await expect.poll(()=>page.locator('#portrait-full').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
 await expect.poll(()=>page.locator('#portrait-full').evaluate(img=>{const r=img.getBoundingClientRect();return Math.max(Math.abs(r.x+r.width/2-innerWidth/2),Math.abs(r.y+r.height/2-innerHeight/2))})).toBeLessThan(2);await expect(page.locator('#portrait-original')).toHaveAttribute('href',/\/api\/identity\/asset\//);
 const geometry=await page.locator('#portrait-dialog').evaluate(dialog=>{const img=dialog.querySelector('#portrait-full'),r=img.getBoundingClientRect(),b=dialog.querySelector('#portrait-close').getBoundingClientRect();return {ratio:Math.abs(r.width/r.height-img.naturalWidth/img.naturalHeight),closeVisible:b.top>=0&&b.left>=0&&b.right<=innerWidth&&b.bottom<=r.top+1}});expect(geometry.ratio).toBeLessThan(.02);expect(geometry.closeVisible).toBeTruthy();
 await page.getByRole('button',{name:'Закрыть портрет'}).click();await expect(page.locator('#portrait-dialog')).toBeHidden();
});

test('minimal reader header preserves navigation in the final ellipsis',async({page})=>{
 await page.setViewportSize({width:320,height:720});await page.goto('/');
 await expect(page.locator('.story-workspace .story-header,.story-workspace .toolbar')).toHaveCount(0);
 await expect(page.locator('.header-actions > button:visible').last()).toHaveAttribute('id','orbit-toggle');
 await page.locator('#orbit-toggle').click();await expect(page.locator('#orbit-menu')).toBeVisible();await expect(page.locator('#story-title')).toBeVisible();
 await expect(page.locator('#cancel')).toBeHidden();await expect(page.locator('#mode')).toBeVisible();
 await page.locator('#file').setInputFiles({name:'minimal.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes:'First'})+'\n'+JSON.stringify({mes:'Second'}))});
 await expect(page.locator('.message[data-id="0"] .body')).toHaveText('First');await expect(page.locator('#orbit-menu')).toBeHidden();
 await page.locator('#orbit-toggle').click();await page.locator('#last').click();await expect(page.locator('#orbit-menu')).toBeHidden();await expect(page.locator('.message[data-id="1"] .body')).toHaveText('Second');
});

test('Arcana Actions menu and unified glass composer at mobile width',async({page})=>{
 await page.setViewportSize({width:320,height:720});await page.goto('/');await page.locator('#orbit-toggle').click();
 await expect(page.locator('#orbit-menu .arcana-inner')).toBeVisible();await expect(page.locator('#orbit-menu .arcana-inner')).toHaveCSS('background-image',/data:image\/svg/);
 const cards=page.locator('#orbit-menu .arcana-action');const a=await cards.nth(0).boundingBox(),b=await cards.nth(1).boundingBox();expect(b.y).toBeGreaterThan(a.y);expect(Math.abs(b.x-a.x)).toBeLessThan(2);
 await page.keyboard.press('Escape');await expect(page.locator('#orbit-menu')).toBeHidden();await expect(page.locator('.composer')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');await expect(page.locator('#narrative-draft')).toHaveCSS('border-top-width','0px');await expect(page.locator('#quick-persona')).toBeDisabled();
});

test('glass new-story action and fitted title stay stable during busy state',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 await openLegacyArchive(page);
 const create=page.getByRole('button',{name:'＋ Новая история',exact:true});
 await expect(create).toHaveClass(/arcana-primary/);
 await expect.poll(()=>create.evaluate(e=>getComputedStyle(e,'::after').backgroundImage)).toContain('data:image/svg+xml');
 await create.click();const title='Обсерватория далёких зимних созвездий и серебряных комет';
 await page.locator('#narrative-name').fill(title);await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();
 const name=page.locator('#brand-name'),button=page.locator('#brand-title');
 await expect(name).toHaveText(title);await expect(button).toHaveAttribute('data-story','true');
 await expect.poll(()=>button.evaluate(e=>e.style.getPropertyValue('--fitted-title'))).not.toBe('');
 const before=await name.evaluate(e=>({font:getComputedStyle(e).fontSize,height:e.offsetHeight,width:e.offsetWidth}));
 await button.evaluate(e=>e.disabled=true);
 expect(await name.evaluate(e=>({font:getComputedStyle(e).fontSize,height:e.offsetHeight,width:e.offsetWidth}))).toEqual(before);
 await expect(name).toHaveCSS('text-overflow','ellipsis');
});

test('shared Astral Toggles preserve native checkbox state in appearance and connections',async({page})=>{
 await page.goto('/');await settings(page);
 const avatar=page.getByRole('checkbox',{name:'Аватары сообщений',exact:true});
 await expect(avatar).toHaveCSS('background-image',/data:image\/svg\+xml/);
 await expect(avatar).toHaveCSS('background-size','29px 17px');
 const was=await avatar.isChecked();await avatar.setChecked(!was);await expect(avatar).toHaveCSS('height','28px');await avatar.setChecked(was);
 await close(page);await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Модели',exact:true}).click();
 for(const label of ['Сервер без API-ключа']){
  const t=page.getByRole('checkbox',{name:label,exact:true});await expect(t).toHaveCSS('background-image',/data:image\/svg\+xml/);await expect(t).toHaveCSS('height','28px');
 }
 for(const label of ['Потоковая генерация','Запрашивать usage в SSE','Разрешить inline media'])await expect(page.getByRole('checkbox',{name:label,exact:true})).toHaveCount(0);
});

test('close chat, chat list, new chat and defs are adjacent final header controls, including mobile',async({page})=>{await page.setViewportSize({width:320,height:680});await page.goto('/');await expect(page.locator('.header-actions > #cancel')).toBeHidden();await expect(page.locator('.header-actions > #character-defs')).toBeHidden();await expect(page.locator('#orbit-menu #cancel')).toHaveCount(0);await expect(page.locator('#orbit-menu #character-defs')).toHaveCount(0);expect(await page.locator('.header-actions').evaluate(e=>[...e.children].filter(x=>x.tagName==='BUTTON').slice(-4).map(x=>x.id))).toEqual(['cancel','character-chats','character-new-chat','character-defs']);await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true)});

test('close button is contextual and disappears after reader closes',async({page})=>{await page.goto('/');await expect(page.locator('#cancel')).toBeHidden();await page.locator('#file').setInputFiles({name:'context.jsonl',mimeType:'text/plain',buffer:Buffer.from(JSON.stringify({mes:'Hello'}))});await expect(page.locator('#cancel')).toBeVisible();await expect(page.locator('#cancel')).toBeEnabled();await expect(page.locator('#character-defs')).toBeHidden();await page.locator('#cancel').click();await expect(page.locator('#cancel')).toBeHidden();await expect(page.locator('#character-defs')).toBeHidden()});

test('V welcomes readers on home without fictitious message metadata',async({page})=>{await page.addInitScript(()=>localStorage.setItem('starlight-gentle-wonders-v1',JSON.stringify({letters:false})));await page.goto('/');const welcome=page.locator('#canvas .demo-message');await expect(welcome.locator('.demo-author')).toHaveText('Ви');await expect(welcome.locator('.demo-winter-header')).toContainText('Тихий снегопад');await expect(welcome.locator('.demo-poem')).toBeVisible();await expect(welcome.locator('.manuscript-stat,.manuscript-recap,.demo-actions,.demo-header-temperature')).toHaveCount(0);await expect(page.locator('#story-title')).toHaveText('Silver Grimoire')});


test('workspace privacy is compact and panel rearrangement requires a long press',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Меню',exact:true}).click();
 const panel=page.locator('#panel');const master=panel.getByRole('checkbox',{name:'Включить Incognito',exact:true});await master.check();await expect(page.locator('body')).toHaveAttribute('data-incognito','on');await expect(panel.getByRole('button',{name:'Настройки Incognito'})).toHaveCount(0);await expect(panel.getByRole('checkbox',{name:'Маскировать в чате'})).toHaveCount(0);await expect(panel.locator('.workspace-incognito-advanced')).toHaveCount(0);await expect(page.locator('body')).toHaveAttribute('data-incognito-chat','off');await expect(panel.locator('.workspace-order')).toHaveCount(0);
 await close(page);await page.locator('#orbit-toggle').click();const orbit=page.locator('#orbit-menu .arcana-inner'),first=orbit.locator('button[data-panel="gallery"]'),next=orbit.locator('button[data-panel="arcana"]');await first.scrollIntoViewIfNeeded();const a=await first.boundingBox();await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.waitForTimeout(900);await page.mouse.up();await expect(orbit).toHaveClass(/panel-reordering/);await next.scrollIntoViewIfNeeded();const b=await next.boundingBox(),c=await first.boundingBox();await page.mouse.move(c.x+c.width/2,c.y+c.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height*.85,{steps:6});await page.mouse.up();await orbit.getByRole('button',{name:'Готово',exact:true}).click();await expect(orbit).not.toHaveClass(/panel-reordering/);expect(await orbit.locator(':scope > button[data-panel]').evaluateAll(nodes=>nodes.map(n=>n.dataset.panel).slice(0,2))).toEqual(['arcana','gallery']);
 await page.reload();await expect(page.locator('body')).toHaveAttribute('data-incognito','on');await page.locator('#orbit-toggle').click();expect(await orbit.locator(':scope > button[data-panel]').evaluateAll(nodes=>nodes.map(n=>n.dataset.panel).slice(0,2))).toEqual(['arcana','gallery']);await first.click();await expect(page.locator('#panel-title')).toHaveText('Celestial Gallery');
});

test('Quick Replies opt-in is confined to Spectrum and restores the original composer star',async({page})=>{
 await page.goto('/');await expect(page.locator('#quick-replies-toggle')).toBeHidden();
 expect(await page.evaluate(async()=>{const m=await import('/quick-replies.js');return m.quickRepliesEnabled()})).toBe(false);
 await openLegacyArchive(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Quick reply '+Date.now());await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();
 await expect(page.locator('.message .body')).toHaveText('Opening');
 const star=page.locator('#quick-replies-toggle');await expect(star).toBeHidden();
 const openSettings=async()=>{await page.locator('.header-actions [data-panel="settings"]').click();await expect(page.getByRole('checkbox',{name:'Включить Quick Replies'})).toHaveCount(0);await page.locator('[data-section-key="automation"]').click();await page.locator('.quick-reply-studio > summary').click()};
 await openSettings();const toggle=page.getByRole('checkbox',{name:'Включить Quick Replies'});await expect(toggle).not.toBeChecked();await toggle.check();
 expect(await page.evaluate(()=>localStorage.getItem('starlight-quick-replies-enabled'))).toBe('on');
 const studio=page.locator('.quick-reply-studio');await studio.getByRole('button',{name:'＋ Реплика'}).click();const name=studio.getByLabel(/Название реплики/).last(),value=studio.getByLabel(/Текст реплики/).last();const label='Fixture '+Date.now();await name.fill(label);await value.fill('Test quick text');await studio.getByRole('button',{name:'Сохранить',exact:true}).click();await expect(studio.getByText('Сохранено',{exact:true})).toBeAttached();
 await closePanels(page);await expect(star).toBeVisible();await expect(star).toHaveText('✧');expect((await star.boundingBox()).width).toBe(23);
 await star.click();await expect(page.locator('#quick-replies-popover')).toBeVisible();await page.locator('#quick-replies-popover').getByRole('button',{name:label}).click();await expect(page.locator('#narrative-draft')).toHaveValue('Test quick text');
 await page.reload();expect(await page.evaluate(async()=>{const m=await import('/quick-replies.js');return m.quickRepliesEnabled()})).toBe(true);
 await openSettings();await expect(toggle).toBeChecked();await toggle.uncheck();expect(await page.evaluate(()=>localStorage.getItem('starlight-quick-replies-enabled'))).toBe('off');
 await closePanels(page);await expect(star).toBeHidden();await page.reload();expect(await page.evaluate(async()=>{const m=await import('/quick-replies.js');return m.quickRepliesEnabled()})).toBe(false);await expect(star).toBeHidden();
});

test('book mode remains an icon without changing masthead width',async({page})=>{await page.setViewportSize({width:360,height:800});await page.goto('/');const b=page.locator('#book-toggle');await expect(b.locator('svg')).toHaveCount(1);await expect(b).toHaveText('');const width=(await b.boundingBox()).width;await b.click();await expect(b).toHaveAttribute('aria-pressed','true');await expect(b).toHaveAttribute('aria-label','Выйти из книжного режима');await expect(b.locator('svg')).toHaveCount(1);expect((await b.boundingBox()).width).toBe(width);await b.click();await expect(b).toHaveAttribute('aria-pressed','false');await expect(b.locator('svg')).toHaveCount(1)});

test('Incognito single toggle preserves saved chat masking',async({page})=>{
 await page.goto('/');await page.evaluate(()=>localStorage.setItem('starlight-workspace-v1',JSON.stringify({incognito:false,chat:true,orders:{}})));await page.reload();
 await page.getByRole('button',{name:'Меню',exact:true}).click();
 const i=page.getByRole('checkbox',{name:'Включить Incognito'});
 await i.check();await expect(page.locator('body')).toHaveAttribute('data-incognito','on');await expect(page.locator('body')).toHaveAttribute('data-incognito-chat','on');
 await expect(page.locator('.quick-reply-preference')).toHaveCount(0);
 await i.uncheck();await expect(page.locator('body')).toHaveAttribute('data-incognito','off');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('starlight-workspace-v1')).chat)).toBe(true);
});


test('Gentle Wonders letter opens locally, collection persists, title is nonblocking',async({page})=>{
 await page.goto('/');
 await page.evaluate(async()=>{
  const {mountWinterLetter}=await import('/gentle-wonders.js');
  const host=document.createElement('div');host.id='wonder-test';host.innerHTML='<div class="demo-text"><p>Original greeting</p><div class="demo-winter-header">Snow</div></div>';document.body.append(host);
  localStorage.removeItem('starlight-v-fortune-v1');mountWinterLetter(host,{random:()=>0});
 });
 const scene=page.locator('#wonder-test .wonder-letter-scene');await expect(scene).toBeVisible();await expect(page.locator('#wonder-test .demo-winter-header')).toHaveText('Snow');
 await scene.getByRole('button',{name:'Открыть письмо от Ви'}).click();await expect(scene.locator('.wonder-paper')).toBeVisible();await expect(scene.locator('.wonder-letter-hint').last()).toContainText('Сохранено');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('starlight-v-letters-v1')).length)).toBeGreaterThan(0);
 await page.evaluate(async()=>{const {showChapter}=await import('/gentle-wonders.js');showChapter('A quiet chapter')});
 // Explicit reduced-motion configurations legitimately omit the chapter.
 if(await page.locator('.wonder-chapter').count()){await expect(page.locator('.wonder-chapter')).toContainText('A quiet chapter');await page.evaluate(()=>document.dispatchEvent(new PointerEvent('pointerdown')));await expect(page.locator('.wonder-chapter')).toHaveCount(0)}
});

test('first home guardian choice, moonlit Doll, persistent preference and return to V',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('starlight-gentle-wonders-v1',JSON.stringify({letters:false})));
 await page.goto('/');
 await expect(page.locator('.home-guardian-choice')).toBeVisible();
 await page.locator('.guardian-choice[data-guardian=doll]').click();
 await expect(page.locator('.demo-author')).toHaveText('Кукла');
 await expect(page.locator('.guardian-dream-greeting')).toContainText('С возвращением в сон, добрый охотник');
 const replies=page.locator('.demo-text > .celestial-whisper');await expect(replies).toHaveCount(2);
 await expect(replies.nth(1)).toContainText('Покойся здесь');
 for(const reply of await replies.all()){
  expect(await reply.evaluate(e=>getComputedStyle(e,'::after').content)).toContain('✦');
  await expect(reply).toHaveCSS('background-image',/linear-gradient/);
 }

 await expect(page.locator('.guardian-dream-header')).toContainText('САД БЕЛЫХ ЦВЕТОВ');
 await expect(page.locator('.guardian-petal')).toHaveCount(12);
 await expect(page.locator('.demo-winter-header')).not.toHaveClass(/header-weather-snow/);
 await expect(page.locator('.home-guardian-choice')).toHaveCount(0);
 await page.reload();await expect(page.locator('.demo-author')).toHaveText('Кукла');
 await page.emulateMedia({reducedMotion:'reduce'});await expect(page.locator('.guardian-petal').first()).toBeHidden();
 await settings(page);await page.getByLabel('Хранитель Гримуара',{exact:true}).selectOption('v');
 await close(page);await expect(page.locator('.demo-author')).toHaveText('Ви');await expect(page.locator('.demo-poem')).toBeVisible();
 await page.reload();await expect(page.locator('.demo-author')).toHaveText('Ви');await expect(page.locator('.home-guardian-choice')).toHaveCount(0);
});
test('Doll welcome uses her own collectible letter with the shared collection',async({page})=>{
 await page.addInitScript(()=>{localStorage.setItem('starlight-home-guardian-v1','doll');localStorage.setItem('starlight-v-fortune-v1',JSON.stringify({pending:1,lastAttempt:Date.now()}))});
 await page.goto('/');await expect(page.locator('.guardian-dream-greeting')).toBeVisible();const letter=page.locator('.wonder-letter-scene');
 await expect(letter).toBeVisible();await expect(letter.locator('.wonder-letter-action')).toContainText('Кукла');await letter.getByRole('button',{name:'Открыть письмо',exact:true}).click();
 await expect(letter.locator('.wonder-signature')).toHaveText('Plain Doll');await expect(letter.locator('.wonder-paper')).toContainText('Dear hunter,');await expect(letter.locator('.wonder-paper')).toContainText('white flower');await expect(page.locator('.guardian-dream-greeting')).toBeVisible();
});

test('live letter uses the chosen guardian without mixing earlier V correspondence',async({page})=>{
 await page.addInitScript(()=>{
  localStorage.setItem('starlight-home-guardian-v1','doll');
  localStorage.setItem('starlight-gentle-wonders-v1',JSON.stringify({letters:false}));
  localStorage.setItem('starlight-v-letters-v1','[1]');
  localStorage.setItem('starlight-v-correspondence-v1',JSON.stringify({1:{draft:'Old V draft',turns:[{role:'user',text:'Old V question'},{role:'assistant',text:'Old V answer'}]}}));
  localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'fixture',name:'Mock',endpoint:'https://example.invalid/v1',model:'mock',keyless:true}],selected:'fixture',stories:{}}));
 });
 let request=null;
 await page.route('**/api/luminance/letters/reply',async route=>{request=route.request().postDataJSON();await route.fulfill({json:{text:'Welcome, dear hunter.',model:'mock'}})});
 await page.goto('/');
 await page.evaluate(async()=>{const {mountCorrespondence}=await import('/v-correspondence.js');const host=document.createElement('div');host.id='guardian-correspondence-test';document.querySelector('.demo-text').append(host);mountCorrespondence(host)});
 const panel=page.locator('#guardian-correspondence-test');await expect(panel).toContainText('Plain Doll’s Correspondence');
 await panel.locator('.v-letter-card-open').click();await expect(panel.locator('.wonder-signature')).toHaveText('Plain Doll');await expect(panel.locator('.wonder-paper')).toContainText('white flower');await panel.getByRole('button',{name:'Ответить',exact:true}).click();
 await panel.getByLabel('Ответ Кукле').fill('Hello Doll');await panel.getByRole('button',{name:'Отправить письмо'}).click();
 await expect(panel).toContainText('Welcome, dear hunter.');expect(request.guardian).toBe('doll');expect(request.history).toEqual([]);
 const records=await page.evaluate(async()=>{const {letterRecord}=await import('/v-letter-storage.js');return [letterRecord(1),letterRecord(1,'doll')]});
 expect(records[0].draft).toBe('Old V draft');expect(records[0].turns[1].text).toBe('Old V answer');expect(records[1].turns[1].text).toBe('Welcome, dear hunter.');
});

test('Silver Grimoire masthead is restored after closing a story, even at 320px',async({page})=>{
 await page.setViewportSize({width:320,height:680});await page.goto('/');
 const name=page.locator('#brand-name'),subtitle=page.locator('#brand-subtitle');
 await expect(name).toHaveText('SILVER');await expect(subtitle).toHaveText('GRIMOIRE');await expect(subtitle).toBeVisible();
 await page.locator('#file').setInputFiles({name:'masthead-test.jsonl',mimeType:'text/plain',buffer:Buffer.from(JSON.stringify({mes:'Opening'}))});
 await expect(page.locator('#cancel')).toBeVisible();
 await page.locator('#cancel').click();await expect(name).toHaveText('SILVER');await expect(subtitle).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('Luminance changes the correspondence tab to Letters from Plain Doll and restores V',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('starlight-gentle-wonders-v1',JSON.stringify({letters:false})));
 await page.goto('/');await page.locator('.guardian-choice[data-guardian=doll]').click();
 const open=async()=>{await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="luminance"]').click()};
 await open();await page.getByRole('button',{name:'✉ Letters from Plain Doll',exact:true}).click();
 await expect(page.locator('.v-correspondence-heading h3')).toHaveText('Plain Doll’s Correspondence');
 await expect(page.locator('.luminance-view .library-status')).toContainText('Plain Doll’s Correspondence');await close(page);
 await settings(page);await page.getByLabel('Хранитель Гримуара',{exact:true}).selectOption('v');await close(page);
 await open();await page.getByRole('button',{name:'✉ Letters from V',exact:true}).click();await expect(page.locator('.v-correspondence-heading h3')).toHaveText('V’s Correspondence');
});
