import test from 'node:test';
import assert from 'node:assert/strict';
import {checkpointHistory,pushCheckpoint,captureFormat,restoreFormat} from '../public/settings-checkpoints.js';
import {formatDefaults,formatScope} from '../public/roleplay-format.js';

test('a legacy checkpoint is read without a write, three manual slots rotate independently of restore',()=>{
 const old={saved:{n:1},previous:{n:0}},before=structuredClone(old);
 assert.deepEqual(checkpointHistory(old),[old.saved]);
 const second=pushCheckpoint(old,{n:2}),third=pushCheckpoint(second,{n:3});
 assert.deepEqual(checkpointHistory(third).map(v=>v.n),[3,2,1]);
 assert.deepEqual(third.previous,{n:0});
 const restore={...third,previous:{n:99}},fourth=pushCheckpoint(restore,{n:4});
 assert.deepEqual(checkpointHistory(restore).map(v=>v.n),[3,2,1]);
 assert.deepEqual(checkpointHistory(fourth).map(v=>v.n),[4,3,2]);assert.equal(fourth.previous.n,99);
 assert.deepEqual(old,before);
});

test('restore applies exact switches, missing rows, factory and edited texts and custom order to a copy only',()=>{
 const scope=formatScope('a',1),other=formatScope('b',1),second=formatScope('a',2);
 const record={shared:{preset:'a'},presets:[{id:'a',preset:{prompt_order:[{character_id:1},{character_id:2}]}}]};
 const config={revision:7,states:{[scope]:{format:false},[second]:{reminder:null},[other]:{reminder:false}},positions:{[scope]:{format:2,reminder:2,reminderFirst:true},[other]:{format:3}},texts:{format:'custom {{user}}'}};
 record.format=captureFormat(record,config);
 assert.deepEqual(record.format.orders[scope].states,{format:false,reminder:true});
 assert.equal(record.format.texts.reminder,formatDefaults.reminder);
 const target=formatScope('restored',1),t2=formatScope('restored',2),mapping=new Map([['a','restored']]);
 const current={revision:12,texts:{reminder:'edited'},positions:{[other]:{format:1}},states:{[other]:{format:false}}};
 const restored=restoreFormat(record,current,mapping);
 assert.deepEqual(restored,{revision:12,texts:config.texts,positions:{...current.positions,[target]:config.positions[scope]},states:{...current.states,[target]:{format:false},[t2]:{reminder:null}}});
 assert.equal(current.texts.reminder,'edited');assert.equal(restored.states[scope],undefined);
});

test('old and partial checkpoints leave absent built-ins absent, including minimal scope and subsequent snapshots',()=>{
 const key=formatScope(null),record={presets:[],shared:null,local:null};
 const config={revision:1,texts:{reminder:'stay'},positions:{[key]:{format:1}},states:{}};
 const restored=restoreFormat(record,config,new Map());
 assert.deepEqual(restored.states[key],{format:null,reminder:null});
 assert.deepEqual(restored.texts,config.texts);assert.deepEqual(restored.positions,{});
 const snapshot=captureFormat(record,restored);
 assert.deepEqual(snapshot.texts,{});
 assert.deepEqual(restoreFormat({...record,format:snapshot},config,new Map()),restored);
 const partial={orders:{[key]:{states:{format:false}}},texts:{format:'only'}};
 const patched=restoreFormat({...record,format:partial},config,new Map());
 assert.deepEqual(patched.states[key],{format:false,reminder:null});
 assert.deepEqual(patched.texts,{format:'only',reminder:'stay'});
});
