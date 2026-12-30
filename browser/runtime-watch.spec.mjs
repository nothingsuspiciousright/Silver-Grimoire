import {test,expect} from '@playwright/test';
import {isolatedTest} from './isolated-server.mjs';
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

isolatedTest('diagnostic background pause is reversible without disabling Chronicle or changing story revisions',async({page})=>{
 await page.goto('/');
 const read=()=>page.evaluate(async()=>await(await fetch('/api/runtime-watch',{headers:{'X-Starlight-Import':'1'}})).json());
 const story=await page.evaluate(async()=>{
  const post=async(path,body)=>await(await fetch('/api/'+path,{method:'POST',headers:{'X-Starlight-Import':'1','Content-Type':'application/json'},body:JSON.stringify(body)})).json();
  let s=await post('stories',{title:'Background pause fixture',text:'The lamp remains on.'});
  s=await post('stories/'+s.id,{op:'memory',revision:s.revision,action:{type:'chronicle-enable',enabled:true}});
  await (await import('/narrative.js')).openStory(s.id);
  return s;
 });
 await expect(page.locator('.message .body')).toContainText('The lamp remains on.');
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu button.arcana-action[data-panel="observatory"]').click();
 await page.locator('.obs-exports > summary').click();
 const pause=page.getByRole('button',{name:'Приостановить фоновые задачи',exact:true});
 await expect(pause).toBeEnabled();await pause.click();
 await expect(page.getByRole('button',{name:'Возобновить фоновые задачи',exact:true})).toBeEnabled();
 expect((await read()).backgroundPaused).toBe(true);
 const current=await page.evaluate(async id=>await(await fetch('/api/stories/'+id)).json(),story.id);
 expect(current.revision).toBe(story.revision);
 const memory=await page.evaluate(async id=>await(await fetch('/api/stories/'+id+'/memory',{headers:{'X-Starlight-Import':'1'}})).json(),story.id);
 expect(memory.memory.mode).toBe('chronicle');expect(memory.memory.memoryPaused).toBe(false);
 await page.reload();expect((await read()).backgroundPaused).toBe(true);
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu button.arcana-action[data-panel="observatory"]').click();
 await page.locator('.obs-exports > summary').click();
 const resume=page.getByRole('button',{name:'Возобновить фоновые задачи',exact:true});await expect(resume).toBeEnabled();await resume.click();
 await expect(pause).toBeEnabled();expect((await read()).backgroundPaused).toBe(false);
});
