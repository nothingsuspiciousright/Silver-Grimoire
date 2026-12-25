import {test,expect} from '@playwright/test';
test('Astral Orbit links to relocated Summary and all Atlas destinations mount',async({page})=>{
 test.setTimeout(120000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');
 await page.locator('#orbit-toggle').click();const summary=page.locator('#orbit-menu [data-panel="summary"]');await expect(summary).toBeVisible();await expect(summary.locator('[data-menu-icon="summary"]')).toHaveCount(1);await summary.click();await expect(page.locator('#panel-title')).toHaveText('Summary');await page.locator('#panel-close').click();
 const keys=['search','character','persona','gallery','lore','memory','summary','arcana','prompt','regex','providers','observatory','recovery','appearance','atmosphere','luminance','backup','migration'];
 for(const key of keys){
  await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="'+key+'"]').click();
  await expect(page.locator('#panel')).toHaveAttribute('data-section',key);await expect(page.locator('#panel-content')).not.toHaveAttribute('aria-busy','true',{timeout:15000});await expect(page.locator('.panel-mount-error')).toHaveCount(0);
  await page.locator('#panel-close').click();await expect(page.locator('#panel')).toHaveAttribute('data-section','settings');await page.locator('#panel-close').click();await expect(page.locator('#panel')).toBeHidden();
 }
 expect(errors).toEqual([]);
});


test('Russian explanatory hints and placeholders accompany Chronicle, Summary and Regex Studio',async({page})=>{
 await page.goto('/');
 const origin=new URL(page.url()).origin;
 const headers={Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'};
 const response=await page.request.post(origin+'/api/stories',{headers,data:{title:'Russian hints fixture',text:'Original English source remains unchanged.'}});
 expect(response.ok()).toBeTruthy();
 const story=await response.json();
 await page.evaluate(async id=>{await (await import('/narrative.js')).openStory(id)},story.id);
 const open=async key=>{await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="'+key+'"]').click()};
 await open('memory');
 const memory=page.locator('.chronicle-native');
 await memory.getByText('Расширенные настройки',{exact:true}).click();
 await expect(memory.getByLabel('Рекапов в томе',{exact:true})).toBeVisible();
 await expect(memory.getByText('Включение сохраняется сразу для этой истории. Оригинальные сообщения и Regex не изменяются.',{exact:true})).toBeVisible();
 await memory.getByText('Расширенные настройки API',{exact:true}).click();
 await expect(memory.getByText(/Хроника использует потоковую передачу независимо от настроек RP/)).toBeVisible();
 await page.locator('#panel-close').click();
 await open('summary');
 const summary=page.locator('.summary-native');
 await expect(summary.getByText('Готово · изолированный контекст · без RP-пресета',{exact:true})).toBeVisible();
 await expect(summary.getByPlaceholder('Здесь появится сгенерированный Summary…')).toBeVisible();
 await page.locator('#panel-close').click();
 await page.locator('.header-actions [data-panel="settings"]').click();
 await page.locator('[data-section-key="regex"]').click();
 await expect(page.locator('.regex-studio').getByText(/Только встроенное отображение, независимо от импортированных скриптов/)).toBeVisible();
 await page.locator('#panel-close').click();
 await page.locator('#panel-close').click();
 await expect(page.locator('.message .body')).toHaveText('Original English source remains unchanged.');
});
