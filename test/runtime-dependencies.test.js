import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {missingRuntimeDependencies,ensureRuntimeDependencies,validateRegistryLock,validRegistryOverrides,runtimeInstallArgs} from '../lib/runtime-dependencies.js';
test('normal startup checks pinned versions and avoids npm when installed',async t=>{
 const cwd=await mkdtemp(join(tmpdir(),'runtime-deps-'));t.after(()=>rm(cwd,{recursive:true,force:true}));
 await writeFile(join(cwd,'package.json'),JSON.stringify({dependencies:{example:'1.2.3'}}));
 assert.deepEqual(await missingRuntimeDependencies(cwd),['example']);
 const dir=join(cwd,'node_modules','example');await mkdir(dir,{recursive:true});
 await writeFile(join(dir,'package.json'),JSON.stringify({version:'1.2.4'}));assert.deepEqual(await missingRuntimeDependencies(cwd),['example']);
 await writeFile(join(dir,'package.json'),JSON.stringify({version:'1.2.3'}));assert.deepEqual(await missingRuntimeDependencies(cwd),[]);
 assert.equal(await ensureRuntimeDependencies(cwd,{log:()=>{throw Error('Unexpected installation')}}),true);
});

test('tracked npm lock permits exact public registry versions, never unsafe resolutions or overrides',async()=>{
 const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')),lock=JSON.parse(await readFile(new URL('../package-lock.json',import.meta.url),'utf8'));
 assert.equal(validateRegistryLock(pkg,lock),true);
 const first=Object.keys(lock.packages).find(k=>k!=='');
 for(const bad of ['file:../secret','https://example.invalid/x.tgz','https://user:pass@registry.npmjs.org/x.tgz','https://registry.npmjs.org/other/-/other-1.0.0.tgz']){
  const copy=structuredClone(lock);copy.packages[first].resolved=bad;assert.equal(validateRegistryLock(pkg,copy),false);
 }
 const noHash=structuredClone(lock);delete noHash.packages[first].integrity;assert.equal(validateRegistryLock(pkg,noHash),false);
 const linked=structuredClone(lock);linked.packages[first].link=true;assert.equal(validateRegistryLock(pkg,linked),false);
 const wrong=structuredClone(lock);wrong.packages[''].dependencies={};assert.equal(validateRegistryLock(pkg,wrong),false);
 assert.equal(validRegistryOverrides({'lodash-es':'4.18.1'}),true);
 assert.equal(validRegistryOverrides({'lodash-es':{other:'1.0.0'}}),false);
 assert.equal(validRegistryOverrides({'lodash-es':'file:./local'}),false);
 assert.equal(validateRegistryLock({...pkg,overrides:{'lodash-es':'4.17.23'}},lock),false);
 const args=runtimeInstallArgs({locked:true});assert.equal(args[0],'ci');assert.ok(args.includes('--ignore-scripts'));assert.ok(args.includes('--omit=dev'));assert.ok(!args.includes('--package-lock=false'));
 assert.equal(runtimeInstallArgs()[0],'install');
});
