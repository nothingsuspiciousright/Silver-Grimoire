import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {upstreamGit,upstreamPin,upstreamPath,verifyUpstreamPin,verifyUpstreamInstallation} from '../lib/upstream-installation.js';
test('original installation verifies tracked pin and rejects staged configuration drift',async t=>{
 const cwd=await mkdtemp(join(tmpdir(),'gateway-pin-'));t.after(()=>rm(cwd,{recursive:true,force:true}));
 const g=(...args)=>upstreamGit(cwd,args);
 await g('init');await g('config','user.name','Fixture');await g('config','user.email','fixture@example.invalid');
 await writeFile(join(cwd,'.gitmodules'),'[submodule "vendor/sillytavern"]\n path = vendor/sillytavern\n url = https://github.com/SillyTavern/SillyTavern.git\n');
 await g('add','.gitmodules');await g('update-index','--add','--cacheinfo','160000,'+upstreamPin+','+upstreamPath);await g('commit','-m','pin');
 await verifyUpstreamPin(cwd);
 await mkdir(join(cwd,upstreamPath),{recursive:true});
 await assert.rejects(verifyUpstreamInstallation(cwd),/not initialized/);
 await writeFile(join(cwd,'.gitmodules'),'changed');
 await assert.rejects(verifyUpstreamPin(cwd),/Local upstream configuration changes/);
 await g('add','.gitmodules');await assert.rejects(verifyUpstreamPin(cwd),/Local upstream configuration changes/);
});
