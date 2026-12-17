import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {assertPublicAssets,routes} from '../lib/public-assets.js';

test('every shipped public asset is served by the exact production allowlist',async()=>{
 const report=await assertPublicAssets();
 assert.ok(report.files>0);
 assert.deepEqual(routes.get('/composer-frost.js'),['composer-frost.js','text/javascript']);
});

test('public asset preflight rejects missing allowlist entries, files and incorrect MIME',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'starlight-public-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 await writeFile(join(dir,'index.html'),'<script type="module" src="/entry.js"></script>');
 await writeFile(join(dir,'entry.js'),"import './new-module.js';");
 await writeFile(join(dir,'new-module.js'),'export const value=1;');
 const registry=new Map([['/',['index.html','text/html']],['/entry.js',['entry.js','text/javascript']]]);
 await assert.rejects(assertPublicAssets(dir,registry),/unregistered public file: new-module\.js/);
 registry.set('/new-module.js',['new-module.js','text/html']);
 await assert.rejects(assertPublicAssets(dir,registry),/wrong MIME type: \/new-module\.js/);
 registry.set('/new-module.js',['new-module.js','text/javascript']);
 assert.deepEqual(await assertPublicAssets(dir,registry),{files:3,routes:3});
 await rm(join(dir,'new-module.js'));
 await assert.rejects(assertPublicAssets(dir,registry),/missing file: new-module\.js/);
});
