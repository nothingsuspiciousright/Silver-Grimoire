import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createGenerationJobs} from '../lib/generation-jobs.js';
const id=()=>randomUUID().replaceAll('-','');
const input=(story=id())=>({jobId:id(),story,revision:1,mode:'send',draft:'Private draft',draftAt:123,connection:{key:'not in receipt'}});
test('one server-owned job and a non-secret terminal receipt',()=>{
 const jobs=createGenerationJobs(),b=input(),job=jobs.start(b);
 assert.equal(jobs.status(b.story,b.jobId).state,'running');
 assert.equal(jobs.hasActiveStory(b.story),true);
 assert.equal(jobs.hasActiveStory(id()),false);
 assert.throws(()=>jobs.start(input()),/already running/);
 assert.equal(job.controller.signal.aborted,false);
 jobs.finish(job,'saved',{savedRevision:2});
 const receipt=jobs.status(b.story,b.jobId);
 assert.equal(receipt.savedRevision,2);
 assert.equal(receipt.state,'saved');
 assert.equal(jobs.hasActiveStory(b.story),false);
 assert.ok(!JSON.stringify(receipt).includes('Private draft'));
 assert.ok(!JSON.stringify(receipt).includes('not in receipt'));
 assert.throws(()=>jobs.start(b),/already used/);
 assert.equal(jobs.stop(b.story,b.jobId).state,'saved');
 assert.equal(job.controller.signal.aborted,false);
});
test('only exact explicit stop aborts; stale stop cannot cancel a different job',()=>{
 const jobs=createGenerationJobs(),b=input(),job=jobs.start(b);
 jobs.stop(b.story,id());assert.equal(job.controller.signal.aborted,false);
 jobs.stop(id(),b.jobId);assert.equal(job.controller.signal.aborted,false);
 assert.equal(jobs.stop(b.story,b.jobId).state,'stopping');
 assert.equal(job.controller.signal.aborted,true);
 jobs.finish(job,'stopped');assert.equal(jobs.status(b.story).state,'stopped');
 const next=input(b.story),newJob=jobs.start(next);
 jobs.stop(b.story,b.jobId);assert.equal(newJob.controller.signal.aborted,false);
 assert.equal(jobs.status(b.story,b.jobId).state,'stopped');
 assert.equal(jobs.status(b.story).id,next.jobId);
});
test('stop racing initial upload prevents a paid start',()=>{
 const jobs=createGenerationJobs(),b=input();
 assert.equal(jobs.stop(b.story,b.jobId).state,'stopped-before-start');
 assert.throws(()=>jobs.start(b),/Generation stopped/);
 assert.equal(jobs.hasActiveStory(b.story),false);
 assert.equal(jobs.start(input(b.story)).receipt.state,'running');
});
test('restore reserves the story before any asynchronous mutation; other story is independent',()=>{
 const jobs=createGenerationJobs(),b=input(),other=input();
 const release=jobs.reserveRestore(b.story);
 assert.equal(jobs.hasActiveStory(b.story),true);
 assert.throws(()=>jobs.start(b),/Recovery is restoring/);
 assert.throws(()=>jobs.reserveRestore(b.story),/восстановление/);
 const job=jobs.start(other);
 assert.throws(()=>jobs.reserveRestore(other.story),/Генерация/);
 release();jobs.finish(job,'saved');
 assert.equal(jobs.hasActiveStory(b.story),false);
 const next=jobs.start(b);assert.equal(next.receipt.state,'running');jobs.finish(next,'saved');
});

test('ordinary generation is always direct even for stale clients; impersonate stays recoverable',()=>{
 const jobs=createGenerationJobs(),b={...input(),directGeneration:true};
 const direct=jobs.start(b);assert.equal(direct.receipt.direct,true);assert.equal(jobs.status(b.story).direct,true);
 assert.throws(()=>jobs.start(input()),/already running/);jobs.stop(b.story,b.jobId);jobs.finish(direct,'stopped');
 const next=jobs.start({...input(b.story),directGeneration:false});assert.equal(next.receipt.direct,true);jobs.finish(next,'saved');
 const impersonate=jobs.start({...input(b.story),mode:'impersonate',directGeneration:true});assert.equal(impersonate.receipt.direct,undefined);jobs.finish(impersonate,'draft-ready');
});
