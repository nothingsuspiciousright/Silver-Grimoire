// Opt-in synthetic acceptance test; never reads an existing user library.
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,statfs} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import {scanMigration} from '../lib/migration-scan.js';
import {createMigrationSnapshot} from '../lib/migration-copy.js';
import {migrationIntegrity} from '../lib/migration-integrity.js';
import {createLibrarySelection} from '../lib/library-selection.js';
import {createLibrary} from '../lib/library-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createSceneFinder} from '../lib/scene-finder.js';
import {makeBackup,restoreBackup} from '../lib/library-backup.js';
const arg=process.argv.slice(2),large=arg.includes('--large'),backup=arg.includes('--backup');
const chats=large?3188:96,messages=large?500:60,padding=large?2700:300;
const estimated=chats*messages*(padding+250);
const fs=await statfs(tmpdir(),{bigint:true});
if(fs.bavail*fs.bsize<BigInt(Math.ceil(estimated*(backup?6:3)+256*1024*1024)))throw Error('Insufficient temporary disk space for synthetic stress test');
const temp=await mkdtemp(join(tmpdir(),'starlight-stress-')),source=join(temp,'source'),active=join(temp,'active');
const report={chats,messages,padding,backup,phases:{},peakRss:0};
const sample=()=>{report.peakRss=Math.max(report.peakRss,process.memoryUsage().rss)};
const monitor=setInterval(sample,100);monitor.unref();
async function phase(name,fn){const t=performance.now();try{return await fn()}finally{sample();report.phases[name]=Math.round(performance.now()-t);console.log(JSON.stringify({phase:name,ms:report.phases[name],peakRss:report.peakRss}))}}
const narrativeAt=root=>createNarrative(root,createLibrary(root),createIdentity(root));
try{
 await phase('fixture',async()=>{
  await mkdir(join(source,'characters'),{recursive:true});await mkdir(active);
  await writeFile(join(active,'sentinel'),'unchanged');await writeFile(join(source,'settings.json'),'{}');
  for(let i=0;i<32;i++){const name='C'+i;await mkdir(join(source,'chats',name),{recursive:true});await writeFile(join(source,'characters',name+'.json'),JSON.stringify({name,description:'Synthetic fixture'}))}
  const filler='x'.repeat(padding);
  for(let i=0;i<chats;i++){
   const character='C'+i%32,rows=[JSON.stringify({chat_metadata:{},character_name:character})];
   for(let j=0;j<messages;j++){const marker=j===messages-1?' STRESS_NEEDLE '+i+' ':' ';rows.push(JSON.stringify({name:character,is_user:j%2===0,mes:'<ru>Scene '+i+':'+j+marker+filler+'</ru><en>Recap '+j+'</en>',swipes:j===0?['Original '+i,'Alternate '+i]:undefined,swipe_id:j===0?0:undefined}))}
   await writeFile(join(source,'chats',character,'Story-'+String(i).padStart(5,'0')+'.jsonl'),rows.join('\n')+'\n');
  }
 });
 const scan=await phase('preflight',()=>scanMigration(source,{validate:true}));
 assert.equal(scan.partial,false);assert.equal(scan.validation.candidateMessages,chats*messages);
 report.sourceBytes=scan.validation.candidateBytes;
 if(large)assert.ok(report.sourceBytes>4*1024**3,'expected multi-GiB source');
 const v=await phase('migration',()=>createMigrationSnapshot(active,{source,fingerprint:scan.validation.fingerprint,lazy:true}));
 assert.equal(v.stats.lazyStories,chats);
 const n=narrativeAt(v.root),finder=createSceneFinder(n);
 await phase('catalog',async()=>{let offset=0;const ids=new Set();do{const p=await finder.page({offset,limit:100});assert.equal(p.total,chats);for(const s of p.stories){assert.ok(s.lazy);assert.ok(!ids.has(s.id));ids.add(s.id)}offset=p.next}while(offset!==null);assert.equal(ids.size,chats)});
 await phase('search',async()=>{
  const ids=new Set();let cursor=null,visited=0;
  do{const p=await finder.search({query:'STRESS_NEEDLE',cursor});assert.equal(p.errors.length,0);visited+=p.visited;for(const h of p.hits){assert.ok(h.lazy);assert.equal(h.index,messages-1);assert.ok(!ids.has(h.story));ids.add(h.story)}cursor=p.next}while(cursor!==null);
  assert.equal(ids.size,chats);assert.equal(visited,chats*messages);assert.ok((await n.list()).stories.every(s=>s.lazy));report.searchVisited=visited;
 });
 await phase('materialize',async()=>{
  const all=(await n.list()).stories;for(const s of [all[0],all[Math.floor(chats/2)],all.at(-1)]){const first=await n.materialize(s.id),second=await n.materialize(s.id);assert.equal(first.id,s.id);assert.deepEqual(first,second);assert.equal(first.messages,messages)}
  assert.equal((await n.list()).stories.filter(s=>s.lazy).length,chats-3);
 });
 await phase('integrity',async()=>assert.equal((await migrationIntegrity(v.root)).state,'verified'));
 await phase('selection',async()=>{const sel=await createLibrarySelection(active);await sel.select(scan.validation.fingerprint+'-lazy','original');assert.equal((await sel.current()).root,v.root);await sel.select('original',scan.validation.fingerprint+'-lazy');assert.equal((await readFile(join(active,'sentinel'),'utf8')),'unchanged')});
 if(backup)await phase('backupRestore',async()=>{const b=join(temp,'backup'),r=join(temp,'restore');await makeBackup(v.root,b);await restoreBackup(b,r);assert.equal((await migrationIntegrity(r)).state,'verified');const list=await narrativeAt(r).list();assert.equal(list.stories.length,chats);assert.equal(list.stories.filter(s=>s.lazy).length,chats-3)});
 report.state='passed';console.log(JSON.stringify(report));
}finally{clearInterval(monitor);await rm(temp,{recursive:true,force:true})}
