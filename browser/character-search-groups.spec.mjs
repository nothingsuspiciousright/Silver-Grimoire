import {test,expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';

test('character search groups verified branch hits across cursor pages, retains branch actions and leaves ordinary lists unchanged',async({page})=>{
 await page.goto('/');
 const name='Family '+randomUUID(),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin},post=async(path,data)=>(await(await page.request.post('/api/'+path,{headers,data})).json());
 const character=await post('identity',{kind:'character',payload:{name}}),rootTitle=name+' original',text='Shared exact scene';
 const original=await post('stories',{title:rootTitle,text,binding:{character:character.id}}),
 branch=await post('stories',{title:rootTitle+' - Branch #3',text,binding:{character:character.id}}),
 clone=await post('stories',{title:rootTitle+' - Branch #3',text,binding:{character:character.id}}),
 second=await post('stories',{title:rootTitle+' - Branch #4',text,binding:{character:character.id}});
 const hit=(story,family)=>({id:story.id,title:story.title,revision:story.revision,messages:1,bytes:100,updatedAt:'2026-01-01T00:00:00.000Z',preview:{text},match:{kind:'content',index:0},...(family?{lineageId:original.id,lineageTitle:rootTitle}:{})});
 const hits=[hit(branch,true),hit(clone,false),hit(original,true),hit(second,true)];let calls=0;
 await page.route('**/api/stories/search',async r=>{
  calls++;
  const cursor=r.request().postDataJSON().cursor;
  return r.fulfill({json:{stories:cursor?hits.slice(2):hits.slice(0,2),next:cursor?null:'second',scanned:cursor?4:2,totalChats:4,errors:[]}});
 });
 await page.evaluate(async id=>{const {mountCharacterChats}=await import('/narrative.js');const host=document.createElement('div');host.id='test-character-search';document.body.append(host);mountCharacterChats(host,id,()=>host.remove())},character.id);
 const list=page.locator('#test-character-search .character-chat-rows'),search=page.getByLabel('Поиск по названиям и содержимому чатов персонажа');
 await expect(list.locator('.character-chat-card')).toHaveCount(4);
 await expect(list.locator('.character-chat-family')).toHaveCount(0);
 await search.fill('Shared exact');
 const family=list.locator('.character-chat-family');
 await expect(family).toHaveCount(1);
 await expect(family.locator('summary')).toContainText('Чаты · 3');
 await expect(family.locator('summary')).toContainText(text);
 await expect(list.locator(':scope > .character-chat-card')).toHaveCount(1);
 await expect(list.locator(':scope > .character-chat-card .character-chat-title')).toHaveText(clone.title);
 await expect(family.locator('.character-chat-card')).toHaveCount(0);
 expect(calls).toBe(2);
 await family.locator('summary').click();
 await expect(family.locator('.character-chat-title')).toHaveText([branch.title,original.title,second.title]);
 await expect(family.locator('.character-chat-preview')).toHaveText(['#1 · К совпадению','#1 · К совпадению','#1 · К совпадению']);
 const branchCard=family.locator('.character-chat-card').first();
 for(const action of ['В избранное','Переименовать чат','Экспорт JSONL','Экспорт TXT','Переместить в корзину'])await expect(branchCard.getByRole('button',{name:action,exact:true})).toBeVisible();
 const request=page.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith('/api/stories/'+branch.id)&&r.postDataJSON().op==='story-favorite');
 await branchCard.getByRole('button',{name:'В избранное',exact:true}).click();expect((await request).postDataJSON().favorite).toBe(true);
 await expect(family.locator('.character-chat-title')).toHaveText([branch.title,original.title,second.title]);
 const renamed=second.title+' renamed',renameRequest=page.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith('/api/stories/'+second.id)&&r.postDataJSON().op==='rename');
 await family.locator('.character-chat-card').last().getByRole('button',{name:'Переименовать чат',exact:true}).click();await page.locator('#narrative-name').fill(renamed);
 hits[3].title=renamed;await page.locator('#narrative-confirm').click();expect((await renameRequest).postDataJSON().title).toBe(renamed);
 await expect(family.locator('.character-chat-title')).toHaveText([branch.title,original.title,renamed]);
 const trashRequest=page.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith('/api/stories/'+branch.id)&&r.postDataJSON().op==='story-trash');
 hits.splice(0,1);page.once('dialog',d=>d.accept());await family.locator('.character-chat-card').first().getByRole('button',{name:'Переместить в корзину',exact:true}).click();expect((await trashRequest).postDataJSON().op).toBe('story-trash');
 // The fixture's next search page now excludes the trashed branch; the other branch and root survive.
 await expect(family.locator('.character-chat-title')).toHaveText([original.title,renamed]);
 const download=page.waitForEvent('download');await family.locator('.character-chat-card').last().getByRole('button',{name:'Экспорт TXT',exact:true}).click();expect((await download).suggestedFilename()).toContain('Branch #4');
 await family.locator('.character-chat-card').last().locator('.character-chat-preview').click();
 await expect(page.locator('#test-character-search')).toHaveCount(0);await expect(page.locator('#story-title')).toHaveText(renamed);
});

test('character search family pages are bounded, distinct snippets retained and later groups accessible',async({page})=>{
 await page.goto('/');
 const marker='family fixture',hit=(id,opts={})=>({id,title:id,messages:1,preview:{text:marker},match:{kind:'content',index:0},...opts});
 const branches=Array.from({length:14},(_,i)=>hit('branch '+i,{lineageId:'root',lineageTitle:'Original family',...(i===13?{preview:{text:'Distinct selected variant'}}:{})}));
 const standalones=Array.from({length:25},(_,i)=>hit('independent '+i));
 await page.route('**/api/stories/page?**',r=>r.fulfill({json:{stories:[],total:0,next:null}}));
 await page.route('**/api/stories/search',r=>{const cursor=r.request().postDataJSON().cursor;return r.fulfill({json:{stories:cursor?'b'===cursor?standalones.slice(10):[]:[...branches,...standalones.slice(0,10)],next:cursor?null:'b',scanned:cursor?39:24,totalChats:39,errors:[]}})});
 await page.evaluate(async()=>{const {mountCharacterChats}=await import('/narrative.js');const host=document.createElement('div');host.id='test-character-search';document.body.append(host);mountCharacterChats(host,'fixture',()=>host.remove())});
 const host=page.locator('#test-character-search'),family=host.locator('.character-chat-family'),search=host.getByLabel('Поиск по названиям и содержимому чатов персонажа');
 await search.fill(marker);
 await expect(family.locator('summary')).toContainText('Чаты · 14');
 await expect(family.locator('.character-chat-family-preview')).toHaveCount(0);
 await family.locator('summary').click();await expect(family.locator('.character-chat-card')).toHaveCount(12);
 await family.getByRole('button',{name:'Чаты ›',exact:true}).click();await expect(family.locator('.character-chat-card')).toHaveCount(2);await expect(family.locator('.character-chat-preview').last()).toContainText('Distinct selected variant');
 await host.getByRole('button',{name:'Дальше ›',exact:true}).click();await expect(family).toHaveCount(0);await expect(host.locator('.character-chat-card')).toHaveCount(2);
 await host.getByRole('button',{name:'‹ Назад',exact:true}).click();await expect(family).toHaveCount(1);await expect(family.locator('.character-chat-card')).toHaveCount(2);
 await host.getByRole('button',{name:'Очистить поиск',exact:true}).click();await expect(family).toHaveCount(0);await expect(host.locator('.character-chat-card')).toHaveCount(0);
});

test('Scene Finder shows results and denominator while searching; zero-hit pages do not rebuild groups',async({page})=>{
 let releaseSecond,releaseThird;
 const secondGate=new Promise(r=>releaseSecond=r),thirdGate=new Promise(r=>releaseThird=r);
 const hit={story:'root',title:'Live fixture',revision:1,index:0,sharedKey:'message-0',snippet:'Visible before search completion',lineageId:'root',lineageTitle:'Live fixture',role:'assistant',name:'Narrator'};
 await page.route('**/api/stories/search',async r=>{
  const {cursor}=r.request().postDataJSON();
  if(cursor==='second')await secondGate;
  if(cursor==='third')await thirdGate;
  const hits=cursor==='second'?[]:cursor==='third'?[{...hit,index:1,sharedKey:'message-1',snippet:'Second result'}]:[hit];
  return r.fulfill({json:{hits,next:cursor==='third'?null:cursor==='second'?'third':'second',visited:5,totalMessages:15,totalChats:4,indexed:0,errors:cursor==='second'?[{story:'broken-fixture',title:'Unavailable fixture'}]:[]}});
 });
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="search"]').click();
 const finder=page.locator('.scene-finder'),status=finder.locator('.library-status'),group=finder.locator('.scene-group');
 await finder.getByLabel('Фраза Scene Finder').fill('fixture');await finder.getByRole('button',{name:'Найти',exact:true}).click();
 await expect(group).toHaveCount(1);await expect(status).toContainText('5/15 сообщений');await expect(status).toContainText('поиск идёт');await group.locator('summary').first().click();await expect(group.locator('.scene-hit')).toHaveCount(1);
 await group.evaluate(el=>{el.dataset.rebuildProbe='kept'});
 releaseSecond();await expect(status).toContainText('10/15 сообщений');await expect(group).toHaveAttribute('data-rebuild-probe','kept');await expect(finder.locator('.scene-skipped summary')).toContainText('Не удалось прочитать · 1');await finder.locator('.scene-skipped summary').click();await expect(finder.locator('.scene-skipped')).toContainText('Unavailable fixture');
 releaseThird();await expect(status).toContainText('поиск завершён');await expect(status).toContainText('15/15 сообщений');await expect(group.locator('.scene-hit')).toHaveCount(2);
});

test('real server recognizes imported branch families in both search panels without merging unrelated first scenes',async({page})=>{
 await page.goto('/');
 const marker='fixture'+randomUUID().replaceAll('-',''),name='Import family '+marker,headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const post=async(path,data)=>{const r=await page.request.post('/api/'+path,{headers,data});expect(r.ok()).toBeTruthy();return r.json()};
 const character=await post('identity',{kind:'character',payload:{name}}),title=name+' - 2020-01-01@00h00m00s000ms';
 const common='First fictional opening with '+marker+' and a lantern.';
 const base=await post('stories',{title,text:common,binding:{character:character.id}});
 const branch=await post('stories',{title:title+' - Branch #3',text:common,binding:{character:character.id}});
 const independent=await post('stories',{title:title+' - Branch #9',text:'A completely different opening with '+marker+'.',binding:{character:character.id}});
 await page.evaluate(async id=>{const {mountCharacterChats}=await import('/narrative.js');const host=document.createElement('div');host.id='test-character-real';document.body.append(host);mountCharacterChats(host,id,()=>host.remove())},character.id);
 const host=page.locator('#test-character-real');await host.getByLabel('Поиск по названиям и содержимому чатов персонажа').fill(marker);
 // The query also matches the title; the family decision is proven from
 // actual stored source rows rather than mocked lineage metadata.
 const family=host.locator('.character-chat-family');
 await expect(family.locator('summary')).toContainText('Чаты · 2');await family.locator('summary').click();
 await expect(family.locator('.character-chat-title')).toHaveCount(2);
 await expect(host.locator('.character-chat-rows > .character-chat-card .character-chat-title')).toHaveText(independent.title);
 await page.evaluate(()=>document.querySelector('#test-character-real')?.remove());
 await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="search"]').click();
 const finder=page.locator('.scene-finder');await finder.getByLabel('Фраза Scene Finder').fill(marker);await finder.getByRole('button',{name:'Найти',exact:true}).click();
 await expect(finder.locator('.library-status')).toContainText('поиск завершён');
 await expect(finder.locator('.library-status')).toContainText('Найдено 2 сообщений · чатов 2');
 const group=finder.locator('.scene-group').filter({has:page.getByText(base.title,{exact:true})});
 await group.locator('summary').first().click();await expect(group.locator('.scene-hit')).toHaveCount(1);
 await expect(group.locator('.scene-occurrences summary')).toContainText('Другие места · 1');
 await group.locator('.scene-occurrences summary').click();await expect(group.locator('.scene-occurrence-list')).toContainText(branch.title);
});

test('Scene Finder error drawer downloads an original and shows text-free local inspection',async({page})=>{
 const id='a'.repeat(32),raw='{"mes":"synthetic"}\n{"mes": broken\n';
 await page.route('**/api/stories/search',r=>r.fulfill({json:{hits:[],next:null,visited:1,totalMessages:2,totalChats:1,indexed:0,errors:[{story:id,title:'Broken fictional archive',lazy:true,revision:null,reason:'Некорректная JSON-запись истории',fromMessage:2}]}}));
 await page.route('**/api/stories/'+id+'/diagnostic-export?revision=archive',r=>{expect(r.request().headers()['x-starlight-import']).toBe('1');return r.fulfill({body:raw,contentType:'application/octet-stream'})});
 await page.route('**/api/stories/'+id+'/diagnostic-check',r=>r.fulfill({json:{physicalLines:2,validRows:1,invalidRows:1,validAfterFirstError:0,issues:[{line:2,reason:'Нарушен синтаксис JSON'}]}}));
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="search"]').click();
 const finder=page.locator('.scene-finder');await finder.getByLabel('Фраза Scene Finder').fill('synthetic');await finder.getByRole('button',{name:'Найти',exact:true}).click();
 const drawer=finder.locator('.scene-skipped');await drawer.locator('summary').click();
 await drawer.getByRole('button',{name:'Проверить файл',exact:true}).click();await expect(drawer).toContainText('строка 2: Нарушен синтаксис JSON');
 const downloadPromise=page.waitForEvent('download');await drawer.getByRole('button',{name:'Скачать оригинал',exact:true}).click();const download=await downloadPromise;
 expect(download.suggestedFilename()).toBe('Broken fictional archive.diagnostic.jsonl');
 const {readFile}=await import('node:fs/promises');expect(await readFile(await download.path(),'utf8')).toBe(raw);await expect(drawer).toContainText('История не изменена');
});

test('real imported anonymous timestamp branches collapse identical full matches across pages, not merely identical snippets',async({page})=>{
 await page.goto('/');
 const marker='fixture'+randomUUID().replaceAll('-',''),headers={'Content-Type':'application/json','X-Starlight-Import':'1',Origin:new URL(page.url()).origin};
 const post=async(path,data)=>{const r=await page.request.post('/api/'+path,{headers,data});expect(r.ok()).toBeTruthy();return r.json()};
 const character=await post('identity',{kind:'character',payload:{name:'Anonymous '+marker}});
 const shared='A lantern '+marker+' '+('Fictional details after the excerpt. '.repeat(12));
 const imported=async(i,tail)=>{
  const title=`Branch #${i} - 2025-10-02@21h33m23s`,data=Buffer.from(JSON.stringify({name:'Narrator',is_user:false,mes:shared+tail})+'\n');
  const r=await page.request.post('/api/library/import',{headers:{...headers,'Content-Type':'application/octet-stream','X-Starlight-Filename':encodeURIComponent(title+'.jsonl')},data});expect(r.ok()).toBeTruthy();
  const {entry}=await r.json();return post('stories',{source:entry.id,title,binding:{character:character.id}});
 };
 const a=await imported(10,'same ending'),b=await imported(11,'same ending'),c=await imported(12,'different ending');
 // Keep actual server search, but force one hit per cursor to test the merge.
 await page.route('**/api/stories/search',r=>r.continue({postData:JSON.stringify({...r.request().postDataJSON(),limit:1})}));
 await page.evaluate(async id=>{const {mountCharacterChats}=await import('/narrative.js');const host=document.createElement('div');host.id='test-anonymous-branches';document.body.append(host);mountCharacterChats(host,id,()=>host.remove())},character.id);
 const host=page.locator('#test-anonymous-branches'),search=host.getByLabel('Поиск по названиям и содержимому чатов персонажа');
 await expect(host.locator('.character-chat-card')).toHaveCount(3);await search.fill(marker);
 const family=host.locator('.character-chat-family');await expect(family).toHaveCount(1);await expect(family.locator('summary')).toContainText('Совпадение №1');await expect(family.locator('summary')).toContainText('Чаты · 2');
 await expect(host.locator('.character-chat-rows > .character-chat-card .character-chat-title')).toHaveText(c.title);
 await family.locator('summary').click();await expect(family.locator('.character-chat-title')).toHaveCount(2);
 expect((await family.locator('.character-chat-title').allTextContents()).sort()).toEqual([a.title,b.title].sort());
 await expect(family.locator('.character-chat-preview')).toHaveText(['#1 · К совпадению','#1 · К совпадению']);
 await host.getByRole('button',{name:'Очистить поиск',exact:true}).click();await expect(family).toHaveCount(0);await expect(host.locator('.character-chat-card')).toHaveCount(3);
});
