import {test,expect} from '@playwright/test';
import {spawn,execFileSync} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdtemp,mkdir,cp,symlink,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {Readable} from 'node:stream';
import {createHash,randomUUID} from 'node:crypto';
import {createLibrary} from '../lib/library-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createCredentials} from '../lib/credentials.js';
import {createRoleplaySpectrum} from '../lib/spectrum-store.js';
import {createGeneration} from '../lib/generation.js';
import {missingRuntimeDependencies} from '../lib/runtime-dependencies.js';
const project=fileURLToPath(new URL('../',import.meta.url));
const hash=s=>createHash('sha256').update(s).digest('hex');
async function port(){
 const p=createServer();await new Promise((r,j)=>{p.once('error',j);p.listen(0,'127.0.0.1',r)});const value=p.address().port;await new Promise(r=>p.close(r));return value;
}
async function instance(root,name){
 const app=join(root,name),data=join(root,name+'-data');await mkdir(app);await mkdir(data);
 // Two actual supervised applications, separate checkout/session/data roots.
 // Read-only dependency symlinks avoid installing packages or using a provider.
 for(const file of ['server.js','package.json'])await cp(join(project,file),join(app,file));
 for(const dir of ['lib','public','scripts','node_modules','vendor','tokenizer-local','linguistic-bundled'])await symlink(join(project,dir),join(app,dir),'junction');
 // Copy the launcher so import.meta resolves this disposable checkout.
 await rm(join(app,'scripts'));await cp(join(project,'scripts'),join(app,'scripts'),{recursive:true});
 execFileSync('git',['init','-q',app]);
 if((await missingRuntimeDependencies(app)).length)throw Error('Pinned runtime dependencies must already be installed for this offline test');
 return {app,data,url:'http://127.0.0.1:'+(await port())};
}
async function launch(x){
 let output='';const child=spawn(process.execPath,['scripts/launcher.mjs','--no-open'],{cwd:x.app,env:{...process.env,PORT:new URL(x.url).port,STARLIGHT_DATA:x.data,STARLIGHT_TEST_FIXTURES:'1',STARLIGHT_AWAKENING:'0'},stdio:['ignore','pipe','pipe']});
 const closed=new Promise(r=>child.once('close',r));for(const pipe of [child.stdout,child.stderr])pipe.on('data',c=>{output=(output+c.toString()).slice(-2000)});
 const status=async()=>{try{const r=await fetch(x.url+'/api/update/status',{headers:{'X-Starlight-Import':'1'}});if(r.ok)return await r.json()}catch{}return null};
 const deadline=Date.now()+20000;while(!(await status())?.supervised){if(child.exitCode!==null||Date.now()>deadline){child.kill();throw Error('Isolated launcher failed: '+output)}await delay(50)}
 return {status,stop:async()=>{child.kill('SIGTERM');await closed}};
}
// Server readiness precedes the browser's asynchronous reload. Observe a
// nonempty new instance in BOTH the server and the document, then the restored
// browser value. A destroyed JS context during that navigation is not data loss.
async function waitBridgeRestart(page,server,previous,expected){
 await expect.poll(async()=>{
  const instance=(await server.status())?.instance;
  if(!instance||instance===previous)return null;
  try{return await page.evaluate(id=>{
   if(document.querySelector('meta[name="starlight-instance"]')?.content!==id||document.readyState==='loading')return null;
   return localStorage.getItem('starlight-test-move');
  },instance)}catch(error){
   if(/Execution context was destroyed|Cannot find context with specified id/.test(String(error)))return null;
   throw error;
  }
 },{timeout:40000}).toBe(expected);
}
async function showBridge(page){
 await page.locator('.header-actions [data-panel="settings"]').click();await page.locator('[data-section-key="starbridge"]').click();await expect(page.locator('.starbridge')).toBeVisible();
}
async function writeCheckpoint(page,scope,story,marker){
 await page.evaluate(async({scope,story,marker})=>{
  const db=await new Promise((r,j)=>{const q=indexedDB.open('starlight-settings-checkpoints',1);q.onupgradeneeded=()=>q.result.createObjectStore('checkpoints');q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
  await new Promise((r,j)=>{const tx=db.transaction('checkpoints','readwrite');tx.objectStore('checkpoints').put({scope,story,saved:{scope,marker},older:[{scope,marker:'older'}]},scope+':'+story);tx.oncomplete=r;tx.onerror=()=>j(tx.error)});db.close();
 },{scope,story,marker});
}
async function getCheckpoint(page,key){
 return page.evaluate(async key=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('starlight-settings-checkpoints',1);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});try{return await new Promise((r,j)=>{const q=db.transaction('checkpoints').objectStore('checkpoints').get(key);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)})}finally{db.close()}},key);
}
test('Starbridge UI transfers full offline fixture, restarts, restores browser settings and rolls back',async({browser},info)=>{
 test.setTimeout(120000);
 const root=await mkdtemp(join(tmpdir(),'starbridge-browser-'));let a,b,ctxA,ctxB;
 try{
  const src=await instance(root,'source'),dst=await instance(root,'target'),profile=randomUUID(),oldProfile=randomUUID(),endpoint='https://example.invalid/v1';
  const library=createLibrary(src.data),identity=createIdentity(src.data),n=createNarrative(src.data,library,identity);
  const card=await identity.save({kind:'character',payload:{name:'Fixture narrator',description:'Synthetic fixture'}});
  const rows=Array.from({length:1000},(_,i)=>JSON.stringify({name:'Narrator',is_user:false,mes:'<ru>Fixture '+i+'</ru><en><details><summary>recap</summary>Fixture '+i+'</details></en>',swipes:['<ru>Fixture '+i+'</ru><en><details><summary>recap</summary>Fixture '+i+'</details></en>','Alternative '+i],swipe_id:0}));
  const entry=await library.importStream(Readable.from([rows.join('\n')+'\n']),'fixture.jsonl');
  let story=await n.create({title:'Migration fixture',source:entry.entry.id,binding:{character:card.id}});
  story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',budget:24000,recent:4}});
  story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'temporal-travel',enabled:true}});
  const mutate=async body=>story=await n.mutate(story.id,{revision:story.revision,...body});
  const mem=()=>n.memory(story.id).then(v=>v.memory);
  await mutate({op:'memory',action:{type:'volume-draft',from:1,to:5,title:'Recorded fixture'}});
  await mutate({op:'memory',action:{type:'volume-apply',id:(await mem()).draft.id}});
  await mutate({op:'memory',action:{type:'candidate',message:1,quote:'Fixture 0',text:'An archived fixture detail',kind:'genesis',hidden:true,knows:['Narrator']}});
  await mutate({op:'memory',action:{type:'approve',id:(await mem()).candidates[0].id}});
  const initial=(await n.snapshot(story.id)).rowIds;
  await mutate({op:'select',message:initial.at(-1),variant:1});
  const first=initial[0];
  const branch=await n.mutate(story.id,{revision:story.revision,op:'branch',message:first,title:'Fixture branch'});
  const originalSnapshot=await n.snapshot(story.id),originalMemory=(await n.memory(story.id)).memory;
  await createCredentials(src.data).set(profile,endpoint,'synthetic-new-key');
  const old=createNarrative(dst.data,createLibrary(dst.data),createIdentity(dst.data)),oldStory=await old.create({title:'Old fixture',text:'Old target content'});
  await createCredentials(dst.data).set(oldProfile,endpoint,'synthetic-old-key');
  a=await launch(src);b=await launch(dst);
  const {viewport,isMobile,hasTouch,deviceScaleFactor,userAgent}=info.project.use;const options={viewport,isMobile,hasTouch,deviceScaleFactor,userAgent,acceptDownloads:true};ctxA=await browser.newContext(options);ctxB=await browser.newContext(options);
  const p=await ctxA.newPage(),q=await ctxB.newPage();p.on('dialog',d=>d.accept());q.on('dialog',d=>d.accept());await p.goto(src.url);await q.goto(dst.url);
  const srcScope=hash(src.data),dstScope=hash(dst.data),srcDraft='starlight-draft:v2:'+srcScope+':'+story.id,dstDraft='starlight-draft:v2:'+dstScope+':'+story.id;
  await p.evaluate(({key,profile,endpoint})=>{localStorage.setItem('starlight-test-move','source-only');localStorage.setItem('starlight-connections-v1',JSON.stringify({selected:profile,profiles:[{id:profile,endpoint,model:'synthetic-neon',name:'Fixture'}]}));localStorage.setItem(key,JSON.stringify({text:'Unsent fixture draft',updatedAt:123}));localStorage.setItem('unrelated-test','not transferred')},{key:srcDraft,profile,endpoint});
  await q.evaluate(()=>{localStorage.setItem('starlight-test-move','target-only');localStorage.setItem('unrelated-test','target untouched')});
  await writeCheckpoint(p,srcScope,story.id,'source');await p.evaluate(async id=>{const {openStory}=await import('/narrative.js');return openStory(id)},story.id);await showBridge(p);await showBridge(q);
  await p.getByRole('button',{name:'Создать файл',exact:true}).click();
  await expect(p.locator('.starbridge [role=status]')).toContainText('Готово',{timeout:30000});
  const key=await p.locator('.starbridge-offer textarea').inputValue();const [download]=await Promise.all([p.waitForEvent('download'),p.getByText('Скачать .starlight',{exact:true}).click()]);
  const archive=join(root,'fixture.starlight');await download.saveAs(archive);
  expect((await readFile(archive)).includes(Buffer.from('synthetic-new-key'))).toBeFalsy();
  const oldInstance=(await b.status()).instance;
  await q.getByLabel('Или файл .starlight').setInputFiles(archive);
  await q.getByLabel('Код доступа к файлу',{exact:true}).fill('A'.repeat(43));await q.getByRole('button',{name:'Принять файл',exact:true}).click();
  await expect(q.locator('.starbridge [role=status]')).toContainText(/не удалось проверить архив|неверный код/i,{timeout:20000});
  expect((await b.status()).instance).toBe(oldInstance);
  expect((await old.snapshot(oldStory.id)).rowIds.length).toBe(1);
  await q.getByLabel('Код доступа к файлу',{exact:true}).fill(key);await q.getByRole('button',{name:'Принять файл',exact:true}).click();
  await waitBridgeRestart(q,b,oldInstance,'source-only');
  expect(await q.evaluate(k=>JSON.parse(localStorage.getItem(k)),dstDraft)).toMatchObject({text:'Unsent fixture draft'});
  expect(await q.evaluate(()=>localStorage.getItem('unrelated-test'))).toBe('target untouched');
  await expect.poll(()=>q.evaluate(async()=>{const {currentStory}=await import('/narrative.js');return currentStory()?.id})).toBe(story.id);
  expect(await q.evaluate(async()=>{const {selectedConnection}=await import('/connections.js');const p=selectedConnection();return {id:p.id,model:p.model}})).toEqual({id:profile,model:'synthetic-neon'});
  await expect.poll(()=>getCheckpoint(q,dstScope+':'+story.id)).toMatchObject({scope:dstScope,saved:{scope:dstScope,marker:'source'},older:[{scope:dstScope,marker:'older'}]});
  const moved=createNarrative(dst.data,createLibrary(dst.data),createIdentity(dst.data));
  expect(await moved.snapshot(story.id)).toEqual(originalSnapshot);expect((await moved.memory(story.id)).memory).toEqual(originalMemory);expect((await moved.snapshot(branch.id)).rowIds.length).toBe(1);
  expect((await createCredentials(dst.data).resolve({profileId:profile,endpoint})).key).toBe('synthetic-new-key');
  expect((await createCredentials(src.data).resolve({profileId:profile,endpoint})).key).toBe('synthetic-new-key');
  expect(originalMemory.volumes.length).toBeGreaterThan(0);expect(originalMemory.facts.length).toBe(1);
  const movedIdentity=createIdentity(dst.data),spectrum=createRoleplaySpectrum(dst.data,moved,movedIdentity),requests=[];
  const stub=createGeneration(moved,spectrum,movedIdentity,async(_url,options)=>{requests.push(JSON.parse(options.body));return Response.json({choices:[{message:{content:'<ru>Synthetic continuation</ru><en><details><summary>recap</summary>Continuation</details></en>'},finish_reason:'stop'}]})});
  await stub({story:story.id,revision:story.revision,draft:'Continue fixture.',connection:{endpoint,model:'synthetic-neon',keyless:true,key:'',stream:false}},new AbortController().signal,()=>{});
  expect(requests).toHaveLength(1);expect(requests[0].messages.some(m=>typeof m.content==='string'&&m.content.includes('An archived fixture detail'))).toBeTruthy();
  expect(requests[0].messages.some(m=>typeof m.content==='string'&&m.content.includes('Alternative 999'))).toBeTruthy();
  await expect.poll(async()=>{const r=await q.request.get(dst.url+'/api/starbridge/pending',{headers:{'X-Starlight-Import':'1'}});return r.json()}).toBeNull();
  const movedInstance=(await b.status()).instance;
  await showBridge(q);await q.getByText('Предыдущие установки',{exact:true}).click();await q.getByRole('button',{name:'Вернуть',exact:true}).click();
  await waitBridgeRestart(q,b,movedInstance,'target-only');
  expect((await old.snapshot(oldStory.id)).rowIds.length).toBe(1);expect((await createCredentials(dst.data).resolve({profileId:oldProfile,endpoint})).key).toBe('synthetic-old-key');
 }finally{await ctxA?.close();await ctxB?.close();await a?.stop();await b?.stop();await rm(root,{recursive:true,force:true})}
});
