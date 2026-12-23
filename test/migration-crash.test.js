import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,readFile,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {scanMigration} from '../lib/migration-scan.js';
import {createMigrationSnapshot} from '../lib/migration-copy.js';
import {migrationIntegrity} from '../lib/migration-integrity.js';
import {createLibrarySelection} from '../lib/library-selection.js';
const moduleURL=new URL('../lib/migration-copy.js',import.meta.url).href;
async function killDuring(active,options,phase,done){
 const code='import {createMigrationSnapshot} from '+JSON.stringify(moduleURL)+';await createMigrationSnapshot('+JSON.stringify(active)+',{...'+JSON.stringify(options)+',progress:p=>{if(p.phase==='+JSON.stringify(phase)+'&&p.done==='+done+'){process.stdout.write("KILL_POINT\\n");process.kill(process.pid,"SIGKILL")}}});';
 await new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,['--input-type=module','-e',code],{stdio:['ignore','pipe','pipe']});let out='',err='';
  const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('Crash fixture timed out'))},30000);
  child.stdout.on('data',b=>out+=b);child.stderr.on('data',b=>err+=b);child.once('error',e=>{clearTimeout(timer);reject(e)});
  child.once('close',(code,signal)=>{clearTimeout(timer);try{assert.ok(code!==0||signal);assert.match(out,/KILL_POINT/,err);resolve()}catch(e){reject(e)}});
 });
}
for(const phase of ['copy','convert'])test('hard process kill during '+phase+' preserves source and resumes',async t=>{
 const tmp=await mkdtemp(join(tmpdir(),'starlight-hard-kill-'));t.after(()=>rm(tmp,{recursive:true,force:true}));
 const source=join(tmp,'source'),active=join(tmp,'active'),parent=active+'.migrations';
 await mkdir(join(source,'characters'),{recursive:true});await mkdir(join(source,'chats/A'),{recursive:true});await mkdir(active);
 await writeFile(join(active,'sentinel'),'unchanged');await writeFile(join(source,'settings.json'),'{}');await writeFile(join(source,'characters/A.json'),'{"name":"A","description":"D"}');
 const raw='{"name":"A","mes":"Snow"}\n';for(const name of ['one','two','three'])await writeFile(join(source,'chats/A',name+'.jsonl'),raw);
 const scan=await scanMigration(source,{validate:true}),fingerprint=scan.validation.fingerprint,options={source,fingerprint,lazy:true};
 await killDuring(active,options,phase,phase==='copy'?2:1);
 const leftovers=await readdir(parent);assert.ok(leftovers.some(n=>n.startsWith('.stage-'+fingerprint)));assert.ok(leftovers.some(n=>n.startsWith('.job-'+fingerprint)));
 const selector=await createLibrarySelection(active);assert.equal((await selector.list()).entries.length,1);
 const result=await createMigrationSnapshot(active,options);
 assert.equal(result.stats.lazyStories,3);assert.equal(result.stats.reusedCopies,phase==='copy'?2:4);
 assert.equal((await migrationIntegrity(result.root)).state,'verified');assert.deepEqual(await readdir(parent),[fingerprint+'-lazy']);
 assert.equal(await readFile(join(active,'sentinel'),'utf8'),'unchanged');assert.equal(await readFile(join(source,'chats/A/one.jsonl'),'utf8'),raw);
 assert.equal((await createMigrationSnapshot(active,options)).reused,true);
});
