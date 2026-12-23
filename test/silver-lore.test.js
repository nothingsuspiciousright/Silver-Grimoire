import test from 'node:test';
import assert from 'node:assert/strict';
import {activateSilverLore} from '../lib/silver-lore.js';
import {parseDecorators,parseRegexFromString} from '../lib/silver-lore-engine.js';

const entry=(uid,key,content,extra={})=>({uid,key:Array.isArray(key)?key:[key],content,order:100,...extra});
const book=(id,entries,scope='chat')=>({id,scope,payload:{entries}});
const history=(...messages)=>messages.map(content=>({role:'user',content,name:'Alice'}));
const settings={scanDepth:8,loreRecursive:false,loreRecursionSteps:8,loreBudget:1000,loreClock:1};
const run=(books,messages=[],overrides={})=>activateSilverLore(books,history(...messages),{...settings,...overrides},'fixture',new Set(),s=>s.length);
const ids=r=>r.active.map(x=>x.rec.source).sort();
const effects=r=>[...r.effects,...r.nextEffects];

test('original selective logic, regex keys, case and whole words',()=>{
 const entries=[0,1,2,3].map(i=>entry(i,'moon','logic '+i,{selective:true,selectiveLogic:i,keysecondary:['red','blue']}));
 entries.push(entry(4,'/m[o]+n/i','regex'),entry(5,'MOON','case',{caseSensitive:true}),entry(6,'oo','whole',{matchWholeWords:true}));
 assert.deepEqual(ids(run([book('a',entries)],['moon red'])),['lore:a:0','lore:a:1','lore:a:4']);
 assert.equal(parseRegexFromString('/moon/i').test('MOON'),true);
 assert.equal(parseRegexFromString('/moon/invalid'),null);
});
test('decorators, recursive scan and recursion exclusion',()=>{
 const b=book('a',[entry(1,'moon','star'),entry(2,'star','night'),entry(3,'star','excluded',{excludeRecursion:true}),entry(4,'none','@@activate\nforced'),entry(5,'moon','@@dont_activate\nblocked'),entry(6,'moon','seed',{preventRecursion:true}),entry(7,'seed','must not appear')]);
 const r=run([b],['moon'],{loreRecursive:true});
 assert.deepEqual(ids(r),['lore:a:1','lore:a:2','lore:a:4','lore:a:6']);
 assert.deepEqual(parseDecorators('@@activate\nforced'),[['@@activate'],'forced']);
 assert.equal(r.active.find(x=>x.rec.source==='lore:a:4').content,'forced');
 assert.equal(r.loops>1,true);
});
test('depth, minimum activations and scan injections',()=>{
 const b=book('a',[entry(1,'old','old lore'),entry(2,'description','persona lore',{matchPersonaDescription:true}),entry(3,'summary','summary lore'),entry(4,'{{char}}','macro lore')]);
 assert.deepEqual(ids(run([b],['old','new'],{scanDepth:1})),[]);
 assert.deepEqual(ids(run([b],['old','new'],{scanDepth:1,loreMinActivations:1,loreRecursionSteps:0})),['lore:a:1']);
 assert.deepEqual(ids(run([b],['Alice'],{loreScanData:{matchPersonaDescription:'description'},summaryScan:'summary',loreMacroEnv:{char:'Alice'}})),['lore:a:2','lore:a:3','lore:a:4']);
});
test('sticky, cooldown and delay are scoped to book and clock; preview is immutable',()=>{
 const a=entry(1,'moon','lore A',{sticky:3,cooldown:3,group:'scene'});
 const b=entry(1,'moon','lore A',{sticky:3,cooldown:3,group:'scene'});
 const first=run([book('a',[a])],['moon'],{loreClock:1});
 const saved=effects(first);const copy=JSON.stringify(saved);
 assert.equal(saved.length,1);
 assert.equal(saved.some(x=>x.phase==='sticky'&&x.end===4),true);
 const legacy=[...saved,{...saved[0],phase:'cooldown',end:4}];
 assert.deepEqual(effects(run([book('a',[a])],['nothing'],{loreClock:2,loreEffects:legacy})).map(x=>x.phase),['sticky']);
 const sticky=run([book('a',[a]),book('b',[b])],['nothing'],{loreClock:2,loreEffects:saved});
 assert.deepEqual(ids(sticky),['lore:a:1']);
 assert.equal(JSON.stringify(saved),copy);
 const cool=run([book('a',[a])],['moon'],{loreClock:4,loreEffects:effects(sticky)});
 assert.deepEqual(ids(cool),[]);
 assert.equal(effects(cool).some(x=>x.phase==='cooldown'&&x.end===7),true);
 assert.deepEqual(ids(run([book('a',[a])],['moon'],{loreClock:7,loreEffects:effects(cool)})),['lore:a:1']);
 assert.deepEqual(ids(run([book('a',[{...a,content:'edited'}])],['nothing'],{loreClock:2,loreEffects:saved})),[]);
 assert.deepEqual(ids(run([book('a',[entry(3,'moon','delayed',{delay:10})])],['moon'],{loreClock:9})),[]);
 assert.deepEqual(ids(run([book('a',[entry(3,'moon','delayed',{delay:10})])],['moon'],{loreClock:10})),['lore:a:3']);
});
test('groups, priorities, probability and scope strategy',()=>{
 const group=book('a',[entry(1,'moon','one',{group:'g',groupWeight:100}),entry(2,'moon','two',{group:'g',groupOverride:true}),entry(3,'moon','never',{useProbability:true,probability:0})]);
 assert.deepEqual(ids(run([group],['moon'])),['lore:a:2']);
 const weighted=book('a',[entry(1,['moon','star'],'high score',{group:'g'}),entry(2,'moon','low score',{group:'g'})]);
 assert.deepEqual(ids(run([weighted],['moon star'],{loreGroupScoring:true})),['lore:a:1']);
 const global=book('g',[entry(1,'moon','ggg',{order:1000})],'global'),char=book('c',[entry(1,'moon','ccc')],'character');
 assert.deepEqual(ids(run([global,char],['moon'],{loreBudget:5,loreStrategy:1})),['lore:c:1']);
 assert.deepEqual(ids(run([global,char],['moon'],{loreBudget:5,loreStrategy:2})),['lore:g:1']);
});
test('budget, duplicate delivery, ignoreBudget and positions',()=>{
 const r=run([book('a',[entry(1,'moon','same',{order:300}),entry(2,'moon','same',{order:200,sticky:10}),entry(3,'moon','tiny',{order:100}),entry(4,'moon','ignored budget',{order:0,ignoreBudget:true})])],['moon'],{loreBudget:11});
 assert.deepEqual(ids(r),['lore:a:1','lore:a:3','lore:a:4']);
 assert.equal(r.trace.find(x=>x.source==='lore:a:2').duplicateOf,'lore:a:1');
 assert.equal(effects(r).some(x=>x.source==='lore:a:2'),false);
 const places=run([book('a',Array.from({length:8},(_,i)=>entry(i,'moon','same',{position:i,depth:7,role:1,outletName:'test'})))],['moon']);
 assert.equal(places.active.length,8);
 assert.equal(places.active.find(x=>x.pos==='depth').depth,7);
 assert.equal(places.active.find(x=>x.pos==='depth').role,'user');
});
test('generation and explicit character filters',()=>{
 const b=book('a',[entry(1,'moon','normal',{triggers:['normal']}),entry(2,'moon','swipe',{triggers:['swipe']}),entry(3,'moon','only Alice',{characterFilter:{names:['Alice.png'],tags:['tag'],isExclude:false}})]);
 assert.deepEqual(ids(run([b],['moon'],{generationType:'swipe',loreCharacter:{filename:'Alice.png',tagIds:['tag']}})),['lore:a:2','lore:a:3']);
 assert.deepEqual(ids(run([b],['moon'],{generationType:'normal',loreCharacter:{filename:'Bob.png',tagIds:['tag']}})),['lore:a:1']);
});
