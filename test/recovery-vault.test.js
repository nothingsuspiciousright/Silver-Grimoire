import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createRecoveryVault} from '../lib/recovery-vault.js';
async function setup(t){const root=await mkdtemp(join(tmpdir(),'starlight-recovery-'));t.after(()=>rm(root,{recursive:true,force:true}));const library=createLibrary(root),narrative=createNarrative(root,library);return {root,narrative,vault:createRecoveryVault(root,narrative,{interval:5})}}
test('checkpoint survives a new Vault instance, preserving exact text and draft',async t=>{
 const {root,narrative,vault}=await setup(t),s=await narrative.create({title:'Recovery',text:'Opening'});
 const session=vault.begin({story:s.id,revision:s.revision,mode:'send',draft:'Next',title:s.title,model:'mock'});
 const fragment='<ru>First⠀part';session.append(fragment);session.append(' — second');
 await session.finish('interrupted');
 const restarted=createRecoveryVault(root,narrative),entry=await restarted.get(session.id);
 assert.equal(entry.text,fragment+' — second');assert.equal(entry.draft,'Next');assert.equal(entry.canRestore,true);
 const saved=await restarted.restore(entry.id,{revision:s.revision});assert.equal(saved.messages,3);
 assert.equal((await restarted.list()).entries.length,0);
 await assert.rejects(restarted.restore(entry.id,{revision:s.revision}),e=>e.status===404);
 const rows=[];for await(const r of narrative.contextRows(s.id,saved.revision))rows.push(r);
 assert.equal(rows[1].mes,'Next');assert.equal(rows[2].mes,fragment+' — second');
});
test('successful commit marker reconciles an orphan checkpoint and prevents duplicate insertion',async t=>{
 const {root,narrative,vault}=await setup(t),s=await narrative.create({title:'A',text:'Opening'});
 const session=vault.begin({story:s.id,revision:s.revision,mode:'continue',title:s.title});
 session.append(' continuation');await session.finish('interrupted');
 const saved=await narrative.commitGeneration(s.id,{revision:s.revision,mode:'continue',recoveryId:session.id,result:{text:' continuation',model:'mock'}});
 assert.equal(saved.messages,1);const restarted=createRecoveryVault(root,narrative);assert.equal((await restarted.list()).entries.length,0);assert.equal(await narrative.recoveryApplied(s.id,s.revision,session.id),true);
});
test('changed history stays copyable, and non-transport failures are not restorable',async t=>{
 const {narrative,vault}=await setup(t),s=await narrative.create({title:'A',text:'Opening'});
 const one=vault.begin({story:s.id,revision:s.revision,mode:'continue'});one.append('partial');await one.finish('interrupted');
 const two=vault.begin({story:s.id,revision:s.revision,mode:'continue'});two.append('fragment');await two.finish('copy-only');
 assert.equal((await vault.get(two.id)).canRestore,false);await assert.rejects(vault.restore(two.id,{revision:s.revision}),e=>e.status===409);
 await narrative.mutate(s.id,{revision:s.revision,op:'rename',title:'Changed'});
 assert.equal((await vault.get(one.id)).text,'partial');assert.equal((await vault.get(one.id)).canRestore,false);
 await assert.rejects(vault.restore(one.id,{revision:s.revision}),e=>e.status===409);await vault.discard(one.id);assert.equal((await vault.list()).entries.length,1);
});

test('first streaming checkpoint is readable before request termination',async t=>{
 const {root,narrative,vault}=await setup(t),s=await narrative.create({title:'Streaming',text:'Opening'});
 const session=vault.begin({story:s.id,revision:s.revision,mode:'continue'});
 session.append('first chunk');
 let entry;const restarted=createRecoveryVault(root,narrative);
 try{for(let i=0;i<100;i++){try{entry=await restarted.get(session.id);break}catch(e){if(e.status!==404)throw e}await new Promise(r=>setTimeout(r,10))}assert.equal(entry?.text,'first chunk');assert.equal(entry?.status,'interrupted');assert.equal((await vault.get(session.id)).canRestore,false)}
 finally{await session.finish('interrupted')}
});


test('legacy copy-only fragment permits explicit manual restoration only at the exact source revision',async t=>{
 const {root,narrative,vault}=await setup(t),s=await narrative.create({title:'Legacy',text:'Opening'});
 const session=vault.begin({story:s.id,revision:s.revision,mode:'send',draft:'Original user turn'});
 session.append('<ru>Existing fragment');await session.finish('copy-only');
 const path=join(root,'recovery-vault',session.id+'.json'),r=JSON.parse(await readFile(path,'utf8'));
 delete r.copyOnlyReason;await writeFile(path,JSON.stringify(r));
 const entry=await vault.get(session.id);assert.equal(entry.canRestore,false);assert.equal(entry.canRestoreLegacy,true);
 await assert.rejects(vault.restore(entry.id,{revision:s.revision}),e=>e.status===409);
 await assert.rejects(vault.restore(entry.id,{revision:s.revision,restoreLegacyCopyOnly:true,text:'edited'}),e=>e.status===409);
 await assert.rejects(vault.restore(entry.id,{revision:s.revision+1,restoreLegacyCopyOnly:true}),e=>e.status===409);
 const saved=await vault.restore(entry.id,{revision:s.revision,restoreLegacyCopyOnly:true});assert.equal(saved.messages,3);assert.equal((await vault.list()).entries.length,0);
 const rows=[];for await(const line of narrative.exportRows(saved.id,saved.revision))rows.push(JSON.parse(line));
 assert.equal(rows[1].mes,'Original user turn');assert.equal(rows[2].mes,'<ru>Existing fragment');
});
