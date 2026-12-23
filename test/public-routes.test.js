import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir} from 'node:fs/promises';
import {routes as registry,assertPublicAssets} from '../lib/public-assets.js';
test('all public JavaScript modules are registered as JavaScript routes',async()=>{
 await assertPublicAssets();
 const routes=new Set([...registry].filter(([url,[file,type]])=>file.endsWith('.js')&&url==='/'+file&&type==='text/javascript').map(([, [file]])=>file));
 const files=(await readdir(new URL('../public/',import.meta.url))).filter(name=>name.endsWith('.js'));
 assert.deepEqual(files.filter(name=>!routes.has(name)),[]);
});
