import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRevisionCache} from '../lib/revision-cache.js';
test('bounded LRU revision cache rechecks file, isolates objects and skips oversize',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-revision-cache-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const cache=createRevisionCache({maxWeight:2048,maxEntries:2}),files=['a','b','c','large'].map(n=>join(root,n));
 for(const path of files.slice(0,3))await writeFile(path,JSON.stringify({nested:{x:1}}));
 const first=await cache.get(files[0]);first.nested.x=7;assert.equal((await cache.get(files[0])).nested.x,1);
 await cache.get(files[1]);await cache.get(files[0]);await cache.get(files[2]);assert.equal(cache.stats().entries,2);assert.equal(cache.stats().evictions,1);
 const misses=cache.stats().misses;await cache.get(files[1]);assert.equal(cache.stats().misses,misses+1);
 await writeFile(files[0],JSON.stringify({nested:{x:123456789}}));assert.equal((await cache.get(files[0])).nested.x,123456789);
 await writeFile(files[3],JSON.stringify({text:'x'.repeat(1000)}));await cache.get(files[3]);const before=cache.stats().hits;await cache.get(files[3]);assert.equal(cache.stats().hits,before);
 assert(cache.stats().estimatedWeight<=2048);await rm(files[0]);await assert.rejects(cache.get(files[0]),{code:'ENOENT'});cache.clear();assert.equal(cache.stats().estimatedWeight,0);
});
