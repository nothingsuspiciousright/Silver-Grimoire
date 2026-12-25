import {test,expect} from '@playwright/test';
test('Appearance groups can collapse independently without resetting current values',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="appearance"]').click();
 const groups=page.locator('.appearance-group');await expect(groups).toHaveCount(7);
 const type=groups.filter({has:page.locator('summary').filter({hasText:/^Типографика$/})});await expect(type).toHaveAttribute('open','');await type.locator('summary').click();await expect(type).not.toHaveAttribute('open','');await expect(page.getByLabel('Размер текста',{exact:true})).toBeHidden();await type.locator('summary').click();await expect(page.getByLabel('Размер текста',{exact:true})).toBeVisible();
});
test('Lore batch controls reflect the current selection',async({page})=>{
 await page.goto('/');await page.locator('.header-actions [data-panel="settings"]').click();await page.evaluate(async()=>{const {mountLoreEditor}=await import('/lore-editor.js');const host=document.createElement('div');host.id='lore-audit-fixture';document.getElementById('panel-content').prepend(host);mountLoreEditor(host,{entries:{0:{uid:0,comment:'Test',content:'Text',key:['key']}}})});
 const root=page.locator('#lore-audit-fixture');const enable=root.getByRole('button',{name:'Включить выбранные',exact:true});await expect(enable).toBeDisabled();await root.getByLabel('Выбрать запись 0').check();await expect(enable).toBeEnabled();await root.getByRole('button',{name:'Снять выделение'}).click();await expect(enable).toBeDisabled();
});
