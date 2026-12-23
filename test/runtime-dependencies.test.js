import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {missingRuntimeDependencies,ensureRuntimeDependencies} from '../lib/runtime-dependencies.js';
test('normal startup checks pinned versions and avoids npm when installed',async t=>{
 const cwd=await mkdtemp(join(tmpdir(),'runtime-deps-'));t.after(()=>rm(cwd,{recursive:true,force:true}));
 await writeFile(join(cwd,'package.json'),JSON.stringify({dependencies:{example:'1.2.3'}}));
 assert.deepEqual(await missingRuntimeDependencies(cwd),['example']);
 const dir=join(cwd,'node_modules','example');await mkdir(dir,{recursive:true});
 await writeFile(join(dir,'package.json'),JSON.stringify({version:'1.2.4'}));assert.deepEqual(await missingRuntimeDependencies(cwd),['example']);
 await writeFile(join(dir,'package.json'),JSON.stringify({version:'1.2.3'}));assert.deepEqual(await missingRuntimeDependencies(cwd),[]);
 assert.equal(await ensureRuntimeDependencies(cwd,{log:()=>{throw Error('Unexpected installation')}}),true);
});
