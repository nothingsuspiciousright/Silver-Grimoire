// Test-only seed. Never exposed through the production library UI.
import {expect} from '@playwright/test';
export async function openLegacyArchive(page){
 await page.locator('.header-actions [data-panel="settings"]').click();
 await page.locator('[data-section-key="migration"]').click();
 await page.locator('.migration-legacy-archive > summary').click();
 await expect(page.locator('.migration-legacy-content .library-view')).toBeVisible();
}
export async function seedFixtures(page){
 const result=await page.evaluate(async()=>{const r=await fetch('/api/demo/seed',{method:'POST',headers:{'X-Starlight-Import':'1'}});if(!r.ok)throw Error('Fixture seed failed: '+r.status);return r.json()});
 expect(result.stories).toBe(3);
 const refresh=page.locator('.library-view > .library-bar').getByRole('button',{name:'Обновить',exact:true});await refresh.click();
 return result;
}
export async function closePanels(page){
 for(let i=0;i<16&&await page.locator('#panel').isVisible();i++)await page.getByRole('button',{name:'Закрыть меню',exact:true}).click();
 await expect(page.locator('#panel')).toBeHidden();
}
