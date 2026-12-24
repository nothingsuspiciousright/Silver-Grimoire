// Independent storage failure lab. Real stores and temporary synthetic files only.
// Faults target a single exact stage/path, never consume actual disk capacity.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs,{mkdtemp,rm,readFile,writeFile,readdir,lstat} from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import {tmpdir} from 'node:os';
import {join,sep} from 'node:path';
import {Readable} from 'node:stream';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createLibrarySelection} from '../lib/library-selection.js';
import {createBackupManager} from '../lib/backup-manager.js';
import {makeBackup,verifyBackup,restoreBackup} from '../lib/library-backup.js';

async function setup(t){
 const root=await mkdtemp(join(tmpdir(),'starlight-storage-fault-')),data=join(root,'data');
 t.after(()=>rm(root,{recursive:true,force:true}));
 const openStore=()=>createNarrative(data,createLibrary(data));
 return {root,data,openStore,narrative:openStore(),library:createLibrary(data)};
}
const revisionPath=(root,id,rev)=>join(root,'stories',id,String(rev).padStart(10,'0')+'.json');
async function exported(store,id,rev){let text='';for await(const row of store.exportRows(id,rev))text+=row;return text}
const diskFull=()=>Object.assign(new Error('Synthetic ENOSPC, fixture only'),{code:'ENOSPC'});
async function incompleteWrite(match,fn){
 const original=fs.open;let hit=0;
 fs.open=async function(path,...args){
  const handle=await original.call(fs,path,...args);
  if(typeof path==='string'&&args[0]==='wx'&&match(path)){
   const write=handle.writeFile.bind(handle);
   handle.writeFile=async data=>{hit++;await write(Buffer.from(data).subarray(0,9));throw diskFull()};
  }
  return handle;
 };syncBuiltinESMExports();
 try{await assert.rejects(fn(),e=>e.code==='ENOSPC');assert.equal(hit,1)}
 finally{fs.open=original;syncBuiltinESMExports()}
}

test('storage fault: interrupted import and partial metadata write never replace an original',async t=>{
 const {root,data,library}=await setup(t);
 const bytes=Buffer.from('{"mes":"Known original"}\n'),{entry}=await library.importStream(Readable.from([bytes]),'Original.jsonl');
 const record=await library.get(entry.id);
 async function* interrupted(){yield Buffer.from('{"mes":"Interrupted"}\n');throw Error('synthetic interrupted source')}
 await assert.rejects(library.importStream(Readable.from(interrupted()),'Interrupted.jsonl'),/interrupted source/);
 assert.equal((await library.list()).total,1);
 const stateDir=join(data,'entries',entry.id,'state');
 await incompleteWrite(p=>p.startsWith(stateDir)&&p.endsWith('.tmp'),()=>library.update(entry.id,{revision:0,displayTitle:'Must not publish'}));
 assert.deepEqual(await library.get(entry.id),record);
 assert.equal((await readdir(stateDir)).length,0);
 assert.deepEqual(await readFile((await library.source(entry.id)).path),bytes);
 assert.equal((await library.verify(entry.id)).verified,true);
 const good=await library.update(entry.id,{revision:0,displayTitle:'Committed'});
 assert.equal(good.revision,1);assert.equal((await createLibrary(data).get(entry.id)).displayTitle,'Committed');
});

test('storage fault: ENOSPC during memory object or revision publication preserves prior revision and retries cleanly',async t=>{
 const {data,narrative:n,openStore}=await setup(t),s=await n.create({title:'Ledger',text:'An exact witness'});
 const id=s.id,r0=revisionPath(data,id,0),before=await readFile(r0),storyText=await exported(n,id,0);
 const action={type:'candidate',message:1,kind:'genesis',text:'A witnessed fact',quote:'An exact witness',hidden:true,knows:['Raven']};
 const operation={revision:0,op:'memory',action};
 await incompleteWrite(p=>p.startsWith(join(data,'objects'))&&p.endsWith('.tmp'),()=>n.mutate(id,operation));
 assert.equal((await openStore().snapshot(id)).revision,0);
 assert.deepEqual(await readFile(r0),before);assert.equal(await exported(openStore(),id,0),storyText);
 assert.equal((await openStore().memoryPage(id,0,'candidates')).count,0);
 assert(!(await readdir(join(data,'objects'))).some(x=>x.endsWith('.tmp')));
 await incompleteWrite(p=>p.startsWith(revisionPath(data,id,1)+'.')&&p.endsWith('.tmp'),()=>n.mutate(id,operation));
 assert.equal((await openStore().snapshot(id)).revision,0);assert.deepEqual(await readFile(r0),before);
 assert.deepEqual(await readdir(join(data,'stories',id)),['0000000000.json']);
 const committed=await n.mutate(id,operation);
 assert.equal(committed.revision,1);const reopened=openStore(),page=await reopened.memoryPage(id,1,'candidates');
 assert.equal(page.count,1);assert.equal(page.records[0].text,action.text);assert.deepEqual(page.records[0].knows,['Raven']);
 assert.equal((await reopened.memoryPage(id,0,'candidates')).count,0);
 assert.deepEqual(await readFile(r0),before);assert.equal(await exported(reopened,id,1),storyText);
});

test('storage fault: process killed before versus after atomic revision rename leaves only a complete old or new history',{skip:process.platform==='win32'},async t=>{
 const {data,narrative:n,openStore}=await setup(t);
 const childCode=`
 import fs from 'node:fs/promises';
 import {syncBuiltinESMExports} from 'node:module';
 import {createLibrary} from './lib/library-store.js';
 import {createNarrative} from './lib/narrative-store.js';
 const [data,id,target,phase]=process.argv.slice(1);
 const original=fs.rename;
 fs.rename=async (from,to)=>{
  if(to===target){
   if(phase==='after')await original(from,to);
   process.kill(process.pid,'SIGKILL');
   await new Promise(()=>{});
  }
  return original(from,to);
 };
 syncBuiltinESMExports();
 await createNarrative(data,createLibrary(data)).mutate(id,{revision:0,op:'append',text:'Atomic new row'});
 throw Error('rename hook was not hit');
 `;
 const cwd=fileURLToPath(new URL('..',import.meta.url));
 for(const phase of ['before','after']){
  const s=await n.create({title:phase,text:'Original'}),id=s.id,prior=await readFile(revisionPath(data,id,0)),priorRows=await exported(n,id,0);
  const p=spawn(process.execPath,['--input-type=module','-e',childCode,data,id,revisionPath(data,id,1),phase],{cwd,stdio:['ignore','pipe','pipe']});
  let err='';p.stderr.on('data',c=>err+=c);const [code,signal]=await once(p,'exit');assert.equal(code,null,err);assert.equal(signal,'SIGKILL',err);
  const restarted=openStore(),head=await restarted.snapshot(id);
  assert.equal(head.revision,phase==='before'?0:1);
  assert.deepEqual(await readFile(revisionPath(data,id,0)),prior);assert.equal(await exported(restarted,id,0),priorRows);
  assert.equal(head.messages,phase==='before'?1:2);
  if(phase==='before'){
   assert((await readdir(join(data,'stories',id))).some(x=>x.endsWith('.tmp')));
   const retried=await restarted.mutate(id,{revision:0,op:'append',text:'Retried complete row'});
   assert.equal(retried.revision,1);assert.match(await exported(restarted,id,1),/Retried complete row/);
  }else assert.match(await exported(restarted,id,1),/Atomic new row/);
 }
});

test('storage fault: corrupted content-addressed message is rejected and existing verified backup is still recoverable',async t=>{
 const {root,data,narrative:n,openStore}=await setup(t),s=await n.create({title:'Corruption',text:'Exact original'});
 const backup=join(root,'good-backup');await makeBackup(data,backup);
 const old=await exported(n,s.id,0),disk=JSON.parse(await readFile(revisionPath(data,s.id,0),'utf8'));
 const obj=join(data,'objects',disk.rows[0].hash+'.json');
 await writeFile(obj,'same-file irreversible corruption fixture');
 await assert.rejects(exported(openStore(),s.id,0),/Object checksum mismatch/);
 await assert.rejects(makeBackup(data,join(root,'bad-backup')),/Object checksum mismatch/);
 await assert.rejects(lstat(join(root,'bad-backup')),e=>e.code==='ENOENT');
 const restored=join(root,'restored');await restoreBackup(backup,restored);
 assert.equal(await exported(createNarrative(restored,createLibrary(restored)),s.id,0),old);
 assert.equal(await readFile(obj,'utf8'),'same-file irreversible corruption fixture');
});

test('storage fault: partial restore copy fails cleanly and preserves selected live data and source backup',async t=>{
 const {root,data,narrative:n}=await setup(t),s=await n.create({title:'Before backup',text:'Original'});
 const selection=await createLibrarySelection(data),manager=createBackupManager(selection,data),b=await manager.create();
 const current=await n.mutate(s.id,{revision:0,op:'rename',title:'Live title'}),old=await exported(n,s.id,0);
 const original=fs.copyFile;let hit=0;
 fs.copyFile=async (source,dest,...args)=>{
  if(dest.startsWith(data+'.migrations')&&dest.includes('.tmp')&&dest.includes(sep+'objects'+sep)&&hit++===0){await writeFile(dest,'partial copy');throw diskFull()}
  return original(source,dest,...args);
 };syncBuiltinESMExports();
 try{await assert.rejects(manager.restore(b.id),e=>e.code==='ENOSPC');assert.equal(hit,1)}
 finally{fs.copyFile=original;syncBuiltinESMExports()}
 assert.equal((await selection.current()).id,'original');assert.equal((await selection.list()).entries.length,1);
 assert.deepEqual(await readdir(data+'.migrations'),[]);
 assert.equal((await n.snapshot(s.id)).revision,current.revision);assert.equal((await n.snapshot(s.id)).title,'Live title');
 assert.equal((await manager.verify(b.id)).verified,true);
 const restored=await manager.restore(b.id);assert.equal((await selection.current()).id,'original');
 const selected=await selection.select(restored.id,'original'),r=createNarrative(selected.root,createLibrary(selected.root));
 assert.equal(await exported(r,s.id,0),old);assert.equal((await r.snapshot(s.id)).title,'Before backup');
 await selection.select('original',restored.id);assert.equal((await n.snapshot(s.id)).title,'Live title');
});

test('storage fault: backups reject missing message objects in old immutable revisions, including old verified manifests',async t=>{
 const {root,data,narrative:n,openStore}=await setup(t),s=await n.create({title:'History',text:'Older row'});
 const disk=JSON.parse(await readFile(revisionPath(data,s.id,0),'utf8'));assert.equal(disk.schema,1);
 await n.mutate(s.id,{revision:0,op:'edit',message:disk.rows[0].id,text:'Latest row intact'});
 const whole=join(root,'whole-backup');await makeBackup(data,whole);assert((await verifyBackup(whole)).files.length>0);
 const recovered=join(root,'whole-restored');await restoreBackup(whole,recovered);
 assert.match(await exported(createNarrative(recovered,createLibrary(recovered)),s.id,0),/Older row/);
 const rowPath='objects/'+disk.rows[0].hash+'.json';
 await rm(join(data,rowPath));
 assert.match(await exported(openStore(),s.id,1),/Latest row intact/);await assert.rejects(exported(openStore(),s.id,0),e=>e.code==='ENOENT');
 const backup=join(root,'incomplete-backup');
 await assert.rejects(makeBackup(data,backup),/Missing or damaged story row/);
 await assert.rejects(lstat(backup),e=>e.code==='ENOENT');
 // Emulate the older backup writer which accepted an incomplete inventory:
 // remove the referenced file and its corresponding valid manifest row.
 await rm(join(whole,rowPath));
 const manifestPath=join(whole,'manifest.json'),manifest=JSON.parse(await readFile(manifestPath,'utf8'));
 manifest.files=manifest.files.filter(f=>f.path!==rowPath);await writeFile(manifestPath,JSON.stringify(manifest));
 await assert.rejects(verifyBackup(whole),/Missing or damaged story row/);
 const selection=await createLibrarySelection(data);
 await assert.rejects(selection.restore(whole),/Missing or damaged story row/);
 assert.equal((await selection.current()).id,'original');assert.equal((await selection.list()).entries.length,1);
 assert.deepEqual(await readdir(data+'.migrations'),[]);
 const target=join(root,'incomplete-restored');
 await assert.rejects(restoreBackup(whole,target),/Missing or damaged story row/);
 await assert.rejects(lstat(target),e=>e.code==='ENOENT');
 assert.match(await exported(openStore(),s.id,1),/Latest row intact/);
 assert.match(await exported(createNarrative(recovered,createLibrary(recovered)),s.id,0),/Older row/);
});
test('storage fault: imported header and incorrect row reference size are preflight-checked',async t=>{
 const {root,data,library,narrative:n}=await setup(t);
 const original=Buffer.from('{"chat_metadata":{"source":"fixture"}}\n{"mes":"Imported row"}\n');
 const {entry}=await library.importStream(Readable.from([original]),'Imported.jsonl');
 const s=await n.create({source:entry.id}),path=revisionPath(data,s.id,0),disk=JSON.parse(await readFile(path,'utf8'));
 assert(disk.header);await makeBackup(data,join(root,'valid-import-backup'));
 await rm(join(data,'objects',disk.header.hash+'.json'));
 await assert.rejects(makeBackup(data,join(root,'missing-header')),/Missing or damaged story header/);
 assert.deepEqual(await readFile((await library.source(entry.id)).path),original);
 const headerRaw=original.toString().split('\n')[0];await writeFile(join(data,'objects',disk.header.hash+'.json'),headerRaw);
 disk.rows[0].bytes++;await writeFile(path,JSON.stringify(disk));
 await assert.rejects(makeBackup(data,join(root,'bad-reference-length')),/Missing or damaged story row/);
});

test('storage fault: schema2 memory and historical row references are checked together',async t=>{
 const {root,data,narrative:n,openStore}=await setup(t),s=await n.create({title:'Packed story',text:'A recorded promise'});
 const action={type:'candidate',message:1,kind:'genesis',text:'A promise',quote:'A recorded promise',hidden:true,knows:['Ada']};
 await n.mutate(s.id,{revision:0,op:'memory',action});
 const oldPath=revisionPath(data,s.id,1),packed=JSON.parse(await readFile(oldPath,'utf8'));assert.equal(packed.schema,2);
 const backup=join(root,'valid-packed');await makeBackup(data,backup);
 const restored=join(root,'restored-packed');await restoreBackup(backup,restored);
 const r=createNarrative(restored,createLibrary(restored));
 assert.equal((await r.memoryPage(s.id,1,'candidates')).records[0].text,'A promise');
 assert.match(await exported(r,s.id,1),/A recorded promise/);
 // Preserve the older revision's file bytes and memory pages while deleting
 // a referenced message object. The intact current revision is not enough.
 await n.mutate(s.id,{revision:1,op:'edit',message:packed.rows[0].id,text:'A changed statement'});
 await rm(join(data,'objects',packed.rows[0].hash+'.json'));
 assert.match(await exported(openStore(),s.id,2),/A changed statement/);
 assert.deepEqual(JSON.parse(await readFile(oldPath,'utf8')),packed);
 await assert.rejects(makeBackup(data,join(root,'broken-packed')),/Missing or damaged story row/);
 assert.match(await exported(r,s.id,1),/A recorded promise/);
});

test('backup manager: SIGKILL during copy or before publication never exposes a partial backup; after publication backup is verified',{skip:process.platform==='win32'},async t=>{
 const {data,narrative,openStore}=await setup(t),s=await narrative.create({title:'Crash backup fixture',text:'Preserve exact input'});
 const original=await exported(narrative,s.id,0),selection=await createLibrarySelection(data),manager=createBackupManager(selection,data);
 const cwd=fileURLToPath(new URL('..',import.meta.url));
 const fixture=`
 import fs from 'node:fs/promises';import {syncBuiltinESMExports} from 'node:module';
 import {createLibrarySelection} from './lib/library-selection.js';
 import {createBackupManager} from './lib/backup-manager.js';
 const [data,phase]=process.argv.slice(1),copy=fs.copyFile,rename=fs.rename;
 const halt=()=>{process.kill(process.pid,'SIGKILL');return new Promise(()=>{})};
 fs.copyFile=async (from,to,...args)=>{
  if(phase==='copy'&&to.startsWith(data+'.backups/')&&to.includes('.tmp/')){await fs.writeFile(to,'partial backup');return halt()}
  return copy(from,to,...args);
 };
 fs.rename=async(from,to)=>{
  if(to.startsWith(data+'.backups/backup-')&&from.endsWith('.tmp')){
   if(phase==='after')await rename(from,to);
   return halt();
  }
  return rename(from,to);
 };
 syncBuiltinESMExports();
 await createBackupManager(await createLibrarySelection(data),data).create();
 throw Error('backup interruption hook was not hit');`;
 for(const [idx,phase] of ['copy','before','after'].entries()){
  const p=spawn(process.execPath,['--input-type=module','-e',fixture,data,phase],{cwd,stdio:['ignore','pipe','pipe']});
  let err='';p.stderr.on('data',c=>err+=c);const [code,signal]=await once(p,'exit');assert.equal(code,null,err);assert.equal(signal,'SIGKILL',err);
  // A fresh manager sees only completed backup names. Interrupted temporary
  // directories are warnings (never selectable and never auto-deleted).
  const list=await createBackupManager(await createLibrarySelection(data),data).list();
  assert.equal(list.entries.length,phase==='after'?1:0);
  assert.equal(list.warnings,Math.min(idx+1,2));
  for(const b of list.entries)assert.equal((await manager.verify(b.id)).verified,true);
  assert.equal(await exported(openStore(),s.id,0),original);
 }
 const completed=await manager.create();assert.equal((await manager.verify(completed.id)).verified,true);
 assert.equal((await manager.list()).entries.length,2);
 assert.equal((await selection.current()).id,'original');
});

test('restore manager: SIGKILL before and after committed-library rename never replaces selected library',{skip:process.platform==='win32'},async t=>{
 const {data,narrative,openStore}=await setup(t),s=await narrative.create({title:'Original',text:'Exact immutable row'});
 const selection=await createLibrarySelection(data),manager=createBackupManager(selection,data),backup=await manager.create();
 await narrative.mutate(s.id,{revision:0,op:'rename',title:'Current live title'});
 const cwd=fileURLToPath(new URL('..',import.meta.url));
 const fixture=`
 import fs from 'node:fs/promises';import {syncBuiltinESMExports} from 'node:module';
 import {createLibrarySelection} from './lib/library-selection.js';
 import {createBackupManager} from './lib/backup-manager.js';
 const [data,id,phase]=process.argv.slice(1),rename=fs.rename;
 fs.rename=async(from,to)=>{if(to.startsWith(data+'.migrations/restore-')&&from.endsWith('.tmp')){
  if(phase==='after')await rename(from,to);process.kill(process.pid,'SIGKILL');return new Promise(()=>{});
 }return rename(from,to)};
 syncBuiltinESMExports();
 await createBackupManager(await createLibrarySelection(data),data).restore(id);
 throw Error('restore interruption hook was not hit');`;
 for(const phase of ['before','after']){
  const p=spawn(process.execPath,['--input-type=module','-e',fixture,data,backup.id,phase],{cwd,stdio:['ignore','pipe','pipe']});
  let err='';p.stderr.on('data',c=>err+=c);const [code,signal]=await once(p,'exit');assert.equal(code,null,err);assert.equal(signal,'SIGKILL',err);
  const restarted=await createLibrarySelection(data),list=await restarted.list();
  assert.equal((await restarted.current()).id,'original');
  assert.equal(list.entries.length,phase==='after'?2:1);
  assert.equal((await openStore().snapshot(s.id)).title,'Current live title');
  assert.equal((await manager.verify(backup.id)).verified,true);
  const restored=list.entries.find(e=>e.restored);
  if(restored){
   const restoredStore=createNarrative(restored.root,createLibrary(restored.root));
   assert.equal((await restoredStore.snapshot(s.id)).title,'Original');
   assert.match(await exported(restoredStore,s.id,0),/Exact immutable row/);
  }
 }
 const retried=await manager.restore(backup.id);
 assert.equal((await selection.current()).id,'original');
 assert.equal((await selection.list()).entries.length,3);
 const chosen=await selection.select(retried.id,'original');
 assert.equal((await createNarrative(chosen.root,createLibrary(chosen.root)).snapshot(s.id)).title,'Original');
 await selection.select('original',retried.id);
 assert.equal((await openStore().snapshot(s.id)).title,'Current live title');
});
