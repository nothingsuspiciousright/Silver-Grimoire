import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createSpectrum} from '../lib/spectrum-store.js';
async function setup(t){
 const root=await mkdtemp(join(tmpdir(),'memory-catalog-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const id=createIdentity(root),lib=createLibrary(root),n=createNarrative(root,lib,id),s=createSpectrum(root,n,id);
 return {n,s};
}
test('Psyche owner catalog uses verified volume sources, not permissions or stale swipes',async t=>{
 const {n}=await setup(t);
 const annotation='INTERIOR [BELIEF | owner: Ada | known: Ada]: Ada suspected the messenger.';
 const opening='<ru>Ada watched the messenger warily.</ru>\n<!--SC_MEMORY\n'+annotation+'\n-->\n<en><details closed><summary>recap</summary>Ada watched the messenger.</details></en>';
 let story=await n.create({title:'Psyche catalog fixture',text:opening});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'user',text:'Later.'});
 const mutate=async action=>{story=await n.mutate(story.id,{revision:story.revision,op:'memory',action});return (await n.memory(story.id,story.revision)).memory};
 await mutate({type:'settings',mode:'chronicle',recent:1,budget:20000});
 const m=await mutate({type:'volume-draft',from:1,to:1});
 await mutate({type:'volume-apply',id:m.draft.id});
 const page=await n.memoryPage(story.id,story.revision,'psycheObservations',{offset:0,limit:40});
 assert.equal(page.count,1);assert.equal(page.records[0].message,1);assert.equal(page.records[0].owner,'Ada');
 assert.equal(page.records[0].readerVisibility,'revealed');assert.deepEqual(page.records[0].declaredAudience,['Ada']);assert.deepEqual(page.records[0].confirmedKnows,[]);assert.equal(page.records[0].quote,annotation);
 const snap=await n.snapshot(story.id);
 const changed=await n.mutate(story.id,{revision:story.revision,op:'edit',message:snap.rowIds[0],text:'<ru>Ada smiled.</ru><en>Ada smiled.</en>'});
 assert.equal((await n.memoryPage(story.id,changed.revision,'psycheObservations',{offset:0,limit:40})).count,0);
});
test('Semantic Navigator accepts quote and divergence category advertised by catalog',async t=>{
 const {n,s}=await setup(t);
 const quote='The kettle has declared independence.';
 let story=await n.create({title:'Navigator fixture',text:'<ru>'+JSON.stringify(quote)+'</ru><en><details closed><summary>recap</summary>Ada made a joke about the kettle.</details></en>'});
 const mutate=async action=>{story=await n.mutate(story.id,{revision:story.revision,op:'memory',action});return (await n.memory(story.id,story.revision)).memory};
 await mutate({type:'settings',mode:'chronicle',recent:1,budget:20000});
 const m=await mutate({type:'evidence-batch',from:1,to:1,origin:'manual',items:[{kind:'genesis',message:1,quote,text:'Ada → Bea: joke about a kettle; significance: private joke',category:'quote',scope:'current',slot:'',due:'',hidden:true,knows:['Ada','Bea']}]});
 assert.equal(m.candidates.length,1);
 await mutate({type:'evidence-review',items:[{id:m.candidates[0].id,decision:'approve'}]});
 const q=await s.preview({story:story.id,revision:story.revision,navigatorQuery:'kettle',navigatorCategory:'quote'});
 assert.ok(q.navigator.hits.some(h=>h.quote===quote&&h.hidden&&h.knows.includes('Ada')));
 const d=await s.preview({story:story.id,revision:story.revision,navigatorQuery:'kettle',navigatorCategory:'divergence'});
 assert.equal(d.navigator.hits.length,0);
});
