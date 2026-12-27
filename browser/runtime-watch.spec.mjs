import {test,expect} from '@playwright/test';
test('model catalog phases and browser stalls are recoverable after reload without private inputs',async({page})=>{
 await page.goto('/');
 await page.route('**/api/models/sync',r=>r.fulfill({json:{models:[{id:'private-id-fixture',name:'fixture',route:'',label:'Direct',protocol:'openai',base:'https://private-fixture.invalid/v1',key:'route-fixture'}],updatedAt:new Date().toISOString(),errors:[]}}));
 await page.route('**/api/models/health',r=>r.fulfill({json:{status:'unsupported',rows:[],local:[]}}));
 await page.locator('.header-actions > [data-panel="providers"]').click();
 await page.getByLabel('Базовый URL API').fill('https://private-fixture.invalid/v1');
 await page.getByLabel('API ключ').fill('private-key-fixture');await page.getByRole('button',{name:'Sync'}).click();
 await expect(page.locator('.model-row')).toHaveCount(1);
 const read=()=>page.evaluate(async()=>{const r=await fetch('/api/runtime-watch',{headers:{'X-Starlight-Import':'1'}});return r.json()});
 await expect.poll(async()=>(await read()).events.some(e=>e.kind==='browser-model-sync')).toBeTruthy();
 // Deliberately hold the renderer for one bounded long task. The report is
 // delivered after the browser resumes, not while it is blocked.
 await page.evaluate(()=>new Promise(resolve=>setTimeout(()=>{const t=performance.now();while(performance.now()-t<2800){}resolve()},100)));
 await expect.poll(async()=>(await read()).events.some(e=>['browser-gap','browser-long-task'].includes(e.kind))).toBeTruthy();
 await page.reload();
 const value=await read();expect(value.events.some(e=>['browser-gap','browser-long-task'].includes(e.kind))).toBeTruthy();expect(JSON.stringify(value)).not.toContain('private-key-fixture');expect(JSON.stringify(value)).not.toContain('private-fixture.invalid');expect(JSON.stringify(value)).not.toContain('private-id-fixture');
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu button.arcana-action[data-panel="observatory"]').click();
 await page.locator('.obs-exports > summary').click();
 const result=page.waitForEvent('download');await page.getByRole('button',{name:'Скачать диагностику зависаний'}).click();expect((await result).suggestedFilename()).toBe('starlight-runtime-watch.json');
});
