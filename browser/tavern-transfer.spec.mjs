import {test,expect} from '@playwright/test';
import {request} from 'node:http';
import {invitation,send,encrypted,files,uploadHeaders} from '../test/tavern-transfer-fixture.js';
test('Migration Studio receives a QR invitation and requires confirmation before publishing a library',async({page},info)=>{
 page.on('dialog',d=>d.accept());await page.goto('/');
 await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="migration"]').click();
 const panel=page.locator('.tavern-transfer');await expect(panel).toBeVisible();
 const install=panel.getByRole('link',{name:'Silver Tavern Bridge · инструкция установки'});await expect(install).toBeVisible();await expect(install).toHaveAttribute('href','https://github.com/nothingsuspiciousright/Silver-Tavern-Bridge#readme');await expect(install).toHaveAttribute('target','_blank');await expect(install).toHaveAttribute('rel','noopener noreferrer');await expect(panel).not.toContainText('будет выпущена отдельно');
 const rejected=await page.request.post('/api/migration/tavern/start',{headers:{'X-Starlight-Import':'1',Origin:'https://example.invalid','Content-Type':'application/json'},data:{consent:true,address:'127.0.0.1'}});expect(rejected.status()).toBe(403);
 await panel.getByText('Адрес Wi-Fi вручную').click();await panel.getByLabel('IPv4 для переноса из Tavern').fill('127.0.0.1');
 await panel.getByRole('button',{name:'Создать QR для Tavern'}).click();await expect(panel.locator('img')).toBeVisible();const code=await panel.getByLabel('Код приглашения Tavern').inputValue();expect(code.startsWith('TV1.')).toBeTruthy();
 const p=invitation(code),entries=files.map(([name,value])=>[name,name.endsWith('.jsonl')?value.replaceAll('Synthetic transfer','Synthetic transfer '+info.project.name):value]);const response=await send(p,encrypted(p,entries));expect(response.status).toBe(200);
 await expect(panel.getByRole('status')).toContainText('Архив проверен');await expect(panel.locator('img')).toHaveCount(0);await expect(panel.getByRole('button',{name:'Создать библиотеку из архива'})).toBeEnabled();
 const before=await page.request.get('/api/migration/libraries',{headers:{'X-Starlight-Import':'1'}});const old=await before.json();
 await panel.getByRole('button',{name:'Создать библиотеку из архива'}).click();await expect(panel.getByRole('status')).toContainText(/Библиотека (создана|уже существует)/,{timeout:30000});
 const after=await page.request.get('/api/migration/libraries',{headers:{'X-Starlight-Import':'1'}});const next=await after.json();expect(next.active).toBe(old.active);expect(next.entries.length).toBe(old.entries.length+1);expect(next.entries.some(x=>x.stats?.lazyStories===2)).toBeTruthy();
 await panel.getByRole('button',{name:'Закрыть доступ'}).click();await expect(panel.getByRole('status')).toContainText('Приёмник закрыт');
 await panel.getByRole('button',{name:'Создать QR для Tavern'}).click();await expect(panel.locator('img')).toBeVisible();const second=invitation(await panel.getByLabel('Код приглашения Tavern').inputValue());const q=request(`http://${second.ip}:${second.port}/tavern-transfer`,{method:'POST',headers:{...uploadHeaders(second),'Content-Length':1000}});q.on('error',()=>{});q.on('response',x=>x.resume());q.write('partial');
 const blocking=async()=>{const r=await page.request.get('/api/update/status',{headers:{'X-Starlight-Import':'1'}});return (await r.json()).operations.blocking.some(x=>x.label==='Миграция библиотеки')};
 try{await expect.poll(blocking).toBeTruthy();await panel.getByRole('button',{name:'Закрыть доступ'}).click();await expect(panel.getByRole('status')).toContainText('Приёмник закрыт');await expect.poll(blocking).toBeFalsy()}finally{q.destroy()}
});
