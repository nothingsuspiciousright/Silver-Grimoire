import {openLegacyArchive} from './fixtures.mjs';
import {isolatedTest} from './isolated-server.mjs';
import {test,expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {openZip} from '../lib/zip-reader.js';
test('connection profiles and streamed UI, keys not persisted',async({page})=>{
 const title='Generation '+randomUUID();await page.goto('/');await openLegacyArchive(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill(title);await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();await expect(page.locator('.message .body')).toHaveText('Opening');await expect(page.locator('.message .post-tokens')).toHaveText('≈2t');
 // No remote API access: emulate the local generation transport.
 await page.evaluate(()=>{localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'fixture',name:'Mock',endpoint:'https://example.invalid/v1',model:'mock',stream:true,keyless:true}],selected:'fixture',stories:{}}))});
 await page.reload();await openLegacyArchive(page);
 await page.locator('.working-list article').filter({has:page.getByRole('heading',{name:title,exact:true})}).getByRole('button',{name:'Открыть историю',exact:true}).click();
 await expect(page.getByRole('button',{name:'Отправить модели',exact:true})).toBeVisible();
 let release;const gate=new Promise(resolve=>{release=resolve});await page.route('**/api/generate',async route=>{
  await gate;const body=route.request().postDataJSON();expect(body.connection.model).toBe('mock');expect(body.draft).toBe('Hello');
  await route.fulfill({contentType:'application/x-ndjson',body:JSON.stringify({type:'request',model:'mock'})+'\n'+JSON.stringify({type:'delta',text:'Partial output'})+'\n'+JSON.stringify({type:'error',message:'Mock interruption'})+'\n'});
 });
 await page.getByLabel('Черновик сообщения').fill('Hello');await page.getByRole('button',{name:'Отправить модели',exact:true}).click();
 await expect(page.locator('#viewport .live-message.assistant')).toBeVisible();await expect(page.locator('#viewport .live-message.assistant .post-tokens')).toHaveText('≈ t');await expect(page.locator('#generation-stop svg')).toBeVisible();await expect(page.locator('#generation-preview')).toHaveCount(0);release();await expect(page.locator('#viewport .live-failed .live-error')).toContainText('Mock interruption');await expect(page.getByRole('button',{name:'Закрыть ошибку',exact:true}).locator('svg')).toHaveCount(1);await expect(page.getByRole('button',{name:'Закрыть ошибку',exact:true})).toHaveCSS('width','32px');await expect(page.locator('#viewport .live-failed .body')).toHaveText('Partial output');await expect(page.locator('#viewport .live-failed .post-tokens')).toHaveText('≈4t');await expect(page.getByLabel('Черновик сообщения')).toHaveValue('Hello');
 expect(await page.evaluate(()=>localStorage.getItem('starlight-connections-v1'))).not.toContain('"key":');
});

test('left swipe generates at the end, including first answer; existing swipes stay local',async({page})=>{
 const title='Swipe '+randomUUID();await page.goto('/');
 await page.evaluate(()=>localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'fixture',name:'Mock',endpoint:'https://example.invalid/v1',model:'mock',stream:true,keyless:true}],selected:'fixture',stories:{}})));
 await page.reload();await openLegacyArchive(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill(title);await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();
 const row=page.locator('.message[data-id="0"]');await expect(row.locator('.body')).toHaveText('Opening');
 const next=()=>row.getByRole('button',{name:'Сгенерировать новый вариант',exact:true});
 await expect(next()).toBeEnabled();await expect(row.locator('.swipes span')).toHaveText('1 / 1');
 let calls=0;
 await page.route('**/api/generate',async route=>{
  calls++;const b=route.request().postDataJSON();expect(b.mode).toBe('regenerate');expect(b.swipe).toBe(true);expect(b.draft).toBe('');
  const origin=new URL(route.request().url()).origin;
  const current=await (await page.request.get(origin+'/api/stories/'+b.story)).json();
  const response=await page.request.post(origin+'/api/stories/'+b.story,{headers:{Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'},data:{revision:b.revision,op:'alternate',message:current.rowIds[0],text:'Generated '+calls}});
  expect(response.ok()).toBeTruthy();const saved=await response.json();
  await route.fulfill({contentType:'application/x-ndjson',body:JSON.stringify({type:'delta',text:'Generated '+calls})+'\n'+JSON.stringify({type:'saved',story:saved.id,revision:saved.revision})+'\n'});
 });
 // Use Chromium's native input pipeline rather than dispatching fake PointerEvents.
 const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
 const gesture=async dx=>{
  const body=row.locator('.body');await body.scrollIntoViewIfNeeded();const b=await body.boundingBox(),v=page.viewportSize();
  const x=Math.max(110,Math.min(v.width-110,b.x+b.width/2)),y=Math.round(b.y+b.height/2);
  const send=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y])=>({x,y,id:1}))});
  await send('touchStart',[[x,y]]);await send('touchMove',[[x+dx*.28,y+4]]);await send('touchMove',[[x+dx*.65,y+8]]);await send('touchMove',[[x+dx,y+12]]);await send('touchEnd',[]);
 };
 await gesture(-95);await expect(row.locator('.body')).toHaveText('Generated 1');await expect(row.locator('.swipes span')).toHaveText('2 / 2');
 await gesture(95);await expect(row.locator('.body')).toHaveText('Opening');
 await gesture(-95);await expect(row.locator('.body')).toHaveText('Generated 1');expect(calls).toBe(1);
 await gesture(-95);await expect(row.locator('.body')).toHaveText('Generated 2');await expect(row.locator('.swipes span')).toHaveText('3 / 3');expect(calls).toBe(2);
});
test('read-only last swipe never generates',async({page})=>{
 await page.goto('/');let calls=0;await page.route('**/api/generate',r=>{calls++;return r.abort()});
 await page.locator('#file').setInputFiles({name:'read-only.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes:'B',swipes:['A','B'],swipe_id:1}))});
 const row=page.locator('.message[data-id="0"]');await expect(row.locator('.body')).toHaveText('B');await expect(row.getByRole('button',{name:'Следующий вариант',exact:true})).toBeDisabled();await expect(row.getByRole('button',{name:'Сгенерировать новый вариант'})).toHaveCount(0);expect(calls).toBe(0);
});

test('saved swipe does not reload unchanged reader rows',async({page})=>{
 await page.goto('/');await openLegacyArchive(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Stable '+randomUUID());await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();await expect(page.locator('.message[data-id="0"] .body')).toHaveText('Opening');
 await page.getByLabel('Черновик сообщения').fill('Second');await page.getByRole('button',{name:'Добавить сообщение',exact:true}).click();await expect(page.locator('.message[data-id="1"] .body')).toHaveText('Second');
 const row=page.locator('.message[data-id="1"]');await row.getByRole('button',{name:'Действия сообщения'}).click();await row.getByRole('button',{name:'＋ Вариант',exact:true}).click();await page.locator('#narrative-text').fill('Alternate');await page.locator('#narrative-confirm').click();await expect(row.locator('.body')).toHaveText('Alternate');
 await page.locator('.message[data-id="0"]').evaluate(e=>e.dataset.stabilityProbe='preserved');
 await row.getByRole('button',{name:'Предыдущий вариант'}).click();await expect(row.locator('.body')).toHaveText('Second');await expect(page.locator('.message[data-id="0"]')).toHaveAttribute('data-stability-probe','preserved');
});

 test('Chronicle current settings resolves the universal connection and explicit auxiliary profile',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'global',name:'Global',endpoint:'https://example.invalid/v1',model:'global-model',media:true,stream:false},{id:'story',name:'Story',endpoint:'https://example.invalid/v1',model:'story-model',media:true,stream:false}],selected:'global',stories:{fixture:'story',manual:null}})));
  await page.goto('/');
  const result=await page.evaluate(async()=>{const {chronicleConnection,CURRENT_AUX_PROFILE,selectedConnection,auxiliaryConnection}=await import('/connections.js');return [chronicleConnection(CURRENT_AUX_PROFILE,'fixture'),chronicleConnection(CURRENT_AUX_PROFILE,'another'),chronicleConnection(CURRENT_AUX_PROFILE,'manual'),chronicleConnection('story','fixture'),selectedConnection('fixture'),auxiliaryConnection('story')]});
  expect(result[0].model).toBe('global-model');expect(result[0].media).toBe(false);expect(result[0].key).toBe('');expect(result[1].model).toBe('global-model');expect(result[2].model).toBe('global-model');expect(result[3].model).toBe('story-model');
  expect(result.map(x=>x.stream)).toEqual([true,true,true,true,false,false]);
 });

test('Velvet streaming retains latest lazy recap and transfers saved fold ownership',async({page})=>{
 await page.goto('/');
 const result=await page.evaluate(async()=>{
  const {renderManuscript,reconcileStream}=await import('/manuscript.js');
  const liveFolds=new Set(),savedFolds=new Set(),host=document.createElement('div');host.className='live-content';document.body.append(host);
  const make=(text,chosen,folds)=>{const n=document.createElement('div');n.className='live-content';renderManuscript(n,{id:5,role:'assistant',chosen,text},'story',folds);return n};
  reconcileStream(host,make('<ru>First.</ru><en>Old</en>',0,liveFolds));
  const first=host.querySelector('details');
  reconcileStream(host,make('<ru>First. Second.</ru><en>Latest complete recap.</en>',0,liveFolds));
  const stable=host.querySelector('details')===first;
  first.open=true;await new Promise(r=>setTimeout(r,60));const latest=first.querySelector('.fold-content').textContent;
  reconcileStream(host,make('<ru>First. Second.</ru><en>Final saved recap.</en>',1,savedFolds),{final:true});
  const saved=host.querySelector('details');await new Promise(r=>setTimeout(r,60));
  const result={stable,latest,final:saved.querySelector('.fold-content').textContent,open:saved.open,replaced:saved!==first,folds:[...savedFolds]};
  host.remove();return result;
 });
 expect(result.stable).toBe(true);expect(result.latest).toBe('Latest complete recap.');expect(result.final).toBe('Final saved recap.');expect(result.open).toBe(true);expect(result.replaced).toBe(true);expect(result.folds.some(x=>x.startsWith('5:1:'))).toBe(true);
});

for(const interrupted of [false,true])test('confirmed saved response recovers from delta failure · '+(interrupted?'interrupted stream':'normal completion'),async({page})=>{
 const title='Saved recovery '+randomUUID();await page.goto('/');await page.evaluate(()=>localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'fixture',name:'Mock',endpoint:'https://example.invalid/v1',model:'mock',stream:true,keyless:true}],selected:'fixture',stories:{}})));await page.reload();await openLegacyArchive(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();await page.locator('#narrative-name').fill(title);await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();const row=page.locator('.message[data-id="0"]');await expect(row.locator('.body')).toHaveText('Opening');let calls=0;
 await page.route('**/api/stories/*/delta?*',route=>route.fulfill({status:503,json:{error:'Simulated delta failure'}}));
 await page.route('**/api/generate',async route=>{calls++;const b=route.request().postDataJSON(),origin=new URL(route.request().url()).origin,current=await(await page.request.get(origin+'/api/stories/'+b.story)).json();const response=await page.request.post(origin+'/api/stories/'+b.story,{headers:{Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'},data:{revision:b.revision,op:'alternate',message:current.rowIds[0],text:'Committed once'}});expect(response.ok()).toBeTruthy();const saved=await response.json();await route.fulfill({contentType:'application/x-ndjson',body:[{type:'delta',text:'Committed once'},{type:'saved',story:saved.id,revision:saved.revision},...(interrupted?[{type:'error',message:'Transport interrupted after commit'}]:[])].map(x=>JSON.stringify(x)).join('\n')+'\n'})});
 await row.getByRole('button',{name:'Сгенерировать новый вариант'}).click();await expect(row.locator('.body')).toHaveText('Committed once');await expect(row.locator('.swipes span')).toHaveText('2 / 2');await expect(page.locator('.live-failed')).toHaveCount(0);expect(calls).toBe(1);
});

test('global Gemini safety settings survive reload and apply to all profiles',async({page})=>{
 await page.goto('/');
 await page.evaluate(()=>localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'one',name:'One',endpoint:'https://example.invalid/v1',model:'one',keyless:true,geminiSafety:{HARM_CATEGORY_HARASSMENT:'BLOCK_ONLY_HIGH'}},{id:'two',name:'Two',endpoint:'https://example.invalid/v1',model:'two',keyless:true}],selected:'one',stories:{}})));
 await page.reload();
 async function mount(){await page.evaluate(async()=>{const {mountConnections}=await import('/connections.js');const host=document.createElement('div');host.id='safety-fixture';document.body.append(host);mountConnections(host,null)});return page.locator('#safety-fixture')}
 let host=await mount();await host.getByText('Gemini · Safety Settings',{exact:true}).click();
 await host.getByLabel('HARASSMENT',{exact:true}).selectOption('OFF');
 await host.getByRole('button',{name:'Сохранить настройки Gemini',exact:true}).click();
 await expect(host.getByText('Общие настройки Gemini сохранены.')).toBeVisible();
 await page.reload();host=await mount();await host.getByText('Gemini · Safety Settings',{exact:true}).click();
 await expect(host.getByLabel('HARASSMENT',{exact:true})).toHaveValue('OFF');
 const policies=await page.evaluate(async()=>{const c=await import('/connections.js');return [c.selectedConnection(),c.auxiliaryConnection('two'),c.chronicleConnection(c.CURRENT_AUX_PROFILE),c.chronicleConnection('one')].map(p=>p.geminiSafety)});
 expect(policies.every(p=>p.HARM_CATEGORY_HARASSMENT==='OFF')).toBeTruthy();
 await host.getByRole('button',{name:'Сбросить пороги Gemini',exact:true}).click();
 await expect(host.getByLabel('HARASSMENT',{exact:true})).toHaveValue('BLOCK_MEDIUM_AND_ABOVE');
});

 test('first saved message offers inline edit and exact raw copy',async({page})=>{
 await page.goto('/');await openLegacyArchive(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Raw opening '+randomUUID());const raw='<ru>Opening.</ru>\n<en>Recap.</en>';await page.locator('#narrative-text').fill(raw);await page.locator('#narrative-confirm').click();
 const row=page.locator('.message[data-id="0"]');await expect(row.locator('.body')).toHaveText('Opening.');
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copiedRaw=text}}}));
 await row.getByRole('button',{name:'Копировать сообщение целиком',exact:true}).click();expect(await page.evaluate(()=>window.__copiedRaw)).toBe(raw);
 await row.getByRole('button',{name:'Править текст',exact:true}).click();await expect(row.getByLabel('Исходный текст сообщения')).toHaveValue(raw);
 });


test('Lyric of the Stars reserves a stable height for every verse at narrow and wide widths',async({page})=>{
 await page.goto('/');
 const result=await page.evaluate(async()=>{
  const {poems,createVerseSequence,mountPoeticWait}=await import('/poetic-wait.js');
  const host=document.createElement('div');host.style.cssText='position:fixed;left:0;top:0;visibility:hidden;box-sizing:border-box';document.body.append(host);
  const box=mountPoeticWait(createVerseSequence(()=>0));host.append(box);box.hidden=false;
  const verse=box.querySelector('.poetic-wait-verse'),line=box.querySelector('.poetic-wait-line'),credit=box.querySelector('.poetic-wait-credit');
  const expected=poems.flatMap(p=>p.lines.map(text=>JSON.stringify([text,p.author+' · '+p.title]))).sort(),total=expected.length,results=[];
  await document.fonts.ready;
  for(const width of [180,240,320,600]){
   host.style.width=width+'px';const height=box.getBoundingClientRect().height,seen=[];
   let stable=true,fits=true;
   for(let i=0;i<total;i++){
    seen.push(JSON.stringify([line.textContent,credit.textContent]));
    stable&&=Math.abs(box.getBoundingClientRect().height-height)<0.1;
    fits&&=verse.getBoundingClientRect().height<=height&&line.scrollWidth<=line.clientWidth+1&&credit.scrollWidth<=credit.clientWidth+1;
    verse.dispatchEvent(new Event('animationiteration'));
   }
   results.push({width,stable,fits,complete:JSON.stringify(seen.sort())===JSON.stringify(expected)});
  }
  box.hidden=true;const hidden=box.getBoundingClientRect().height===0;host.remove();
  return {results,hidden,total};
 });
 expect(result.hidden).toBe(true);
 for(const row of result.results){expect(row.stable,'width '+row.width).toBe(true);expect(row.fits,'width '+row.width).toBe(true);expect(row.complete,'all attributed lines, including repetitions, at width '+row.width).toBe(true)}
});


test('non-streamed saved answer fades once, with no temporary full-text flash',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'fixture',name:'Mock',endpoint:'https://example.invalid/v1',model:'mock',stream:false,keyless:true}],selected:'fixture',stories:{}})));
 await page.emulateMedia({reducedMotion:'no-preference'});await page.goto('/');await openLegacyArchive(page);
 await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Fade '+randomUUID());await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();
 const row=page.locator('.message[data-id="0"]');await expect(row.locator('.body')).toHaveText('Opening');
 await page.evaluate(()=>{document.body.dataset.motion='on';window.answerFades=0;document.addEventListener('animationstart',e=>{if(e.animationName==='saved-answer-ink')window.answerFades++})});
 let release;const gate=new Promise(r=>release=r);
 await page.route('**/api/generate',async route=>{
  await gate;const b=route.request().postDataJSON();expect(b.connection.stream).toBe(false);
  const origin=new URL(route.request().url()).origin,current=await(await page.request.get(origin+'/api/stories/'+b.story)).json();
  const response=await page.request.post(origin+'/api/stories/'+b.story,{headers:{Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'},data:{revision:b.revision,op:'alternate',message:current.rowIds[0],text:'A completed answer.'}});
  expect(response.ok()).toBeTruthy();const saved=await response.json();
  await route.fulfill({contentType:'application/x-ndjson',body:JSON.stringify({type:'delta',text:'A completed answer.'})+'\n'+JSON.stringify({type:'saved',story:saved.id,revision:saved.revision})+'\n'});
 });
 await row.getByRole('button',{name:'Сгенерировать новый вариант',exact:true}).click();
 await expect(row.locator('.poetic-wait')).toBeVisible();release();
 await expect(row.locator('.body')).toHaveText('A completed answer.');
 await expect.poll(()=>page.evaluate(()=>window.answerFades)).toBeGreaterThan(0);
 await expect(row.locator('.body')).toHaveCSS('opacity','1',{timeout:3000});
 const fades=await page.evaluate(()=>window.answerFades);
 await page.locator('#book-toggle').click();await expect(row.locator('.body')).toHaveText('A completed answer.');
 await expect(row).not.toHaveClass(/saved-answer-reveal/);
 expect(await page.evaluate(()=>window.answerFades)).toBe(fades);
});


test('Prompt Itemization copies the complete selected branch even from an early message',async({page})=>{
 await page.goto('/');await openLegacyArchive(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Copy story '+randomUUID());await page.locator('#narrative-text').fill('First original');await page.locator('#narrative-confirm').click();
 const first=page.locator('.message[data-id="0"]');await expect(first.locator('.body')).toHaveText('First original');
 await first.getByRole('button',{name:'Действия сообщения'}).click();
 await first.getByRole('button',{name:'＋ Вариант',exact:true}).click();await page.locator('#narrative-text').fill('First selected');await page.locator('#narrative-confirm').click();await expect(first.locator('.body')).toHaveText('First selected');
 await page.getByLabel('Черновик сообщения').fill('Last message');await page.getByRole('button',{name:'Добавить сообщение',exact:true}).click();await expect(page.locator('.message[data-id="1"] .body')).toHaveText('Last message');
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copiedStory=text}}}));
 await first.getByRole('button',{name:'Статистика запроса',exact:true}).click();
 const dialog=page.locator('#message-itemization');await dialog.getByRole('button',{name:'Копировать всю историю',exact:true}).click();
 await expect(dialog).toContainText('Вся история скопирована');
 const copied=await page.evaluate(()=>window.__copiedStory);expect(copied).toContain('First selected');expect(copied).toContain('Last message');expect(copied).not.toContain('First original');expect(copied.indexOf('First selected')).toBeLessThan(copied.indexOf('Last message'));
 // All four options download real revision-bound files, not a virtual
 // reader window or an uncompressed file named ZIP. Exercise desktop and mobile.
 let baseline;
 for(const [label,format,withMemory] of [
  ['Скачать всю историю · JSON','json',false],['Скачать всю историю · ZIP','zip',false],
  ['Скачать историю и память · JSON','json',true],['Скачать историю и память · ZIP','zip',true]
 ]){
  const pending=page.waitForEvent('download');
  await dialog.getByRole('button',{name:label,exact:true}).click();
  const download=await pending;expect(await download.failure()).toBeNull();
  expect(download.suggestedFilename()).toMatch(new RegExp((withMemory?'-memory':'')+'\\.'+format+'$'));
  const file=await download.path();let raw;
  if(format==='zip'){const zip=await openZip(file);try{expect(zip.entries).toHaveLength(1);raw=await zip.buffer(zip.entries[0],16*1024*1024)}finally{await zip.close()}}
  else raw=await readFile(file);
  const data=JSON.parse(raw.toString('utf8'));expect(data.format).toBe('Starlight Story Diagnostic v1');
  expect(data.rows).toHaveLength(2);expect(data.rows[0].mes).toBe('First selected');expect(data.rows[0].swipes).toContain('First original');expect(data.rows[1].mes).toBe('Last message');
  expect(data.rows.every(r=>r._memoryRef?.id&&r._memoryRef?.hash)).toBe(true);
  expect(Object.hasOwn(data,'memory')).toBe(withMemory);
  if(!baseline)baseline=data;else {expect(data.revision).toBe(baseline.revision);expect(data.rows).toEqual(baseline.rows)}
 }

});

test('Memory Constellation copies exact historical blocks and the complete snapshot',async({page})=>{
 await page.goto('/');
 const entries=[{source:'memory:verified',text:'First line.\nSecond line.\n'.repeat(500),confirmed:true,tokens:500},{source:'memory:archive-hand',text:'Archive text.\nLast line.',confirmed:false},{source:'memory:scene-recall',text:'Exact scene excerpt.\nHistorical narrator context.',confirmed:true,tokens:20}];
 const delivery={mode:'chronicle',generationMode:'send',wireObserved:true,entries};
 await page.route('**/api/memory-delivery?*',route=>route.fulfill({json:{delivery}}));
 await page.evaluate(async()=>{
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__memoryCopied=text}}});
  const {openMemoryDelivery}=await import('/observatory.js');
  openMemoryDelivery({id:'a'.repeat(32),revision:9},{id:7,valid:[0,1],chosen:1,model:'fixture'},'b'.repeat(32));
 });
 const dialog=page.locator('#memory-delivery');
 const archive=dialog.locator('details.memory-delivery-block').nth(1);
 await expect(archive).toBeVisible();await expect(archive).not.toHaveAttribute('open','');
 await archive.getByRole('button',{name:'Копировать Chronicle · архивный блок',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.__memoryCopied)).toBe(entries[1].text);
 await expect(archive).not.toHaveAttribute('open','');
 await dialog.getByRole('button',{name:'Копировать Genesis / Anima · подтверждённая память',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.__memoryCopied)).toBe(entries[0].text);
 const scene=dialog.locator('details.memory-delivery-block').nth(2);
 await expect(scene).toHaveAttribute('open','');
 await scene.getByRole('button',{name:'Копировать Chronicle · точечное воспоминание сцены',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.__memoryCopied)).toBe(entries[2].text);
 await dialog.getByRole('button',{name:'Копировать весь снимок памяти',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(window.__memoryCopied).variant)).toBe(1);
 expect(await page.evaluate(()=>JSON.parse(window.__memoryCopied).delivery)).toEqual(delivery);
 await expect(dialog.locator('.memory-copy-feedback')).toContainText('Скопировано');
});

test('Memory Constellation exports the five-swipe comparison without switching variants',async({page})=>{
 await page.goto('/');
 const data={format:'Starlight Swipe Memory Comparison v1',revision:9,chosen:1,totalVariants:3,variants:[{variant:0,text:'First',delivery:null},{variant:1,text:'Second',delivery:{entries:[]}},{variant:2,text:'Third',delivery:{entries:[{text:'Own memory'}]}}]};
 await page.route('**/api/memory-delivery?*',route=>route.fulfill({json:{delivery:null}}));
 await page.route('**/api/memory-swipe-comparison?*',route=>{
  const q=new URL(route.request().url()).searchParams;expect(q.get('revision')).toBe('9');expect(q.get('message')).toBe('b'.repeat(32));return route.fulfill({json:data});
 });
 await page.evaluate(async()=>{
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__comparisonCopied=text}}});
  const {openMemoryDelivery}=await import('/observatory.js');
  openMemoryDelivery({id:'a'.repeat(32),revision:9},{id:7,valid:[0,1,2],chosen:1,model:'fixture'},'b'.repeat(32));
 });
 const dialog=page.locator('#memory-delivery');
 await dialog.getByRole('button',{name:'Копировать последние пять свайпов + их память',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(window.__comparisonCopied??'null'))).toEqual(data);
 await expect(dialog.getByText('✧ Скопировано · 3 вариантов · без сохранённой памяти: 1',{exact:true})).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Скачать JSON',exact:true})).toBeVisible();
 await expect(dialog).toContainText('вариант 2');
});

test('Historical diagnostics copy saved technical integrity without including the story or request payload',async({page})=>{
 await page.goto('/');
 const id='1700000000000-aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 const record={id,model:'carbon-fixture',status:'saved',protocol:'openai',mode:'send',finish:'stop',promptPostProcessing:'semi',usage:{prompt_tokens:65000,completion_tokens:3000,reasoning_tokens:500},shape:{parameters:{max_tokens:8000},stopFields:{},roles:{user:2,assistant:1,system:1}},integrity:{provider:{chars:4000,structure:{status:'incomplete',missing:['</en>'],malformed:[]}},transport:{endSignal:'done-marker',explicitFinish:true,receivedBytes:7000,events:60},emittedMatchesResult:true},payload:'PRIVATE_PAYLOAD_SENTINEL'};
 await page.route('**/api/observatory/record?audit=*',route=>route.fulfill({json:record}));
 await page.evaluate(async id=>{
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__diagnosticCopied=text}}});
  const {openMessageItemization}=await import('/observatory.js');
  openMessageItemization({id:12,auditId:id,model:'carbon-fixture',chosen:0,valid:[0],mes:'PRIVATE_STORY_SENTINEL'});
 },id);
 const dialog=page.locator('#message-itemization');
 await dialog.getByRole('button',{name:'Копировать диагностику',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(window.__diagnosticCopied).requestId)).toBe(id);
 const report=await page.evaluate(()=>JSON.parse(window.__diagnosticCopied));
 expect(report.integrity).toEqual(record.integrity);
 expect(report.usage).toEqual(record.usage);
 expect(report.promptPostProcessing).toBe('semi');
 expect(JSON.stringify(report)).not.toContain('PRIVATE_PAYLOAD_SENTINEL');
 expect(JSON.stringify(report)).not.toContain('PRIVATE_STORY_SENTINEL');
 await expect(dialog.locator('.obs-copy-feedback')).toContainText('Скопировано');
});

test('Memory Constellation copies complete diagnostics for the selected old swipe in one click',async({page})=>{
 await page.goto('/');
 const data={format:'Starlight Swipe Memory Comparison v1',revision:9,chosen:1,totalVariants:12,variants:[{variant:1,text:'Old incomplete response',delivery:{entries:[{text:'Historical memory'}]},diagnostic:{finish:'stop',integrity:{transport:{explicitFinish:true,endSignal:'done-marker'}}}}]};
 await page.route('**/api/memory-delivery?*',route=>route.fulfill({json:{delivery:null}}));
 await page.route('**/api/memory-swipe-comparison?*',route=>{
  const q=new URL(route.request().url()).searchParams;expect(q.get('revision')).toBe('9');expect(q.get('variants')).toBe('1');return route.fulfill({json:data});
 });
 await page.evaluate(async()=>{
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__oldSwipeCopied=text}}});
  const {openMemoryDelivery}=await import('/observatory.js');
  openMemoryDelivery({id:'a'.repeat(32),revision:9},{id:7,valid:Array.from({length:12},(_,i)=>i),chosen:1,model:'fixture'},'b'.repeat(32));
 });
 const dialog=page.locator('#memory-delivery');
 await dialog.getByRole('button',{name:'Копировать всё для диагностики этого свайпа',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(window.__oldSwipeCopied??'null'))).toEqual(data);
 await expect(dialog).toContainText('вариант 2');
 await expect(dialog.getByRole('button',{name:'Скачать JSON',exact:true})).toBeVisible();
});

test('Composer expands to three complete lines, scrolls longer drafts and keeps the same frost layer',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');await openLegacyArchive(page);
 const title='Frost '+randomUUID();await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill(title);
 await page.locator('#narrative-text').fill('<mobile_header location="Kitchen" indoor="21°C" outdoor="-5°C" weather="Ясный морозный вечер, тонкий иней на стеклах" /><ru>Winter.</ru>');
 await page.locator('#narrative-confirm').click();
 const draft=page.locator('#narrative-draft'),frost=page.locator('.composer>.composer-line>.composer-frost-layer');
 await expect(draft).toBeEnabled();await expect(page.locator('.message .manuscript-header.header-weather-frost')).toBeVisible();await expect(frost).toHaveAttribute('data-visible','true');
 await expect(draft).toHaveCSS('height','20px');
 await draft.fill('First\nSecond');await expect(draft).toHaveCSS('height','40px');
 await draft.fill('First\nSecond\nThird');await expect(draft).toHaveCSS('height','60px');
 await draft.fill('First\nSecond\nThird\nFourth\nFifth');await expect(draft).toHaveCSS('height','60px');
 expect(await draft.evaluate(e=>e.scrollHeight>e.clientHeight)).toBeTruthy();
 await expect(frost).toHaveCount(1);await expect(frost).toHaveAttribute('data-visible','true');
 await expect(frost).toHaveCSS('pointer-events','none');
 await draft.fill('');await expect(draft).toHaveCSS('height','20px');
});

test('Lyric of the Stars hides received stream deltas until the authoritative saved response',async({page})=>{
 await page.addInitScript(()=>{
  localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'fixture',name:'Mock',endpoint:'https://example.invalid/v1',model:'mock',stream:true,keyless:true}],selected:'fixture',stories:{}}));
  localStorage.setItem('starlight-poetic-streaming-v1','on');
  const network=window.fetch;
  window.lyricWire={calls:0,received:[]};
  window.fetch=(input,options)=>{
   if(input!=='/api/generate')return network(input,options);
   const wire=window.lyricWire;wire.calls++;wire.body=JSON.parse(options.body);
   const encoder=new TextEncoder();
   return Promise.resolve(new Response(new ReadableStream({start(controller){wire.push=e=>controller.enqueue(encoder.encode('data: '+JSON.stringify(e)+'\n\n'));wire.end=()=>controller.close()},cancel(){wire.cancelled=true}}),{headers:{'Content-Type':'text/event-stream'}}));
  };
 });
 await page.goto('/');await openLegacyArchive(page);
 await page.evaluate(async()=>{const {eventSource,event_types}=await import('/nexus.js');eventSource.on(event_types.STREAM_TOKEN_RECEIVED,text=>window.lyricWire.received.push(text))});
 await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('Lyric streaming '+randomUUID());await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();
 const row=page.locator('.message[data-id="0"]');await expect(row.locator('.body')).toHaveText('Opening');
 await row.getByRole('button',{name:'Сгенерировать новый вариант',exact:true}).click();
 await expect(row.locator('.poetic-wait')).toBeVisible();
 const dots=row.locator('.post-name .poetic-stream-dots');await expect(dots).toBeHidden();
 await expect.poll(()=>page.evaluate(()=>window.lyricWire.calls)).toBe(1);
 const b=await page.evaluate(()=>window.lyricWire.body);expect(b.connection.stream).toBe(true);
 await page.evaluate(()=>window.lyricWire.push({type:'request',model:'mock'}));await expect(dots).toBeHidden();
 await page.evaluate(()=>window.lyricWire.push({type:'delta',choices:[{delta:{content:'A completed '}}]}));
 await expect.poll(()=>page.evaluate(()=>window.lyricWire.received.at(-1))).toBe('A completed ');
 await expect(row.locator('.poetic-wait')).toBeVisible();await expect(row.locator('.live-content')).not.toContainText('A completed');
 await expect(dots).toBeVisible();await expect(dots.locator('span')).toHaveCount(3);
 await page.emulateMedia({reducedMotion:'reduce'});await expect(dots.locator('span').first()).toHaveCSS('animation-name','none');
 await page.evaluate(()=>window.lyricWire.push({type:'delta',choices:[{delta:{content:'answer.'}}]}));
 await expect.poll(()=>page.evaluate(()=>window.lyricWire.received.at(-1))).toBe('A completed answer.');
 await expect(row.locator('.poetic-wait')).toBeVisible();await expect(row.locator('.live-content')).not.toContainText('answer.');await expect(dots).toBeVisible();
 const origin=new URL(page.url()).origin,current=await(await page.request.get(origin+'/api/stories/'+b.story)).json();
 const response=await page.request.post(origin+'/api/stories/'+b.story,{headers:{Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'},data:{revision:b.revision,op:'alternate',message:current.rowIds[0],text:'A completed answer.'}});
 expect(response.ok()).toBeTruthy();const saved=await response.json();
 await page.evaluate(async()=>{const {eventSource,nexus_events}=await import('/nexus.js');eventSource.on(nexus_events.GENERATION_COMMITTED,()=>new Promise(r=>window.lyricWire.releaseNotice=r))});
 // The saved event is authoritative even if the transport does not close
 // and a passive commit observer has not finished.
 await page.evaluate(saved=>window.lyricWire.push({type:'saved',story:saved.id,revision:saved.revision}),saved);
 await expect(row.locator('.body')).toHaveText('A completed answer.');await expect(row.locator('.poetic-wait')).toHaveCount(0);await expect(dots).toHaveCount(0);
 try{await expect(row.getByRole('button',{name:'Предыдущий вариант'})).toBeEnabled();await expect(row.getByRole('button',{name:'Сгенерировать новый вариант'})).toBeEnabled();await expect.poll(()=>page.evaluate(()=>window.lyricWire.cancelled)).toBe(true);expect(await page.evaluate(()=>window.lyricWire.calls)).toBe(1)}
 finally{await page.evaluate(()=>window.lyricWire.releaseNotice?.())}
});

for(const [variant,stream,poetic] of [['visible',true,false],['hidden',true,true],['buffered',false,true]]){
 test('Poetic stream dots do not outlive a failed '+variant+' response',async({page})=>{
  await page.addInitScript(({stream,poetic})=>{
   localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'fixture',name:'Mock',endpoint:'https://example.invalid/v1',model:'mock',stream,keyless:true}],selected:'fixture',stories:{}}));
   localStorage.setItem('starlight-poetic-streaming-v1',poetic?'on':'off');
   const network=window.fetch;window.dotWire={};
   window.fetch=(input,options)=>{
    if(input!=='/api/generate')return network(input,options);
    const encoder=new TextEncoder();
    return Promise.resolve(new Response(new ReadableStream({start(controller){window.dotWire.push=e=>controller.enqueue(encoder.encode('data: '+JSON.stringify(e)+'\n\n'));window.dotWire.end=()=>controller.close()}}),{headers:{'Content-Type':'text/event-stream'}}));
   };
  },{stream,poetic});
  await page.goto('/');await openLegacyArchive(page);
  await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
  await page.locator('#narrative-name').fill('Stream dots '+randomUUID());await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();
  const row=page.locator('.message[data-id="0"]');await expect(row.locator('.body')).toHaveText('Opening');
  await row.getByRole('button',{name:'Сгенерировать новый вариант',exact:true}).click();
  const dots=row.locator('.post-name .poetic-stream-dots');await expect.poll(()=>page.evaluate(()=>typeof window.dotWire.push)).toBe('function');await expect(dots).toBeHidden();
  await page.evaluate(()=>window.dotWire.push({type:'delta',text:'Partial answer'}));
  if(stream&&poetic){await expect(dots).toBeVisible();await expect(row.locator('.live-content')).not.toContainText('Partial answer')}
  else {await expect(dots).toBeHidden();if(stream)await expect(row.locator('.live-content')).toContainText('Partial answer')}
  await page.evaluate(()=>{window.dotWire.push({type:'error',message:'Test error',recoverable:true});window.dotWire.end()});
  await expect(row.locator('.live-error')).toContainText('Test error');await expect(dots).toBeHidden();
 });
}

// Real local provider, not a mocked /api/generate route. Control exactly when
// the upstream response finishes, while Chromium closes/reopens the document.
async function backgroundProvider(stream,{prefix='Background first ',suffix='finished'}={}){
 const {createServer}=await import('node:http');
 let calls=0,closed=false,response=null,lastPayload=null;
 const server=createServer(async(req,res)=>{
  if(!req.url.endsWith('/chat/completions')){res.writeHead(404);res.end();return}
  let raw='';for await(const bytes of req)raw+=bytes.toString();lastPayload=JSON.parse(raw);
  calls++;response=res;
  res.on('close',()=>{closed=true});
  if(stream){
   res.writeHead(200,{'Content-Type':'text/event-stream'});
   res.write('data: '+JSON.stringify({model:'mock',choices:[{delta:{content:prefix},finish_reason:null}]})+'\n\n');
  }
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 return {endpoint:'http://127.0.0.1:'+server.address().port+'/v1',get calls(){return calls},get closed(){return closed},get payload(){return lastPayload},
  finish(){if(!response||response.destroyed)return;if(stream)response.end('data: '+JSON.stringify({model:'mock',choices:[{delta:{content:suffix},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n');else response.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({model:'mock',choices:[{message:{content:'Background finished'},finish_reason:'stop'}]}))},
  fail(){if(response&&!response.destroyed)response.end('data: '+JSON.stringify({error:{code:'server_error',message:'upstream interrupted'}})+'\n\n')},
  close(){server.closeAllConnections();return new Promise(resolve=>server.close(resolve))}
 };
}
async function setupBackgroundStory(page,provider,stream){
 const title='Background '+randomUUID();await page.goto('/');
 await page.evaluate(({endpoint,stream})=>localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'fixture',name:'Loopback',endpoint,model:'mock',stream,keyless:true}],selected:'fixture',stories:{}})),{endpoint:provider.endpoint,stream});
 await page.reload();await openLegacyArchive(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill(title);await page.locator('#narrative-text').fill('Original opening');await page.locator('#narrative-confirm').click();
 await expect(page.locator('.message[data-id="0"] .body')).toHaveText('Original opening');
 const story=await page.evaluate(async()=>(await import('/narrative.js')).currentStory());
 return {title,story};
}
async function reopenBackgroundStory(page,title){
 await page.goto('/');await openLegacyArchive(page);
 await page.locator('.working-list article').filter({has:page.getByRole('heading',{name:title,exact:true})}).getByRole('button',{name:'Открыть историю',exact:true}).click();
}
async function backgroundReceipt(page,story){
 return (await (await page.request.get('/api/generation-job?story='+story.id,{headers:{'X-Starlight-Import':'1'}})).json()).job;
}
isolatedTest('closing a tab mid-swipe keeps the real provider running and reopens the saved variant',async({page,context})=>{
 const provider=await backgroundProvider(true);
 try{
  const {title,story}=await setupBackgroundStory(page,provider,true);
  await page.locator('.message[data-id="0"]').getByRole('button',{name:'Сгенерировать новый вариант'}).click();
  await expect.poll(()=>provider.calls).toBe(1);
  await expect.poll(async()=> (await backgroundReceipt(page,story))?.state).toBe('running');
  await page.close();
  const resumed=await context.newPage();await reopenBackgroundStory(resumed,title);
  await expect(resumed.locator('#generation-stop')).toBeVisible();
  expect(provider.closed).toBe(false);expect(provider.calls).toBe(1);
  // A stale/second tab cannot start another paid swipe on the same story.
  const origin=new URL(resumed.url()).origin;
  const duplicate=await resumed.request.post('/api/generate',{headers:{Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'},data:{story:story.id,revision:story.revision,mode:'regenerate',jobId:randomUUID().replaceAll('-','')}});
  expect(duplicate.status()).toBe(409);expect(provider.calls).toBe(1);
  provider.finish();
  await expect(resumed.locator('.message[data-id="0"] .body')).toHaveText('Background first finished');
  await expect(resumed.locator('.message[data-id="0"] .swipes span')).toHaveText('2 / 2');
  await expect(resumed.locator('#generation-stop')).toBeHidden();
  expect((await backgroundReceipt(resumed,story)).state).toBe('saved');expect(provider.calls).toBe(1);
 }finally{await provider.close()}
});
isolatedTest('nonstream answer completed with no browser open is saved and clears only the sent draft',async({page,context})=>{
 const provider=await backgroundProvider(false);
 try{
  const {title,story}=await setupBackgroundStory(page,provider,false);
  await page.getByLabel('Черновик сообщения').fill('My queued reply');
  await page.getByRole('button',{name:'Отправить модели',exact:true}).click();
  await expect.poll(()=>provider.calls).toBe(1);
  await page.close();expect(provider.closed).toBe(false);
  provider.finish();
  const resumed=await context.newPage();
  await expect.poll(async()=> (await backgroundReceipt(resumed,story))?.state).toBe('saved');
  await reopenBackgroundStory(resumed,title);
  await expect(resumed.locator('.message[data-id="2"] .body')).toHaveText('Background finished');
  await expect(resumed.getByLabel('Черновик сообщения')).toHaveValue('');
  expect(provider.calls).toBe(1);
 }finally{await provider.close()}
});
isolatedTest('astrolabe explicitly stops the real detached generation after reopening',async({page,context})=>{
 const provider=await backgroundProvider(true);
 try{
  const {title,story}=await setupBackgroundStory(page,provider,true);
  await page.locator('.message[data-id="0"]').getByRole('button',{name:'Сгенерировать новый вариант'}).click();
  await expect.poll(()=>provider.calls).toBe(1);
  await expect(page.locator('.live-message.assistant .body')).toHaveText('Background first');
  await page.close();
  const resumed=await context.newPage();await reopenBackgroundStory(resumed,title);
  await expect(resumed.locator('#generation-stop')).toBeVisible();
  await resumed.locator('#generation-stop').click();
  await expect.poll(async()=> (await backgroundReceipt(resumed,story))?.state).toBe('stopped');
  await expect.poll(()=>provider.closed).toBe(true);
  await expect(resumed.locator('#generation-stop')).toBeHidden();
  await expect(resumed.locator('#status')).not.toContainText(/Остановка генерации|Остановка подтверждена|Генерация продолжается/);
  await expect(resumed.locator('.message[data-id="0"] .body')).toHaveText('Original opening');
  await expect(resumed.locator('#recovery-vault-notice')).toBeVisible();
  expect(provider.calls).toBe(1);
 }finally{await provider.close()}
});

isolatedTest('Poetic stream dots disappear immediately when Stop is pressed',async({page})=>{
 const provider=await backgroundProvider(true);
 try{
  const {story}=await setupBackgroundStory(page,provider,true);
  await page.evaluate(()=>localStorage.setItem('starlight-poetic-streaming-v1','on'));
  await page.locator('.message[data-id="0"]').getByRole('button',{name:'Сгенерировать новый вариант'}).click();
  const dots=page.locator('.live-message.assistant .post-name .poetic-stream-dots');
  await expect(dots).toBeVisible();await expect(page.locator('.live-message.assistant .poetic-wait')).toBeVisible();
  let release;const gate=new Promise(r=>release=r);
  await page.route('**/api/generation-job/stop',async route=>{await gate;await route.continue()});
  await page.locator('#generation-stop').click();
  try{await expect(dots).toBeHidden();await expect(page.locator('.live-message.assistant .poetic-wait')).toBeHidden();expect(provider.closed).toBe(false)}finally{release()}
  await expect.poll(async()=> (await backgroundReceipt(page,story))?.state).toBe('stopped');
  await expect(page.locator('.live-failed .live-error')).toContainText('Остановлено');await expect(dots).toBeHidden();
  expect(provider.calls).toBe(1);
 }finally{await provider.close()}
});

isolatedTest('an enabled Quick Replies library cannot lock saved swipes while checking for a script',async({page})=>{
 const provider=await backgroundProvider(true);
 try{
  await page.addInitScript(()=>localStorage.setItem('starlight-quick-replies-enabled','on'));
  await setupBackgroundStory(page,provider,true);
  let release,reads=0,scripts=0;const gate=new Promise(r=>release=r);
  await page.route('**/api/quick-replies',async route=>{if(route.request().method()==='GET'){reads++;await gate;await route.fulfill({json:{revision:0,replies:[]}})}else await route.continue()});
  await page.route('**/api/stscript/run',route=>{scripts++;return route.abort()});
  const row=page.locator('.message[data-id="0"]');
  await row.getByRole('button',{name:'Сгенерировать новый вариант'}).click();
  await expect.poll(()=>provider.calls).toBe(1);provider.finish();
  try{
   await expect(row.locator('.body')).toHaveText('Background first finished');
   await expect.poll(()=>reads).toBe(1);
   await expect(row.getByRole('button',{name:'Предыдущий вариант'})).toBeEnabled();
   await row.getByRole('button',{name:'Предыдущий вариант'}).click();
   await expect(row.locator('.body')).toHaveText('Original opening');
  }finally{release()}
  expect(scripts).toBe(0);
 }finally{await provider.close()}
});

isolatedTest('Stop immediately hides the poetry of a newly sent message while server confirmation is pending',async({page})=>{
 const provider=await backgroundProvider(true);
 try{
  const {story}=await setupBackgroundStory(page,provider,true);
  await page.evaluate(()=>localStorage.setItem('starlight-poetic-streaming-v1','on'));
  await page.getByLabel('Черновик сообщения').fill('A new message');
  await page.getByRole('button',{name:'Отправить модели',exact:true}).click();
  await expect(page.locator('.live-message.assistant .poetic-stream-dots')).toBeVisible();
  let release;const gate=new Promise(r=>release=r);
  await page.route('**/api/generation-job/stop',async route=>{await gate;await route.continue()});
  await page.locator('#generation-stop').click();
  try{await expect(page.locator('.live-message.assistant .poetic-wait')).toBeHidden();await expect(page.locator('#generation-stop')).toHaveClass(/orbit-stopping/);expect(provider.closed).toBe(false)}finally{release()}
  await expect.poll(async()=> (await backgroundReceipt(page,story))?.state).toBe('stopped');
  await expect(page.locator('.live-failed .live-error')).toContainText('Остановлено');
  await expect(page.getByLabel('Черновик сообщения')).toHaveValue('A new message');
  expect(provider.calls).toBe(1);
 }finally{await provider.close()}
});

isolatedTest('astrolabe still stops an attached live request and retains its received fragment',async({page})=>{
 const provider=await backgroundProvider(true);
 try{
  const {story}=await setupBackgroundStory(page,provider,true);
  await page.locator('.message[data-id="0"]').getByRole('button',{name:'Сгенерировать новый вариант'}).click();
  await expect.poll(()=>provider.calls).toBe(1);
  await expect(page.locator('.live-message.assistant .body')).toHaveText('Background first');
  // Artificially delay the Stop POST. The visible astrolabe must respond
  // immediately, before the server has received or acknowledged the stop.
  let release;const gate=new Promise(r=>{release=r});
  await page.route('**/api/generation-job/stop',async route=>{await gate;await route.continue()});
  await page.locator('#generation-stop').click();
  try{
   await expect(page.locator('#generation-stop')).toHaveClass(/orbit-stopping/);
   await expect(page.locator('#generation-stop')).toBeDisabled();
   await expect(page.locator('#generation-stop svg')).toHaveCSS('animation-play-state','paused');
   await expect(page.locator('#status')).toContainText('Остановка генерации');
   expect(provider.closed).toBe(false);
  }finally{release()}
  await expect.poll(async()=> (await backgroundReceipt(page,story))?.state).toBe('stopped');
  await expect.poll(()=>provider.closed).toBe(true);
  await expect(page.locator('#generation-stop')).toBeHidden();
  await expect(page.locator('.live-failed .live-error')).toContainText('Остановлено');
  await expect(page.locator('#recovery-vault-notice')).toBeVisible();
  await expect(page.locator('#status')).not.toContainText(/Остановка генерации|Остановка подтверждена/);
  await expect(page.locator('#status')).toHaveClass(/quiet-status/);
  expect(provider.calls).toBe(1);
  // A new successful generation must not inherit the old stop notification.
  await page.getByLabel('Черновик сообщения').fill('A new reply');
  await page.getByRole('button',{name:'Отправить модели',exact:true}).click();
  await expect.poll(()=>provider.calls).toBe(2);
  await expect(page.locator('#status')).not.toContainText(/Остановка генерации|Остановка подтверждена/);
  provider.finish();
  await expect(page.locator('.message[data-id="2"] .body')).toHaveText('Background first finished');
  await expect(page.locator('#generation-stop')).toBeHidden();
  await expect(page.locator('#status')).not.toContainText(/Остановка генерации|Остановка подтверждена/);
 }finally{await provider.close()}
});

for(const scenario of ['shared-timeout','preset-timeout','local-cancel','swipe-cancel','impersonate-cancel'])isolatedTest('unresponsive local server before generation preserves the draft · '+scenario,async({page})=>{
 const provider=await backgroundProvider(true);let release;const gate=new Promise(resolve=>{release=resolve});
 try{
  const {story}=await setupBackgroundStory(page,provider,true),origin=new URL(page.url()).origin;
  let path='**/api/spectrum/shared';
  if(scenario==='preset-timeout'){
   const headers={Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'};
   const imported=await page.request.post('/api/spectrum',{headers,data:{name:'Preflight fixture',preset:{prompts:[{identifier:'main',name:'Main',role:'system',content:'Main',enabled:true},{identifier:'chatHistory',name:'History',role:'system',marker:true,enabled:true}],prompt_order:[{character_id:100001,order:[{identifier:'main',enabled:true},{identifier:'chatHistory',enabled:true}]}]}}});expect(imported.ok()).toBe(true);const {id}=await imported.json();
   const selected=await page.request.post('/api/spectrum/shared',{headers,data:{selectPreset:id,settings:{preset:id}}});expect(selected.ok()).toBe(true);path='**/api/spectrum/'+id;
  }
  let attempts=0,stops=0,reads=0;
  page.on('request',r=>{if(new URL(r.url()).pathname==='/api/generate')attempts++;if(new URL(r.url()).pathname==='/api/generation-job/stop')stops++});
  const draft=page.getByLabel('Черновик сообщения'),send=page.getByRole('button',{name:'Отправить модели',exact:true}),stop=page.locator('#generation-stop');
  await draft.fill('Keep this draft');
  await page.route(path,async route=>{reads++;await gate;await route.continue().catch(()=>{})});
  if(scenario==='swipe-cancel')await page.locator('.message[data-id="0"]').getByRole('button',{name:'Сгенерировать новый вариант'}).click();
  else if(scenario==='impersonate-cancel'){page.once('dialog',d=>d.accept());await page.locator('#orbit-toggle').click();await page.getByRole('button',{name:'Имперсонейт',exact:true}).click()}
  else await send.click();
  await expect(stop).toBeVisible();await expect.poll(()=>reads).toBeGreaterThan(0);
  if(scenario.endsWith('cancel')){
   await stop.click();await expect(page.locator('#status')).toContainText(scenario==='impersonate-cancel'?'Имперсонейт остановлен':'Подготовка отменена');await expect(send).toBeEnabled({timeout:2000});
  }else{
   await expect(page.locator('#status')).toContainText('Локальный сервер не отвечает',{timeout:12000});await expect(send).toBeEnabled();
  }
  await expect(stop).toBeHidden();await expect(draft).toBeEnabled();await expect(draft).toHaveValue('Keep this draft');expect(attempts).toBe(0);expect(stops).toBe(0);expect(provider.calls).toBe(0);expect(await backgroundReceipt(page,story)).toBeNull();
  // Late local responses must never start the cancelled generation. A fresh
  // deliberate click, after the server wakes up, submits exactly one job.
  release();await page.unroute(path);await send.click();await expect.poll(()=>provider.calls).toBe(1);provider.finish();await expect(page.locator('.message .body').last()).toHaveText('Background first finished');await expect(stop).toBeHidden();expect(attempts).toBe(1);expect(stops).toBe(0);
 }finally{release();await provider.close()}
});

isolatedTest('astrolabe retries a lost stop receipt on the exact stalled nonstream job',async({page})=>{
 const provider=await backgroundProvider(false);
 try{
  const {story}=await setupBackgroundStory(page,provider,false);
  await page.getByLabel('Черновик сообщения').fill('Keep this draft');
  await page.getByRole('button',{name:'Отправить модели',exact:true}).click();
  await expect.poll(()=>provider.calls).toBe(1);
  let stops=[];
  await page.route('**/api/generation-job/stop',async route=>{
   stops.push(route.request().postDataJSON());
   if(stops.length===1){await route.abort('failed');return}
   await route.continue();
  });
  await page.locator('#generation-stop').click();
  await expect.poll(async()=> (await backgroundReceipt(page,story))?.state).toBe('stopped');
  await expect.poll(()=>provider.closed).toBe(true);
  await expect(page.locator('#generation-stop')).toBeHidden();
  await expect(page.getByLabel('Черновик сообщения')).toHaveValue('Keep this draft');
  expect(stops).toHaveLength(2);expect(stops[0]).toEqual(stops[1]);expect(provider.calls).toBe(1);
 }finally{await provider.close()}
});
isolatedTest('astrolabe reconciles a stop accepted by the server whose response never arrives',async({page})=>{
 const provider=await backgroundProvider(true);
 try{
  const {story}=await setupBackgroundStory(page,provider,true);
  await page.getByLabel('Черновик сообщения').fill('Keep my reply');
  await page.getByRole('button',{name:'Отправить модели',exact:true}).click();
  await expect(page.locator('.live-message.assistant .body')).toHaveText('Background first');
  let stops=0;
  await page.route('**/api/generation-job/stop',async route=>{
   if(++stops===1){
    const res=await route.fetch();expect(res.ok()).toBe(true);
    // Simulate the real timeout, not a local fake success.
    await new Promise(resolve=>setTimeout(resolve,5500));
    await route.abort().catch(()=>{});return;
   }
   await route.continue();
  });
  await page.locator('#generation-stop').click();
  await expect.poll(async()=> (await backgroundReceipt(page,story))?.state).toBe('stopped');
  await expect(page.locator('#generation-stop')).toBeHidden({timeout:15000});
  await expect(page.getByLabel('Черновик сообщения')).toHaveValue('Keep my reply');
  await expect(page.locator('#recovery-vault-notice')).toBeVisible();
  expect(stops).toBe(2);expect(provider.calls).toBe(1);
 }finally{await provider.close()}
});

isolatedTest('astrolabe adopts a completed answer when stop acknowledgement is lost',async({page})=>{
 const provider=await backgroundProvider(false);
 try{
  const {story}=await setupBackgroundStory(page,provider,false);
  await page.getByLabel('Черновик сообщения').fill('One reply only');
  await page.getByRole('button',{name:'Отправить модели',exact:true}).click();
  await expect.poll(()=>provider.calls).toBe(1);
  let stops=0;
  await page.route('**/api/generation-job/stop',async route=>{
   if(++stops===1){
    provider.finish();
    await expect.poll(async()=> (await backgroundReceipt(page,story))?.state).toBe('saved');
    await route.abort('failed');return;
   }
   await route.continue();
  });
  await page.locator('#generation-stop').click();
  await expect(page.locator('.message[data-id="2"] .body')).toHaveText('Background finished');
  await expect(page.getByLabel('Черновик сообщения')).toHaveValue('');
  await expect(page.locator('#generation-stop')).toBeHidden();
  expect(provider.calls).toBe(1);
 }finally{await provider.close()}
});

test('expanded message actions hide the ellipsis and distinguish full and clean copy',async({page})=>{
 await page.goto('/');await openLegacyArchive(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 const raw='<ru>Literary text.</ru>\n<en>Technical recap.</en>';
 await page.locator('#narrative-name').fill('Copy actions '+randomUUID());await page.locator('#narrative-text').fill(raw);await page.locator('#narrative-confirm').click();
 const row=page.locator('.message[data-id="0"]');
 await expect(row.locator('.body')).toHaveText('Literary text.');
 const more=row.locator('button[aria-label="Действия сообщения"]'),menu=row.locator('.post-menu'),rawCopy=row.locator('button.raw-message-copy');
 const clean=menu.locator('button[aria-label="Копировать чистый текст"]');
 await expect(more).toBeVisible();await expect(menu).toBeHidden();
 await more.click();await expect(more).toBeHidden();await expect(menu).toBeVisible();
 const rawPath=await rawCopy.locator('path').getAttribute('d'),cleanPath=await clean.locator('path').getAttribute('d');
 expect(rawPath).not.toBe(cleanPath);
 // Clicking ordinary prose dismisses the expanded strip and restores its opener.
 await row.locator('.body').click();await expect(menu).toBeHidden();await expect(more).toBeVisible();
 // Keyboard users can still open, enter, and escape the hidden-opener menu.
 await more.focus();await more.press('Enter');await expect(menu).toBeVisible();await expect(more).toBeHidden();
 await expect(menu.getByRole('button',{name:'Промпт / Payload'})).toBeFocused();
 await page.keyboard.press('Escape');await expect(menu).toBeHidden();await expect(more).toBeFocused();
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copiedActionText=text}}}));
 await rawCopy.click();expect(await page.evaluate(()=>window.__copiedActionText)).toBe(raw);
 await expect(rawCopy.locator('path')).toHaveAttribute('d',rawPath,{timeout:5000});
 await more.click();await clean.click();
 expect(await page.evaluate(()=>window.__copiedActionText)).toBe('Literary text.');
 // The success checkmark must restore the clean-text glyph, not the raw-copy glyph.
 const cleanSlot=menu.locator('button.luminance-mark').last();
 await expect(cleanSlot.locator('path')).toHaveAttribute('d',cleanPath,{timeout:5000});
 await expect(clean).toBeVisible();
 await row.locator('.body').click();await expect(more).toBeVisible();
});

test('Memory Constellation has one visible entry point, with a fallback when the portrait is hidden',async({page},testInfo)=>{
 await page.goto('/');await openLegacyArchive(page);await page.getByRole('button',{name:'＋ Новая история',exact:true}).click();
 await page.locator('#narrative-name').fill('One constellation '+randomUUID());await page.locator('#narrative-text').fill('Opening');await page.locator('#narrative-confirm').click();
 const row=page.locator('.message[data-id="0"]'),more=row.locator('button[aria-label="Действия сообщения"]'),fallback=row.locator('.memory-delivery-fallback'),constellation=row.locator('.memory-delivery-trigger');
 await expect(row.locator('.body')).toHaveText('Opening');
 await page.route('**/api/memory-delivery?*',route=>route.fulfill({json:{delivery:{mode:'chronicle',generationMode:'send',wireObserved:true,entries:[{source:'memory:verified',text:'Fixture memory',tokens:3,confirmed:true}]}}}));
 // Start with no portrait: the action menu remains the only route.
 await more.click();await expect(fallback).toBeVisible();await expect(constellation).toHaveCount(0);
 await row.locator('.body').click();
 // A portrait may be added or removed without reloading the reader.
 const portrait='a'.repeat(64);
 await page.route('**/api/identity/asset/'+portrait,route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="50" height="75"><rect width="50" height="75" fill="#444"/></svg>'}));
 async function setPortrait(value){
  await page.evaluate(async value=>{const {currentStory}=await import('/narrative.js');const {refreshIdentityPortrait}=await import('/reader.js');refreshIdentityPortrait(currentStory().id,'assistant',value)},value);
 }
 await page.evaluate(()=>{document.body.dataset.avatars='on';document.body.dataset.ornaments='on'});
 await setPortrait(portrait);await expect(constellation).toBeVisible();
 await expect(constellation).toHaveCSS('-webkit-tap-highlight-color','rgba(0, 0, 0, 0)');
 await more.click();await expect(fallback).toBeHidden();
 if(testInfo.project.use.hasTouch)await constellation.tap();else await constellation.click();
 await expect(page.locator('#memory-delivery')).toBeVisible();
 await expect(page.locator('#memory-delivery')).toContainText('Fixture memory');
 await page.locator('#memory-delivery').evaluate(d=>d.close());
 await constellation.focus();await constellation.press('Enter');await expect(page.locator('#memory-delivery')).toBeVisible();
 await page.locator('#memory-delivery').evaluate(d=>d.close());
 // Reduced visual settings must not remove access to memories.
 for(const setting of ['avatars','ornaments']){
  await page.evaluate(setting=>document.body.dataset[setting]='off',setting);
  await more.click();await expect(constellation).toBeHidden();await expect(fallback).toBeVisible();
  await fallback.click();await expect(page.locator('#memory-delivery')).toBeVisible();
  await page.locator('#memory-delivery').evaluate(d=>d.close());
  await page.evaluate(setting=>document.body.dataset[setting]='on',setting);
  await expect(constellation).toBeVisible();
 }
 await setPortrait(null);await expect(constellation).toHaveCount(0);
 await more.click();await expect(fallback).toBeVisible();
});

test('manual Anima candidate explains missing original and repairs it from its own source',async({page})=>{
 await page.goto('/');
 const origin=new URL(page.url()).origin,headers={Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'};
 const title='Anima citation '+randomUUID(),original='Ада подозревала, что ключ украли.',recap='Ada suspected the key was stolen.';
 const opening='<ru>'+original+'</ru><en><details closed><summary>recap</summary>'+recap+'</details></en>';
 const create=await page.request.post(origin+'/api/stories',{headers,data:{title,text:opening}});expect(create.ok()).toBeTruthy();let story=await create.json();
 const mutate=async action=>{const r=await page.request.post(origin+'/api/stories/'+story.id,{headers,data:{revision:story.revision,op:'memory',action}});expect(r.ok()).toBeTruthy();story=await r.json()};
 await mutate({type:'settings',mode:'chronicle',recent:1,budget:20000});
 await mutate({type:'evidence-batch',origin:'manual',from:1,to:1,items:[{kind:'anima',category:'condition',scope:'current',slot:'condition:psyche:ada:key',hidden:true,knows:['Ada'],message:1,quote:recap,text:recap}]});
 await page.reload();await openLegacyArchive(page);
 await page.locator('.working-list article').filter({has:page.getByRole('heading',{name:title,exact:true})}).getByRole('button',{name:'Открыть историю',exact:true}).click();
 await page.locator('.header-actions [data-panel="settings"]').click();
 await page.locator('#panel-content').getByRole('button',{name:/Chronicle · Anima/}).click();
 let paid=0;await page.route('**/api/evidence/extract',r=>{paid++;return r.abort()});
 const memory=page.locator('#panel-content .memory-view');
 await memory.getByText('Расширенные настройки',{exact:true}).click();
 await memory.getByText('✧ Подробности памяти · Genesis / Anima',{exact:true}).click();
 const list=memory.locator('details[data-memory-view-key="candidates"]');
 await list.locator(':scope > summary').click();
 const card=list.locator('details[data-memory-view-key^="record:"]').first();
 await card.locator(':scope > summary').click();
 page.on('dialog',dialog=>dialog.accept());
 await card.getByRole('button',{name:'Подтвердить сохранённое',exact:true}).click();
 await expect(card.locator('.quarantine-feedback')).toContainText('Кандидат не подтверждён');
 await expect(card.locator('.quarantine-feedback')).toContainText('точную цитату из оригинала');
 await card.getByRole('button',{name:'Выбрать цитату из оригинала',exact:true}).click();
 await expect(card.getByLabel('Оригинал #1',{exact:true})).toHaveValue(original);
 await card.getByLabel('Цитата #1',{exact:true}).fill(original);
 await card.getByRole('button',{name:'Подтвердить сохранённое',exact:true}).click();
 await expect(memory.locator('.library-status')).toContainText('Подтверждено · Anima');
 await expect(list.locator(':scope > summary')).toContainText('Кандидаты · 0');
 const read=await page.request.get(origin+'/api/stories/'+story.id+'/memory',{headers});
 const m=(await read.json()).memory;
 expect(m.facts).toHaveLength(1);expect(m.facts[0].quote).toBe(original);expect(m.facts[0].knows).toEqual(['Ada']);expect(m.facts[0].hidden).toBe(true);expect(paid).toBe(0);
});

test('automatic Anima proof repair button sends one explicit audit instead of opening manual source picker',async({page})=>{
 await page.goto('/');
 const origin=new URL(page.url()).origin,headers={Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'};
 const title='Automatic Anima '+randomUUID(),original='Ада подозревала, что ключ украли.',recap='Ada suspected the key was stolen.';
 const opening='<ru>'+original+'</ru>\n<!--SC_MEMORY\nINTERIOR [BELIEF | owner: Ada | known: Ada]: '+recap+'\n-->\n<en><details closed><summary>recap</summary>They walked home.</details></en>';
 const create=await page.request.post(origin+'/api/stories',{headers,data:{title,text:opening}});expect(create.ok()).toBeTruthy();let story=await create.json();
 const read=()=>page.request.get(origin+'/api/stories/'+story.id+'/memory',{headers});
 const mutate=async action=>{const r=await page.request.post(origin+'/api/stories/'+story.id,{headers,data:{revision:story.revision,op:'memory',action}});expect(r.ok()).toBeTruthy();story=await r.json()};
 await mutate({type:'settings',mode:'chronicle',recent:1,budget:20000});
 await mutate({type:'evidence-batch',origin:'model',kind:'anima',from:1,to:1,items:[{kind:'anima',category:'condition',scope:'current',slot:'condition:psyche:ada:key',hidden:true,knows:['Ada'],message:1,quote:recap,text:recap}]});
 const initial=await (await read()).json(),c=initial.memory.candidates[0];
 await page.evaluate(({id})=>{
  localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'fixture',name:'Mock',endpoint:'https://example.invalid/v1',model:'mock',stream:true,keyless:true}],selected:'fixture',stories:{}}));
  localStorage.setItem('starlight-memory-aux:'+id+':chronicle',JSON.stringify({profile:'fixture',context:100000,maxOutput:8192}));
 },{id:story.id});
 await page.reload();await openLegacyArchive(page);
 await page.locator('.working-list article').filter({has:page.getByRole('heading',{name:title,exact:true})}).getByRole('button',{name:'Открыть историю',exact:true}).click();
 await page.locator('.header-actions [data-panel="settings"]').click();
 await page.locator('#panel-content').getByRole('button',{name:/Chronicle · Anima/}).click();
 const memory=page.locator('#panel-content .memory-view');
 await memory.getByText('Расширенные настройки',{exact:true}).click();
 // The one-shot operation honours a selected manual audit mode.
 await memory.getByText('✧ Настройки Genesis и Anima',{exact:true}).click();
 await memory.getByLabel('✧ Astral Auditor',{exact:true}).selectOption('manual');
 await memory.getByLabel('Вспомогательный API-профиль',{exact:true}).selectOption('fixture');
 await memory.getByText('✧ Подробности памяти · Genesis / Anima',{exact:true}).click();
 const list=memory.locator('details[data-memory-view-key="candidates"]');await list.locator(':scope > summary').click();
 const {auditFingerprint}=await import('../lib/astral-auditor.js');
 let calls=0;await page.route('**/api/evidence/extract',async route=>{
  calls++;const body=route.request().postDataJSON();expect(body.auditOnly).toBe(true);expect(body.psycheRepairOnly).toBe(true);expect(body.automaticVolumeAudit).toBeUndefined();
  await mutate({type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Original establishes the belief',privacy:'restricted',confirmedKnows:['Ada'],permissionProof:[{name:'Ada',message:1,quote:original}],citationProofs:[{message:1,quote:original}]}]});
  await route.fulfill({json:{revision:story.revision,auditStatus:'completed',auditPending:0}});
 });
 page.on('dialog',dialog=>dialog.accept());
 await list.getByRole('button',{name:/Автоматически найти доказательства Anima/}).click();
 await expect(memory.locator('.library-status')).toContainText('подтверждено 1');
 await expect(list.locator(':scope > summary')).toContainText('Кандидаты · 0');
 const saved=(await (await read()).json()).memory;
 expect(saved.facts).toHaveLength(1);expect(saved.facts[0].quote).toBe(original);expect(saved.facts[0].knows).toEqual(['Ada']);expect(calls).toBe(1);
});

isolatedTest('Lacuna shows only open questions and keeps a sourced closure in its archive',async({page})=>{
 await page.goto('/');
 const origin=new URL(page.url()).origin,headers={Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'};
 const title='Lacuna '+randomUUID(),answer='Ada won the Lantern Contest.',question='Will Ada win the Lantern Contest?',open='Will Bea retrieve the parcel?';
 const row=text=>'<ru>'+text+'</ru><en><details closed><summary>recap</summary>'+text+'</details></en>';
 const create=await page.request.post(origin+'/api/stories',{headers,data:{title,text:row('Ada entered the Lantern Contest.')}});expect(create.ok()).toBeTruthy();let story=await create.json();
 const mutate=async body=>{const r=await page.request.post(origin+'/api/stories/'+story.id,{headers,data:{revision:story.revision,...body}});expect(r.ok()).toBeTruthy();story=await r.json()};
 const memory=action=>mutate({op:'memory',action}),read=async()=>((await (await page.request.get(origin+'/api/stories/'+story.id+'/memory',{headers})).json()).memory);
 await mutate({op:'append',role:'assistant',text:row(answer+' Bea considered retrieving the parcel.')});
 await mutate({op:'append',role:'user',text:'They rested.'});
 await memory({type:'settings',mode:'chronicle',recent:1,budget:20000});
 await memory({type:'evidence-batch',origin:'model',kind:'both',from:1,to:2,items:[],questions:[{message:1,text:question},{message:2,text:open}]});
 let m=await read();const q=m.questions.find(x=>x.text===question),source=m.questions.find(x=>x.text===open).source;
 await memory({type:'volume-draft',from:2,to:2});
 m=await read();
 await memory({type:'volume-generated-apply',id:m.draft.id,text:'Ada won. [m2]',jobId:'fixture',finish:'stop',bundledEvidence:{kind:'both',items:[],questions:[],questionUpdates:[{id:q.id,status:'resolved',answer,quote:answer,message:2,source,sourceKind:'recap'}]}});
 await page.reload();await openLegacyArchive(page);
 await page.locator('.working-list article').filter({has:page.getByRole('heading',{name:title,exact:true})}).getByRole('button',{name:'Открыть историю',exact:true}).click();
 await page.locator('.header-actions [data-panel="settings"]').click();
 await page.locator('#panel-content').getByRole('button',{name:/Chronicle · Anima/}).click();
 const panel=page.locator('#panel-content .memory-view');
 await panel.getByText('Расширенные настройки',{exact:true}).click();
 await panel.getByText('✧ Подробности памяти · Genesis / Anima',{exact:true}).click();
 const lacuna=panel.locator('details[data-memory-view-key="questions"]');
 await expect(lacuna.locator(':scope > summary')).toHaveText('✧ Lacuna · открытые вопросы · 1');
 await lacuna.locator(':scope > summary').click();
 await expect(lacuna.getByText('#2 · '+open,{exact:true})).toBeVisible();
 const archive=lacuna.locator('details[data-memory-view-key="closed-questions"]');
 await archive.locator(':scope > summary').click();
 await archive.getByText('Разрешён · #1 · '+question,{exact:true}).click();
 await expect(archive.getByText(answer,{exact:true})).toBeVisible();
 await expect(archive.getByText('Источник #2 · рекап · '+answer,{exact:true})).toBeVisible();
});

isolatedTest('memory catalog exposes attributed Psyche evidence and separates Summary from emotional associations',async({page})=>{
 await page.goto('/');
 const origin=new URL(page.url()).origin,headers={Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'};
 const title='Psyche catalog '+randomUUID(),annotation='INTERIOR [BELIEF | owner: Ada | known: Ada]: Ada suspected the messenger.';
 const opening='<ru>Ada watched the messenger warily.</ru>\n<!--SC_MEMORY\n'+annotation+'\n-->\n<en><details closed><summary>recap</summary>Ada watched the messenger.</details></en>';
 const create=await page.request.post(origin+'/api/stories',{headers,data:{title,text:opening}});expect(create.ok()).toBeTruthy();let story=await create.json();
 const mutate=async body=>{const r=await page.request.post(origin+'/api/stories/'+story.id,{headers,data:{revision:story.revision,...body}});expect(r.ok()).toBeTruthy();story=await r.json()};
 await mutate({op:'append',role:'user',text:'Later.'});
 await mutate({op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 await mutate({op:'memory',action:{type:'volume-draft',from:1,to:1}});
 const m=await(await page.request.get(origin+'/api/stories/'+story.id+'/memory',{headers})).json();
 await mutate({op:'memory',action:{type:'volume-apply',id:m.memory.draft.id}});
 await page.reload();await openLegacyArchive(page);
 await page.locator('.working-list article').filter({has:page.getByRole('heading',{name:title,exact:true})}).getByRole('button',{name:'Открыть историю',exact:true}).click();
 await page.locator('.header-actions [data-panel="settings"]').click();
 await page.locator('#panel-content').getByRole('button',{name:/Chronicle · Anima/}).click();
 const panel=page.locator('#panel-content .memory-view');
 await panel.getByText('Расширенные настройки',{exact:true}).click();
 await panel.getByText('✧ Каталог памяти · Psyche / Echoes / Relicarium',{exact:true}).click();
 await panel.getByRole('button',{name:'Обновить каталог и статистику',exact:true}).click();
 await panel.getByText('✧ Psyche · наблюдения · 1',{exact:true}).click();
 const card=panel.getByText('#1 · Субъективное убеждение · Ada · Ada suspected the messenger.',{exact:true});
 await card.click();
 await expect(panel.getByText('Источник: '+annotation,{exact:true})).toBeVisible();
 await expect(panel.getByText(/Независимые права не подтверждены/)).toBeVisible();
 expect(await page.locator('#orbit-menu [data-panel="summary"]').textContent()).not.toContain('Palimpest');
});

test('silver memory ending reveals only the selected saved swipe, before poses',async({page},testInfo)=>{
 const blockA='<!--SC_MEMORY\nINTERIOR [PRIVATE | owner: Ada | known: Ada]: Ada decided to keep the letter.\n-->';
 const blockB='<!--SC_WORLD_DELTA [{"op":"ADD","id":"letter","text":"<img src=x onerror=alert(1)>"}]-->';
 const first='<ru>Ada waited.</ru>\n[CURRENT POSES AND PHYSICAL CONTACT]At the desk.[/CURRENT POSES AND PHYSICAL CONTACT]\n'+blockA+'\n'+blockB+'\n<en>She waited.</en>';
 const second='<ru>Ada left.</ru>\n<!--SC_MEMORY\nUNRESOLVED [subject: letter | thread: letter]: Who sent it?\n-->\n<en>She left.</en>';
 await page.addInitScript(()=>localStorage.setItem('starlight-display-rules-v1',JSON.stringify([{name:'Fixture',pattern:'Ada waited',replacement:'Ada paused',flags:'g',enabled:true}])));
 await page.goto('/');
 await page.locator('#file').setInputFiles({name:'memory-ending.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({name:'Narrator',is_user:false,mes:first,swipes:[first,second,'<ru>Nothing new.</ru>'],swipe_id:0}))});
 const row=page.locator('.message[data-id="0"]'),ending=row.locator('.manuscript-memory-ending'),star=ending.locator('summary'),source=ending.locator('pre');
 await expect(row.locator('.body')).toHaveText('Ada paused.');
 await expect(ending).toHaveCount(1);
 await expect(row.locator('.body + .manuscript-memory-ending + .manuscript-stat')).toHaveCount(1);
 await expect(ending).not.toHaveAttribute('open','');
 await expect(source).toHaveCount(0);
 await expect(star).toHaveCSS('-webkit-tap-highlight-color','rgba(0, 0, 0, 0)');
 const tap=async()=>{if(testInfo.project.use.hasTouch)await star.tap();else await star.click()};
 await tap();await expect(source).toHaveCount(2);
 expect(await source.allTextContents()).toEqual([blockA,blockB]);
 await expect(ending.locator('img')).toHaveCount(0);
 await tap();await expect(source).toHaveCount(0);
 await star.focus();await star.press('Enter');await expect(source).toHaveCount(2);
 await row.getByRole('button',{name:'Следующий вариант',exact:true}).click();
 await expect(row.locator('.body')).toHaveText('Ada left.');
 await expect(source).toHaveCount(0);
 await expect(row.locator('.manuscript-memory-ending + .manuscript-recap')).toHaveCount(1);
 await tap();await expect(source).toHaveText(/Who sent it/);
 await expect(source).not.toContainText('keep the letter');
 await row.getByRole('button',{name:'Следующий вариант',exact:true}).click();
 await expect(row.locator('.body')).toHaveText('Nothing new.');
 await expect(ending).toHaveCount(0);
});

test('small silver memory star allows ordinary scrolling through long annotations to the poses',async({page},testInfo)=>{
 const longBlock='<!--SC_MEMORY\n'+Array.from({length:45},(_,i)=>'UNRESOLVED [subject: letter | thread: thread-'+i+']: Who sent the document?').join('\n')+'\n-->';
 const raw='<ru>Ada inspected the archive.</ru>\n[CURRENT POSES AND PHYSICAL CONTACT]At the desk.[/CURRENT POSES AND PHYSICAL CONTACT]\n'+longBlock+'\n<en>She searched.</en>';
 await page.goto('/');
 await page.locator('#file').setInputFiles({name:'long-memory.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({name:'Narrator',is_user:false,mes:raw}))});
 const row=page.locator('.message[data-id="0"]'),ending=row.locator('.manuscript-memory-ending'),star=ending.locator('summary'),source=ending.locator('pre'),viewport=page.locator('#viewport');
 await expect(star).toHaveCSS('font-size','14px');
 await expect(star).toHaveCSS('width','44px');
 await star.tap({force:true}).catch(()=>star.click());
 await expect(source).toBeVisible();
 await expect(source).toHaveCSS('overflow-y','visible');
 await expect(source).toHaveCSS('max-height','none');
 // Begin the actual gesture over annotation text, not the margins or the
 // main scrollbar. The outer reader must move even while the fold is open.
 await source.evaluate(el=>{const v=document.querySelector('#viewport');v.scrollTop+=el.getBoundingClientRect().top-v.getBoundingClientRect().top-75});
 await page.waitForTimeout(150);
 const b=await viewport.boundingBox(),s=await source.boundingBox();
 const x=Math.round(s.x+s.width/2),y=Math.round(b.y+Math.min(b.height*.63,240));
 expect(y).toBeGreaterThan(s.y);expect(y).toBeLessThan(s.y+s.height);
 const before=await viewport.evaluate(el=>el.scrollTop);
 if(testInfo.project.use.hasTouch){
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
  for(let i=1;i<=5;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-i*28,id:1}]});await page.waitForTimeout(25)}
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }else{await page.mouse.move(x,y);await page.mouse.wheel(0,220)}
 await expect.poll(()=>viewport.evaluate(el=>el.scrollTop)).toBeGreaterThan(before+50);
 expect(await source.evaluate(el=>el.scrollTop)).toBe(0);
 await row.locator('.manuscript-stat').scrollIntoViewIfNeeded();
 await expect(row.locator('.manuscript-stat')).toBeInViewport();
 await expect(ending).toHaveAttribute('open','');
});

test('Observatory copies the complete visible local context without a new preview or raw payload',async({page})=>{
 await page.goto('/');
 const story={id:'a'.repeat(32),revision:42,messages:279};
 const preview={versions:{story:story.id,revision:story.revision},blocked:true,generationPreset:{name:'Sola fixture'},budget:{estimated:84153,context:100000,output:15000,method:'Gemma fixture',available:85000,kept:33,dropped:30,layers:{archive:59,verified:1892,summary:0,worldPulse:22093,recall:0,history:38966,fallback:0,draft:7,other:21136},memoryBudget:{configured:24000,effective:24000,delivered:24044,expansion:0},memoryPressure:{target:24000,configured:24000,overflow:44}},savings:{archive:{covered:279,estimated:null,tokens:24044,skipped:0,notes:['Living Composer: protected memory alone exceeds target by 44 tokens; no protected record removed.']},whole:{recap:129429,regex:0},allocated:{recap:60006,regex:0},missingRecaps:0},rawPayload:'PRIVATE_PAYLOAD_SENTINEL',draft:'PRIVATE_DRAFT_SENTINEL',key:'PRIVATE_KEY_SENTINEL'};
 let calls=0;
 await page.route('**/api/observatory?story=*',route=>route.fulfill({json:{retained:0,rows:[],totals:{}}}));
 await page.route('**/api/spectrum/preview',route=>{calls++;return route.fulfill({json:preview})});
 await page.evaluate(async ({story,preview})=>{
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__contextCopied=text}}});
  const {observeStory,observePreview,mountObservatory}=await import('/observatory.js');
  await observeStory(story);observePreview(preview);
  const host=document.createElement('div');host.id='local-context-test';document.body.append(host);await mountObservatory(host,story);
 },{story,preview});
 const card=page.locator('#local-context-test .obs-local-context');
 const icon=card.getByRole('button',{name:'Копировать весь локальный контекст',exact:true});
 await expect(icon).toBeVisible();
 await icon.click();
 const report=await page.evaluate(()=>window.__contextCopied);
 expect(report).toContain('Текущий локальный контекст');
 expect(report).toContain('Запрос заблокирован');
 expect(report).toContain('World Pulse · состояние мира: ≈ '+(22093).toLocaleString('ru-RU'));
 expect(report).toContain('Память · эффективный бюджет: '+(24000).toLocaleString('ru-RU')+' t');
 expect(report).toContain('Living Composer: protected memory alone exceeds target by 44 tokens');
 // Every visible diagnostic row is included, not only a hand-picked subset.
 for(const row of await card.locator('.obs-line').evaluateAll(rows=>rows.map(r=>r.firstElementChild.textContent+': '+r.lastElementChild.textContent)))expect(report).toContain(row);
 expect(report).not.toContain('PRIVATE_');
 expect(calls).toBe(0);
 await expect(card.locator('.obs-copy-feedback')).toContainText('Скопировано');
});

test('Observatory shadow audit diagnostics distinguish zero saved from no offer',async({page})=>{
 await page.goto('/');
 const story={id:'a'.repeat(32),revision:42,messages:67};
 const base={id:'audit-fixture',story:story.id,revision:41,mode:'memory-auditor',model:'fixture',protocol:'openai',status:'completed',startedAt:'2026-12-29T16:31:53Z',finish:'stop',usage:{},budget:{context:100000,output:16000,estimated:55990}};
 const latest={...base,budget:{...base.budget,shadowKeysOfferStatus:'offered',shadowKeysOffered:2},shadowKeyDiagnostics:{version:1,offered:2,offeredPublicApprovals:2,response:'missing',returned:0,ordinaryComplete:true,accepted:0,stored:0}};
 const omitted={...base,id:'omitted',budget:{...base.budget,shadowKeysOfferStatus:'output-budget'}};
 const older={...base,id:'older'};
 const recovery={...base,id:'recovery',budget:{...base.budget,shadowKeysOfferStatus:'excluded-audit-type'}};
 await page.route('**/api/observatory?story=*',route=>route.fulfill({json:{retained:4,rows:[recovery,latest,omitted,older],shadowAuditRows:[latest,omitted],totals:{}}}));
 await page.evaluate(async ({story})=>{
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__shadowCopied=text}}});
  const {mountObservatory}=await import('/observatory.js');
  const host=document.createElement('div');host.id='shadow-audit-test';document.body.append(host);await mountObservatory(host,story);
 },{story});
 const host=page.locator('#shadow-audit-test');
 const card=host.locator('[data-request-id="audit-fixture"]');
 await card.locator('summary > span').first().click();
 await expect(card).toContainText('предложено · 2');
 await expect(card).toContainText('0 / 0 / 0');
 await expect(card).toContainText('поле отсутствует');
 await card.getByRole('button',{name:'Копировать диагностику',exact:true}).click();
 const copied=await page.evaluate(()=>JSON.parse(window.__shadowCopied));
 expect(copied.shadowKeyDiagnostics).toEqual(latest.shadowKeyDiagnostics);
 expect(copied.shadowKeysOffered).toBe(2);
 await expect(card).toContainText('Последний обычный аудит с экспериментом');
 const downloaded=page.waitForEvent('download');
 await host.getByRole('button',{name:'Скачать диагностику теневых ключей',exact:true}).click();
 const artifact=await downloaded;
 expect(artifact.suggestedFilename()).toBe('starlight-shadow-key-diagnostics.json');
 const report=JSON.parse(await readFile(await artifact.path(),'utf8'));
 expect(report.rows.map(r=>r.requestId)).toEqual([latest.id,omitted.id]);
 expect(report.rows[0].shadowKeyDiagnostics).toEqual(latest.shadowKeyDiagnostics);
 await host.locator('.obs-history > summary').click();
 await expect(host.locator('[data-request-id="audit-fixture"]')).toHaveCount(1);
 const skipped=host.locator('[data-request-id="omitted"]'),legacy=host.locator('[data-request-id="older"]');
 await skipped.locator('summary > span').first().click();
 await expect(skipped).toContainText('недостаточно резерва ответа · 0');
 await expect(skipped).not.toContainText('получено / принято / сохранено');
 await legacy.locator('summary > span').first().click();
 await expect(legacy).not.toContainText('Теневые ключи');
});

isolatedTest('saved audit receipt retry button uses local route without API credentials',async({page})=>{
 await page.goto('/');
 const origin=new URL(page.url()).origin,headers={Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'};
 const title='Audit receipt '+randomUUID();
 let story=await (await page.request.post(origin+'/api/stories',{headers,data:{title,text:'The bell rang.'}})).json();
 story=await (await page.request.post(origin+'/api/stories/'+story.id,{headers,data:{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}}})).json();
 story=await (await page.request.post(origin+'/api/stories/'+story.id,{headers,data:{revision:story.revision,op:'memory',action:{type:'evidence-batch',origin:'model',from:1,to:1,items:[{kind:'genesis',category:'event',scope:'current',message:1,quote:'The bell rang.',text:'The bell rang.'}]}}})).json();
 let offered=true,calls=0;
 // The real server serves the action; simulate the status of a receipt
 // already consumed by another local action before the click.
 await page.route('**/api/chronicle?story=*',async route=>{
  const r=await route.fetch(),v=await r.json();if(offered)v.evidence={...v.evidence,auditAwaitingConsent:true,auditReceipt:{available:true,count:1,revision:story.revision}};
  await route.fulfill({response:r,json:v});
 });
 await page.route('**/api/evidence/extract',async route=>{
  calls++;const body=route.request().postDataJSON();
  expect(body).toEqual({story:story.id,revision:story.revision,auditOnly:true,auditReplay:true});
  offered=false;await route.continue();
 });
 await page.reload();await openLegacyArchive(page);
 await page.locator('.working-list article').filter({has:page.getByRole('heading',{name:title,exact:true})}).getByRole('button',{name:'Открыть историю',exact:true}).click();
 await page.locator('.header-actions [data-panel="settings"]').click();
 await page.locator('#panel-content').getByRole('button',{name:/Chronicle · Anima/}).click();
 const memory=page.locator('#panel-content .memory-view');
 const retry=memory.getByRole('button',{name:'✦ Применить сохранённый вердикт · без API',exact:true});
 await expect(retry).toBeVisible();
 await retry.click();
 await expect(memory.locator('.library-status')).toContainText('Сохранённого вердикта больше нет');
 await expect(retry).toHaveCount(0);
 expect(calls).toBe(1);
 const saved=await (await page.request.get(origin+'/api/stories/'+story.id+'/memory',{headers})).json();
 expect(saved.memory.candidates).toHaveLength(1);expect(saved.memory.facts).toHaveLength(0);
});

for(const stripEn of [false,true])test('silver memory star stays before poses when final recap is cut off'+(stripEn?' with imported display regex':''),async({page})=>{
 const notes='<!--SC_MEMORY\nUNRESOLVED [subject: letter | thread: letter]: Who sent it?\n-->';
 const delta='<!--SC_WORLD_DELTA [{"op":"CLOCK","time":"12:30"}]-->';
 const raw='<ru>Ada waited.</ru>\n[CURRENT POSES AND PHYSICAL CONTACT]At the desk.[/CURRENT POSES AND PHYSICAL CONTACT]\n'+notes+'\n'+delta+'\n<en><details closed><summary>recap</summary>She started';
 if(stripEn)await page.addInitScript(()=>localStorage.setItem('starlight-display-rules-v1',JSON.stringify([{name:'Strip recap envelope',pattern:'<en>',replacement:'',flags:'g',enabled:true}])));
 await page.goto('/');
 await page.locator('#file').setInputFiles({name:'partial-memory.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({name:'Narrator',is_user:false,mes:raw}))});
 const row=page.locator('.message[data-id="0"]'),ending=row.locator('.manuscript-memory-ending');
 await expect(row.locator('.body + .manuscript-memory-ending + .manuscript-stat')).toHaveCount(1);
 await expect(ending).toHaveCount(1);await expect(row.locator('.manuscript-recap summary')).toHaveText('RECAP · НЕ ЗАВЕРШЁН');
 await ending.locator('summary').click();await expect(ending.locator('pre')).toHaveCount(2);
 expect(await ending.locator('pre').allTextContents()).toEqual([notes,delta]);
 await row.locator('.manuscript-recap summary').click();await expect(row.locator('.manuscript-recap .fold-content')).toHaveText('She started');
});


isolatedTest('interrupted provider response and legacy manual Vault UI restore without another provider request',async({page})=>{
 const provider=await backgroundProvider(true);let restored=false;
 try{
  const {story}=await setupBackgroundStory(page,provider,true);
  await page.getByLabel('Черновик сообщения').fill('Keep original user turn');
  await page.getByRole('button',{name:'Отправить модели',exact:true}).click();
  await expect(page.locator('.live-message.assistant .body')).toHaveText('Background first');
  provider.fail();
  await expect(page.locator('#generation-stop')).toBeHidden();
  await expect(page.locator('#recovery-vault-notice')).toBeVisible();
  // Actual new provider interruption is recoverable. Emulate the old
  // receipt's UI metadata; the server-side legacy record is tested separately.
  await page.route('**/api/recovery**',async route=>{
   if(route.request().method()==='POST'){
    const b=route.request().postDataJSON();if(b.op==='restore'){expect(b.restoreLegacyCopyOnly).toBe(true);restored=true}return route.continue();
   }
   const response=await route.fetch(),value=await response.json();
   const legacy=e=>({...e,status:'copy-only',canRestore:false,canRestoreLegacy:e.canRestore===true});
   await route.fulfill({response,json:Array.isArray(value.entries)?{...value,entries:value.entries.map(legacy)}:legacy(value)});
  });
  await page.locator('#recovery-vault-notice').click();
  const manual=page.getByRole('button',{name:'Восстановить вручную',exact:true});
  await expect(manual).toBeEnabled();
  await expect(page.getByRole('button',{name:'→ Continue',exact:true})).toBeDisabled();
  page.once('dialog',d=>d.accept());await manual.click();
  await expect.poll(()=>restored).toBe(true);
  await expect(page.locator('.message[data-id="2"]:not(.live-failed) .body')).toHaveText('Background first');
  expect(provider.calls).toBe(1);
  await expect(page.locator('#recovery-vault-notice')).toBeHidden();
 }finally{await provider.close()}
});

for(const scenario of ['complete','fallback','interrupted','partial'])isolatedTest('simplified Chronicle '+scenario+' cycle respects a single consent and preserves advanced settings',async({page})=>{
 await page.goto('/');
 const origin=new URL(page.url()).origin,headers={Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'};
 const text='The fictional silver bell rang.';
 async function post(path,data){const r=await page.request.post(origin+'/api/'+path,{headers,data});expect(r.ok(),await r.text()).toBeTruthy();return r.json()}
 let story=await post('stories',{title:'Simple Chronicle fixture',text});
 story=await post('stories/'+story.id,{revision:story.revision,op:'append',text:'Another fictional scene.'});
 const mutate=async action=>{story=await post('stories/'+story.id,{revision:story.revision,op:'memory',action});return story};
 await mutate({type:'settings',mode:'chronicle',recent:1,budget:20000});
 const config={profile:'fixture',context:100000,maxOutput:8192,prompt:'',recent:1,budget:20000,recapsPerVolume:1,autoPrepare:false,autoGenerate:false,autoApplyVolumes:false,askBeforeGeneration:true,autoExtractEvidence:true,autoEpoch:false,volumesPerEpoch:5,reservePercent:0,auditorMode:'intelligent'};
 await post('chronicle/settings',{revision:0,settings:config});
 await page.evaluate(()=>{localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'fixture',name:'Mock',endpoint:'https://example.invalid/v1',model:'mock',stream:false,keyless:true}],selected:'fixture',stories:{}}))});
 await page.reload();await page.evaluate(async id=>{await (await import('/narrative.js')).openStory(id)},story.id);
 let confirms=0,starts=0,commits=0,extractions=0,audits=0,job=null;
 page.on('dialog',d=>{confirms++;void d.accept()});
 await page.route('**/api/chronicle?story=*',async route=>{const r=await route.fetch(),v=await r.json();await route.fulfill({response:r,json:{...v,job}})});
 await page.route('**/api/chronicle',async route=>{
  const body=route.request().postDataJSON();
  expect(body.op).toBe('start');starts++;story={...story,revision:body.revision};expect(body.includeEvidence).toBe(true);expect(body.finalize).toBe(true);expect(body.connection.stream).toBe(true);expect(body.autoApply).toBe(true);
  job={id:'mock-job',kind:'chronicle',draftId:body.draftId,text:'The bell rang. [m1]',from:1,to:1,status:scenario==='interrupted'?'interrupted':'ready',finish:scenario==='interrupted'?'length':'stop'};
  const events=[{type:'job',job},{type:'saved',job}];
  if(scenario!=='interrupted'){commits++;
   await mutate({type:'volume-generated-apply',id:job.draftId,text:job.text,jobId:job.id,finish:'stop',sourceFrom:1,...(scenario==='fallback'?{}:{bundledEvidence:{kind:'both',items:[{kind:'genesis',category:'event',scope:'current',message:1,quote:text,text},...(scenario==='partial'?[{kind:'genesis',category:'object',scope:'current',message:1,quote:text,text:'There is a silver bell.'}]:[])],questions:[],names:[],questionUpdates:[]}})});
   job=null;events.push({type:'committed',revision:story.revision,autoApply:true});
  }
  await route.fulfill({contentType:'application/x-ndjson',body:events.map(e=>JSON.stringify(e)+'\n').join('')});

 });
 const {auditFingerprint}=await import('../lib/astral-auditor.js');
 await page.route('**/api/evidence/extract',async route=>{
  const body=route.request().postDataJSON();expect(body.connection.stream).toBe(true);
  const m=await (await page.request.get(origin+'/api/stories/'+story.id+'/memory',{headers})).json();
  if(!body.auditOnly){expect(scenario).toBe('fallback');extractions++;await mutate({type:'evidence-batch',origin:'model',volumeId:m.memory.volumes[0].id,kind:body.kind,from:body.from,to:body.to,items:[{kind:'genesis',category:'event',scope:'current',message:1,quote:text,text}]});await route.fulfill({json:{revision:story.revision,range:{from:body.from,to:body.to},auditStatus:'pending',report:{}}});return}
  audits++;const c=m.memory.candidates.find(x=>x.origin==='model');
  await mutate({type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Original establishes the event',privacy:'public'}]});
  await route.fulfill({json:{revision:story.revision,auditStatus:scenario==='partial'?'partial':'completed',auditPending:scenario==='partial'?1:0}});
 });
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel=memory]').click();
 const memory=page.locator('.chronicle-native');
 await memory.getByRole('button',{name:'Упрощённый',exact:true}).click();
 await expect(memory).toHaveAttribute('data-chronicle-view','simple');
 await expect(memory.getByText('Расширенные настройки',{exact:true})).toBeHidden();
 await expect(memory.getByRole('checkbox',{name:'Включать пресет при запросе',exact:true})).toBeHidden();
 await expect(memory.getByRole('checkbox',{name:'✧ Путешествия во времени',exact:true})).toBeVisible();
 expect(starts).toBe(0);
 const run=memory.getByRole('button',{name:'✧ Обновить память',exact:true});await run.click();
 await expect.poll(()=>starts,{timeout:15000}).toBe(1);
 await expect(memory.getByRole('button',{name:'✧ Обновить память',exact:true})).toBeVisible();
 await expect(memory.getByRole('checkbox',{name:'Продвинутый режим по умолчанию'})).toBeEnabled();
 expect([starts,commits,extractions,audits,confirms]).toEqual(scenario==='interrupted'?[1,0,0,0,1]:[1,1,scenario==='fallback'?1:0,1,1]);
 const saved=await (await page.request.get(origin+'/api/stories/'+story.id+'/memory',{headers})).json();
 expect(saved.memory.volumes).toHaveLength(scenario==='interrupted'?0:1);expect(saved.memory.facts).toHaveLength(scenario==='interrupted'?0:1);
 if(scenario==='partial')expect(saved.memory.candidates).toHaveLength(1);
 if(['partial','interrupted'].includes(scenario))await expect(memory.locator('.chronicle-dashboard > .chronicle-status')).toContainText('Следующий запрос требует отдельного нажатия');
 const settings=await (await page.request.get(origin+'/api/chronicle/settings',{headers})).json();expect(settings.settings.autoApplyVolumes).toBe(false);expect(settings.settings.autoGenerate).toBe(false);
 await memory.getByRole('checkbox',{name:'Продвинутый режим по умолчанию'}).uncheck();
 await page.locator('#panel-close').click();await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel=memory]').click();
 await expect(memory).toHaveAttribute('data-chronicle-view','simple');
 await memory.getByRole('button',{name:'Продвинутый',exact:true}).click();await expect(memory.getByText('Расширенные настройки',{exact:true})).toBeVisible();
});


for(const scenario of ['panel','tab','stop','review','changed'])isolatedTest('Chronicle background '+scenario+' preserves the real provider checkpoint',async({page,context})=>{
 const provider=await backgroundProvider(true,{prefix:'The bell rang. ',suffix:'[m1]\n<<<CHRONICLE_COMPLETE_1_1>>>'});
 try{
  await page.goto('/');
  const origin=new URL(page.url()).origin,headers={Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'};
  async function post(path,data){const r=await page.request.post(origin+'/api/'+path,{headers,data});expect(r.ok(),await r.text()).toBeTruthy();return r.json()}
  let story=await post('stories',{title:'Background Chronicle '+scenario,text:'The bell rang.'});
  story=await post('stories/'+story.id,{revision:story.revision,op:'append',text:'Tail'});
  const mutate=async action=>{story=await post('stories/'+story.id,{revision:story.revision,op:'memory',action});return story};
  await mutate({type:'settings',mode:'chronicle',recent:1,budget:20000});
  await post('chronicle/settings',{revision:0,settings:{profile:'fixture',context:100000,maxOutput:8192,prompt:'',recent:1,budget:20000,recapsPerVolume:1,autoPrepare:false,autoGenerate:false,autoApplyVolumes:scenario!=='review',askBeforeGeneration:false,autoExtractEvidence:false,autoEpoch:false,volumesPerEpoch:5,reservePercent:0,auditorMode:'manual'}});
  await mutate({type:'volume-draft',from:1,to:1});
  await page.evaluate(endpoint=>{localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'fixture',name:'Loopback',endpoint,model:'mock',stream:false,keyless:true}],selected:'fixture',stories:{}}))},provider.endpoint);
  await page.reload();await page.evaluate(async id=>{await (await import('/narrative.js')).openStory(id)},story.id);
  const open=async p=>{await p.locator('#orbit-toggle').click();await p.locator('#orbit-menu [data-panel=memory]').click()};
  const api=context.request;
  const status=async()=> (await (await api.get(origin+'/api/chronicle?story='+story.id,{headers})).json());
  const memory=async()=> (await (await api.get(origin+'/api/stories/'+story.id+'/memory',{headers})).json()).memory;
  await open(page);await page.locator('.chronicle-dashboard').getByRole('button',{name:'✦ Сжать готовый том',exact:true}).click();
  await expect.poll(()=>provider.calls).toBe(1);expect(provider.payload.stream).toBe(true);await expect.poll(async()=> (await status()).job?.status).toBe('running');
  await page.locator('#panel-close').click();
  await expect(page.locator('.chronicle-native')).toHaveCount(0);
  if(scenario==='tab'){await page.close();page=await context.newPage();await page.goto(origin);await page.evaluate(async id=>{await (await import('/narrative.js')).openStory(id)},story.id)}
  if(scenario==='changed'){const cur=await (await api.get(origin+'/api/stories/'+story.id)).json();const r=await api.post(origin+'/api/stories/'+story.id,{headers,data:{revision:cur.revision,op:'edit',message:cur.rowIds[0],text:'Changed source'}});expect(r.ok(),await r.text()).toBeTruthy();await page.evaluate(async id=>{await (await import('/narrative.js')).openStory(id)},story.id)}
  await expect.poll(async()=> (await status()).busy).toBe(true);expect(provider.closed).toBe(false);
  await open(page);
  await expect(page.locator('.chronicle-dashboard > .chronicle-status')).toContainText(/сжатие памяти на сервере|символов/);
  if(scenario==='stop'){await page.locator('.chronicle-dashboard').getByRole('button',{name:'Остановить запрос',exact:true}).click();await expect.poll(()=>provider.closed).toBe(true);await expect.poll(async()=> (await status()).busy).toBe(false);expect((await status()).job?.finish).toBe('cancelled');expect((await memory()).volumes).toHaveLength(0);}
  else{
   provider.finish();
   await expect.poll(async()=> (await status()).busy).toBe(false);
   if(scenario==='review'){expect((await memory()).draft.text).toBe('The bell rang. [m1]');expect((await memory()).volumes).toHaveLength(0);}
   else if(scenario==='changed'){expect((await status()).job?.text).toBe('The bell rang. [m1]');expect((await status()).job?.orphan).toBe(true);expect((await memory()).volumes).toHaveLength(0);}
   else{expect((await memory()).volumes).toHaveLength(1);expect((await memory()).volumes[0].text).toBe('The bell rang. [m1]');await expect(page.locator('.chronicle-dashboard')).toContainText(/Томов: 1/);}
  }
  expect(provider.calls).toBe(1);
 }finally{await provider.close()}
});

test('Memory Constellation downloads the current, last five and chosen swipes as real ZIP files',async({page})=>{
 await page.goto('/');
 const fixture=await page.evaluate(async()=>{
  const post=async(path,body)=>{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify(body)});if(!r.ok)throw Error(await r.text());return r.json()};
  let story=await post('/api/stories',{title:'ZIP swipe '+Date.now(),text:'Original',role:'assistant'});
  let s=await(await fetch('/api/stories/'+story.id)).json(),message=s.rowIds[0];
  for(let i=1;i<=6;i++)story=await post('/api/stories/'+story.id,{revision:story.revision,op:'alternate',message,text:'Answer '+i+' ✦'});
  story=await post('/api/stories/'+story.id,{revision:story.revision,op:'select',message,variant:1});
  const {openMemoryDelivery}=await import('/observatory.js');
  openMemoryDelivery({id:story.id,revision:story.revision},{id:0,valid:[0,1,2,3,4,5,6],chosen:1,model:'fixture'},message);
  return {id:story.id,revision:story.revision};
 });
 const dialog=page.locator('#memory-delivery');
 async function downloaded(label,expected){
  const pending=page.waitForEvent('download');await dialog.getByRole('button',{name:label,exact:true}).click();
  const download=await pending;expect(await download.failure()).toBeNull();expect(download.suggestedFilename()).toMatch(/\.zip$/);
  const zip=await openZip(await download.path());let data;try{expect(zip.entries).toHaveLength(1);data=JSON.parse(await zip.buffer(zip.entries[0],16*1024*1024))}finally{await zip.close()}
  expect(data.format).toBe('Starlight Swipe Memory Comparison v1');expect(data.revision).toBe(fixture.revision);expect(data.chosen).toBe(1);expect(data.variants.map(x=>x.variant)).toEqual(expected);
  for(const v of data.variants){expect(v.delivery).toBeNull();expect(v.memoryStatus).toBe('unavailable');expect(v.text).toBe(v.variant===0?'Original':'Answer '+v.variant+' ✦')}
 }
 await downloaded('Скачать этот свайп и память · ZIP',[1]);
 await downloaded('Скачать последние пять свайпов и память · ZIP',[2,3,4,5,6]);
 await dialog.getByLabel('Номера свайпов для сравнения').fill('2, 2');
 await dialog.getByRole('button',{name:'Скачать выбранные свайпы и память · ZIP',exact:true}).click();await expect(dialog).toContainText('без повторов');
 await dialog.getByLabel('Номера свайпов для сравнения').fill('7, 1');
 await downloaded('Скачать выбранные свайпы и память · ZIP',[0,6]);
 await expect(dialog).toContainText('вариант 2');
 const snapshot=await page.evaluate(async id=>(await fetch('/api/stories/'+id)).json(),fixture.id);
 expect(snapshot.revision).toBe(fixture.revision);
});

for(const scenario of ['panel','tab','stop','partial','changed'])isolatedTest('Audit background '+scenario+' retains the actual provider request',async({page,context})=>{
 await page.goto('/');
 const origin=new URL(page.url()).origin,headers={Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'};
 const api=context.request;
 async function post(path,data){const r=await api.post(origin+'/api/'+path,{headers,data});expect(r.ok(),await r.text()).toBeTruthy();return r.json()}
 const text='The silver bell rang.';
 let story=await post('stories',{title:'Background audit '+scenario,text});
 story=await post('stories/'+story.id,{revision:story.revision,op:'append',text:'The red door opened.'});
 const mutate=async action=>{story=await post('stories/'+story.id,{revision:story.revision,op:'memory',action});return story};
 await mutate({type:'settings',mode:'chronicle',recent:1,budget:20000});
 await post('chronicle/settings',{revision:0,settings:{profile:'fixture',context:100000,maxOutput:8192,prompt:'',recent:1,budget:20000,recapsPerVolume:1,autoPrepare:false,autoGenerate:false,autoApplyVolumes:false,askBeforeGeneration:false,autoExtractEvidence:false,autoEpoch:false,volumesPerEpoch:5,reservePercent:0,auditorMode:'intelligent'}});
 await mutate({type:'evidence-batch',origin:'model',kind:'both',from:1,to:2,items:[{kind:'genesis',category:'event',scope:'current',message:1,quote:text,text},...(scenario==='partial'?[{kind:'genesis',category:'event',scope:'current',message:2,quote:'The red door opened.',text:'The red door opened.'}]:[])]});
 const state=async()=> (await (await api.get(origin+'/api/stories/'+story.id+'/memory',{headers})).json()).memory;
 const status=async()=> (await (await api.get(origin+'/api/chronicle?story='+story.id,{headers})).json());
 const candidate=(await state()).candidates[0];expect(candidate).toBeTruthy();
 const verdict=JSON.stringify({decisions:[{id:candidate.id,decision:'approve',reason:'Exact original event.',privacy:'public'}]});
 const provider=await backgroundProvider(true,{prefix:verdict.slice(0,10),suffix:verdict.slice(10)});
 try{
  await page.evaluate(endpoint=>localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'fixture',name:'Loopback',endpoint,model:'mock',stream:false,keyless:true}],selected:'fixture',stories:{}})),provider.endpoint);
  await page.reload();await page.evaluate(async id=>{await (await import('/narrative.js')).openStory(id)},story.id);
  const open=async p=>{await p.locator('#orbit-toggle').click();await p.locator('#orbit-menu [data-panel=memory]').click()};
  await open(page);
  await page.getByText('Расширенные настройки',{exact:true}).click();
  await page.locator('.chronicle-audit-shortcut').click();
  await expect.poll(()=>provider.calls).toBe(1);expect(provider.payload.stream).toBe(true);
  await expect.poll(async()=> (await status()).evidence.busy).toBe(true);
  const runId=(await status()).runId;expect(runId).toMatch(/^[a-f0-9]{32}$/);
  await page.locator('#panel-close').click();await expect(page.locator('.chronicle-native')).toHaveCount(0);
  if(scenario==='tab'){await page.close();page=await context.newPage();await page.goto(origin);await page.evaluate(async id=>{await (await import('/narrative.js')).openStory(id)},story.id)}
  if(scenario==='changed'){const cur=await (await api.get(origin+'/api/stories/'+story.id)).json();await post('stories/'+story.id,{revision:cur.revision,op:'edit',message:cur.rowIds[0],text:'Changed source'});await page.evaluate(async id=>{await (await import('/narrative.js')).openStory(id)},story.id)}
  await expect.poll(async()=> (await status()).runId).toBe(runId);expect(provider.closed).toBe(false);
  // A second request must not start or disturb the first.
  const duplicate=await api.post(origin+'/api/evidence/extract',{headers,data:{story:story.id,revision:story.revision,runId:randomUUID().replaceAll('-',''),auditOnly:true}});expect(duplicate.status()).toBe(409);
  await open(page);await expect(page.locator('.chronicle-dashboard > .chronicle-status')).toContainText(/аудит/i);
  if(scenario==='stop'){
   await page.locator('.chronicle-dashboard').getByRole('button',{name:'Остановить запрос',exact:true}).click();
   await expect.poll(()=>provider.closed).toBe(true);await expect.poll(async()=> (await status()).busy).toBe(false);expect((await state()).facts).toHaveLength(0);expect((await state()).candidates).toHaveLength(1);
  }else{
   provider.finish();await expect.poll(async()=> (await status()).busy).toBe(false);
   const memory=await state();
   if(scenario==='changed'){expect(memory.facts).toHaveLength(0);expect((await status()).evidence.auditReceipt).toBeTruthy()}
   else{expect(memory.facts).toHaveLength(1);expect(memory.candidates).toHaveLength(scenario==='partial'?1:0);expect((await status()).evidence.auditAwaitingConsent).toBe(scenario==='partial');await expect(page.locator('.chronicle-dashboard')).toContainText('фактов: 1');}
  }
  expect(provider.calls).toBe(1);
 }finally{await provider.close()}
});

isolatedTest('local receipt replay displays its actual result instead of an old paid-request error',async({page})=>{
 await page.goto('/');
 const origin=new URL(page.url()).origin,headers={Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'};
 async function post(path,data){const r=await page.request.post(origin+'/api/'+path,{headers,data});expect(r.ok(),await r.text()).toBeTruthy();return r.json()}
 let story=await post('stories',{title:'Receipt replay status',text:'The bell rang.'});
 story=await post('stories/'+story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 story=await post('stories/'+story.id,{revision:story.revision,op:'memory',action:{type:'evidence-batch',origin:'model',from:1,to:1,items:[{kind:'genesis',category:'event',scope:'current',message:1,quote:'The bell rang.',text:'The bell rang.'}]}});
 await post('chronicle/settings',{revision:0,settings:{profile:'fixture',context:100000,maxOutput:8192,prompt:'',recent:1,budget:20000,recapsPerVolume:1,autoPrepare:false,autoGenerate:false,autoApplyVolumes:false,askBeforeGeneration:false,autoExtractEvidence:false,autoEpoch:false,volumesPerEpoch:5,reservePercent:0,auditorMode:'intelligent'}});
 await page.evaluate(()=>localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'fixture',name:'Mock',endpoint:'https://example.invalid/v1',model:'mock',keyless:true}],selected:'fixture',stories:{}})));
 let offered=false,paid=0,replays=0;
 await page.route('**/api/chronicle?story=*',async route=>{const response=await route.fetch(),v=await response.json();if(offered)v.evidence={...v.evidence,auditAwaitingConsent:true,auditReceipt:{available:true,count:1,revision:story.revision}};await route.fulfill({response,json:v})});
 await page.route('**/api/evidence/extract',async route=>{
  const b=route.request().postDataJSON();
  if(!b.auditReplay){paid++;offered=true;await route.fulfill({status:409,json:{error:'Evidence extraction · Saved audit verdicts pending'}});return}
  replays++;expect(b.connection).toBeUndefined();
  if(replays===1){await route.fulfill({json:{revision:story.revision,auditStatus:'partial',auditReplayApplied:0,auditReplayPending:1,report:{results:[{status:'error',reason:'Exact source needs review'}]}}});return}
  offered=false;await route.fulfill({json:{revision:story.revision,auditStatus:'completed',auditReplayApplied:1,auditReplayApproved:1,auditReplayQuarantined:0,auditReplayPending:0}});
 });
 await page.reload();await page.evaluate(async id=>{await (await import('/narrative.js')).openStory(id)},story.id);
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel=memory]').click();
 await page.getByText('Расширенные настройки',{exact:true}).click();await page.locator('.chronicle-audit-shortcut').click();
 const dashboard=page.locator('.chronicle-dashboard');
 await expect(dashboard.locator('.chronicle-status').first()).toContainText('Saved audit verdicts pending');
 await dashboard.getByRole('button',{name:'✦ Применить сохранённый вердикт · без API',exact:true}).click();
 await expect(dashboard.locator('.chronicle-status').first()).toContainText('осталось 1 · Exact source needs review');
 await expect(dashboard.locator('.chronicle-status').first()).not.toContainText('Saved audit verdicts pending');
 expect([paid,replays]).toEqual([1,1]);
 await dashboard.getByRole('button',{name:'✦ Применить сохранённый вердикт · без API',exact:true}).click();
 await expect(dashboard.locator('.chronicle-status').first()).toContainText('подтверждено 1 · отклонено или в карантине 0 · осталось 0');
 await expect(dashboard.getByRole('button',{name:'✦ Применить сохранённый вердикт · без API',exact:true})).toHaveCount(0);
 await expect(dashboard.getByRole('button',{name:'Удалить сохранённый вердикт',exact:true})).toHaveCount(0);
 expect([paid,replays]).toEqual([1,2]);
});

isolatedTest('declined epoch consent is offered once per Chronicle opening; manual start and stopped resume stay visible',async({page})=>{
 await page.goto('/');
 const origin=new URL(page.url()).origin,headers={Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json'};
 async function post(path,data){const r=await page.request.post(origin+'/api/'+path,{headers,data});expect(r.ok(),await r.text()).toBeTruthy();return r.json()}
 let story=await post('stories',{title:'Epoch consent fixture',text:'The bell rang.'});
 story=await post('stories/'+story.id,{revision:story.revision,op:'append',role:'assistant',text:'The lantern lit.'});
 story=await post('stories/'+story.id,{revision:story.revision,op:'append',role:'user',text:'Later.'});
 const mutate=async action=>{story=await post('stories/'+story.id,{revision:story.revision,op:'memory',action});return story};
 const memory=async()=> (await (await page.request.get(origin+'/api/stories/'+story.id+'/memory',{headers})).json()).memory;
 const status=async()=> (await (await page.request.get(origin+'/api/chronicle?story='+story.id,{headers})).json());
 await mutate({type:'settings',mode:'chronicle',recent:1,budget:20000});
 await post('chronicle/settings',{revision:0,settings:{profile:'fixture',context:100000,maxOutput:8192,prompt:'',recent:1,budget:20000,recapsPerVolume:1,autoPrepare:false,autoGenerate:false,autoApplyVolumes:false,askBeforeGeneration:true,autoExtractEvidence:false,autoEpoch:true,epochEnabled:true,autoGenerateEpochs:true,autoApplyEpochs:false,volumesPerEpoch:2,reservePercent:0,auditorMode:'manual'}});
 for(let i=1;i<=2;i++){await mutate({type:'volume-draft',from:i,to:i});await mutate({type:'volume-apply',id:(await memory()).draft.id})}
 expect((await memory()).epochs).toHaveLength(1);
 const provider=await backgroundProvider(true,{prefix:'A partial epoch. '});
 try{
  await page.evaluate(endpoint=>localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'fixture',name:'Loopback',endpoint,model:'mock',stream:false,keyless:true}],selected:'fixture',stories:{}})),provider.endpoint);
  await page.reload();await page.evaluate(async id=>{await (await import('/narrative.js')).openStory(id)},story.id);
  const confirmations=[];let agree=false;
  page.on('dialog',async d=>{confirmations.push(d.message());if(agree)await d.accept();else await d.dismiss()});
  const open=async()=>{await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel=memory]').click()};
  const close=async()=>{await page.locator('#panel-close').click();await expect(page.locator('.chronicle-native')).toHaveCount(0)};
  await open();await expect.poll(()=>confirmations.length).toBe(1);expect(confirmations[0]).toMatch(/Сжать эпоху через API/);expect(provider.calls).toBe(0);
  const start=page.locator('.chronicle-dashboard').getByRole('button',{name:'✦ Сжать готовую эпоху',exact:true});
  await expect(start).toBeVisible();await expect(start).toBeEnabled();await close();await open();
  await expect.poll(()=>confirmations.length).toBe(2);expect(provider.calls).toBe(0);
  await expect(start).toBeEnabled();agree=true;await start.click();await expect.poll(()=>provider.calls).toBe(1);expect(confirmations.length).toBe(3);
  await page.locator('.chronicle-dashboard').getByRole('button',{name:'Остановить запрос',exact:true}).click();await expect.poll(async()=> (await status()).busy).toBe(false);
  expect((await status()).job.kind).toBe('epoch');expect((await status()).job.status).toBe('interrupted');
  agree=false;await close();await open();await expect.poll(()=>confirmations.length).toBe(4);expect(confirmations[3]).toMatch(/Продолжить сжатие эпохи/);expect(provider.calls).toBe(1);
  await expect(page.locator('.chronicle-dashboard').getByRole('button',{name:/✦ (?:Продолжить сжатие эпохи|Повторить генерацию эпохи)/})).toBeVisible();
  expect((await memory()).volumes).toHaveLength(2);expect((await memory()).epochs[0].distillation??null).toBeNull();
 }finally{await provider.close()}
});

isolatedTest('clipboard captures the connection profile used by each actual generated swipe',async({page})=>{
 const provider=await backgroundProvider(true);
 try{
  const {title}=await setupBackgroundStory(page,provider,true);
  let row=page.locator('.message[data-id="0"]');
  await row.getByRole('button',{name:'Сгенерировать новый вариант'}).click();
  await expect.poll(()=>provider.calls).toBe(1);provider.finish();
  await expect(row.locator('.swipes span')).toHaveText('2 / 2');
  // Rename the profile after the first response, then reopen the same story.
  await page.evaluate(()=>{const key='starlight-connections-v1',s=JSON.parse(localStorage.getItem(key));s.profiles[0].name='Second profile';localStorage.setItem(key,JSON.stringify(s))});
  await reopenBackgroundStory(page,title);row=page.locator('.message[data-id="0"]');
  await row.getByRole('button',{name:'Сгенерировать новый вариант'}).click();
  await expect.poll(()=>provider.calls).toBe(2);provider.finish();
  await expect(row.locator('.swipes span')).toHaveText('3 / 3');
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__profileCopy=text}}}));
  const copy=async()=>{await row.getByRole('button',{name:'Копировать сообщение целиком',exact:true}).click();return await page.evaluate(()=>window.__profileCopy)};
  expect(await copy()).toContain('Connection profile: Second profile]');
  await row.getByRole('button',{name:'Предыдущий вариант'}).click();await expect(row.locator('.swipes span')).toHaveText('2 / 3');
  const first=await copy();expect(first).toContain('Connection profile: Loopback]');expect(first).not.toContain(provider.endpoint);
  await row.getByRole('button',{name:'Предыдущий вариант'}).click();await expect(row.locator('.swipes span')).toHaveText('1 / 3');
  expect(await copy()).toBe('Original opening');expect(provider.calls).toBe(2);
 }finally{await provider.close()}
});

isolatedTest('Impersonate lower menu creates a user draft, does not send or modify history',async({page})=>{
 const provider=await backgroundProvider(true,{prefix:'Она ',suffix:'улыбнулась.'});
 try{
  const {story}=await setupBackgroundStory(page,provider,true);
  await page.locator('#orbit-toggle').click();
  await page.getByRole('button',{name:'Имперсонейт',exact:true}).click();
  await expect.poll(()=>provider.calls).toBe(1);
  const wire=provider.payload.messages.map(m=>m.content).join('\n');
  expect(wire).toContain('third person and past tense');expect(wire).toContain('Original opening');
  expect(wire).toContain('No NPC actions');
  await expect(page.locator('#generation-stop')).toBeVisible();
  expect(await page.locator('.message .body').count()).toBe(1);
  provider.finish();
  await expect(page.getByLabel('Черновик сообщения')).toHaveValue('Она улыбнулась.');
  await expect(page.locator('#generation-stop')).toBeHidden();
  await expect(page.locator('#narrative-role')).toHaveValue('user');
  const current=await(await page.request.get('/api/stories/'+story.id)).json();
  expect(current.revision).toBe(story.revision);expect(current.messages).toBe(story.messages);expect(provider.calls).toBe(1);
  expect((await backgroundReceipt(page,story)).state).toBe('draft-ready');
  const saved=await(await page.request.get('/api/stories/'+story.id+'/draft',{headers:{'X-Starlight-Import':'1'}})).json();expect(saved.draft.text).toBe('Она улыбнулась.');
 }finally{await provider.close()}
});

isolatedTest('Impersonate stop preserves the existing draft and never creates narrator message',async({page})=>{
 const provider=await backgroundProvider(true,{prefix:'Новый ',suffix:'ответ'});
 try{
  const {story}=await setupBackgroundStory(page,provider,true);
  await page.getByLabel('Черновик сообщения').fill('Мой старый черновик');
  page.once('dialog',d=>d.accept());
  await page.locator('#orbit-toggle').click();await page.getByRole('button',{name:'Имперсонейт',exact:true}).click();
  await expect.poll(()=>provider.calls).toBe(1);
  await page.locator('#generation-stop').click();
  await expect.poll(async()=> (await backgroundReceipt(page,story))?.state).toBe('stopped');
  await expect(page.locator('#generation-stop')).toBeHidden();
  await expect(page.getByLabel('Черновик сообщения')).toHaveValue('Мой старый черновик');
  const current=await(await page.request.get('/api/stories/'+story.id)).json();expect(current.revision).toBe(story.revision);
  expect(provider.calls).toBe(1);
 }finally{await provider.close()}
});

isolatedTest('Impersonate survives tab close and returns a draft when the story reopens',async({page,context})=>{
 const provider=await backgroundProvider(true,{prefix:'Она ',suffix:'кивнула.'});
 try{
  const {title,story}=await setupBackgroundStory(page,provider,true);
  await page.locator('#orbit-toggle').click();await page.getByRole('button',{name:'Имперсонейт',exact:true}).click();
  await expect.poll(()=>provider.calls).toBe(1);
  await page.close();
  const resumed=await context.newPage();await reopenBackgroundStory(resumed,title);
  await expect(resumed.locator('#generation-stop')).toBeVisible();
  provider.finish();
  await expect(resumed.getByLabel('Черновик сообщения')).toHaveValue('Она кивнула.');
  await expect(resumed.locator('#generation-stop')).toBeHidden();
  expect((await backgroundReceipt(resumed,story)).state).toBe('draft-ready');
  expect((await(await resumed.request.get('/api/stories/'+story.id)).json()).revision).toBe(story.revision);expect(provider.calls).toBe(1);
 }finally{await provider.close()}
});

isolatedTest('Impersonate model label follows the generated edited user message, not unrelated manual messages',async({page})=>{
 const provider=await backgroundProvider(true,{prefix:'Она ',suffix:'кивнула.'});
 try{
  const {story}=await setupBackgroundStory(page,provider,true);
  await page.locator('#orbit-toggle').click();await page.getByRole('button',{name:'Имперсонейт',exact:true}).click();
  await expect.poll(()=>provider.calls).toBe(1);provider.finish();
  await expect(page.getByLabel('Черновик сообщения')).toHaveValue('Она кивнула.');
  const saved=await(await page.request.get('/api/stories/'+story.id+'/draft',{headers:{'X-Starlight-Import':'1'}})).json();expect(saved.draft.impersonate.model).toBe('mock');
  await page.getByLabel('Черновик сообщения').fill('Она кивнула и улыбнулась.');
  await page.getByRole('button',{name:'Отправить модели',exact:true}).click();
  await expect.poll(()=>provider.calls).toBe(2);provider.finish();
  const user=page.locator('.message[data-id="1"]');
  await expect(user.locator('.body')).toHaveText('Она кивнула и улыбнулась.');
  await expect(user.locator('.post-model')).toHaveText('mock');
  await expect(user.locator('.post-model')).toHaveAttribute('title','Имперсонейт · отредактированная реплика');
  await expect(page.locator('.message[data-id="2"] .body')).toHaveText('Она кивнула.');
  await page.getByLabel('Черновик сообщения').fill('Ручное сообщение.');
  await page.locator('#orbit-toggle').click();await page.getByRole('button',{name:'Добавить вручную',exact:true}).click();
  const manual=page.locator('.message[data-id="3"]');await expect(manual.locator('.body')).toHaveText('Ручное сообщение.');await expect(manual.locator('.post-model')).toHaveCount(0);expect(provider.calls).toBe(2);
 }finally{await provider.close()}
});

isolatedTest('Impersonate model label also survives adding the suggestion manually without a narrator request',async({page})=>{
 const provider=await backgroundProvider(true,{prefix:'Она ',suffix:'ответила.'});
 try{
  const {story}=await setupBackgroundStory(page,provider,true);
  await page.locator('#orbit-toggle').click();await page.getByRole('button',{name:'Имперсонейт',exact:true}).click();
  await expect.poll(()=>provider.calls).toBe(1);provider.finish();
  await expect(page.getByLabel('Черновик сообщения')).toHaveValue('Она ответила.');
  await page.locator('#orbit-toggle').click();await page.getByRole('button',{name:'Добавить вручную',exact:true}).click();
  const user=page.locator('.message[data-id="1"]');await expect(user.locator('.body')).toHaveText('Она ответила.');
  await expect(user.locator('.post-model')).toHaveText('mock');await expect(user.locator('.post-model')).toHaveAttribute('title','Модель Имперсонейта');
  expect(provider.calls).toBe(1);
  const current=await(await page.request.get('/api/stories/'+story.id)).json();expect(current.messages).toBe(story.messages+1);
 }finally{await provider.close()}
});

async function setDirectCompatibility(page,enabled){
 // The Orbit preview is unrelated to the mode switch and must not compete
 // with the test's real generation request.
 await page.route('**/api/spectrum/preview',route=>route.abort());
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu button.arcana-action[data-panel="observatory"]').click();
 await page.locator('.obs-exports > summary').click();
 const toggle=page.getByRole('checkbox',{name:'Прямая генерация · совместимость'});
 await toggle.setChecked(enabled);await page.locator('#panel-close').click();await page.unroute('**/api/spectrum/preview');
}
isolatedTest('direct compatibility Stop aborts through the socket, without polling or losing draft, and next swipe saves',async({page})=>{
 const provider=await backgroundProvider(true);
 try{
  const {story}=await setupBackgroundStory(page,provider,true);
  await setDirectCompatibility(page,true);
  let stopRequests=0,statusRequests=0;page.on('request',r=>{const p=new URL(r.url()).pathname;if(p==='/api/generation-job/stop')stopRequests++;if(p==='/api/generation-job')statusRequests++});
  await page.getByLabel('Черновик сообщения').fill('Direct draft');await page.getByRole('button',{name:'Отправить модели',exact:true}).click();
  await expect.poll(()=>provider.calls).toBe(1);await expect(page.locator('.live-message.assistant .body')).toHaveText('Background first');
  expect((await backgroundReceipt(page,story)).direct).toBe(true);
  await page.locator('#generation-stop').click();
  await expect(page.locator('#generation-stop')).toBeHidden({timeout:2000});
  await expect(page.getByLabel('Черновик сообщения')).toBeEnabled();await expect(page.getByLabel('Черновик сообщения')).toHaveValue('Direct draft');
  await expect.poll(async()=> (await backgroundReceipt(page,story))?.state).toBe('stopped');await expect.poll(()=>provider.closed).toBe(true);
  await expect(page.locator('#recovery-vault-notice')).toBeVisible();expect(stopRequests).toBe(0);expect(statusRequests).toBe(0);
  await page.getByLabel('Черновик сообщения').fill('');
  await page.locator('.message[data-id="0"]').getByRole('button',{name:'Сгенерировать новый вариант'}).click();await expect.poll(()=>provider.calls).toBe(2);provider.finish();
  await expect(page.locator('.message[data-id="0"] .body')).toHaveText('Background first finished');
  await expect.poll(async()=> (await backgroundReceipt(page,story))?.state).toBe('saved');
  await expect(page.locator('.message[data-id="0"] .swipes span')).toHaveText('2 / 2');expect(stopRequests).toBe(0);
 }finally{await provider.close()}
});
isolatedTest('direct compatibility tab close cancels, turning it off restores background save',async({page,context})=>{
 const directProvider=await backgroundProvider(true),background=await backgroundProvider(true);
 try{
  const {title,story}=await setupBackgroundStory(page,directProvider,true);await setDirectCompatibility(page,true);
  await page.locator('.message[data-id="0"]').getByRole('button',{name:'Сгенерировать новый вариант'}).click();await expect.poll(()=>directProvider.calls).toBe(1);
  await expect(page.locator('.live-message.assistant .body')).toHaveText('Background first');await page.close();
  const resumed=await context.newPage();await reopenBackgroundStory(resumed,title);
  await expect.poll(async()=> (await backgroundReceipt(resumed,story))?.state).toBe('stopped');await expect.poll(()=>directProvider.closed).toBe(true);
  await expect(resumed.locator('#generation-stop')).toBeHidden();await expect(resumed.locator('.message[data-id="0"] .body')).toHaveText('Original opening');
  await expect(resumed.locator('#recovery-vault-notice')).toBeVisible();
  await setDirectCompatibility(resumed,false);
  await resumed.evaluate(endpoint=>{const s=JSON.parse(localStorage.getItem('starlight-connections-v1'));s.profiles[0].endpoint=endpoint;localStorage.setItem('starlight-connections-v1',JSON.stringify(s))},background.endpoint);
  await reopenBackgroundStory(resumed,title);await resumed.locator('.message[data-id="0"]').getByRole('button',{name:'Сгенерировать новый вариант'}).click();await expect.poll(()=>background.calls).toBe(1);
  expect((await backgroundReceipt(resumed,story)).direct).toBeUndefined();await resumed.close();expect(background.closed).toBe(false);background.finish();
  const final=await context.newPage();await reopenBackgroundStory(final,title);await expect(final.locator('.message[data-id="0"] .body')).toHaveText('Background first finished');
  await expect.poll(async()=> (await backgroundReceipt(final,story))?.state).toBe('saved');expect(background.calls).toBe(1);
 }finally{await directProvider.close();await background.close()}
});
