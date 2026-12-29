import {seedFixtures,closePanels,openLegacyArchive} from './fixtures.mjs';
import {test,expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
async function library(page){await openLegacyArchive(page)}
async function panel(page,name){while(await page.locator('#panel').isVisible()&&await page.locator('#panel').getAttribute('data-section')!=='settings')await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();if(!await page.locator('#panel').isVisible())await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('#panel-content').getByRole('button',{name:new RegExp(name)}).click()}
test('native persona facets, character and lore binding',async({page})=>{
 const unique=randomUUID();await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Story '+unique);await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();await expect(page.locator('.message .body')).toHaveText('Opening');
 await panel(page,'Персоны');await page.getByRole('button',{name:'＋ Персона',exact:true}).click();
 await page.getByLabel('Имя персоны').fill('Mell '+unique);await page.getByLabel('Original · описание').fill('Original');await page.getByRole('button',{name:'＋ Facet',exact:true}).click();await page.getByLabel('Название Facet').fill('Adult');await page.getByLabel('Описание Facet').fill('Adult description');
 await expect(page.getByRole('button',{name:'Сохранить запись',exact:true})).toHaveCount(0);await page.getByRole('button',{name:'‹ Назад',exact:true}).click();await expect(page.locator('.identity-card').filter({hasText:'Mell '+unique})).toBeVisible();
 await page.locator('.identity-card').filter({hasText:'Mell '+unique}).click();await page.getByLabel('Персона',{exact:true}).selectOption({label:'Mell '+unique});await page.getByLabel('Воплощение Facet').selectOption({label:'Adult'});await page.getByLabel('Закрепить персону (Persona Lock)').check();
 await expect(page.getByRole('button',{name:'Сохранить привязку',exact:true})).toHaveCount(0);await expect(page.getByText('✧ Привязка сохранена',{exact:true})).toBeVisible();await expect(page.getByLabel('Персона',{exact:true})).toBeDisabled();await expect(page.getByLabel('Воплощение Facet')).toHaveValue(/^[a-f0-9]{32}$/);
 await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();await panel(page,'Лорбуки');await page.getByRole('button',{name:'＋ Лорбук'}).click();await page.getByLabel('Название лорбука').fill('World '+unique);await page.getByRole('button',{name:'＋ Запись',exact:true}).click();await page.getByLabel('Ключевые слова').fill('moon, star');await page.getByLabel('Содержание записи').fill('A secret island');await page.getByRole('button',{name:'Сохранить запись'}).click();
 await expect(page.locator('.identity-card').filter({hasText:'World '+unique})).toBeVisible();await page.getByLabel('World '+unique,{exact:true}).check();await expect(page.getByText('✧ Сохранено для этого чата',{exact:true})).toBeVisible();await expect(page.getByLabel('World '+unique,{exact:true})).toBeChecked();await closePanels(page);await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="chatLore"]').click();await expect(page.getByLabel('World '+unique,{exact:true})).toBeChecked();
});

test('background picker, opacity and persistent custom image',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="appearance"]').click();
 await page.getByLabel('Фон',{exact:true}).selectOption('forest');await expect(page.locator('body')).toHaveAttribute('data-background','forest');
 await page.getByRole('slider',{name:'Непрозрачность сообщений'}).fill('40');
 const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jLZkAAAAASUVORK5CYII=','base64');
 await page.getByLabel('Загрузить фон',{exact:true}).setInputFiles({name:'Test background.png',mimeType:'image/png',buffer:pixel});
 await expect(page.locator('body')).toHaveAttribute('data-background','custom');await expect(page.locator('#sky')).toHaveCSS('background-image',/api\/identity\/asset\/[a-f0-9]{64}/);
 await page.reload();await expect(page.locator('body')).toHaveAttribute('data-background','custom');await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--chat-alpha').trim())).toBe('0.4');
});

test('characters and personas use separate catalogs and creation actions',async({page})=>{
 await page.goto('/');await openLegacyArchive(page);await seedFixtures(page);await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();
 await panel(page,'Персонажи');await expect(page.locator('#panel-title')).toHaveText('Characters');
 await expect(page.locator('.identity-card').filter({hasText:'Ной · астроном'})).toBeVisible();
 await expect(page.locator('.identity-card').filter({hasText:'[ДЕМО] Ада'})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'＋ Персонаж',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'＋ Персона',exact:true})).toHaveCount(0);await expect(page.getByLabel('Персона',{exact:true})).toHaveCount(0);await expect(page.getByLabel('Воплощение Facet')).toHaveCount(0);
 await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();await panel(page,'Персоны');
 await expect(page.locator('#panel-title')).toHaveText('Personas · Facets');
 await expect(page.locator('.identity-card').filter({hasText:'[ДЕМО] Ада'})).toBeVisible();
 await expect(page.locator('.identity-card').filter({hasText:'Ной · астроном'})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'＋ Персона',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'＋ Персонаж',exact:true})).toHaveCount(0);
});

test('binding fields are scoped to the current identity section',async({page})=>{
 await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Bindings '+randomUUID());await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();await expect(page.locator('.message .body')).toHaveText('Opening');
 await panel(page,'Персонажи');await expect(page.getByLabel('Персонаж',{exact:true})).toHaveCount(0);await expect(page.getByText('Привязка к истории',{exact:true})).toHaveCount(0);await expect(page.getByLabel('Персона',{exact:true})).toHaveCount(0);await expect(page.getByLabel('Воплощение Facet')).toHaveCount(0);
 await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();await panel(page,'Персоны');await expect(page.getByLabel('Персона',{exact:true})).toHaveCount(0);await expect(page.getByText('Привязка к истории',{exact:true})).toHaveCount(0);await expect(page.getByLabel('Персонаж',{exact:true})).toHaveCount(0);
});

test('character catalog marks only the owner of the open story',async({page})=>{
 await page.goto('/');await library(page);await seedFixtures(page);
 await page.getByLabel('Поиск в библиотеке').fill('[ДЕМО] Обсерватория зимних комет');
 await page.locator('.working-list article').filter({has:page.getByRole('heading',{name:'[ДЕМО] Обсерватория зимних комет',exact:true})}).getByRole('button',{name:'Открыть историю',exact:true}).click();await expect(page.locator('.message').first()).toBeVisible();
 await panel(page,'Персонажи');await expect(page.getByText('Привязка к истории',{exact:true})).toHaveCount(0);await expect(page.locator('.identity-active-star')).toHaveCount(1);await expect(page.locator('.identity-card').filter({hasText:'Ной · астроном'}).locator('.identity-active-star')).toBeVisible();
});

test('quick persona picker binds facet without losing draft and respects lock',async({page})=>{
 await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Quick persona '+randomUUID());await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();await expect(page.locator('.message .body')).toHaveText('Opening');
 const name='Quick '+randomUUID();await panel(page,'Персоны');await page.getByRole('button',{name:'＋ Персона',exact:true}).click();
 await page.getByLabel('Имя персоны').fill(name);await page.getByRole('button',{name:'＋ Facet',exact:true}).click();await page.getByLabel('Название Facet').fill('Adult');await expect(page.getByRole('button',{name:'Сохранить запись',exact:true})).toHaveCount(0);await page.getByRole('button',{name:'‹ Назад',exact:true}).click();await expect(page.locator('.identity-card').filter({hasText:name})).toBeVisible();await closePanels(page);
 await page.locator('#narrative-draft').fill('Keep this draft');await page.getByRole('button',{name:'Быстрый выбор персоны',exact:true}).click();await page.getByRole('searchbox',{name:'Поиск персоны'}).fill(name);await page.getByRole('button',{name:'Выбрать персону '+name,exact:true}).click();await page.locator('#persona-popover').getByRole('button',{name:'Adult',exact:true}).click();
 await expect(page.locator('#persona-popover')).toBeHidden();await expect(page.locator('#quick-persona')).toHaveAttribute('title',/^Adult · быстрый выбор$/);await expect(page.locator('#narrative-draft')).toHaveValue('Keep this draft');
 await panel(page,'Персоны');await page.locator('.identity-card').filter({hasText:name}).click();await expect(page.getByLabel('Персона',{exact:true})).toHaveValue(/^[a-f0-9]{32}$/);await expect(page.getByLabel('Воплощение Facet')).toHaveValue(/^[a-f0-9]{32}$/);await page.getByLabel('Закрепить персону (Persona Lock)').check();await expect(page.getByRole('button',{name:'Сохранить привязку',exact:true})).toHaveCount(0);await expect(page.getByText('✧ Привязка сохранена',{exact:true})).toBeVisible();await expect(page.getByLabel('Персона',{exact:true})).toBeDisabled();await closePanels(page);
 await expect(page.locator('#quick-persona .persona-lock-mark')).toHaveCount(0);await page.locator('#quick-persona').click();await expect(page.locator('#persona-popover')).toContainText('Персона закреплена');await expect(page.locator('#persona-popover').getByRole('button',{name:'Без персоны'})).toBeDisabled();await page.keyboard.press('Escape');await expect(page.locator('#persona-popover')).toBeHidden();
});

test('persona creation and catalog actions are compact and separated on narrow screens',async({page})=>{
 await page.setViewportSize({width:320,height:740});await page.goto('/');
 await openLegacyArchive(page);await seedFixtures(page);await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();await panel(page,'Персоны');
 const add=page.getByRole('button',{name:'＋ Персона',exact:true}),list=page.locator('.identity-list'),open=list.locator('button.persona-profile-tile').first();
 await expect(add).toBeVisible();await expect(open).toBeVisible();
 const a=await add.boundingBox(),b=await list.boundingBox(),c=await open.boundingBox();
 expect(a.y+a.height).toBeLessThanOrEqual(b.y-6);expect(a.height).toBeLessThanOrEqual(38);expect(c.height).toBeGreaterThan(0);await expect(list.getByRole('button',{name:'Открыть',exact:true})).toHaveCount(0);
 await expect.poll(()=>page.locator('.identity-body').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
});

test('character catalogue is a multi-column grid on narrow screens',async({page})=>{
 await page.setViewportSize({width:390,height:740});await page.goto('/');await openLegacyArchive(page);await seedFixtures(page);await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();await panel(page,'Персонажи');
 const grid=page.locator('.identity-character-grid');await expect(grid.locator('.identity-card').first()).toBeVisible();
 await expect.poll(()=>grid.evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length)).toBeGreaterThan(1);
 await expect.poll(()=>grid.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
});

test('minimal character cards and persona fallback use native click targets',async({page})=>{
 await page.setViewportSize({width:390,height:740});await page.goto('/');await panel(page,'Персонажи');
 const grid=page.locator('.identity-character-grid'),tile=grid.getByRole('button',{name:'Открыть Assistant',exact:true});
 await expect(tile).toBeVisible();await expect(tile.locator('.character-tarot-name')).toHaveText('Assistant');await expect(tile.locator('button,p,.identity-detail')).toHaveCount(0);
 const add=page.getByRole('button',{name:'＋ Персонаж',exact:true}),imp=page.locator('button[aria-label="Импорт карточки JSON / PNG"]');
 const a=await add.boundingBox(),b=await imp.boundingBox();expect(Math.abs(a.y-b.y)).toBeLessThan(2);expect(a.height).toBeLessThanOrEqual(38);
 const title='Assistant '+randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};const created=await page.request.post('/api/stories',{headers,data:{title,assistant:true}});expect(created.ok()).toBeTruthy();
 await tile.click();await expect(page.locator('#panel')).not.toBeVisible();await expect(page.locator('#story-title')).toHaveText(title);
 await page.getByRole('button',{name:'Профиль Assistant',exact:true}).click();await expect(page.locator('.identity-editor-name')).toHaveText('Assistant');await expect(page.locator('.character-chat-list')).toBeVisible();await expect(page.getByLabel('Описание',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'‹ Назад',exact:true}).first().click();await expect(grid).toBeVisible();
 await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();await panel(page,'Персоны');
 await page.getByRole('button',{name:'＋ Персона',exact:true}).click();await expect(page.locator('.identity-hero-frame .persona-star-glyph')).toBeVisible();
});

test('character tile opens latest story then defs separately',async({page})=>{
 await page.goto('/');const name='Latest '+randomUUID();const headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const card=await (await page.request.post('/api/identity',{headers,data:{kind:'character',payload:{name,description:'Test'}}})).json();
 const create=async title=>(await (await page.request.post('/api/stories',{headers,data:{title,role:'assistant',text:'Story '+title,binding:{character:card.id}}})).json());
 const old=await create(name+' old'),latest=await create(name+' newest');
 await panel(page,'Персонажи');await page.getByRole('button',{name:'Открыть '+name,exact:true}).click();
 await expect(page.locator('#panel')).not.toBeVisible();
 await expect(page.locator('#story-title')).toHaveText(latest.title);
 await expect(page.locator('.header-actions > #character-defs')).toBeVisible();await page.locator('#character-defs').click();
 await expect(page.getByLabel('Имя персонажа',{exact:true})).toHaveValue(name);
});
test('new character can start a genuine empty story with star opening control',async({page})=>{await page.goto('/');const name='Empty '+randomUUID();const headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};await page.request.post('/api/identity',{headers,data:{kind:'character',payload:{name,first_mes:'Optional greeting'}}});await panel(page,'Персонажи');await page.getByRole('button',{name:'Открыть '+name,exact:true}).click();await expect(page.locator('#panel')).not.toBeVisible();await expect(page.locator('.character-empty-state .epigraph-quote')).toHaveText('Omnis fabula sub stella incipit');await page.locator('#character-defs').click();await expect(page.getByLabel('Выбор вступления')).toHaveValue('');await page.getByRole('button',{name:'Начать историю',exact:true}).click();await expect(page.locator('.character-empty-state .epigraph-quote')).toHaveText('Omnis fabula sub stella incipit');await expect(page.getByRole('button',{name:'Сгенерировать первое сообщение'})).toBeVisible();await expect(page.locator('.message')).toHaveCount(0)});

test('character definition Markdown preview preserves source on save and reopen',async({page})=>{
 await page.goto('/');await panel(page,'Персонажи');await page.getByRole('button',{name:'＋ Персонаж',exact:true}).click();
 const name='Markdown '+randomUUID(),source='# Origin\n\n**Silver** and *mist*\n- Star\n> Quote';await page.getByLabel('Имя персонажа').fill(name);await page.getByLabel('Описание',{exact:true}).fill(source);
 const field=page.locator('.definition-editor').filter({has:page.getByLabel('Описание',{exact:true})});await expect(field.locator('.definition-toolbar button')).toHaveCount(1);await field.getByRole('button',{name:'✧ Предпросмотр'}).click();await expect(field.locator('.definition-preview h1')).toHaveText('Origin');await expect(field.locator('.definition-preview strong')).toHaveText('Silver');
 await expect(page.getByRole('button',{name:'Сохранить запись',exact:true})).toHaveCount(0);await page.getByRole('button',{name:'‹ Назад',exact:true}).click();await page.getByRole('button',{name:'Открыть '+name,exact:true}).click();await expect(page.locator('#panel')).not.toBeVisible();await page.locator('#character-defs').click();await expect(page.getByLabel('Описание',{exact:true})).toHaveValue(source);
});

test('character catalog icon toolbar, filters, favorites and alphabetical sorting',async({page})=>{
 await page.goto('/');const suffix=randomUUID(),names=['Zeta '+suffix,'Alpha '+suffix];const headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 for(const name of names){const r=await page.request.post('/api/identity',{headers,data:{kind:'character',payload:{name}}});expect(r.ok()).toBeTruthy()}
 await panel(page,'Персонажи');await expect(page.locator('.character-create-actions>button')).toHaveCount(3);const toolbar=page.locator('.character-create-actions');const icons=toolbar.locator('button');await expect(icons).toHaveCount(5);for(const icon of await icons.all()){await expect(icon).toHaveText('');await expect(icon).toHaveCSS('border-top-width','0px');await expect(icon).toHaveCSS('background-color','rgba(0, 0, 0, 0)')}const positions=await icons.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().top));expect(Math.max(...positions)-Math.min(...positions)).toBeLessThan(1);const centered=await toolbar.evaluate(e=>{const r=e.getBoundingClientRect(),buttons=[...e.querySelectorAll('button')].map(b=>b.getBoundingClientRect());return Math.abs((r.left+r.right)/2-(Math.min(...buttons.map(b=>b.left))+Math.max(...buttons.map(b=>b.right)))/2)});expect(centered).toBeLessThanOrEqual(1);
 await page.getByRole('button',{name:'Сортировка и фильтры'}).click();await page.getByLabel('Поиск по имени').fill(suffix);
 await page.getByLabel('Сортировка персонажей').selectOption('name');await expect(page.locator('.character-tarot-name')).toHaveText([names[1],names[0]]);
 const favorite=page.getByRole('button',{name:'В избранное: '+names[0],exact:true});await expect(favorite).toHaveCSS('background-color','rgba(0, 0, 0, 0)');await expect(favorite).toHaveCSS('border-top-width','0px');await expect(favorite.locator('svg')).toHaveCSS('width','14px');await expect(favorite.locator('svg')).toHaveCSS('fill','none');await favorite.click();const pinned=page.getByRole('button',{name:'Убрать из избранного: '+names[0],exact:true});await expect(pinned).toBeVisible();await expect(pinned.locator('svg')).not.toHaveCSS('fill','none');await expect(page.locator('.character-tarot-name')).toHaveText([names[0],names[1]]);await pinned.click();await expect(page.locator('.character-tarot-name')).toHaveText([names[1],names[0]]);await favorite.click();await expect(page.locator('.character-tarot-name')).toHaveText([names[0],names[1]]);
 await page.getByLabel('Фильтр персонажей').selectOption('favorite');await expect(page.locator('.character-tarot-name')).toHaveText([names[0]]);
 await page.getByRole('button',{name:'Убрать из избранного: '+names[0],exact:true}).click();await expect(page.locator('.character-tarot-name')).toHaveCount(0);await page.getByLabel('Фильтр персонажей').selectOption('empty');await expect(page.locator('.character-tarot-name')).toHaveText([names[1],names[0]]);
});

test('persona catalog supports bulk trash, restore and nested close',async({page})=>{
 const suffix=randomUUID();await page.goto('/');await panel(page,'Персоны');
 for(const prefix of ['A','B']){await page.getByRole('button',{name:'＋ Персона',exact:true}).click();await page.getByLabel('Имя персоны').fill(prefix+' '+suffix);await expect(page.getByRole('button',{name:'Сохранить запись',exact:true})).toHaveCount(0);await page.getByRole('button',{name:'‹ Назад',exact:true}).click();await expect(page.getByRole('button',{name:'Открыть '+prefix+' '+suffix,exact:true})).toBeVisible()}
 await page.getByRole('button',{name:'Открыть A '+suffix,exact:true}).click();await expect(page.getByLabel('Имя персоны')).toBeVisible();await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();await expect(page.getByRole('button',{name:'Открыть A '+suffix,exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Выбрать несколько',exact:true}).click();for(const prefix of ['A','B'])await page.getByRole('button',{name:'Открыть '+prefix+' '+suffix,exact:true}).click();
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Удалить (2)',exact:true}).click();await expect(page.getByRole('button',{name:'Открыть A '+suffix,exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Корзина',exact:true}).click();for(const prefix of ['A','B'])await page.getByRole('button',{name:'Открыть '+prefix+' '+suffix,exact:true}).click();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Восстановить (2)',exact:true}).click();await expect(page.getByRole('button',{name:'Открыть A '+suffix,exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'‹ Обычный список',exact:true}).click();await expect(page.getByRole('button',{name:'Открыть A '+suffix,exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();await expect(page.locator('#panel')).toHaveAttribute('data-section','settings');
});

test('character chat shortcut lists only bound stories and opens another without losing draft',async({page})=>{
 await page.goto('/');const name='Chat shortcut '+randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const card=await (await page.request.post('/api/identity',{headers,data:{kind:'character',payload:{name}}})).json();
 for(const title of [name+' old',name+' latest'])await page.request.post('/api/stories',{headers,data:{title,text:title,binding:{character:card.id}}});
 await page.request.post('/api/stories',{headers,data:{title:name+' unrelated',text:'Other'}});
 await panel(page,'Персонажи');await page.getByRole('button',{name:'Открыть '+name,exact:true}).click();await expect(page.locator('#panel')).toBeHidden();
 await expect(page.locator('#character-chats')).toBeVisible();await page.locator('#narrative-draft').fill('Preserve draft');await page.locator('#character-chats').click();
 const list=page.locator('.character-chat-rows');await expect(list.locator('.character-chat-card')).toHaveCount(2);await expect(list.locator('.character-chat-row')).toHaveCount(2);await expect(list.locator('.character-chat-preview')).toHaveCount(2);await expect(list.locator('.character-chat-card.is-current .character-chat-preview')).toHaveText(name+' latest');await expect(list.locator('.character-chat-row[aria-current=true]')).toContainText(name+' latest');await list.locator('.character-chat-row').filter({hasText:name+' old'}).click();await expect(page.locator('#panel')).toBeHidden();await expect(page.locator('#story-title')).toHaveText(name+' old');
 await page.locator('#character-chats').click();await page.locator('.character-chat-rows .character-chat-row').filter({hasText:name+' latest'}).click();await expect(page.locator('#narrative-draft')).toHaveValue('Preserve draft');
});

test('character catalog uses equal portrait and outer frame geometry even for long names',async({page})=>{
 await page.goto('/');const suffix=randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 for(const name of ['A '+suffix,'An extremely long character name with a subtitle and several additional words '+suffix]){
  const r=await page.request.post('/api/identity',{headers,data:{kind:'character',payload:{name}}});expect(r.ok()).toBeTruthy();
 }
 for(const width of [320,360,390,430]){
  await page.setViewportSize({width,height:800});await panel(page,'Персонажи');
  await page.getByRole('button',{name:'Сортировка и фильтры'}).click();await page.getByLabel('Поиск по имени').fill(suffix);
  const tiles=page.locator('.identity-character-grid .character-tarot-tile');await expect(tiles).toHaveCount(2);
  const sizes=await tiles.evaluateAll(nodes=>nodes.map(n=>{const t=n.getBoundingClientRect(),a=n.querySelector('.identity-avatar-wrap').getBoundingClientRect(),im=n.querySelector('.identity-avatar-wrap > :is(.identity-portrait,.library-cover)').getBoundingClientRect();return [t.width,t.height,a.width,a.height,im.width,im.height]}));
  for(let i=0;i<sizes[0].length;i++)expect(Math.abs(sizes[0][i]-sizes[1][i])).toBeLessThanOrEqual(1);
  await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();
 }
});

test('direct character defs never mount the character grid and defer chat statistics until back',async({page})=>{
 await page.goto('/');const name='Smooth defs '+randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const card=await(await page.request.post('/api/identity',{headers,data:{kind:'character',payload:{name,description:'Editor content'}}})).json();
 await panel(page,'Персонажи');await page.getByRole('button',{name:'Открыть '+name,exact:true}).click();await expect(page.locator('#character-defs')).toBeVisible();
 let stats=0;page.on('request',r=>{const u=new URL(r.url());if(u.pathname==='/api/identity'&&u.searchParams.get('characterStats')==='1')stats++});
 let release,requested=false;const gate=new Promise(r=>release=r);await page.route('**/api/identity/'+card.id,async route=>{if(route.request().method()!=='GET')return route.continue();requested=true;await gate;await route.continue()});
 await page.locator('#character-defs').click();try{await expect.poll(()=>requested).toBe(true);await expect(page.locator('#panel .identity-character-grid')).toHaveCount(0);expect(stats).toBe(0)}finally{release()}
 await expect(page.getByLabel('Имя персонажа',{exact:true})).toHaveValue(name);await expect(page.locator('#panel .identity-character-grid')).toHaveCount(0);expect(stats).toBe(0);
 let releaseStats,statsPending=false;const statsGate=new Promise(r=>releaseStats=r);
 await page.route('**/api/identity?characterStats=1',async route=>{statsPending=true;await statsGate;await route.continue()});
 await page.getByRole('button',{name:'‹ Назад',exact:true}).click();try{await expect.poll(()=>statsPending).toBe(true);await expect(page.getByLabel('Имя персонажа',{exact:true})).toBeVisible();await expect(page.locator('#panel .identity-character-grid')).toHaveCount(0)}finally{releaseStats()}
 const tile=page.getByRole('button',{name:'Открыть '+name,exact:true});await expect(tile).toBeVisible();expect(stats).toBe(1);await tile.evaluate(n=>n.dataset.returnProbe='retained');
 await page.getByRole('button',{name:'Открыть дефы · '+name,exact:true}).click();await expect(page.getByLabel('Имя персонажа',{exact:true})).toHaveValue(name);await page.getByRole('button',{name:'‹ Назад',exact:true}).click();await expect(tile).toBeVisible();await expect(tile).toHaveAttribute('data-return-probe','retained');expect(stats).toBe(1);
 // A real edit must invalidate retained nodes and refresh the catalog only after saving.
 await page.getByRole('button',{name:'Открыть дефы · '+name,exact:true}).click();
 const renamed=name+' edited';await page.getByLabel('Имя персонажа',{exact:true}).fill(renamed);
 await page.getByRole('button',{name:'‹ Назад',exact:true}).click();
 await expect(page.getByRole('button',{name:'Открыть '+renamed,exact:true})).toBeVisible();
 await expect(tile).toHaveCount(0);expect(stats).toBe(2);
});

test('identity autosave flushes a facet edit on immediate back and keeps the editor open during saving',async({page})=>{
 await page.goto('/');const name='Autosave '+randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const card=await (await page.request.post('/api/identity',{headers,data:{kind:'persona',name,description:'Original',facets:[{id:randomUUID().replaceAll('-',''),name:'Facet',description:'Old prose'}]}})).json();
 await panel(page,'Персоны');await page.getByRole('button',{name:'Открыть '+name,exact:true}).click();
 const desc=page.getByLabel('Описание Facet');await desc.fill('New prose');await expect(page.getByRole('button',{name:'Сохранить запись',exact:true})).toHaveCount(0);
 await expect(page.locator('.identity-autosave-status')).toHaveText('✧ Сохранено');await expect(desc).toHaveValue('New prose');
 await desc.fill('Last change');await page.getByRole('button',{name:'‹ Назад',exact:true}).click();await expect(page.getByRole('button',{name:'Открыть '+name,exact:true})).toBeVisible();
 const updated=await (await page.request.get('/api/identity/'+card.id)).json();expect(updated.facets[0].description).toBe('Last change');
 await page.getByRole('button',{name:'Открыть '+name,exact:true}).click();await expect(page.getByLabel('Описание Facet')).toHaveValue('Last change');
});

 test('last persona and facet persist after reload and are inherited by new RP chats',async({page})=>{
 await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Remember '+randomUUID());await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();await expect(page.locator('.message .body')).toHaveText('Opening');
 const name='Persistent '+randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const p=await (await page.request.post('/api/identity',{headers,data:{kind:'persona',name,description:'Original',facets:[{name:'Remembered facet',description:'Facet text'}]}})).json();
 await page.locator('#quick-persona').click();await page.getByRole('searchbox',{name:'Поиск персоны'}).fill(name);await page.getByRole('button',{name:'Выбрать персону '+name,exact:true}).click();await page.locator('#persona-popover').getByRole('button',{name:'Remembered facet',exact:true}).click();
 await expect(page.locator('#quick-persona')).toHaveAttribute('title',/^Remembered facet · быстрый выбор$/);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('starlight-last-persona-v1')))).toEqual({persona:p.id,facet:p.facets[0].id});
 await page.reload();await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();await page.locator('#narrative-name').fill('Inherited '+randomUUID());await page.locator('#narrative-text').fill('New opening');await page.locator('#narrative-confirm').click();await expect(page.locator('.message .body')).toHaveText('New opening');
 await expect(page.locator('#quick-persona')).toHaveAttribute('title',/^Remembered facet · быстрый выбор$/);
 await page.locator('#quick-persona').click();await page.getByRole('button',{name:'Без персоны',exact:true}).click();await expect(page.locator('#quick-persona')).toHaveAttribute('title',/^Персона не выбрана/);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('starlight-last-persona-v1')))).toEqual({persona:null,facet:null});
 });

test('character chat import icon creates a separate bound working story from JSONL',async({page})=>{
 await page.goto('/');await library(page);await seedFixtures(page);await closePanels(page);
 const data=await (await page.request.get('/api/identity')).json();
 const character=data.items.find(x=>x.kind==='character'&&x.demoKey==='manuscript-v1:observatory:character');
 const id=character?.id;
 expect(id).toMatch(/^[a-f0-9]{32}$/);
 await page.evaluate(async id=>{const {mountCharacterChats}=await import('/narrative.js');const host=document.createElement('div');host.id='test-character-import';document.body.append(host);mountCharacterChats(host,id,()=>host.remove())},id);
 const name='Imported-'+randomUUID(),raw=JSON.stringify({name:'Narrator',is_user:false,is_system:false,mes:'Imported opening ✧'})+'\n';
 const icon=page.getByRole('button',{name:'Импорт чата JSONL',exact:true});await expect(icon).toBeVisible();await expect(icon).toHaveText('');
 const chooser=page.waitForEvent('filechooser');await icon.click();await(await chooser).setFiles({name:name+'.jsonl',mimeType:'application/json',buffer:Buffer.from(raw)});
 await expect(page.locator('#story-title')).toHaveText(name);await expect(page.locator('.message .body')).toHaveText('Imported opening ✧');
 const stories=(await(await page.request.get('/api/stories')).json()).stories;expect(stories.find(x=>x.title===name)?.identity?.character).toBe(id);
 const imported=stories.find(x=>x.title===name);const memory=await(await page.request.get('/api/stories/'+imported.id+'/memory?view=review',{headers:{'X-Starlight-Import':'1'}})).json();expect(memory.memory.mode).toBe('chronicle');
});

 test('Assistant shares latest chat navigation and scoped chat library without defs',async({page})=>{
 await page.goto('/');const name='Assistant '+randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const response=await page.request.post('/api/stories',{headers,data:{title:name,assistant:true}});expect(response.ok()).toBeTruthy();
 await panel(page,'Персонажи');await page.getByRole('button',{name:'Открыть Assistant',exact:true}).click();await expect(page.locator('#panel')).not.toBeVisible();await expect(page.locator('#story-title')).toHaveText(name);
 await page.getByRole('button',{name:'Чаты Assistant',exact:true}).click();await expect(page.locator('.character-chat-title').filter({hasText:name})).toBeVisible();
 await page.getByLabel('Поиск по названиям и содержимому чатов Assistant').fill(name);await expect(page.locator('.character-chat-title')).toHaveCount(1);await expect(page.locator('.character-chat-title')).toHaveText(name);
 await page.getByRole('button',{name:'‹ Профиль Assistant',exact:true}).click();await expect(page.locator('.identity-editor-name')).toHaveText('Assistant');await expect(page.getByLabel('Системный промпт',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'‹ Назад',exact:true}).first().click();await expect(page.locator('.identity-character-grid')).toBeVisible();
 });

test('current persona and selected facet appear first, once, with the full profile accessible',async({page})=>{
 await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Pinned persona '+randomUUID());await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();await expect(page.locator('.message .body')).toHaveText('Opening');
 const suffix=randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const a=await (await page.request.post('/api/identity',{headers,data:{kind:'persona',name:'AAA '+suffix,description:'First'}})).json();
 const b=await (await page.request.post('/api/identity',{headers,data:{kind:'persona',name:'ZZZ '+suffix,description:'Second',facets:[{name:'Selected facet',description:'Facet prose'}]}})).json();
 async function choose(p,facet){
  await page.locator('#quick-persona').click();await page.getByRole('searchbox',{name:'Поиск персоны'}).fill(p.name);
  await page.getByRole('button',{name:'Выбрать персону '+p.name,exact:true}).click();
  if(facet)await page.locator('#persona-popover').getByRole('button',{name:facet,exact:true}).click();
  await expect(page.locator('#persona-popover')).toBeHidden();
 }
 await choose(b,'Selected facet');await panel(page,'Персоны');
 const tiles=page.locator('.identity-list .persona-profile-tile');
 await expect(tiles.first()).toHaveAttribute('data-persona-id',b.id);await expect(tiles.first()).toHaveAttribute('aria-current','true');await expect(tiles.first()).toContainText('Selected facet');
 await expect(page.locator('[data-persona-id="'+b.id+'"]')).toHaveCount(1);
 await tiles.first().click();await expect(page.getByLabel('Original · описание')).toHaveValue('Second');await expect(page.getByLabel('Описание Facet')).toHaveValue('Facet prose');await expect(page.getByLabel('Воплощение Facet')).toHaveValue(b.facets[0].id);
 await closePanels(page);await choose(a);await panel(page,'Персоны');await expect(tiles.first()).toHaveAttribute('data-persona-id',a.id);await expect(page.locator('.persona-profile-tile[aria-current="true"]')).toHaveCount(1);await expect(page.locator('[data-persona-id="'+b.id+'"]')).toHaveCount(1);
});


test('Assistant nested profile closes on one cross; Back remains separate; story closes once without deletion',async({page})=>{
 await page.goto('/');
 const title='Assistant close '+randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const response=await page.request.post('/api/stories',{headers,data:{title,assistant:true}});expect(response.ok()).toBeTruthy();const story=await response.json();
 await panel(page,'Персонажи');await page.getByRole('button',{name:'Открыть Assistant',exact:true}).click();
 await expect(page.locator('#panel')).toBeHidden();await expect(page.locator('#story-title')).toHaveText(title);
 await page.getByRole('button',{name:'Чаты Assistant',exact:true}).click();
 await page.getByRole('button',{name:'‹ Профиль Assistant',exact:true}).click();await expect(page.locator('.assistant-profile-navigation')).toBeVisible();
 await page.locator('#panel-close').click();await expect(page.locator('#panel')).toBeHidden();
 await expect(page.locator('#story-title')).toHaveText(title);await expect(page.locator('body')).toHaveAttribute('data-assistant','on');
 await page.getByRole('button',{name:'Профиль Assistant',exact:true}).click();
 await expect(page.locator('.assistant-profile-navigation')).toBeVisible();
 await page.locator('.assistant-profile-navigation button').click();await expect(page.locator('.identity-character-grid')).toBeVisible();
 // Explicit Back remains navigation, not closing the dialog.
 await expect(page.locator('#panel')).toBeVisible();
 await page.locator('#panel-close').click();await expect(page.locator('#panel')).toBeHidden();
 await page.locator('#cancel').click();await expect(page.locator('#cancel')).toBeHidden();
 await expect(page.locator('body')).toHaveAttribute('data-assistant','off');
 await expect(page.locator('#story-title')).toHaveText('Silver Grimoire');
 const saved=await page.request.get('/api/stories/'+story.id);expect(saved.ok()).toBeTruthy();expect((await saved.json()).title).toBe(title);
});


test('character editor has large resizable description, portrait crop and wardrobe, and last chat preview',async({page})=>{
 await page.goto('/');const name='Wardrobe '+randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};const card=await(await page.request.post('/api/identity',{headers,data:{kind:'character',payload:{name,description:'Definition'}}})).json();
 await page.request.post('/api/stories',{headers,data:{title:name+' chat',text:'Last scene excerpt',binding:{character:card.id}}});
 await panel(page,'Персонажи');await page.getByRole('button',{name:'Открыть '+name,exact:true}).click();await page.locator('#character-defs').click();
 await expect(page.getByLabel('Описание',{exact:true})).toHaveAttribute('rows','8');await expect(page.getByRole('button',{name:'Изменить высоту описания'})).toBeVisible();await expect(page.locator('.persona-wardrobe')).toContainText('Гардероб портретов');
 const old=page.locator('#character-old-stories');await old.locator('summary').click();await expect(old.locator('.character-chat-preview')).toHaveText('Last scene excerpt');
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=100;c.height=100;const ctx=c.getContext('2d');ctx.fillStyle='red';ctx.fillRect(0,0,100,100);return c.toDataURL('image/png').split(',')[1]});
 await page.getByLabel('Загрузить портрет',{exact:true}).setInputFiles({name:'portrait.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await expect(page.locator('.portrait-crop-dialog')).toBeVisible();await page.getByRole('button',{name:'Обрезать и загрузить'}).click();await expect(page.locator('.portrait-crop-dialog')).toHaveCount(0);await expect(page.locator('.persona-wardrobe .persona-outfit')).toHaveCount(1);
});

test('character archive tools share one closed disclosure; profile avatar reset and trash preserve chat',async({page})=>{
 await page.goto('/');const name='Profile actions '+randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jLZkAAAAASUVORK5CYII=','base64');
 const asset=await(await page.request.post('/api/identity/asset',{headers:{...headers,'Content-Type':'application/octet-stream'},data:png})).json();
 const card=await(await page.request.post('/api/identity',{headers,data:{kind:'character',payload:{name,description:'Keep definitions'},portrait:asset.hash}})).json();
 await page.request.post('/api/identity',{headers,data:{kind:'character',payload:{name:name+' other'}}});
 const story=await(await page.request.post('/api/stories',{headers,data:{title:name+' chat',text:'Keep this message',binding:{character:card.id}}})).json();
 await panel(page,'Персонажи');
 const drawer=page.locator('.character-library-tools');await expect(drawer).toHaveCount(1);
 await expect(drawer.getByText('Импорт архива чатов (ZIP)',{exact:true})).toBeHidden();
 await expect(drawer.getByText('Объединить карточки',{exact:true})).toBeHidden();
 await drawer.locator('summary').click();await expect(drawer.getByText('Импорт архива чатов (ZIP)',{exact:true})).toBeVisible();await expect(drawer.getByText('Объединить карточки',{exact:true})).toBeVisible();
 await drawer.locator('summary').click();await page.getByRole('button',{name:'Открыть '+name,exact:true}).click();await expect(page.locator('#panel')).toBeHidden();
 await page.locator('#character-defs').click();await expect(page.locator('.identity-hero-frame img')).toBeVisible();
 await page.getByRole('button',{name:'Удалить аватар и вернуть звёздочку',exact:true}).click();
 await expect(page.locator('.identity-hero-placeholder')).toHaveText('✧');
 await expect.poll(async()=> (await(await page.request.get('/api/identity/'+card.id)).json()).portrait).toBeNull();
 await page.getByLabel('Описание',{exact:true}).fill('Save before trash');
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Удалить карточку',exact:true}).click();
 await expect(page.locator('.identity-character-grid')).toBeVisible();await expect(page.getByRole('button',{name:'Открыть '+name,exact:true})).toHaveCount(0);
 const deleted=await(await page.request.get('/api/identity/'+card.id)).json();expect(deleted.deleted).toBe(true);expect(deleted.payload.description).toBe('Save before trash');expect(deleted.portrait).toBeNull();
 const saved=await(await page.request.get('/api/stories/'+story.id)).json();expect(saved.identity.character).toBe(card.id);expect(saved.messages).toBe(1);
 await expect(page.locator('.message .body')).toContainText('Keep this message');
});

test('character chat sort controls preserve order during search and remember choice',async({page})=>{
 await page.goto('/');const name='Sort '+randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const card=await (await page.request.post('/api/identity',{headers,data:{kind:'character',payload:{name}}})).json();
 const titles=[name+' · история',name+' special'],create=async title=>(await (await page.request.post('/api/stories',{headers,data:{title,text:'Shared phrase',binding:{character:card.id}}})).json());
 let old=await create(titles[0]);
 await page.waitForTimeout(15);
 await create(titles[1]);
 await page.request.post('/api/stories/'+old.id,{headers,data:{revision:old.revision,op:'append',role:'user',text:'Shared phrase again'}});
 await page.evaluate(async id=>{const {mountCharacterChats}=await import('/narrative.js');const host=document.createElement('div');host.id='test-chat-sort';document.body.append(host);mountCharacterChats(host,id,()=>host.remove())},card.id);
 const sort=page.getByLabel('Сортировка чатов'),rows=page.locator('#test-chat-sort .character-chat-title');
 await sort.selectOption('custom');await expect(rows).toHaveText([titles[1],titles[0]]);
 await sort.selectOption('messages');await expect(rows).toHaveText(titles);
 await sort.selectOption('created');await expect(rows).toHaveText([titles[1],titles[0]]);
 await page.getByLabel('Поиск по названиям и содержимому чатов персонажа').fill('Shared phrase');
 await expect(rows).toHaveText([titles[1],titles[0]]);
 await sort.selectOption('messages');await expect(rows).toHaveText(titles);
 await page.evaluate(async id=>{const {mountCharacterChats}=await import('/narrative.js');const host=document.querySelector('#test-chat-sort');host.replaceChildren();mountCharacterChats(host,id,()=>host.remove())},card.id);
 await expect(sort).toHaveValue('messages');await expect(rows).toHaveText(titles);
});

test('leaving an untouched new chat cleans it up, while an unsent draft stays',async({page})=>{
 await page.goto('/');const name='Abandoned '+randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const card=await (await page.request.post('/api/identity',{headers,data:{kind:'character',payload:{name}}})).json();
 const create=()=>page.evaluate(async character=>{const {createCharacterStory}=await import('/narrative.js');return await createCharacterStory(character,character.name+' · история','')},{id:card.id,name});
 const first=await create();expect(first.unstarted).toBe(true);
 const second=await create();expect(second.id).not.toBe(first.id);
 await expect.poll(async()=>(await page.request.get('/api/stories/'+first.id)).status()).toBe(404);
 await page.locator('#narrative-draft').fill('Keep this unsent draft');
 await page.evaluate(async()=>{const {closeHistory}=await import('/reader.js');closeHistory()});
 await expect.poll(async()=>{const r=await page.request.get('/api/stories/'+second.id+'/draft',{headers:{'X-Starlight-Import':'1'}});return (await r.json()).draft?.text}).toBe('Keep this unsent draft');
 expect((await page.request.get('/api/stories/'+second.id)).status()).toBe(200);
 const third=await create();await page.evaluate(async()=>{const {closeHistory}=await import('/reader.js');closeHistory()});
 await expect.poll(async()=>(await page.request.get('/api/stories/'+third.id)).status()).toBe(404);
 const assistant=await page.evaluate(async()=>{const {createAssistantStory}=await import('/narrative.js');return createAssistantStory('Assistant')});
 await page.evaluate(async()=>{const {closeHistory}=await import('/reader.js');closeHistory()});
 await expect.poll(async()=>(await page.request.get('/api/stories/'+assistant.id)).status()).toBe(404);
});

test('a failed latest imported chat opens its own profile with a reachable older chat and preserves the current draft',async({page})=>{
 await page.goto('/');
 const key=randomUUID(),name='ZZZ '+key,origin='Active '+key;
 const headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 async function post(path,data,h=headers){
  const r=await page.request.post('/api/'+path,{headers:h,data});
  expect(r.ok()).toBeTruthy();return r.json();
 }
 const card=async name=>post('identity',{kind:'character',payload:{name,description:'Profile '+name}});
 // Keep the target below the fold even with a fresh library.
 for(let i=0;i<12;i++)await card('Example '+key+' '+i);
 const target=await card(name),current=await card(origin);
 const old=await post('stories',{title:'Earlier '+key,text:'Before import',binding:{character:target.id}});
 const raw=JSON.stringify({name:'Test',is_user:false,mes:'After import '+key})+'\n';
 const {entry}=await post('library/import',Buffer.from(raw),{...headers,'Content-Type':'application/octet-stream','X-Starlight-Filename':'test.jsonl'});
 const latest=await post('stories',{source:entry.id,title:'Imported '+key,binding:{character:target.id}});
 await post('stories',{title:origin,text:'Keep this chat',binding:{character:current.id}});
 const choose=async label=>{
  await panel(page,'Персонажи');
  await page.getByRole('button',{name:'Открыть '+label,exact:true}).click();
 };
 const title=page.locator('#story-title'),draft=page.locator('#narrative-draft');
 await choose(name);await expect(title).toHaveText(latest.title);
 await expect(page.locator('.message .body')).toHaveText('After import '+key);
 await choose(origin);await expect(title).toHaveText(origin);await draft.fill('Keep my draft');
 const fail='**/api/stories/'+latest.id+'/jsonl?revision=*';
 await page.route(fail,route=>route.fulfill({status:503,json:{error:'Test chat unavailable'}}));
 await choose(name);
 const warning=page.locator('.character-open-warning');
 await expect(warning).toContainText('Test chat unavailable');await expect(warning).toBeInViewport();
 await expect(page.getByLabel('Имя персонажа',{exact:true})).toHaveValue(name);
 await expect(title).toHaveText(origin);await expect(draft).toHaveValue('Keep my draft');
 const choices=page.locator('#character-old-stories .character-story-link');
 await expect(choices).toHaveCount(2);
 await choices.filter({hasText:old.title}).click();
 await expect(title).toHaveText(old.title);await expect(page.locator('.message .body')).toHaveText('Before import');
 await page.unroute(fail);
 await choose(name);await expect(title).toHaveText(latest.title);
 await choose(origin);await expect(draft).toHaveValue('Keep my draft');
 const stories=(await(await page.request.get('/api/stories')).json()).stories;
 expect(stories.filter(x=>x.identity?.character===target.id).map(x=>x.id).sort()).toEqual([old.id,latest.id].sort());
});

test('when the chat list is temporarily unavailable the card can retry without creating a new chat',async({page})=>{
 await page.goto('/');
 const name='Retry '+randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const card=await(await page.request.post('/api/identity',{headers,data:{kind:'character',payload:{name}}})).json();
 const story=await(await page.request.post('/api/stories',{headers,data:{title:name,text:'Retained text',binding:{character:card.id}}})).json();
 const list=url=>url.pathname==='/api/stories/page'&&url.searchParams.get('character')===card.id;
 await page.route(list,route=>route.fulfill({status:503,json:{error:'List unavailable'}}),{times:2});
 await panel(page,'Персонажи');await page.getByRole('button',{name:'Открыть '+name,exact:true}).click();
 await expect(page.locator('.character-open-warning')).toContainText('List unavailable');
 await page.getByRole('button',{name:'Повторить загрузку чатов',exact:true}).click();
 const rows=page.locator('#character-old-stories .character-story-link');
 await expect(rows).toHaveCount(1);await rows.click();
 await expect(page.locator('#story-title')).toHaveText(story.title);
 await expect(page.locator('.message .body')).toHaveText('Retained text');
});

test('a late profile fallback cannot take over a newer character selection',async({page})=>{
 await page.goto('/');
 const name='Race '+randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const add=async suffix=>(await page.request.post('/api/identity',{headers,data:{kind:'character',payload:{name:name+suffix}}})).json();
 const first=await add(' first'),second=await add(' second');
 await page.route(url=>url.pathname==='/api/stories/page'&&url.searchParams.get('character')===first.id,
  route=>route.fulfill({status:503,json:{error:'Older request'}}));
 let release;
 const held=new Promise(resolve=>{release=resolve});
 await page.route('**/api/identity/'+first.id,async route=>{await held;await route.continue()});
 await panel(page,'Персонажи');
 const firstTile=page.getByRole('button',{name:'Открыть '+first.name,exact:true});
 const started=page.waitForRequest('**/api/identity/'+first.id);
 const pending=await firstTile.elementHandle();
 await firstTile.click();await started;
 try{
  await page.getByRole('button',{name:'Открыть '+second.name,exact:true}).click();
  await expect(page.locator('#panel')).toBeHidden();
  await page.locator('#character-defs').click();
  await expect(page.getByLabel('Имя персонажа',{exact:true})).toHaveValue(second.name);
 }finally{release()}
 await expect.poll(()=>pending.evaluate(el=>el.disabled)).toBe(false);
 await expect(firstTile).toHaveCount(0);
 await expect(page.locator('.character-open-warning')).toHaveCount(0);
 await expect(page.getByLabel('Имя персонажа',{exact:true})).toHaveValue(second.name);
});
