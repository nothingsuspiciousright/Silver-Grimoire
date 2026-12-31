import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createNarrative} from '../lib/narrative-store.js';
import {createLibrary} from '../lib/library-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createSpectrum} from '../lib/spectrum-store.js';
import {compilerMemoryView} from '../lib/infinite-ledger.js';

test('compiler memory view preserves actual prompt, permissions and pinned source checks, omits only panel work',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-compiler-view-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity);
 let v=await n.create({title:'Compiler view',text:'<ru>Ada privately reads the sealed letter.</ru><en>Ada read the letter.</en>'});
 const id=v.id;
 for(const text of ['What is the letter?', '<ru>They went into the garden.</ru><en>They went into the garden.</en>','A new scene'])v=await n.mutate(id,{revision:v.revision,op:'append',text});
 const act=async action=>{v=await n.mutate(id,{revision:v.revision,op:'memory',action});return (await n.memory(id,v.revision)).memory};
 await act({type:'settings',mode:'chronicle',recent:1,budget:16000});
 let m=await act({type:'volume-draft',from:1,to:2,title:'Earlier'});
 await act({type:'volume-apply',id:m.draft.id});
 m=await act({type:'candidate',message:1,kind:'genesis',text:'Ada knows the sealed letter.',quote:'Ada privately reads the sealed letter.',hidden:true,knows:['Ada']});
 await act({type:'approve',id:m.candidates[0].id});
 const full=await n.memory(id,v.revision),fast=await n.memory(id,v.revision,{compilerOnly:true});
 const {chronicleStatus:a,...before}=full.memory,{chronicleStatus:b,...after}=fast.memory;
 assert.deepEqual(compilerMemoryView(before),after);assert.deepEqual(fast.chronicleSettings,full.chronicleSettings);
 for(const key of ['liveState','volumeSignatures','evidencePlans','nominaPlan','resizePending']){assert(Object.hasOwn(full,key));assert(!Object.hasOwn(fast,key))}
 const originalRead=createSpectrum(root,{...n,memory:(id,revision)=>n.memory(id,revision)},identity),optimizedRead=createSpectrum(root,n,identity);
 t.after(()=>{originalRead.resetLinguistics();optimizedRead.resetLinguistics()});
 const args={story:id,revision:v.revision,draft:'Ada asks about the sealed letter.',settings:{context:48000,output:8000,recapOnly:true}};
 const first=await originalRead.preview(args),second=await optimizedRead.preview(args);
 assert.equal(first.blocked,false);assert.equal(second.blocked,false);
 assert.deepEqual(first.messages,second.messages);assert.deepEqual(first.trace,second.trace);assert.deepEqual(first.budget,second.budget);
 assert(second.messages.some(m=>m.content.includes('HIDDEN · KNOWS: Ada')));
 const again=await n.memory(id,v.revision);assert.deepEqual(again,full);
 const pinned=join(root,'stories',id,String(v.revision).padStart(10,'0')+'.json'),stored=JSON.parse(await readFile(pinned,'utf8'));
 const ref=stored.rows[0];await writeFile(join(root,'objects',ref.hash+'.json'),'changed');
 await assert.rejects(optimizedRead.preview(args),/checksum/);
});

test('pinned read does not accept invented revision and latest ignores unrelated filenames',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-pinned-view-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));const first=await n.create({title:'Pinned',text:'One'}),next=await n.mutate(first.id,{revision:first.revision,op:'append',text:'Two'});
 const dir=join(root,'stories',first.id);
 await writeFile(join(dir,'99999999999.json'),'not a revision');
 await writeFile(join(dir,'9999999999.json.tmp'),'not published');
 assert.equal((await n.snapshot(first.id)).revision,next.revision);assert.equal((await n.snapshot(first.id,0)).messages,1);
 for(const rev of [-1,1.5,9999999999,'../0000000000'])await assert.rejects(n.snapshot(first.id,rev),e=>e.status===404);
 await rm(join(dir,'0000000000.json'));await assert.rejects(n.snapshot(first.id,0),e=>e.status===404);
 assert.equal((await n.snapshot(first.id)).revision,next.revision);
});

test('a stopped compiler history read never continues to a later source',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-compiler-abort-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let v=await n.create({title:'Cancel history',text:'First'});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',text:'Second'});
 const ordinary=[];for await(const x of n.contextSelection(v.id,v.revision,{signal:null}))ordinary.push(x.row.mes);assert.deepEqual(ordinary,['First','Second']);
 const controller=new AbortController(),iterator=n.contextRows(v.id,v.revision,{signal:controller.signal});
 assert.equal((await iterator.next()).value.mes,'First');controller.abort();
 await assert.rejects(iterator.next(),{name:'AbortError'});
 await assert.rejects(n.memory(v.id,v.revision,{compilerOnly:true,signal:controller.signal}),{name:'AbortError'});
});
