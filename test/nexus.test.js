import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from '../public/silly-eventemitter.js';
import {createGenerationLifecycle,event_types,nexus_events,createRevisionPublisher,revisionNotice} from '../public/nexus.js';

// Upstream emitter reads the browser's eventTracing setting.
if(!globalThis.localStorage)Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>null}});
const context={story:'story-a',revision:4,mode:'send',model:'fixture',stream:true,swipe:false};

test('upstream event emitter awaits listeners in registration order and supports priority',async()=>{
 const bus=new EventEmitter(),calls=[];
 const last=()=>calls.push('last');
 bus.on('example',async()=>{await Promise.resolve();calls.push('middle')});
 bus.on('example',last);
 bus.makeFirst('example',()=>calls.push('first'));
 bus.makeLast('example',last);
 await bus.emit('example');
 assert.deepEqual(calls,['first','middle','last']);
 bus.removeListener('example',last);
 calls.length=0;await bus.emit('example');
 assert.deepEqual(calls,['first','middle']);
});

test('upstream startup events replay to late subscribers',async()=>{
 const bus=new EventEmitter([event_types.APP_READY]);
 await bus.emit(event_types.APP_READY,'ready');
 let actual;bus.on(event_types.APP_READY,v=>actual=v);
 assert.equal(actual,'ready');
});

test('generation lifecycle orders preparation, real stream, commit and settlement exactly once',async()=>{
 const bus=new EventEmitter(),calls=[];
 for(const key of [event_types.GENERATION_STARTED,nexus_events.PROMPT_PREPARED,event_types.STREAM_TOKEN_RECEIVED,nexus_events.GENERATION_COMMITTED,event_types.GENERATION_ENDED,nexus_events.GENERATION_SETTLED]){
  bus.on(key,(...args)=>calls.push([key,args]));
 }
 const run=createGenerationLifecycle(context,bus);
 await run.start();await run.start();
 await run.prepared({estimated:42});
 await run.token('Луна');await run.token('Луна взошла');
 await run.commit({revision:5,model:'fixture'});await run.commit({revision:5});
 await run.finish({adopted:true,savedRevision:5,messageCount:7});await run.finish();
 assert.deepEqual(calls.map(c=>c[0]),[event_types.GENERATION_STARTED,nexus_events.PROMPT_PREPARED,event_types.STREAM_TOKEN_RECEIVED,event_types.STREAM_TOKEN_RECEIVED,nexus_events.GENERATION_COMMITTED,event_types.GENERATION_ENDED,nexus_events.GENERATION_SETTLED]);
 assert.equal(calls[3][1][0],'Луна взошла');
 assert.equal(calls.at(-1)[1][0].outcome,'committed');
 assert.equal(calls.at(-1)[1][0].savedRevision,5);
 assert.equal(calls.at(-1)[1][0].adopted,true);
});

test('stopped, failed, nonstream and committed-but-not-adopted runs remain distinct',async()=>{
 const bus=new EventEmitter(),outcomes=[],stops=[],tokens=[];
 bus.on(nexus_events.GENERATION_SETTLED,v=>outcomes.push(v));
 bus.on(event_types.GENERATION_STOPPED,()=>stops.push(true));
 bus.on(event_types.STREAM_TOKEN_RECEIVED,v=>tokens.push(v));
 const a=createGenerationLifecycle(context,bus);await a.start();await a.finish({stopped:true});
 const b=createGenerationLifecycle({...context,story:'story-b',stream:false},bus);await b.start();await b.token('complete');await b.finish();
 const c=createGenerationLifecycle(context,bus);await c.start();await c.commit({revision:5});await c.finish({stopped:true,savedRevision:5});
 assert.deepEqual(outcomes.map(v=>[v.story,v.outcome,v.adopted]),[['story-a','stopped',false],['story-b','failed',false],['story-a','committed',false]]);
 assert.equal(stops.length,1);assert.deepEqual(tokens,[]);
});

test('confirmed mutations are ordered, deduplicated, and distinct from UI adoption',async()=>{
 const bus=new EventEmitter(),publisher=createRevisionPublisher(bus),calls=[];
 for(const type of [nexus_events.REVISION_COMMITTED,event_types.MESSAGE_SENT,event_types.MESSAGE_RECEIVED,nexus_events.HISTORY_CHANGED,nexus_events.MEMORY_CHANGED,nexus_events.REVISION_ADOPTED,nexus_events.STORY_IDLE])bus.on(type,(...args)=>calls.push([type,...args]));
 const a={id:'a',revision:4,messages:5,rowIds:['a','b','c','d','e']},b={id:'a',revision:5,messages:7};
 assert.equal(await publisher.committed(a,b,{op:'generated',mode:'send',text:'private',key:'secret'}),true);
 assert.equal(await publisher.committed(a,b,{op:'generated',mode:'send'}),false);
 await publisher.adopted(b,4);await publisher.idle(b);
 assert.deepEqual(calls.map(x=>x[0]),[nexus_events.REVISION_COMMITTED,event_types.MESSAGE_SENT,event_types.MESSAGE_RECEIVED,nexus_events.HISTORY_CHANGED,nexus_events.MEMORY_CHANGED,nexus_events.REVISION_ADOPTED,nexus_events.STORY_IDLE]);
 assert.equal(calls[1][1],5);assert.equal(calls[2][1],6);
 assert.equal(calls[0][1].revision,5);assert.equal(Object.isFrozen(calls[0][1]),true);
 assert.equal(JSON.stringify(calls).includes('private'),false);assert.equal(JSON.stringify(calls).includes('secret'),false);
});
test('edit, swipe and deletion resolve original message index; unknown or stale commits are ignored',async()=>{
 const bus=new EventEmitter(),publisher=createRevisionPublisher(bus),calls=[];
 for(const type of [event_types.MESSAGE_EDITED,event_types.MESSAGE_UPDATED,event_types.MESSAGE_SWIPED,event_types.MESSAGE_DELETED])bus.on(type,i=>calls.push([type,i]));
 const a={id:'a',revision:1,messages:3,rowIds:['a','b','c']};
 assert.equal(await publisher.committed(a,{...a,revision:2},{op:'edit',message:'b'}),true);
 assert.equal(await publisher.committed({...a,revision:2},{...a,revision:3},{op:'select',message:'c'}),true);
 assert.equal(await publisher.committed({...a,revision:3},{...a,revision:4,messages:2},{op:'delete',message:'a'}),true);
 assert.deepEqual(calls,[[event_types.MESSAGE_EDITED,1],[event_types.MESSAGE_UPDATED,1],[event_types.MESSAGE_SWIPED,2],[event_types.MESSAGE_DELETED,0]]);
 assert.equal(revisionNotice(a,a,{op:'edit'}),null);
 assert.equal(revisionNotice(a,{...a,revision:2},{op:'unknown'}),null);
 assert.equal(revisionNotice(a,{...a,id:'b',revision:2},{op:'edit'}),null);
 assert.equal(await publisher.committed(a,{...a,revision:2},{op:'edit'}),false);
});
test('branch and memory events do not imply fabricated message edits',async()=>{
 const bus=new EventEmitter(),publisher=createRevisionPublisher(bus),calls=[];
 for(const type of [event_types.CHAT_CREATED,event_types.MESSAGE_UPDATED,nexus_events.MEMORY_CHANGED,nexus_events.SETTINGS_CHANGED])bus.on(type,(...args)=>calls.push([type,...args]));
 const a={id:'a',revision:7,messages:9};
 await publisher.committed(a,{id:'b',revision:0,messages:3},{op:'branch'});
 await publisher.committed(a,{...a,revision:8},{op:'memory'});
 assert.deepEqual(calls.map(x=>x[0]),[event_types.CHAT_CREATED,nexus_events.MEMORY_CHANGED,nexus_events.MEMORY_CHANGED,nexus_events.SETTINGS_CHANGED]);
 assert.equal(calls[0][2].parentStory,'a');assert.equal(calls[2][1].historyChanged,false);
});
