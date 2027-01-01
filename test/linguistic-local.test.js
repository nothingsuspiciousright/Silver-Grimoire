import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalLinguistics,linguisticShard,linguisticHits} from '../lib/linguistic-local.js';
import {recallRank} from '../lib/stable-memory.js';
const fixtures={ru:{'фонарь':[1,[['1','n','lamp light',['фонарь','светильник'],['lantern']]]],'маяк':[1,[['2','n','coast beacon',['маяк'],['beacon']]]],'лук':[2,[['3','n','vegetable',['лук'],['onion']],['4','n','weapon',['лук'],['bow']]]]},en:{}};
function engine(){const reads=[];return {reads,engine:createLocalLinguistics({verifyInstall:false,readJSON:async path=>{reads.push(path);if(path==='manifest.json')return {schema:1,ruTerms:3,enTerms:0};const [l,id]=path.split('/');return Object.fromEntries(Object.entries(fixtures[l]).filter(([w])=>linguisticShard(w)+'.json'===id))},morph:async()=>w=>[{lemma:w==='фонарём'||w==='фонарем'?'фонарь':w,pos:'N',score:1}]})}}
test('missing private pack falls back without reading shards or loading morphology',async()=>{let calls=0;const e=createLocalLinguistics({readJSON:async()=>{calls++;throw Error('absent')},morph:async()=>{throw Error('must not run')}});const a=await e.prepare('фонарь');assert.equal(a.status.state,'not installed');assert.equal(calls,1);assert.deepEqual(a.anchors,[])});
test('lazy shard selection, lemma and cross-language independent retrieval',async()=>{const {engine:e,reads}=engine(),p=await e.prepare('фонарём маяк');assert.equal(p.status.morphology,'ready');assert(reads.length<=6);assert(p.anchors.some(a=>a.variants.some(v=>v.term==='lantern')));assert.equal(linguisticHits(p,'lantern near beacon').length,2);const hits=recallRank('фонарём маяк',[{id:'a',title:'Scene',text:'lantern near beacon'},{id:'b',title:'Scene',text:'lantern'}],[],p);assert.equal(hits[0].volume,'a');assert(!hits.some(x=>x.volume==='b'));assert.equal(hits[0].linguistic.length,2)});
test('ambiguous sense never emits unrelated translation without distinguishing context',async()=>{const {engine:e}=engine();const p=await e.prepare('лук');assert.deepEqual(p.anchors,[]);const q=await e.prepare('лук weapon');assert(q.anchors.some(a=>a.variants.some(v=>v.term==='bow')));assert(!q.anchors.some(a=>a.variants.some(v=>v.term==='onion')))});
test('episode recall uses prepared local senses only in the original clause',async()=>{
 const {episodeConstellations}=await import('../lib/episode-constellations.js');
 const {engine:e}=engine();
 const archive=[{id:'coast',episodeCard:true,sourceRanges:[[1,2]],f:{text:'The beacon and lantern went dark.'}}];
 const cue='фонарём маяк',prepared=await e.prepare(cue);
 const recall=(q,linguistic)=>episodeConstellations(archive,[],{cues:[q],linguistic}).episodes.has('coast');
 assert.equal(recall(cue,null),false);
 assert.equal(recall(cue,prepared),true);
 assert.equal(recall('маяк рядом с фонарём',prepared),false);
 assert.equal(recall('маяк',await e.prepare('маяк')),false);
});

test('dictionary cache seed is bounded metadata, validates paths, and reopens only a touched shard',async()=>{
 const original=engine();await original.engine.prepare('фонарём маяк');
 const seed=original.engine.snapshotShards();
 assert(seed.entries.length>0);assert(seed.entries.every(([path,size])=>/^(ru|en)\/[0-9a-f]{2}\.json$/.test(path)&&Number.isSafeInteger(size)));
 assert(!JSON.stringify(seed).includes('фонарь'));assert(!JSON.stringify(seed).includes('lantern'));
 const restored=engine();assert.equal(restored.engine.seedShards({...seed,entries:[['../private.json',2]]}),false);
 assert.equal(restored.engine.seedShards({...seed,entries:[...seed.entries,seed.entries[0]]}),false);
 assert.equal(restored.engine.seedShards(seed),true);assert.deepEqual(restored.reads,[]);
 const a=await original.engine.prepare('фонарём'),b=await restored.engine.prepare('фонарём');
 assert.deepEqual(b.anchors,a.anchors);assert.equal(b.status.attemptsThisQuery,a.status.attemptsThisQuery);
 assert(restored.reads.includes('ru/'+linguisticShard('фонарь')+'.json'));
});
