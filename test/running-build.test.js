import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {execFileSync} from 'node:child_process';
import {runningCommit} from '../lib/running-build.js';
test('startup commit is read locally, verified against the application root, and missing Git metadata is harmless',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-build-id-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const git=(...args)=>execFileSync('git',args,{cwd:root,stdio:['ignore','pipe','pipe']}).toString().trim();
 assert.equal(await runningCommit(root),null);git('init','-q');assert.equal(await runningCommit(root),null);
 await writeFile(join(root,'fixture'),'one');git('add','fixture');git('-c','user.name=Fixture','-c','user.email=fixture@example.test','commit','-qm','first');
 const first=await runningCommit(root);assert.equal(first,git('rev-parse','HEAD'));
 await mkdir(join(root,'nested'));assert.equal(await runningCommit(join(root,'nested')),null);
 await writeFile(join(root,'fixture'),'two');git('add','fixture');git('-c','user.name=Fixture','-c','user.email=fixture@example.test','commit','-qm','second');
 assert.notEqual(await runningCommit(root),first);assert.equal(await runningCommit(root),git('rev-parse','HEAD'));
});
