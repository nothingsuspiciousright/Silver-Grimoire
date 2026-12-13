import {test,expect} from '@playwright/test';
test('Celestial Preview shares all weather kinds and persists independent effect switches',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="atmosphere"]').click();
 const select=page.getByLabel('Эффект предпросмотра',{exact:true}),toggle=page.getByLabel('Использовать выбранный эффект',{exact:true}),sample=page.locator('.atmosphere-weather-sample');
 await expect(select.locator('option')).toHaveCount(26);await select.selectOption('snow');await expect(sample.locator('.original-weather-layer[data-effect="snow"]')).toHaveCount(1);
 await toggle.uncheck();await expect(page.locator('body')).toHaveAttribute('data-disabled-weather-effects','snow');await expect(sample.locator('.original-weather-layer[data-effect="snow"]')).toHaveCount(1);
 await select.selectOption('surf');await expect(sample.locator('.original-weather-layer[data-effect="surf"]')).toHaveCount(1);await expect(toggle).toBeChecked();
 await select.selectOption('glitch');await expect(sample).toHaveClass(/glitch-preview/);await toggle.check();await expect(page.locator('body')).toHaveAttribute('data-glitch-effects','on');
 await page.locator('#panel-close').click();await expect(sample.locator('.original-weather-layer')).toHaveCount(0);
 await page.reload();await expect(page.locator('body')).toHaveAttribute('data-disabled-weather-effects','snow');await expect(page.locator('body')).toHaveAttribute('data-glitch-effects','on');
});

test('weather module initializes without browser errors',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');
 await page.evaluate(async()=>{const m=await import('/original-weather.js');m.syncOriginalWeather(null)});
 await page.locator('#orbit-toggle').click();await expect(page.locator('#orbit-menu')).toBeVisible();
 expect(errors).toEqual([]);
});
