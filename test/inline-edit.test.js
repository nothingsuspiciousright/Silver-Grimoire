import test from 'node:test';
import assert from 'node:assert/strict';
import {eraseRange} from '../public/reader-core.js';
test('exact raw selection distinguishes duplicates, formatted ambiguous matches fail closed',()=>{
 assert.deepEqual(eraseRange('one one','one','one one',4,true),{start:4,end:7});
 assert.equal(eraseRange('one one','one','one',0),null);
 assert.deepEqual(eraseRange('<ru>Hello world</ru>','world','Hello world',6),{start:10,end:15});
 assert.equal(eraseRange('a⠀b','a b','a b',0),null);
 assert.equal(eraseRange('only','only','only',0,true),null);
 assert.equal(eraseRange('text','bad','text',0,true),null);
});
