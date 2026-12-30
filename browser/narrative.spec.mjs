import {openLegacyArchive} from './fixtures.mjs';
import {test,expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
async function library(page){await openLegacyArchive(page)}
test('working story create, append, edit, swipe, undo, branch and draft',async({page})=>{
 const name='Story '+randomUUID();await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill(name);await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();
 await expect(page.locator('.message[data-id="0"] .body')).toHaveText('Opening');
 const currentMemory=await page.evaluate(async()=>{const {currentStory}=await import('/narrative.js');return (await(await fetch('/api/stories/'+currentStory().id+'/memory?view=review',{headers:{'X-Starlight-Import':'1'}})).json()).memory});
 expect(currentMemory.mode).toBe('chronicle');expect(currentMemory.memoryPaused).toBe(false);
 await page.getByLabel('Черновик сообщения').fill('Second');await page.getByRole('button',{name:'Добавить сообщение',exact:true}).click();
 await expect(page.locator('.message[data-id="1"] .body')).toHaveText('Second');
 const first=page.locator('.message[data-id="0"]');await page.locator('#orbit-toggle').click();await page.locator('#first').click();await first.getByRole('button',{name:'Править текст',exact:true}).click();
 const editActions=first.locator('.heading .post-top .inline-editor-actions');await expect(editActions.locator('button')).toHaveCount(2);await expect(editActions.locator('button svg')).toHaveCount(2);await expect(first.locator('.inline-editor button')).toHaveCount(0);await expect(first.getByRole('button',{name:'Править текст',exact:true})).toHaveCount(0);
 await first.getByLabel('Исходный текст сообщения').fill('Edited');await editActions.getByRole('button',{name:'Сохранить',exact:true}).click();await expect(first.locator('.body')).toHaveText('Edited');
 await first.getByRole('button',{name:'Действия сообщения'}).click();await expect(first.locator('.post-actions .post-menu')).toBeVisible();await first.locator('.body').click();await expect(first.locator('.post-actions .post-menu')).toBeHidden();await expect(first.getByRole('button',{name:'Действия сообщения'})).toHaveAttribute('aria-expanded','false');await first.getByRole('button',{name:'Действия сообщения'}).click();await first.getByRole('button',{name:'＋ Вариант',exact:true}).click();await page.locator('#narrative-text').fill('Alternate');await page.locator('#narrative-confirm').click();await expect(first.locator('.body')).toHaveText('Alternate');
 await first.getByRole('button',{name:'Предыдущий вариант'}).click();await expect(first.locator('.body')).toHaveText('Edited');
 await page.locator('#orbit-toggle').click();await page.locator('#narrative-undo').click();await expect(first.locator('.body')).toHaveText('Alternate');
 await page.locator('#orbit-toggle').click();await page.locator('#narrative-redo').click();await expect(first.locator('.body')).toHaveText('Edited');
 await page.getByLabel('Черновик сообщения').fill('Draft survives');
 await first.getByRole('button',{name:'Действия сообщения'}).click();await first.getByRole('button',{name:'Ветка',exact:true}).click();await page.locator('#narrative-name').fill(name+' branch');await page.locator('#narrative-confirm').click();
 await expect(page.locator('#story-title')).toHaveText(name+' branch');await expect(first.locator('.body')).toHaveText('Edited');
 await page.locator('#cancel').click();await library(page);
 await page.locator('.working-list article').filter({has:page.getByRole('heading',{name,exact:true})}).getByRole('button',{name:'Открыть историю',exact:true}).click();
 await expect(page.getByLabel('Черновик сообщения')).toHaveValue('Draft survives');await expect(page.locator('#story-title')).toHaveText(name);
});

 test('composer drafts survive close, reload and browser storage loss independently per chat',async({page})=>{
 const names=['Draft A '+randomUUID(),'Draft B '+randomUUID()];await page.goto('/');
 const field=page.getByLabel('Черновик сообщения');
 async function create(name){await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();await page.locator('#narrative-name').fill(name);await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();await expect(page.locator('#story-title')).toHaveText(name)}
 async function open(name){await library(page);await page.locator('.working-list article').filter({has:page.getByRole('heading',{name,exact:true})}).getByRole('button',{name:'Открыть историю',exact:true}).click();await expect(page.locator('#story-title')).toHaveText(name)}
 await create(names[0]);await field.fill('First draft\n  ✧');await page.locator('#cancel').click();
 await create(names[1]);await expect(field).toHaveValue('');const persisted=page.waitForResponse(r=>r.url().endsWith('/draft')&&r.request().method()==='POST'&&r.ok());await field.fill('Second draft');await persisted;
 await page.reload();await open(names[0]);await expect(field).toHaveValue('First draft\n  ✧');await page.locator('#cancel').click();
 await page.evaluate(()=>{for(const key of Object.keys(localStorage))if(key.startsWith('starlight-draft:'))localStorage.removeItem(key)});
 await page.reload();await open(names[1]);await expect(field).toHaveValue('Second draft');await page.getByRole('button',{name:'Добавить сообщение',exact:true}).click();await expect(field).toHaveValue('');await page.locator('#cancel').click();await open(names[0]);await expect(field).toHaveValue('First draft\n  ✧');
 });

 test('inline editor retains unsaved text through reader reflow and quick erase has undo',async({page})=>{
 const name='Inline '+randomUUID();await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();await page.locator('#narrative-name').fill(name);await page.locator('#narrative-text').fill('Alpha remove me omega');await page.locator('#narrative-confirm').click();
 const row=page.locator('.message[data-id="0"]');await expect(row.locator('.body')).toHaveText('Alpha remove me omega');await row.getByRole('button',{name:'Править текст'}).click();const edit=row.getByLabel('Исходный текст сообщения');await expect(edit).toHaveValue('Alpha remove me omega');await edit.fill('Edited unsaved ✧');await expect(page.locator('#narrative-dialog')).not.toBeVisible();
 const size=page.viewportSize();await page.setViewportSize({width:size.width+30,height:size.height});await expect(edit).toHaveValue('Edited unsaved ✧');const cancel=row.locator('.heading .inline-editor-actions').getByRole('button',{name:'Отмена',exact:true});await expect(cancel).toBeVisible();await cancel.click();await expect(row.locator('.body')).toHaveText('Alpha remove me omega');
 await page.locator('#mode').evaluate(el=>{el.value='raw';el.dispatchEvent(new Event('change'))});await expect(row.locator('.body')).toHaveText('Alpha remove me omega');
 await row.locator('.body').evaluate(el=>{const r=document.createRange();r.setStart(el.firstChild,6);r.setEnd(el.firstChild,16);const sel=document.getSelection();sel.removeAllRanges();sel.addRange(r);document.dispatchEvent(new Event('selectionchange'))});await page.getByRole('button',{name:'Удалить выделенный фрагмент'}).click();await expect(row.locator('.body')).toHaveText('Alpha omega');
 await page.locator('#orbit-toggle').click();await page.locator('#narrative-undo').click();await expect(row.locator('.body')).toHaveText('Alpha remove me omega');
 });

 test('lunar ribbon persists, favorites and private notes remain separate from story',async({page})=>{
 const name='Lunar '+randomUUID();await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();await page.locator('#narrative-name').fill(name);await page.locator('#narrative-text').fill('Moonlit words');await page.locator('#narrative-confirm').click();
 const row=page.locator('.message[data-id="0"]');await expect(row.locator('.body')).toHaveText('Moonlit words');await row.getByRole('button',{name:'Действия сообщения'}).click();await row.getByRole('button',{name:'Лунная закладка',exact:true}).click();await expect(row.locator('.lunar-bookmark svg')).toBeVisible();
 await expect(row.locator('.golden-swipe')).toHaveCount(0);
 await page.locator('#cancel').click();await page.reload();await library(page);await page.getByLabel('Поиск в библиотеке').fill(name);await page.locator('.working-list article').filter({has:page.getByRole('heading',{name,exact:true})}).getByRole('button',{name:'Открыть историю',exact:true}).click();await expect(row.locator('.lunar-bookmark svg')).toBeVisible();
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="luminance"]').click();await expect(page.locator('.luminance-card')).toContainText(name);await page.getByRole('button',{name:'К сообщению',exact:true}).click();await expect(row.locator('.body')).toHaveText('Moonlit words');
 await row.getByRole('button',{name:'Снять лунную закладку'}).click();await expect(row.locator('.lunar-bookmark')).toHaveCount(0);
 });

 test('reading ribbon is book-only, moves within one story and remains in Luminance',async({page})=>{
 const name='Reading '+randomUUID();await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();await page.locator('#narrative-name').fill(name);await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();
 const row=page.locator('.message[data-id="0"]');await expect(row.locator('.body')).toHaveText('Opening');
 await row.getByRole('button',{name:'Действия сообщения'}).click();
 await expect(row.getByRole('button',{name:'Лунная закладка'})).toBeVisible();
 await expect(row.getByRole('button',{name:'Оставить ленту чтения'})).toHaveCount(0);
 await expect(row.getByRole('button',{name:'Поставить реакцию'})).toHaveCount(0);
 await row.getByRole('button',{name:'Лунная закладка'}).click();await expect(row.locator('.lunar-bookmark')).toBeVisible();
 // Append a second message before opening the quiet book reader.
 await page.evaluate(async()=>{const n=await import('/narrative.js'),s=n.currentStory();const r=await fetch('/api/stories/'+s.id,{method:'POST',headers:{'X-Starlight-Import':'1','Content-Type':'application/json'},body:JSON.stringify({op:'append',revision:s.revision,text:'Next page',role:'user'})});if(!r.ok)throw Error(await r.text());await n.openStory(s.id,0)});
 const second=page.locator('.message[data-id="1"]');await expect(second.locator('.body')).toHaveText('Next page');
 await page.locator('#book-toggle').click();await expect(page.locator('body')).toHaveAttribute('data-reading','book');
 await expect(row.getByRole('button',{name:'Действия сообщения'})).toHaveCount(0);
 await row.getByRole('button',{name:'Оставить ленту чтения'}).click();await expect(row.getByRole('button',{name:'Убрать ленту чтения'})).toHaveAttribute('aria-pressed','true');
 await second.getByRole('button',{name:'Оставить ленту чтения'}).click();
 await expect(row.getByRole('button',{name:'Оставить ленту чтения'})).toHaveAttribute('aria-pressed','false');
 await expect(second.getByRole('button',{name:'Убрать ленту чтения'})).toHaveAttribute('aria-pressed','true');
 await page.locator('#book-toggle').click();await expect(page.locator('body')).toHaveAttribute('data-reading','normal');
 await expect(page.locator('.book-ribbon-control')).toHaveCount(0);await expect(row.locator('.lunar-bookmark')).toBeVisible();
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="luminance"]').click();
 await page.getByRole('button',{name:/Reading Ribbon/}).click();await expect(page.locator('.luminance-card')).toHaveCount(1);await expect(page.locator('.luminance-card')).toContainText('Next page');
 await page.getByRole('button',{name:'К сообщению',exact:true}).click();
 await expect(page.locator('body')).toHaveAttribute('data-reading','book');
 await second.getByRole('button',{name:'Убрать ленту чтения'}).click();await expect(second.getByRole('button',{name:'Оставить ленту чтения'})).toHaveAttribute('aria-pressed','false');
 });

test('selection marginalia underlines exact text and permits edit/remove',async({page})=>{
 const name='Marginalia '+randomUUID();await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();await page.locator('#narrative-name').fill(name);await page.locator('#narrative-text').fill('Alpha silver moon omega');await page.locator('#narrative-confirm').click();
 const row=page.locator('.message[data-id="0"]');await expect(row.locator('.body')).toHaveText('Alpha silver moon omega');
 await page.locator('#mode').evaluate(el=>{el.value='raw';el.dispatchEvent(new Event('change'))});
 await row.locator('.body').evaluate(el=>{const r=document.createRange();r.setStart(el.firstChild,6);r.setEnd(el.firstChild,17);const sel=document.getSelection();sel.removeAllRanges();sel.addRange(r);document.dispatchEvent(new Event('selectionchange'))});
 await page.getByLabel('Маргиналия к выделению').fill('A private note');await page.getByRole('button',{name:'Сохранить маргиналию'}).click();const anchor=row.locator('.margin-anchor');await expect(anchor).toHaveText('silver moon');await anchor.click();await expect(page.locator('.margin-popover-text')).toHaveText('A private note');await page.locator('.margin-popover').getByRole('button',{name:'Править',exact:true}).click();await page.getByLabel('Править маргиналию').fill('Edited note');await page.locator('.margin-popover').getByRole('button',{name:'Сохранить',exact:true}).click();await anchor.click();await expect(page.locator('.margin-popover-text')).toHaveText('Edited note');await page.locator('.margin-popover').getByRole('button',{name:'Удалить',exact:true}).click();await expect(anchor).toHaveCount(0);await expect(row.locator('.body')).toHaveText('Alpha silver moon omega');
});

test('Magic switches change saved preferences, live HUD and generated request data',async({page})=>{
 await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();await page.locator('#narrative-name').fill('Magic '+randomUUID());await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();await expect(page.locator('.message[data-id="0"] .body')).toHaveText('Opening');
 await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="arcana"]').click();
 const corvus=page.getByLabel('Corvus включён',{exact:true}),hud=page.getByLabel('Показывать HUD Mens Sana',{exact:true});
 await corvus.check();await hud.check();await expect(page.locator('.magic-hud-preview')).toBeVisible();await hud.uncheck();await expect(page.locator('.magic-hud-preview')).toBeHidden();await expect(corvus).toBeChecked();
 await page.getByLabel('Инъекция паранойи',{exact:true}).check();await page.getByLabel('Невидимые чернила',{exact:true}).uncheck();await page.getByLabel('Авто-Судьба',{exact:true}).uncheck();await page.getByLabel('Diverse Origin включён',{exact:true}).uncheck();
 const request=()=>page.evaluate(async()=>{const {currentStory}=await import('/narrative.js'),{prepareMagic}=await import('/narrative-magic.js');return prepareMagic(currentStory(),'regenerate')});
 const off=await request();expect(off.fate).toEqual([]);expect(off.origin).toBeNull();expect(off.corvus).toMatchObject({enabled:true,paranoiaLink:true,redactedEnabled:false});
 await page.getByLabel('Авто: Все режимы',{exact:true}).check();for(const label of ['Авто: 1 карта','Авто: Комбо (2)','Авто: Триплет (3)'])await expect(page.getByLabel(label,{exact:true})).toBeChecked();
 await page.getByLabel('Авто: Все режимы',{exact:true}).uncheck();await page.getByLabel('Авто: Триплет (3)',{exact:true}).check();await page.getByLabel('Авто: 1 карта',{exact:true}).uncheck();
 await page.getByLabel('Шанс на ход / новый свайп',{exact:true}).fill('100');await page.getByLabel('Колода Арканов включена',{exact:true}).check();await page.getByLabel('Авто-Судьба',{exact:true}).check();await page.getByLabel('Diverse Origin включён',{exact:true}).check();
 const on=await request();expect(on.fate).toHaveLength(3);expect(on.origin).not.toBeNull();
 const stored=await page.evaluate(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('starlight-magic-v1:'));return JSON.parse(localStorage.getItem(k)).prefs});expect(stored).toMatchObject({corvus:true,hud:false,auto:true,chance:100,m1:false,m3:true,origin:true,redactedEnabled:false});
});

test('working story export uses pinned session and downloads actual JSONL; failed export is reported',async({page})=>{
 const name='Export '+randomUUID();await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill(name);await page.locator('#narrative-text').fill('Unicode: Привет ✧');await page.locator('#narrative-confirm').click();await expect(page.locator('.message[data-id="0"] .body')).toHaveText('Unicode: Привет ✧');
 await page.locator('#orbit-toggle').click();const control=page.locator('#narrative-export');
 const request=page.waitForRequest(r=>/\/api\/stories\/[a-f0-9]{32}\/jsonl\?revision=/.test(r.url()));const event=page.waitForEvent('download');
 await control.click();const req=await request;expect(await req.headerValue('x-starlight-instance')).toBe(await page.locator('meta[name="starlight-instance"]').getAttribute('content'));
 const file=await event;expect(file.suggestedFilename()).toBe(name+'.jsonl');const chunks=[];for await(const chunk of await file.createReadStream())chunks.push(chunk);const rows=Buffer.concat(chunks).toString('utf8').trim().split('\n').map(line=>JSON.parse(line));expect(rows.some(r=>r.mes==='Unicode: Привет ✧')).toBeTruthy();
 await page.route('**/api/stories/*/jsonl?revision=*',route=>route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({error:'Тестовая ошибка экспорта'})}));
 if(!await control.isVisible())await page.locator('#orbit-toggle').click();await control.click();await expect(page.locator('#composer-status')).toContainText('Тестовая ошибка экспорта');
});

test('message copy acknowledges successful clipboard writes and resets',async({page})=>{
 await page.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{if(window.failCopy)throw Error('denied');window.lastCopied=value}}})});
 await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();await page.locator('#narrative-name').fill('Copy '+randomUUID());await page.locator('#narrative-text').fill('Copy me');await page.locator('#narrative-confirm').click();
 const copy=page.locator('.message[data-id="0"] .raw-message-copy');await copy.click();await expect(copy).toHaveAttribute('data-copied','true');await expect(copy).toHaveAttribute('aria-label','Скопировано');expect(await page.evaluate(()=>window.lastCopied)).toContain('Copy me');
 await expect(page.locator('#status')).toHaveText('✧ Полный исходный текст скопирован');
 await expect(copy).toHaveAttribute('aria-label','Копировать сообщение целиком',{timeout:5000});
 await expect(page.locator('#status')).not.toHaveText('✧ Полный исходный текст скопирован',{timeout:7000});await page.evaluate(()=>window.failCopy=true);await copy.click();await expect(copy).not.toHaveAttribute('data-copied','true');
});

test('quick erase maps normal display spaces back to Braille source; editor remains exact',async({page})=>{
 await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Braille '+randomUUID());await page.locator('#narrative-text').fill('Первое\u2800второе\u2800третье слово');await page.locator('#narrative-confirm').click();
 const row=page.locator('.message[data-id="0"]');
 for(const mode of ['raw','story']){
  await page.locator('#mode').evaluate((el,value)=>{el.value=value;el.dispatchEvent(new Event('change'))},mode);
  const original=mode==='raw'?'Первое\u2800второе\u2800третье слово':'Первое второе третье слово',shortened=mode==='raw'?'Первое\u2800третье слово':'Первое третье слово',selected=mode==='raw'?'второе\u2800':'второе ';
  await expect.poll(()=>row.locator('.body').textContent()).toBe(original);
  await row.locator('.body').evaluate((el,selected)=>{const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){const i=n.data.indexOf(selected);if(i<0)continue;const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+selected.length);const s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'));return}throw Error('word missing')},selected);
  await page.getByRole('button',{name:'Удалить выделенный фрагмент'}).click();
  await expect.poll(()=>row.locator('.body').textContent()).toBe(shortened);
  await row.getByRole('button',{name:'Править текст',exact:true}).click();await expect(row.getByLabel('Исходный текст сообщения')).toHaveValue('Первое\u2800третье слово');await row.getByRole('button',{name:'Отмена',exact:true}).click();
  await page.locator('#orbit-toggle').click();await page.locator('#narrative-undo').click();await expect.poll(()=>row.locator('.body').textContent()).toBe(original);
 }
});

test('historical itemization is available from a saved message without a fabricated context',async({page})=>{
 await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Itemization '+randomUUID());await page.locator('#narrative-text').fill('Imported opening');await page.locator('#narrative-confirm').click();
 await expect(page.locator('#quick-replies-toggle')).toBeHidden();
 const star=page.locator('.message[data-id="0"] .post-model').getByRole('button',{name:'Статистика запроса',exact:true});
 const typography=await star.evaluate(e=>{const a=getComputedStyle(e),b=getComputedStyle(e.closest('.post-meta'));return {sameSize:a.fontSize===b.fontSize,sameFamily:a.fontFamily===b.fontFamily,sameLineHeight:a.lineHeight===b.lineHeight}});
 expect(typography).toEqual({sameSize:true,sameFamily:true,sameLineHeight:true});await star.click();
 const dialog=page.getByRole('dialog',{name:'✧ Prompt Itemization'});await expect(dialog).toBeVisible();await expect(dialog).toContainText('Полный исторический снимок недоступен');await expect(dialog).not.toContainText('Максимальный вход');
 await dialog.getByRole('button',{name:'Закрыть',exact:true}).click();await expect(dialog).toHaveCount(0);
});
test('historical itemization fetches the exact saved request, not the latest chat state',async({page})=>{
 await page.goto('/');
 const id='1797106557441-21db1794-3b58-4a59-9944-077f888236c4';
 await page.route('**/api/observatory/record?audit='+id,route=>route.fulfill({json:{id,status:'saved',protocol:'gemini',usage:{prompt_tokens:84307,cached_tokens:15188},budget:{estimated:80000,available:84000,context:100000,output:16000,layers:{history:60000,archive:20000},kept:50,dropped:0}}}));
 await page.evaluate(async id=>{const {openMessageItemization}=await import('/observatory.js');openMessageItemization({id:150,auditId:id,model:'gemini-4-neon',chosen:0,valid:[0]})},id);
 const d=page.getByRole('dialog',{name:'✧ Prompt Itemization'});await expect(d).toContainText('Исторический снимок выбранного запроса');await expect(d).toContainText(/15\s188/);await expect(d).toContainText('История чата');await expect(d.locator('.itemization-bar span')).toHaveCount(2);
});

test('Memory Constellation displays immutable delivered blocks with honest attribution',async({page})=>{
 await page.goto('/');
 const story='a'.repeat(32),message='b'.repeat(32);
 await page.route('**/api/memory-delivery?*',route=>{const q=new URL(route.request().url()).searchParams;expect(q.get('story')).toBe(story);expect(q.get('message')).toBe(message);expect(q.get('revision')).toBe('12');expect(q.get('variant')).toBe('1');return route.fulfill({json:{delivery:{mode:'chronicle',generationMode:'send',wireObserved:true,entries:[{source:'memory:verified',tokens:12,confirmed:true,text:'HIDDEN · James only'},{source:'memory:recall:volume:0',tokens:8,confirmed:false,text:'A letter at the window'}]}}})});
 await page.evaluate(async ({story,message})=>{const {openMemoryDelivery}=await import('/observatory.js');openMemoryDelivery({id:story,revision:12},{id:150,chosen:1,valid:[0,1],model:'fixture'},message)},{story,message});
 const d=page.getByRole('dialog',{name:'✧ Memory Constellation'});await expect(d).toBeVisible();await expect(d).toContainText('HIDDEN · James only');await expect(d).toContainText('A letter at the window');await expect(d).toContainText('Выбрано компилятором · точное присутствие не подтверждено');await expect(d).toContainText('не доказательство её влияния');await d.getByRole('button',{name:'Закрыть',exact:true}).click();await expect(d).toHaveCount(0);
});

test('quick erase preserves original whitespace and hidden blocks after metadata projection',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('starlight-display-rules-v1',JSON.stringify([
  {name:'Recap display',pattern:'Old recap',flags:'g',replacement:'Projected recap',enabled:true},
  {name:'Space display',pattern:'[\\u00a0\\u202f]',flags:'g',replacement:' ',enabled:true}
 ])));
 const source='<mobile_header location="Garden" />\n<ru>First.\n\nСохранить\u2800лишние\u00a0слова\u202fконец.</ru>\n<!--SC_MEMORY\nINTERIOR [PRIVATE]: A memory.\n-->\n<en><details><summary>recap</summary>Old recap.</details></en>';
 const expected=source.replace('лишние\u00a0слова\u202f','');
 await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();await page.locator('#narrative-name').fill('Projected erase '+randomUUID());await page.locator('#narrative-text').fill(source);await page.locator('#narrative-confirm').click();
 const row=page.locator('.message[data-id="0"]');await row.locator('.manuscript-recap summary').click();await expect(row.locator('.manuscript-recap .fold-content')).toContainText('Projected recap');
 await row.locator('.body').evaluate(el=>{const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){const pick='лишние слова ',i=n.data.indexOf(pick);if(i<0)continue;const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+pick.length);const s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'));return}throw Error('projected selection missing')});
 await page.getByRole('button',{name:'Удалить выделенный фрагмент'}).click();await expect(row.locator('.body')).toContainText('Сохранить конец.');await expect(row.locator('.inline-editor')).toHaveCount(0);
 await row.getByRole('button',{name:'Править текст',exact:true}).click();await expect(row.getByLabel('Исходный текст сообщения')).toHaveValue(expected);await row.getByRole('button',{name:'Отмена',exact:true}).click();
 await page.locator('#orbit-toggle').click();await page.locator('#narrative-undo').click();await expect(row.locator('.body')).toContainText('лишние слова');await row.getByRole('button',{name:'Править текст',exact:true}).click();await expect(row.getByLabel('Исходный текст сообщения')).toHaveValue(source);
});

test('quick erase keeps manual safeguard for changed prose even when projected phrase occurs in raw metadata',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('starlight-display-rules-v1',JSON.stringify([{name:'Prose display',pattern:'Original phrase',flags:'g',replacement:'Different phrase',enabled:true}])));
 const source='<ru>First.\n\nOriginal phrase</ru>\n<en><details><summary>recap</summary>Different phrase</details></en>';
 await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();await page.locator('#narrative-name').fill('Guarded erase '+randomUUID());await page.locator('#narrative-text').fill(source);await page.locator('#narrative-confirm').click();
 const row=page.locator('.message[data-id="0"]');await expect(row.locator('.body')).toContainText('Different phrase');
 await row.locator('.body p').last().evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);const s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'))});
 await page.getByRole('button',{name:'Удалить выделенный фрагмент'}).click();await expect(row.getByLabel('Исходный текст сообщения')).toHaveValue(source);await expect(row.locator('.inline-editor-note')).toContainText('не имеет однозначного соответствия');
});

for(const reload of [false,true])test('editing old text keeps the reading position'+(reload?' on full reload':' on incremental update'),async({page})=>{
 await page.goto('/');
 const story=await page.evaluate(async()=>{
  const post=async(path,data)=>{const r=await fetch('/api/stories'+path,{method:'POST',headers:{'X-Starlight-Import':'1','Content-Type':'application/json'},body:JSON.stringify(data)});if(!r.ok)throw Error(await r.text());return r.json()};
  let v=await post('',{title:'Scroll anchor',text:'Opening'});
  for(let i=1;i<16;i++)v=await post('/'+v.id,{op:'append',revision:v.revision,role:'assistant',text:i===15?'Tail':i===14?'Scene '+i+'\n\n'+Array.from({length:18},(_,n)=>'Paragraph '+n+' · erase this text. Keep this text.').join('\n\n'):'Scene '+i+' '+('A quiet paragraph. '.repeat(12))});
  await(await import('/narrative.js')).openStory(v.id);return v.id;
 });
 // Near the end, with the previous long reply visible, but not at the tail.
 await expect(page.locator('#last')).toBeEnabled();await page.locator('#last').evaluate(el=>el.click());
 const row=page.locator('.message[data-id="14"]'),view=page.locator('#viewport');
 await expect(row.locator('.body')).toContainText('Paragraph 17');
 await expect.poll(()=>view.evaluate(e=>e.scrollHeight-e.clientHeight-e.scrollTop)).toBeLessThan(3);
 await view.evaluate(e=>{e.dispatchEvent(new Event('wheel'));e.scrollTop-=80});
 await expect.poll(()=>view.evaluate(e=>e.scrollHeight-e.clientHeight-e.scrollTop)).toBeGreaterThan(60);
 await expect(view).not.toHaveAttribute('data-scrolling','true');
 if(reload)await page.route('**/api/stories/'+story+'/delta?*',async route=>{const res=await route.fetch();const data=await res.json();await route.fulfill({json:{story:data.story,reload:true}})});
 const selected=await row.locator('.body').evaluate(el=>{const view=document.querySelector('#viewport').getBoundingClientRect(),ps=[...el.querySelectorAll('p')].filter(p=>p.getBoundingClientRect().top>view.top+15&&p.getBoundingClientRect().bottom<view.bottom-15&&p.textContent.includes('erase this text.'));const p=ps[0];if(!p)throw Error('No visible selection');const n=p.firstChild,offset=n.textContent.indexOf('erase this text. '),r=document.createRange();r.setStart(n,offset);r.setEnd(n,offset+17);const s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'));return p.textContent.match(/Paragraph \d+/)[0]});
 const prior=await row.evaluate((e,label)=>{const p=[...e.querySelectorAll('.body p')].find(p=>p.textContent.startsWith(label+' ·'));return p.getBoundingClientRect().top},selected);
 await page.getByRole('button',{name:'Удалить выделенный фрагмент'}).click();
 const changed=row.locator('.body p').filter({hasText:selected+' · Keep this text.'});await expect(changed).toBeVisible();
 await expect.poll(async()=>Math.abs(await changed.evaluate(p=>p.getBoundingClientRect().top)-prior)).toBeLessThan(20);
 await expect.poll(()=>view.evaluate(e=>e.scrollHeight-e.clientHeight-e.scrollTop)).toBeGreaterThan(20);
});

for(const partial of [false,true])test('quick erase maps native mixed Markdown '+(partial?'partial selection':'whole paragraph'),async({page})=>{
 await page.goto('/');await library(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 const mixed=partial?'*One\u2800two* plain **three four**.':'*Quiet\u2800thought,* — said she. *More\u00a0thought.*';
 const source='<ru>Before.\n\n'+mixed+'\n[MEANWHILE - END]\nAfter.</ru>\n<!--SC_MEMORY\nINTERIOR [PRIVATE]: A memory.\n-->\n<en><details><summary>recap</summary>Old recap.</details></en>';
 const expected=source.replace(mixed,partial?'*One\u2800***four**.':'');
 await page.locator('#narrative-name').fill('Formatted erase '+randomUUID());await page.locator('#narrative-text').fill(source);await page.locator('#narrative-confirm').click();
 const row=page.locator('.message[data-id="0"]'),paragraph=row.locator('.body p').filter({hasText:partial?'One two':'Quiet thought'});
 await expect(paragraph.locator('em').first()).toBeVisible();await expect(paragraph.locator(partial?'strong':'em').last()).toBeVisible();
 await paragraph.evaluate((p,partial)=>{const r=document.createRange();if(partial){const a=p.querySelector('em').firstChild,b=p.querySelector('strong').firstChild;r.setStart(a,4);r.setEnd(b,6)}else r.selectNodeContents(p);const s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'))},partial);
 await page.getByRole('button',{name:'Удалить выделенный фрагмент'}).click();
 if(partial){await expect(row.locator('.body em')).toHaveText('One ');await expect(row.locator('.body strong')).toHaveText('four')}else await expect(row.locator('.body')).not.toContainText('Quiet thought');
 await expect(row.locator('.scene-transition')).toContainText('MEANWHILE');await expect(row.locator('.body')).toContainText('After.');await expect(row.locator('.inline-editor')).toHaveCount(0);
 await row.getByRole('button',{name:'Править текст',exact:true}).click();await expect(row.getByLabel('Исходный текст сообщения')).toHaveValue(expected);await row.getByRole('button',{name:'Отмена',exact:true}).click();
 await page.locator('#orbit-toggle').click();await page.locator('#narrative-undo').click();await expect(paragraph).toBeVisible();
});

test('message-local undo arrow restores quick deletions individually after reload',async({page})=>{
 await page.goto('/');const story=await page.evaluate(async()=>{
  const post=async(path,data)=>{const r=await fetch('/api/stories'+path,{method:'POST',headers:{'X-Starlight-Import':'1','Content-Type':'application/json'},body:JSON.stringify(data)});if(!r.ok)throw Error(await r.text());return r.json()};
  let v=await post('',{title:'Erase history',text:'First. remove one. remove two. Last.'});v=await post('/'+v.id,{op:'append',revision:v.revision,text:'Another message'});await(await import('/narrative.js')).openStory(v.id);return v.id;
 });
 const first=page.locator('.message[data-id="0"]'),second=page.locator('.message[data-id="1"]'),undo=first.locator('.quick-erase-undo');
 await expect(first.locator('.body')).toHaveText('First. remove one. remove two. Last.');await expect(undo).toBeHidden();await expect(second.locator('.quick-erase-undo')).toBeHidden();
 const erase=async text=>{await first.locator('.body').evaluate((el,text)=>{const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){const at=n.data.indexOf(text);if(at<0)continue;const r=document.createRange();r.setStart(n,at);r.setEnd(n,at+text.length);const s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'));return}throw Error('Selection missing')},text);await page.getByRole('button',{name:'Удалить выделенный фрагмент'}).click()};
 await erase('remove one. ');await expect(first.locator('.body')).toHaveText('First. remove two. Last.');await expect(undo).toBeVisible();
 await erase('remove two. ');await expect(first.locator('.body')).toHaveText('First. Last.');await expect(undo).toHaveAttribute('title',/осталось 2/);await expect(undo.locator('svg')).toBeVisible();expect(await undo.evaluate(e=>e.nextElementSibling.getAttribute('aria-label'))).toBe('Править текст');
 await second.getByRole('button',{name:'Править текст',exact:true}).click();await second.getByLabel('Исходный текст сообщения').fill('Other message edited');await second.getByRole('button',{name:'Сохранить',exact:true}).click();await expect(second.locator('.body')).toHaveText('Other message edited');
 await page.reload();await page.evaluate(async id=>{await(await import('/narrative.js')).openStory(id)},story);await expect(undo).toBeVisible();await expect(undo).toHaveAttribute('title',/осталось 2/);
 await undo.click();await expect(first.locator('.body')).toHaveText('First. remove two. Last.');await expect(undo).toBeVisible();await expect(second.locator('.body')).toHaveText('Other message edited');
 await undo.click();await expect(first.locator('.body')).toHaveText('First. remove one. remove two. Last.');await expect(undo).toBeHidden();await expect(second.locator('.quick-erase-undo')).toBeHidden();await expect(second.locator('.body')).toHaveText('Other message edited');
});

test('quick erase spans separate narration and dialogue blocks and undo restores exact source',async({page})=>{
 await page.goto('/');
 const selection='She⠀paused by the door.\n\n"Did you notice?"\n\n— she asked.\n\n"That was unusual."';
 const source='<mobile_header location="School" />\n<ru>Opening.\n\n'+selection+'\n\nHe waited.</ru>\n<!--SC_MEMORY\nNOTE: Keep.\n-->\n<en><details><summary>recap</summary>Old recap.</details></en>';
 const expected=source.replace(selection,'');
 await page.evaluate(async source=>{
  const post=async(path,data)=>{const r=await fetch('/api/stories'+path,{method:'POST',headers:{'X-Starlight-Import':'1','Content-Type':'application/json'},body:JSON.stringify(data)});if(!r.ok)throw Error(await r.text());return r.json()};
  let v=await post('',{title:'Multi-block erase',text:'Opening'});v=await post('/'+v.id,{op:'append',revision:v.revision,role:'assistant',text:source});await(await import('/narrative.js')).openStory(v.id);
 },source);
 const row=page.locator('.message[data-id="1"]'),body=row.locator('.body');
 await expect(body.locator('.celestial-whisper')).toHaveCount(2);
 await body.evaluate(el=>{const first=[...el.children].find(p=>p.textContent==='She paused by the door.'),last=[...el.children].find(p=>p.textContent==='"That was unusual."');if(!first||!last)throw Error('Selection missing');const r=document.createRange();r.setStart(first.firstChild,0);r.setEnd(last.lastChild,last.lastChild.textContent.length);const s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'))});
 await page.getByRole('button',{name:'Удалить выделенный фрагмент'}).click();
 await expect(body).not.toContainText('She paused');await expect(body).toContainText('He waited.');await expect(row.locator('.inline-editor')).toHaveCount(0);
 await row.getByRole('button',{name:'Править текст',exact:true}).click();await expect(row.getByLabel('Исходный текст сообщения')).toHaveValue(expected);await row.getByRole('button',{name:'Отмена',exact:true}).click();
 await row.locator('.quick-erase-undo').click();await expect(body.locator('.celestial-whisper')).toHaveCount(2);
 await row.getByRole('button',{name:'Править текст',exact:true}).click();await expect(row.getByLabel('Исходный текст сообщения')).toHaveValue(source);
});

for(const mode of ['single','mixed','boundary'])test('quick erase proves unchanged native '+mode+' selection',async({page})=>{
 if(mode!=='boundary')await page.addInitScript(()=>localStorage.setItem('starlight-display-rules-v1',JSON.stringify([{name:'Other paragraph display only',pattern:'Old label',flags:'g',replacement:'New display label',enabled:true}])));
 const first='A traveler⠀put the silver box on the table.',second='She paused. ~~Remove this note.~~ Then she walked away.';
 const source='<mobile_header location="Archive" />\n<ru>Old label.\n\n'+first+'\n\n'+second+'\n[MEANWHILE - END]\nFinish.</ru>\n<!--SC_MEMORY\nNOTE: Keep exact.\n-->\n<en><details><summary>recap</summary>Original recap.</details></en>';
 const expected=source.replace(mode==='mixed'?first+'\n\n'+second:first,'');
 await page.goto('/');
 await page.evaluate(async source=>{
  const post=async(path,data)=>{const r=await fetch('/api/stories'+path,{method:'POST',headers:{'X-Starlight-Import':'1','Content-Type':'application/json'},body:JSON.stringify(data)});if(!r.ok)throw Error(await r.text());return r.json()};
  let v=await post('',{title:'Local projection erase',text:'Opening'});v=await post('/'+v.id,{op:'append',revision:v.revision,role:'assistant',text:source});await(await import('/narrative.js')).openStory(v.id);
 },source);
 const row=page.locator('.message[data-id="1"]'),body=row.locator('.body');
 await expect(body).toContainText(mode==='boundary'?'Old label':'New display label');await expect(body.locator('del')).toHaveText('Remove this note.');
 await body.evaluate((el,mode)=>{
  const a=[...el.children].find(p=>p.textContent.startsWith('A traveler put')),b=[...el.children].find(p=>p.textContent.startsWith('She paused.'));
  if(!a||!b)throw Error('Native paragraphs missing');
  const r=document.createRange();r.setStart(a.firstChild,0);if(mode==='boundary')r.setEnd(b.firstChild,0);else{const end=mode==='single'?a:b;r.setEnd(end.lastChild,end.lastChild.textContent.length)}
  const s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'));
 },mode);
 await page.getByRole('button',{name:'Удалить выделенный фрагмент'}).click();
 await expect(body).not.toContainText('A traveler put');await expect(row.locator('.inline-editor')).toHaveCount(0);
 await expect(body).toContainText(mode==='boundary'?'Old label':'New display label');await expect(body).toContainText('Finish.');
 if(mode!=='mixed')await expect(body.locator('del')).toHaveText('Remove this note.');else await expect(body.locator('del')).toHaveCount(0);
 await row.getByRole('button',{name:'Править текст',exact:true}).click();await expect(row.getByLabel('Исходный текст сообщения')).toHaveValue(expected);await row.getByRole('button',{name:'Отмена',exact:true}).click();
 await row.locator('.quick-erase-undo').click();await expect(body).toContainText('A traveler put');await row.getByRole('button',{name:'Править текст',exact:true}).click();await expect(row.getByLabel('Исходный текст сообщения')).toHaveValue(source);
});

test('Memory Constellation distinguishes original index coverage and admitted passages',async({page})=>{
 await page.goto('/');
 const story='a'.repeat(32),message='b'.repeat(32);
 await page.route('**/api/memory-delivery?*',route=>route.fulfill({json:{delivery:{mode:'chronicle',generationMode:'send',wireObserved:true,entries:[{source:'memory:archive-hand',tokens:8,confirmed:true,text:'Archive index'}],awakening:{version:1,status:'local-synergy',originalDenseState:'complete',originalDenseCoverage:{rows:40,indexed:12,passages:123,partial:false},originalDenseHits:1,originalDenseWidening:{state:'complete',candidates:3,sourceContext:{state:'selected',candidates:8}}},narrativeLoops:{version:1,arcs:1,annotationsDeferred:6,historicalPoses:2}}}}));
 await page.evaluate(async ({story,message})=>{const {openMemoryDelivery}=await import('/observatory.js');openMemoryDelivery({id:story,revision:12},{id:150,chosen:1,valid:[0,1],model:'fixture'},message)},{story,message});
 const d=page.getByRole('dialog',{name:'✧ Memory Constellation'});
 await d.getByText('✧ Astral Awakening · диагностика поиска',{exact:true}).click();
 await expect(d).toContainText('Индекс оригиналов · поиск');
 await expect(d).toContainText(/12\s*\/\s*40\s*·\s*123 фрагментов/);
 await expect(d).toContainText('Индекс оригиналов · допущено');
 await expect(d).toContainText('Проверено разных эпизодов: 3');
 await expect(d).toContainText('Индекс оригиналов · связь с подтверждённым событием');
 await expect(d).toContainText('Подтверждён точный фрагмент');
 await expect(d).toContainText('Повторные наблюдения отложены в проекции истории');
 await expect(d).toContainText('Прошлые снимки поз обозначены как исторические');
});

test('branch at fifth message preserves enabled Chronicle before the first volume',async({page})=>{
 await page.goto('/');
 const headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const post=async(path,data)=>{const r=await page.request.post(path,{headers,data});expect(r.ok(),await r.text()).toBeTruthy();return r.json()};
 const old=await(await page.request.get('/api/chronicle/settings',{headers})).json();
 const shared=await post('/api/chronicle/settings',{revision:old.revision,settings:{recent:8,budget:24000,recapsPerVolume:40,autoPrepare:true,autoEpoch:false,volumesPerEpoch:5,reservePercent:0,profile:'@current',context:100000,maxOutput:8192,prompt:'',livingEnabled:true,stableEnabled:false}});
 try{
  const c=await post('/api/identity',{kind:'character',payload:{name:'Early branch '+randomUUID(),first_mes:'Greeting'}});
  let s=await post('/api/stories',{title:'Original '+randomUUID(),text:'Greeting',binding:{character:c.id}});
  for(let i=2;i<=7;i++)s=await post('/api/stories/'+s.id,{op:'append',revision:s.revision,text:'Scene '+i,role:i%2?'assistant':'user'});
  await page.evaluate(id=>import('/narrative.js').then(n=>n.openStory(id,4)),s.id);
  const fifth=page.locator('.message[data-id="4"]');await expect(fifth.locator('.body')).toHaveText('Scene 5');
  await fifth.getByRole('button',{name:'Действия сообщения'}).click();await fifth.getByRole('button',{name:'Ветка',exact:true}).click();
  const title='Early fork '+randomUUID();await page.locator('#narrative-name').fill(title);await page.locator('#narrative-confirm').click();await expect(page.locator('#story-title')).toHaveText(title);
  await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="memory"]').click();
  await expect(page.getByRole('checkbox',{name:'Память включена',exact:true})).toBeChecked();
  const state=await page.evaluate(async()=>{const {currentStory}=await import('/narrative.js');return (await(await fetch('/api/stories/'+currentStory().id+'/memory?view=review',{headers:{'X-Starlight-Import':'1'}})).json()).memory});
  expect(state.mode).toBe('chronicle');expect(state.volumes).toHaveLength(0);expect(state.stableConfig.enabled).toBe(false);expect(state.stableConfig.living).toBe(true);
  expect(state.sharedAllocatorEnabled).toBe(true);expect(state.prevolumeNotesEnabled).toBe(true);
  await page.getByText('Расширенные настройки',{exact:true}).click();
  await page.getByText('✧ Eternal Memory',{exact:true}).click();
  await expect(page.getByText(/Шкатулка аннотаций\. Штатная часть/)).toBeVisible();
  await expect(page.getByText(/Единый отбор памяти\. При включённом/)).toBeVisible();
  await expect(page.getByRole('checkbox',{name:/Единый отбор памяти|Шкатулка аннотаций/})).toHaveCount(0);
 }finally{const now=await(await page.request.get('/api/chronicle/settings',{headers})).json();await post('/api/chronicle/settings',{revision:now.revision,settings:old.settings,checkpointRestore:old.settings===null})}
});
