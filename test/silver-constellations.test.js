import test from 'node:test';
import assert from 'node:assert/strict';
import {createExtensionRegistry,validateManifest} from '../public/constellations-core.js';
const manifest=(id,order,dependencies=[])=>({id,display_name:id,loading_order:order,dependencies,defaultEnabled:true});
const fixture=()=>{const data=new Map(),listeners=new Map();return {storage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},listeners,bus:{on:(k,v)=>{if(!listeners.has(k))listeners.set(k,new Set());listeners.get(k).add(v)},removeListener:(k,v)=>listeners.get(k)?.delete(v)}}};
test('manifest order, dependency activation, disable cleanup and persistent preferences',async()=>{
 const f=fixture(),r=createExtensionRegistry(f),events=[];
 r.register(manifest('dependent',10,['base']),api=>{events.push('dependent');api.on('event',()=>{});return ()=>events.push('stop dependent')});
 r.register(manifest('base',20),()=>{events.push('base');return ()=>events.push('stop base')});
 r.register(manifest('first',0),()=>events.push('first'));
 await r.initialize();assert.deepEqual(events,['first','base','dependent']);
 await r.initialize();assert.equal(events.length,3);
 assert.deepEqual(r.list().map(x=>x.id),['first','dependent','base']);
 assert.equal(f.listeners.get('event').size,1);
 await r.setEnabled('base',false);assert.deepEqual(events.slice(-2),['stop dependent','stop base']);
 assert.equal(f.listeners.get('event').size,0);assert.equal(r.list().find(x=>x.id==='dependent').active,false);
 await r.setEnabled('base',true);assert.deepEqual(events.slice(-2),['base','dependent']);
});
test('dependency cycles and activation failures stay visible',async()=>{
 const r=createExtensionRegistry(fixture());
 r.register(manifest('a',1,['b']),()=>{});r.register(manifest('b',2,['a']),()=>{});
 r.register(manifest('failed',3),()=>{throw Error('fixture')});
 r.register(manifest('child',4,['failed']),()=>{throw Error('must not run')});
 await r.initialize();assert(r.list().every(x=>!x.active&&x.error));
 assert.throws(()=>validateManifest(manifest('bad/id',1)));
});
test('interceptors run in original manifest order, can cancel, and do not mutate input',async()=>{
 const r=createExtensionRegistry(fixture()),events=[],input={story:'fixture',revision:1};
 r.register(manifest('late',30),api=>api.setGenerationInterceptor(()=>events.push('late')));
 r.register(manifest('early',10),api=>api.setGenerationInterceptor((s,_,abort)=>{events.push('early');assert(Object.isFrozen(s));abort(false)}));
 r.register(manifest('stop',20),api=>api.setGenerationInterceptor((_,size,abort,type)=>{assert.equal(size,2048);assert.equal(type,'send');events.push('stop');abort(true)}));
 await r.initialize();
 assert.equal(await r.runInterceptors(input,2048,'send',new AbortController().signal),true);
 assert.deepEqual(events,['early','stop']);assert.deepEqual(input,{story:'fixture',revision:1});
});
test('extension settings round trip and remain isolated',async()=>{
 const f=fixture(),r=createExtensionRegistry(f);let a,b;
 r.register(manifest('alpha',1),api=>{a=api;api.saveSettings({value:42})});
 r.register(manifest('beta',2),api=>{b=api});
 await r.initialize();assert.deepEqual(a.getSettings(),{value:42});assert.deepEqual(b.getSettings(),{});
 const copy=a.getSettings();copy.value=0;assert.equal(a.getSettings().value,42);
});
