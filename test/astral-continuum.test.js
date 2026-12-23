import test from 'node:test';
import assert from 'node:assert/strict';
import {createContinuum} from '../lib/astral-continuum.js';
const h=(id,similarity=.85)=>({id,digest:id,similarity,rank:1,score:9});
test('Continuum reuses unchanged current cues, ranks new details and forgets absent cues',async()=>{
 const calls=[],index=[];
 const prepare=lane=>async(q,docs)=>{assert.equal(docs,index);calls.push([lane,q]);return {query:q,hits:[h(q)],ranked:[h(q)]}};
 const c=createContinuum({index,preparePrimary:prepare('primary'),prepareBackground:prepare('background')});
 const a=await c.prepare('compiled one',{sceneKey:'branch:day:room',primary:'first',background:['room','old detail']});
 assert.deepEqual(a.foregroundIds,['first']);
 const b=await c.prepare('compiled two',{sceneKey:'branch:day:room',primary:'second',background:['room','new detail']});
 assert.equal(b.query,'compiled two');
 assert.deepEqual(b.foregroundIds,['second']);
 assert.deepEqual(new Set(b.backgroundIds),new Set(['room','new detail']));
 assert(!b.hits.some(x=>x.id==='old detail'||x.id==='first'));
 assert.equal(c.stats().hits,1);assert.equal(c.stats().primaryCalls,2);assert.equal(c.stats().backgroundCalls,3);
 await c.prepare('swipe',{sceneKey:'branch:day:room',primary:'second',background:['room','new detail']});
 assert.equal(c.stats().hits,4);assert.equal(calls.length,5);
 await c.prepare('branch',{sceneKey:'other:day:room',primary:'second',background:['room']});
 assert.equal(calls.length,7);
 await c.prepare('shift',{sceneKey:'other:day:room',primary:'second',background:['room'],discontinuity:true});
 assert.equal(calls.length,9);
});
test('Continuum bounds background admissions, keeps primary independent, and retries failures',async()=>{
 let failed=false;
 const c=createContinuum({index:[],preparePrimary:async q=>({query:q,hits:[h('foreground',.77)]}),prepareBackground:async q=>{
  if(q==='retry'&&!failed){failed=true;throw Error('temporary');}
  return {query:q,hits:[h('foreground',.99),h(q,.98),h(q+'2',.97),h(q+'3',.96)]};
 }});
 await assert.rejects(c.prepare('x',{sceneKey:'a',primary:'current',background:['retry']}),/temporary/);
 const result=await c.prepare('y',{sceneKey:'a',primary:'current',background:['retry','other','third']});
 assert.equal(result.hits.find(x=>x.id==='foreground').foreground,true);
 assert.equal(result.hits.find(x=>x.id==='foreground').similarity,.77);
 assert.equal(result.backgroundCount,3);
 assert(result.hits.filter(x=>!x.foreground).every(x=>x.score<=4));
});
test('Continuum does not reuse unknown scene identity and rejects old outstanding results',async()=>{
 let calls=0,release;
 const c=createContinuum({index:[],preparePrimary:async q=>{calls++;if(q==='slow')await new Promise(r=>{release=r});return {query:q,hits:[h(q)]}}});
 await c.prepare('a',{primary:'same'});await c.prepare('b',{primary:'same'});
 assert.equal(calls,2);
 const pending=c.prepare('old',{sceneKey:'old',primary:'slow'});
 await Promise.resolve();await Promise.resolve();
 const next=await c.prepare('new',{sceneKey:'new',primary:'fresh'});
 assert.deepEqual(next.foregroundIds,['fresh']);release();
 await assert.rejects(pending,/scope changed/);
});
