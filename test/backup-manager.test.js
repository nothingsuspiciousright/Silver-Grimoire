import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createLibrarySelection} from '../lib/library-selection.js';import {createBackupManager} from '../lib/backup-manager.js';
test('backup manager creates verified copies, excludes secrets, restores as selectable sibling without replacing active data',async t=>{const tmp=await mkdtemp(join(tmpdir(),'starlight-backup-manager-'));t.after(()=>rm(tmp,{recursive:true,force:true}));const base=join(tmp,'data');await mkdir(join(base,'regex'),{recursive:true});await mkdir(join(base,'credentials'));await writeFile(join(base,'regex/global.json'),'{"revision":1}');await writeFile(join(base,'credentials/key.json'),'secret');const s=await createLibrarySelection(base),m=createBackupManager(s,base);assert.equal((await m.list()).entries.length,0);const copy=await m.create();assert.equal(copy.files,1);assert.equal((await m.verify(copy.id)).verified,true);await writeFile(join(base,'regex/global.json'),'{"revision":2}');const restored=await m.restore(copy.id);assert.equal((await s.current()).id,'original');assert.equal((await s.list()).entries.length,2);const next=await s.select(restored.id,'original');assert.equal(await readFile(join(next.root,'regex/global.json'),'utf8'),'{"revision":1}');await assert.rejects(readFile(join(next.root,'credentials/key.json')));await s.select('original',restored.id);assert.equal(await readFile(join(base,'regex/global.json'),'utf8'),'{"revision":2}');await assert.rejects(m.restore('../data'));await writeFile(join(base+'.backups',copy.id,'regex/global.json'),'{"revision":3}');await assert.rejects(m.verify(copy.id));await assert.rejects(m.restore(copy.id));assert.equal((await s.list()).entries.length,2)});

test('Backup Manager round-trips built-in instruction text, ordering and switches without losing separately stored audit receipts',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-backup-format-'));t.after(()=>rm(root,{recursive:true,force:true}));const data=join(root,'data');
 const {createLibrary}=await import('../lib/library-store.js'),{createNarrative}=await import('../lib/narrative-store.js'),{createIdentity}=await import('../lib/identity-store.js'),{createRoleplaySpectrum}=await import('../lib/spectrum-store.js'),{createAuditVerdictReceipts}=await import('../lib/audit-verdict-receipts.js'),{formatScope}=await import('../public/roleplay-format.js');
 const spectrumAt=root=>{const identity=createIdentity(root);return createRoleplaySpectrum(root,createNarrative(root,createLibrary(root),identity),identity)};
 const spectrum=spectrumAt(data),story='a'.repeat(32),scope=formatScope(null,'100001'),receipts=createAuditVerdictReceipts(data);
 await spectrum.saveFormat({revision:0,texts:{format:'<sola_recap_contract>Custom recap.</sola_recap_contract>'},positions:{[scope]:{reminder:2}},states:{[scope]:{format:false}}});
 const format=await spectrum.readFormat();
 const receipt={version:1,story,revision:4,archive:'b'.repeat(64),items:[{id:'c'.repeat(32),fingerprint:'d'.repeat(64),decision:'approve'}]};
 await receipts.save(story,receipt);
 await mkdir(join(data,'credentials'),{recursive:true});await writeFile(join(data,'credentials','vault-v1.json'),'fake credentials not included');
 const selection=await createLibrarySelection(data),backup=createBackupManager(selection,data),copy=await backup.create();
 assert.equal(copy.files,2);assert.equal((await backup.verify(copy.id)).verified,true);
 // Change live settings after making the backup, then restore to a new library.
 await spectrum.saveFormat({...format,states:{},positions:{}});
 const restored=await backup.restore(copy.id);assert.equal((await selection.current()).id,'original');
 const next=await selection.select(restored.id,'original');
 assert.deepEqual(await spectrumAt(next.root).readFormat(),format);
 assert.deepEqual(await createAuditVerdictReceipts(next.root).read(story),receipt);
 await assert.rejects(readFile(join(next.root,'credentials','vault-v1.json')),e=>e.code==='ENOENT');
 assert.notDeepEqual(await spectrum.readFormat(),format);
 assert.equal(await readFile(join(data,'credentials','vault-v1.json'),'utf8'),'fake credentials not included');
});
