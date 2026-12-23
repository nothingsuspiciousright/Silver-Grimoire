import {openLegacyArchive} from './fixtures.mjs';
import {test,expect} from '@playwright/test';
import {randomUUID,createHash} from 'node:crypto';
test('persistent catalog, duplicate, original export and reader',async({page,request})=>{
 const unique='Library '+randomUUID(),name=unique+'.jsonl',body=Buffer.from(JSON.stringify({character_name:'Test',chat_metadata:{}})+'\n'+JSON.stringify({mes:'Original '+unique,swipes:['Original '+unique,'Alternative'],unknown:true})+'\n');
 await page.goto('/');await openLegacyArchive(page);
 await page.getByLabel('Импорт историй в библиотеку').setInputFiles({name,mimeType:'application/json',buffer:body});
 await expect(page.locator('.library-import-report')).toContainText('сохранено');
 await page.getByLabel('Поиск в библиотеке').fill(unique);
 await expect(page.locator('.library-story')).toHaveCount(1);await expect(page.locator('.library-story')).toContainText(name);
 await page.getByLabel('Импорт историй в библиотеку').setInputFiles({name,mimeType:'application/json',buffer:body});await expect(page.locator('.library-import-report')).toContainText('уже в библиотеке');
 const id=createHash('sha256').update(body).digest('hex');
 const downloaded=await request.get('/api/library/'+id+'/original');expect(downloaded.ok()).toBeTruthy();expect(await downloaded.body()).toEqual(body);
 await page.reload();await openLegacyArchive(page);
 await page.getByLabel('Поиск в библиотеке').fill(unique);await expect(page.locator('.library-story')).toHaveCount(1);
 await page.locator('.library-story').getByRole('button',{name:'Читать',exact:true}).click();
 await expect(page.locator('.message .body')).toHaveText('Original '+unique);
 const denied=await request.post('/api/library/import',{data:body,headers:{'content-type':'application/octet-stream'}});expect(denied.status()).toBe(403);
});

test('library organisation and reversible archive',async({page})=>{
 const unique='Organise '+randomUUID(),name=unique+'.jsonl',body=Buffer.from(JSON.stringify({mes:unique})+'\n');
 await page.goto('/');await openLegacyArchive(page);
 await page.getByLabel('Импорт историй в библиотеку').setInputFiles({name,mimeType:'application/json',buffer:body});
 await expect(page.locator('.library-import-report')).toContainText('сохранено');await page.getByLabel('Поиск в библиотеке').fill(unique);
 const card=page.locator('.library-story');await expect(card).toHaveCount(1);await card.getByRole('button',{name:'Править',exact:true}).click();
 await card.getByLabel('Название',{exact:true}).fill('New '+unique);await card.getByLabel('Коллекция',{exact:true}).fill('Moon');await card.getByLabel('Теги через запятую').fill('rose, star');await card.getByRole('button',{name:'Сохранить',exact:true}).click();
 await expect(card).toContainText('New '+unique);await expect(card).toContainText('rose');await card.getByRole('button',{name:'В избранное',exact:true}).click();
 await expect(card.getByRole('button',{name:'Убрать из избранного'})).toBeVisible();await page.getByLabel('Раздел библиотеки').selectOption('favorite');await expect(card).toHaveCount(1);
 await card.getByRole('button',{name:'В архив',exact:true}).click();await expect(card).toHaveCount(0);await page.getByLabel('Раздел библиотеки').selectOption('archive');await expect(card).toHaveCount(1);
 await card.getByRole('button',{name:'Восстановить',exact:true}).click();await expect(card).toHaveCount(0);await page.getByLabel('Раздел библиотеки').selectOption('active');await expect(card).toHaveCount(1);
 await card.getByRole('button',{name:'Проверить SHA',exact:true}).click();await expect(page.locator('.library-view > .library-status')).toContainText('SHA-256 совпадает');
});

test('silver loading follows slow import progress and disappears after failures',async({page})=>{
 await page.goto('/');await openLegacyArchive(page);
 let releaseFirst,releaseSecond;
 const first=new Promise(r=>releaseFirst=r),second=new Promise(r=>releaseSecond=r);let calls=0;
 await page.route('**/api/library/import',async route=>{calls++;if(calls===1){await first;await route.fulfill({status:201,json:{duplicate:false}})}else{await second;await route.fulfill({status:422,json:{error:'Fixture failure'}})}});
 const file=name=>({name,mimeType:'application/json',buffer:Buffer.from('{"mes":"Fixture"}')});
 await page.getByLabel('Импорт историй в библиотеку').setInputFiles([file('a.jsonl'),file('b.jsonl')]);
 const loader=page.locator('#starlight-loading');await expect(loader).toBeVisible();await expect(loader.locator('.loading-star')).toHaveCount(12);
 await expect(loader.locator('#loading-detail')).toContainText('0 / 2');releaseFirst();
 await expect(loader.locator('#loading-detail')).toContainText('1 / 2');releaseSecond();
 await expect(loader).not.toBeVisible();await expect(page.locator('.library-import-report')).toContainText('Fixture failure');
});

test('library search immediately invalidates old clickable cards and opens the filtered story',async({page})=>{
 const title='Search race '+randomUUID();await page.goto('/');await openLegacyArchive(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();await page.locator('#narrative-name').fill(title);await page.locator('#narrative-text').fill('Search race opening');await page.locator('#narrative-confirm').click();await expect(page.locator('.message .body')).toHaveText('Search race opening');await openLegacyArchive(page);
 const card=page.locator('.working-list article').filter({has:page.getByRole('heading',{name:title,exact:true})});await expect(card).toBeVisible();
 const stale=await page.getByLabel('Поиск в библиотеке').evaluate((input,title)=>{input.value=title;input.dispatchEvent(new Event('input',{bubbles:true}));return document.querySelectorAll('.unified-working article').length},title);expect(stale).toBe(0);
 await card.getByRole('button',{name:'Открыть историю',exact:true}).click();await expect(page.locator('#panel')).toBeHidden();await expect(page.locator('.message .body')).toHaveText('Search race opening');
});
