import test from 'node:test';
import assert from 'node:assert/strict';
import {createAuditPreparationCache,auditCacheKey,preparationWeight} from '../lib/audit-preparation-cache.js';
test('audit preparation cache is bounded, LRU and keyed by exact input',()=>{
 const c=createAuditPreparationCache({maxBytes:12,maxEntries:2});
 c.set('a',1,5);c.set('b',2,5);assert.equal(c.get('a'),1);
 c.set('c',3,5);assert.equal(c.get('b'),null);assert.equal(c.get('a'),1);
 c.set('oversized',4,100);assert.equal(c.get('oversized'),null);assert.equal(c.stats().bytes,10);
 assert.notEqual(auditCacheKey(['story','hash1']),auditCacheKey(['story','hash2']));
 assert(preparationWeight({originals:new Map([[1,'source']])})>1024);
});
