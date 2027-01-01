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

test('stability report downloads only on demand and retains browser evidence when server is unavailable',async({page})=>{
 const requests=[];page.on('request',r=>{if(new URL(r.url()).pathname==='/api/diagnostics/stability')requests.push(r.url())});
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Обсерватория'}).click();
 const section=page.getByText('Диагностика зависаний',{exact:true});await section.click();
 const button=page.getByRole('button',{name:'Скачать отчёт зависания',exact:true});await expect(button).toBeVisible();expect(requests).toEqual([]);
 const {readFile}=await import('node:fs/promises');
 const download=async()=>{const promise=page.waitForEvent('download');await button.click();const file=await promise;expect(file.suggestedFilename()).toBe('starlight-stability.json');return JSON.parse(await readFile(await file.path(),'utf8'))};
 const report=await download();expect(report.status).toBe('ok');expect(report.server.schema).toBe(1);expect(['not-termux','unknown','requested','disabled','failed','unavailable']).toContain(report.server.termuxWakeLock);expect(report.browser.schema).toBe(1);expect(requests).toHaveLength(1);
 await page.route('**/api/diagnostics/stability',r=>r.abort());
 const fallback=await download();expect(fallback.status).toBe('unavailable');expect(fallback.server).toBeNull();expect(fallback.browser.schema).toBe(1);expect(requests).toHaveLength(2);
});

test('local pulse requires explicit opt-in and stops immediately when switched off',async({page})=>{
 const requests=[];page.on('request',r=>{if(new URL(r.url()).pathname==='/api/diagnostics/pulse')requests.push(r.url())});
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Обсерватория'}).click();
 await page.getByText('Диагностика зависаний',{exact:true}).click();
 const toggle=page.getByRole('checkbox',{name:'Сигнал жизни · эксперимент Termux'});await expect(toggle).not.toBeChecked();expect(requests).toEqual([]);
 const reply=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/diagnostics/pulse');await toggle.check();expect((await reply).status()).toBe(204);expect(requests).toHaveLength(1);
 await toggle.uncheck();await page.reload();
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu').getByRole('button',{name:'Обсерватория'}).click();
 await page.getByText('Диагностика зависаний',{exact:true}).click();await expect(toggle).not.toBeChecked();expect(requests).toHaveLength(1);
});

test('a frozen story read times out without changing the open story or retrying',async({page})=>{
 await page.goto('/');
 const ids=await page.evaluate(async()=>{
  async function add(title){const r=await fetch('/api/stories',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({title,text:'Original'})});return (await r.json()).id}
  const a=await add('Deadline A'),b=await add('Deadline B');const {openStory}=await import('/narrative.js');await openStory(a);return {a,b};
 });
 await expect(page.locator('#story-title')).toHaveText('Deadline A');
 await page.evaluate(()=>{const original=AbortSignal.timeout.bind(AbortSignal);window.restoreDeadline=()=>{AbortSignal.timeout=original};AbortSignal.timeout=ms=>original(ms===15000?250:ms)});
 let calls=0;const pattern='**/api/stories/'+ids.b;
 await page.route(pattern,async route=>{calls++;await new Promise(resolve=>setTimeout(resolve,750));await route.continue().catch(()=>{})});
 const result=await page.evaluate(async id=>{try{await(await import('/narrative.js')).openStory(id);return 'unexpected'}catch(error){return error.message}},ids.b);
 expect(result).toMatch(/Локальный сервер не отвечает/);expect(calls).toBe(1);
 await expect(page.locator('#story-title')).toHaveText('Deadline A');await page.unroute(pattern);await page.evaluate(()=>window.restoreDeadline());
 await page.evaluate(async id=>{await(await import('/narrative.js')).openStory(id)},ids.b);await expect(page.locator('#story-title')).toHaveText('Deadline B');
});
