import test from 'node:test';
import assert from 'node:assert/strict';
import {orbitTokenLayers,memoryHandLabel,contextLayerTotals,isMemoryInstructionSource} from '../public/context-meter-core.js';

test('Orbit separates fixed guidance from budgeted hand without losing any text tokens',()=>{
 const t={layers:{instructions:17179,history:24168,memory:24319,draft:0},blocks:[{source:'memory:echoes-instruction',group:'memory',tokens:282},{source:'memory:divergence-instruction',group:'memory',tokens:66},{source:'memory:archive-hand',group:'memory',tokens:53},{source:'memory:verified',group:'memory',tokens:19997},{source:'memory:world-pulse',group:'memory',tokens:3921}]};
 const next=orbitTokenLayers(t,{memoryBudget:{configured:24000,delivered:23989}});
 assert.equal(next.memory,23971);assert.equal(next.instructions,17179);assert.equal(next.memoryInstructions,348);
 assert.equal(Object.values(next).reduce((a,b)=>a+b,0),Object.values(t.layers).reduce((a,b)=>a+b,0));
 assert.equal(t.layers.memory,24319);assert.equal(orbitTokenLayers(t,{}).memoryInstructions,348);
});
test('Orbit reports selected archive cards, not zero whole volumes',()=>{
 assert.equal(memoryHandLabel({archiveSelected:9,archiveCandidates:24,protectedSelected:18,protectedCandidates:48}),'Карточки архива: 9 / 24');
 assert.equal(memoryHandLabel({archiveSelected:25,archiveCandidates:24,protectedSelected:18,protectedCandidates:48}),null);
 assert.equal(memoryHandLabel(null),null);
});
test('fallback layer totals include Psyche exactly once',()=>{
 assert.equal(contextLayerTotals({archive:1,verified:2,summary:0,recall:3,history:4,other:5,worldPulse:6,psyche:7}).memory,19);
});

test('Orbit counts every standalone instruction from trace, not hints or mixed memory data',()=>{
 const sources=['recap','profile','nomina','echoes','psyche','divergence','narrative','layer-identity'].map(x=>'memory:'+x+'-instruction');
 const blocks=[...sources.map(source=>({source,group:'memory',tokens:10})),...['memory:profile-hints','memory:psyche-marker-hints','memory:branch-boundary','memory:temporal-reference','memory:verified'].map(source=>({source,group:'memory',tokens:7})),{source:'memory:summary',group:'memory',tokens:21}];
 const layers={instructions:50,history:60,memory:136,draft:5};
 assert.deepEqual(orbitTokenLayers({blocks,layers},{memoryBudget:{}}),{instructions:50,history:60,memory:35,draft:5,memoryInstructions:80,summary:21});
 assert.deepEqual(orbitTokenLayers({blocks,layers},{}),{instructions:50,history:60,memory:56,draft:5,memoryInstructions:80});
 assert.equal(isMemoryInstructionSource('memory:verified'),false);
 assert.equal(orbitTokenLayers({layers},{}).memoryInstructions,undefined);
});
test('Orbit compiler fallback is a disjoint subdivision and historical snapshots stay unknown',()=>{
 const layers={archive:1,verified:2,summary:0,recall:3,history:4,other:100,worldPulse:6,psyche:7};
 const before=contextLayerTotals(layers);
 assert.equal(before.memoryInstructions,undefined);
 const after=contextLayerTotals(layers,{memoryInstructionTokens:60,memoryHintTokens:10});
 assert.deepEqual(after,{instructions:30,history:4,memory:29,draft:0,memoryInstructions:60});
 assert.equal(Object.values(after).reduce((a,b)=>a+b,0),Object.values(before).reduce((a,b)=>a+b,0));
 assert.equal(contextLayerTotals(layers,{memoryInstructionTokens:101}).memoryInstructions,undefined);
});

test('stored volumes, assembled epochs, whole archive blocks and selected cards coexist',async()=>{
 const {archiveInventory,archiveOverviewRows}=await import('../public/context-meter-core.js');
 const state={volumes:[{id:'a'},{id:'b'},{id:'c'}],epochs:[{id:'e1',volumes:['a','b'],distillation:{text:'Epoch'}},{id:'e2',volumes:['c'],distillationDraft:{text:'Draft'}}]};
 const inventory=archiveInventory(state);assert.deepEqual(inventory,{volumes:3,epochs:2,distilled:1});
 const budget={archiveInventory:inventory,archiveApplied:{epochs:0,volumes:0},memoryHand:{archiveSelected:0,archiveCandidates:10,protectedSelected:0,protectedCandidates:0}};
 assert.deepEqual(archiveOverviewRows(budget).map(r=>[r.label,r.value]),[['Тома · сохранено','3'],['Эпохи · сжато / собрано','1 / 2'],['Архивные блоки в контексте','0 эпох · 0 томов'],['Карточки · вошло / доступно','0 / 10']]);
 assert.equal(archiveOverviewRows(budget,{blocked:true}).length,2);
 assert.deepEqual(archiveOverviewRows({archiveApplied:{epochs:2,volumes:0}}).map(r=>r.value),['2 эпохи · 0 томов']);
 assert.equal(archiveInventory({}),null);
});
