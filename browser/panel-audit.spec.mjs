import {test,expect} from '@playwright/test';
test('Astral Orbit links to relocated Summary and all Atlas destinations mount',async({page})=>{
 test.setTimeout(120000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');
 await page.locator('#orbit-toggle').click();const summary=page.locator('#orbit-menu [data-panel="summary"]');await expect(summary).toBeVisible();await expect(summary.locator('[data-menu-icon="summary"]')).toHaveCount(1);await summary.click();await expect(page.locator('#panel-title')).toHaveText('Summary · Palimpest');await page.locator('#panel-close').click();
 const keys=['search','character','persona','gallery','lore','memory','summary','arcana','prompt','regex','providers','observatory','recovery','appearance','atmosphere','luminance','backup','migration'];
 for(const key of keys){
  await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="'+key+'"]').click();
  await expect(page.locator('#panel')).toHaveAttribute('data-section',key);await expect(page.locator('#panel-content')).not.toHaveAttribute('aria-busy','true',{timeout:15000});await expect(page.locator('.panel-mount-error')).toHaveCount(0);
  await page.locator('#panel-close').click();await expect(page.locator('#panel')).toHaveAttribute('data-section','settings');await page.locator('#panel-close').click();await expect(page.locator('#panel')).toBeHidden();
 }
 expect(errors).toEqual([]);
});
