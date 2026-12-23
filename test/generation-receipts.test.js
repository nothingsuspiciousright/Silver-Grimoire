import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {mkdtemp,rm,readdir,readFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createGenerationReceipts} from '../lib/generation-receipts.js';
test('exclusive provider-start receipt is durable, non-secret and shared by independent instances',async t=>{
 const base=await mkdtemp(join(tmpdir(),'starlight-receipts-'));t.after(()=>rm(base,{recursive:true,force:true}));
 const a=createGenerationReceipts(base),b=createGenerationReceipts(base),id=randomUUID().replaceAll('-',''),next=randomUUID().replaceAll('-','');
 await a.assertUnused(id);await b.assertUnused(id);
 const claims=await Promise.allSettled([a.markStarted(id),b.markStarted(id)]);
 assert.equal(claims.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(claims.find(r=>r.status==='rejected').reason.status,409);
 const c=createGenerationReceipts(base);
 await assert.rejects(c.assertUnused(id),e=>e.status===409);
 await c.assertUnused(next);await c.markStarted(next);
 const files=await readdir(join(base,'generation-start-receipts'));
 assert.equal(files.length,2);assert(files.includes(createHash('sha256').update(id).digest('hex')+'.started'));
 for(const file of files)assert.equal((await readFile(join(base,'generation-start-receipts',file))).length,0);
 // A corrupt directory at the unique receipt path must never enable provider access.
 const broken=randomUUID().replaceAll('-','');await mkdir(join(base,'generation-start-receipts',createHash('sha256').update(broken).digest('hex')+'.started'));
 await assert.rejects(c.assertUnused(broken),e=>e.status===409);
 await assert.rejects(c.markStarted(broken),e=>e.status===409);
});
