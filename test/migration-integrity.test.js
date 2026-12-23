import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {migrationIntegrity} from '../lib/migration-integrity.js';
import {makeBackup} from '../lib/library-backup.js';
test('archive integrity rejects same-size corruption and refuses to bless it in backups',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-integrity-'));t.after(()=>rm(root,{recursive:true,force:true}));t.after(()=>rm(root+'-backup',{recursive:true,force:true}));
 const path='chats/A/chat.jsonl',raw='{"mes":"abc"}\n',sha256=createHash('sha256').update(raw).digest('hex'),fingerprint='a'.repeat(64),bytes=Buffer.byteLength(raw);
 await mkdir(join(root,'migration-sources/chats/A'),{recursive:true});await writeFile(join(root,'migration-sources',path),raw);
 await writeFile(join(root,'migration-report.json'),JSON.stringify({schema:1,fingerprint,sourceFiles:1,lazy:true,stats:{lazyStories:1}}));
 await writeFile(join(root,'migration-lazy.json'),JSON.stringify({schema:1,stories:[{id:'a'.repeat(32),path,sha256,bytes}]}));
 await writeFile(join(root,'migration-integrity.json'),JSON.stringify({schema:1,fingerprint,files:[{path,sha256,bytes}]}));
 assert.equal((await migrationIntegrity(root)).state,'verified');await writeFile(join(root,'migration-sources',path),raw.replace('abc','xyz'));
 const bad=await migrationIntegrity(root);assert.equal(bad.state,'failed');assert.equal(bad.failures[0].path,path);await assert.rejects(makeBackup(root,root+'-backup'),/original SHA-256/);
});
