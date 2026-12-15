import test from 'node:test';
import assert from 'node:assert/strict';
import {orbitTokenLayers,memoryHandLabel,contextLayerTotals} from '../public/context-meter-core.js';

test('Orbit separates fixed guidance from budgeted hand without losing any text tokens',()=>{
 const t={layers:{instructions:17179,history:24168,memory:24319,draft:0},blocks:[{source:'memory:echoes-instruction',group:'memory',tokens:282},{source:'memory:divergence-instruction',group:'memory',tokens:66},{source:'memory:archive-hand',group:'memory',tokens:53},{source:'memory:verified',group:'memory',tokens:19997},{source:'memory:world-pulse',group:'memory',tokens:3921}]};
 const next=orbitTokenLayers(t,{memoryBudget:{configured:24000,delivered:23989}});
 assert.equal(next.memory,23971);assert.equal(next.instructions,17527);
 assert.equal(Object.values(next).reduce((a,b)=>a+b,0),Object.values(t.layers).reduce((a,b)=>a+b,0));
 assert.equal(t.layers.memory,24319);assert.equal(orbitTokenLayers(t,{}),t.layers);
});
test('Orbit reports selected archive cards, not zero whole volumes',()=>{
 assert.equal(memoryHandLabel({archiveSelected:9,archiveCandidates:24,protectedSelected:18,protectedCandidates:48}),'Карточки архива: 9 / 24');
 assert.equal(memoryHandLabel({archiveSelected:25,archiveCandidates:24,protectedSelected:18,protectedCandidates:48}),null);
 assert.equal(memoryHandLabel(null),null);
});
test('fallback layer totals include Psyche exactly once',()=>{
 assert.equal(contextLayerTotals({archive:1,verified:2,summary:0,recall:3,history:4,other:5,worldPulse:6,psyche:7}).memory,19);
});
