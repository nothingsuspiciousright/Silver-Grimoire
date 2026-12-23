import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {createLibrary} from '../lib/library-store.js';
import {makeBackup,restoreBackup} from '../lib/library-backup.js';
const body=Buffer.from('{"mes":"Original","unknown":true,"swipes":["Original","Alt"]}\n');
async function sandbox(t){const root=await mkdtemp(join(tmpdir(),'starlight-backup-'));t.after(()=>rm(root,{recursive:true,force:true}));return root}
test('revision conflicts, archive, collection, and verified originals',async t=>{
 const root=await sandbox(t),lib=createLibrary(join(root,'data'));const {entry}=await lib.importStream(Readable.from([body]),'original.jsonl');
 let row=await lib.update(entry.id,{revision:0,displayTitle:'Renamed',tags:['rose','rose'],favorite:true,collection:'Neverland'});
 assert.equal(row.revision,1);assert.deepEqual(row.tags,['rose']);assert.equal((await lib.list({filter:'favorite',query:'rose',collection:'Neverland'})).total,1);
 const parallel=await Promise.allSettled([lib.update(entry.id,{revision:1,archived:true}),lib.update(entry.id,{revision:1,favorite:false})]);assert.equal(parallel.filter(x=>x.status==='fulfilled').length,1);assert.equal(parallel.filter(x=>x.status==='rejected')[0].reason.status,409);
 row=await lib.get(entry.id);if(!row.archived)row=await lib.update(entry.id,{revision:row.revision,archived:true});
 assert.equal((await lib.list()).total,0);assert.equal((await lib.list({filter:'archive'})).total,1);
 row=await lib.update(entry.id,{revision:row.revision,archived:false});assert.equal((await lib.list()).total,1);
 assert.equal((await lib.verify(entry.id)).verified,true);assert.deepEqual(await readFile((await lib.source(entry.id)).path),body);
 const restarted=createLibrary(join(root,'data'));assert.equal((await restarted.get(entry.id)).displayTitle,'Renamed');
});
test('backup and restore preserve original bytes and state; refuse existing target or tampering',async t=>{
 const root=await sandbox(t),data=join(root,'data'),bak=join(root,'backup'),restored=join(root,'restored'),lib=createLibrary(data);
 const {entry}=await lib.importStream(Readable.from([body]),'original.jsonl');await lib.update(entry.id,{revision:0,displayTitle:'Rose',favorite:true,archived:true});
 await makeBackup(data,bak);await restoreBackup(bak,restored);const r=createLibrary(restored);assert.deepEqual(await readFile((await r.source(entry.id)).path),body);assert.equal((await r.get(entry.id)).displayTitle,'Rose');assert.equal((await r.list({filter:'archive'})).total,1);
 await assert.rejects(restoreBackup(bak,restored));await assert.rejects(makeBackup(data,join(data,'nested')));
 await writeFile(join(bak,'entries',entry.id,'state','0000000001.json'),'{}');await assert.rejects(restoreBackup(bak,join(root,'bad')),/manifest mismatch/);
});
