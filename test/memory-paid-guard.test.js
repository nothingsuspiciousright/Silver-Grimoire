import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createMemoryPaidGuard} from '../lib/memory-paid-guard.js';
const story='a'.repeat(32),other='b'.repeat(32);
test('Silent Autonomy persists audit consent across server recreation and independent stories',async t=>{
 const root=await mkdtemp(join(tmpdir(),'star-paid-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const a=createMemoryPaidGuard(root);
 assert.equal(await a.awaitingAudit(story),false);
 await a.beginAudit(story,{automatic:true});
 const b=createMemoryPaidGuard(root);
 assert.equal(await b.awaitingAudit(story),true);
 await assert.rejects(b.beginAudit(story,{automatic:true}),/explicit consent/);
 assert.equal(await b.awaitingAudit(other),false);
 await b.beginAudit(story); // user explicitly authorizes a single next request
 assert(await a.awaitingAudit(story));
 await b.completeAudit(story);
 assert.equal(await a.awaitingAudit(story),false);
 await a.beginAudit(story,{automatic:true});
});
test('Automatic extraction claims are exclusive and survive restart, while new ranges remain independent',async t=>{
 const root=await mkdtemp(join(tmpdir(),'star-paid-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const a=createMemoryPaidGuard(root),b=createMemoryPaidGuard(root);
 const results=await Promise.allSettled([a.beginExtraction(story,'private-signature'),b.beginExtraction(story,'private-signature')]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
 await assert.rejects(createMemoryPaidGuard(root).beginExtraction(story,'private-signature'),/manual retry/);
 await b.beginExtraction(story,'new-range');
 await b.beginExtraction(other,'private-signature');
 assert((await readdir(join(root,'memory-paid-guard',story))).every(x=>/^extract-[a-f0-9]{64}$/.test(x)));
 await assert.rejects(b.beginExtraction('../outside','x'),/Invalid story ID/);
});

test('planned manual extraction also leaves a durable retry guard; status exposes only active matching plans',async t=>{
 const root=await mkdtemp(join(tmpdir(),'star-paid-plans-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const a=createMemoryPaidGuard(root),key=JSON.stringify(['both','old']);
 await a.beginExtraction(story,key,{automatic:false});
 await a.beginExtraction(story,key,{automatic:false});
 const b=createMemoryPaidGuard(root);
 await assert.rejects(b.beginExtraction(story,key),/manual retry/);
 assert.deepEqual(await b.blockedPlans(story,[{kind:'both',signature:'old'},{kind:'both',signature:'new'},{kind:'anima',signature:'old'}]),['extract:both:old']);
 assert.deepEqual(await b.blockedPlans(other,[{kind:'both',signature:'old'}]),[]);
 assert.deepEqual(await b.blockedPlans(story,[{kind:'both',signature:'new'}]),[]);
});
