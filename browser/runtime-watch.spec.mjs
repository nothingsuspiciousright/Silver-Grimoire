import {test,expect} from '@playwright/test';
test('temporary freeze diagnostics are absent while normal observatory stays available',async({page})=>{
 const requests=[];page.on('request',r=>{if(new URL(r.url()).pathname==='/api/runtime-watch')requests.push(r.url())});
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Обсерватория'}).click();
 const exports=page.getByText('Экспорт технических отчётов',{exact:true});await exports.click();
 await expect(page.getByText('Диагностика фоновых задач',{exact:false})).toHaveCount(0);
 await expect(page.getByRole('checkbox',{name:'Прямая генерация · совместимость'})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Скачать диагностику зависаний'})).toHaveCount(0);
 await expect(page.getByRole('checkbox',{name:'Включить Console Trace'})).toBeVisible();
 expect(requests).toEqual([]);
});
