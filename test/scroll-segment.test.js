import test from 'node:test';import assert from 'node:assert/strict';import {prefixHeights,windowFor,scrollSegment,rowAt} from '../public/reader-core.js';
test('segmented jumps retain logical coordinates and bounded physical height',()=>{const p=prefixHeights(Array(20000).fill(13000));let origin=0;for(const i of [0,1,100,15000,19999,1000,0]){const s=scrollSegment(p,800,p[i],origin);assert.equal(s.origin+s.local,p[i]);assert.equal(rowAt(p,s.top),i);assert(s.height<=2000800);origin=s.origin}});
test('rebase forward and backward without changing logical top',()=>{const p=prefixHeights(Array(10000).fill(520));let s=scrollSegment(p,800,1950000,0);assert(s.origin>0);assert.equal(s.origin+s.local,1950000);s=scrollSegment(p,800,s.origin+20,s.origin);assert.equal(s.origin+s.local,s.top);assert(s.local>=0&&s.local<=s.span)});
test('last card can align; tall last card can be read to bottom',()=>{const p=prefixHeights([100,100,3000]);const a=scrollSegment(p,800,p[2]);assert.equal(a.top,200);assert.equal(a.maxTop,2400);assert.equal(scrollSegment(p,800,1e9).top,2400)});
test('visible range wins over overscan',()=>{const p=prefixHeights(Array(200).fill(56));for(const top of [0,123,5000,10500]){const [a,b]=windowFor(p,top,920,900,40);assert(a<=rowAt(p,top));assert(b>rowAt(p,top+919));assert(b-a<=40)}});
test('extreme viewport renders all visible rows even if ordinary cap exceeded',()=>{const p=prefixHeights(Array(200).fill(56));const [a,b]=windowFor(p,1000,4000);assert(a<=rowAt(p,1000)&&b>rowAt(p,4999));assert(b-a>40)});

test('short last row never adds a viewport of fake trailing scroll',()=>{
 for(const viewport of [430,800,932,1200]){const p=prefixHeights([200,300,120]);const s=scrollSegment(p,viewport,1e9);assert.equal(s.maxTop,Math.max(0,620-viewport));assert.equal(s.top,s.maxTop);assert.equal(s.height,Math.max(viewport,620));}
 const p=prefixHeights([...Array(10000).fill(520),100]);const s=scrollSegment(p,932,1e12);assert.equal(s.origin+s.local,p.at(-1)-932);assert.equal(s.height,s.span+932);assert(s.segmented);
});
