import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createIdentity,pngCard} from '../lib/identity-store.js';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {makeBackup,restoreBackup} from '../lib/library-backup.js';
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jLZkAAAAASUVORK5CYII=','base64');
const card={spec:'chara_card_v3',spec_version:'3.0',data:{name:'Narrator',description:'Original',alternate_greetings:['Hello','Hi'],extensions:{unknown:{keep:true}}}};
async function setup(t){const root=await mkdtemp(join(tmpdir(),'starlight-identity-'));t.after(()=>rm(root,{recursive:true,force:true}));const data=join(root,'data'),identity=createIdentity(data),stories=createNarrative(data,createLibrary(data),identity);return {root,data,identity,stories}}
test('card, lorebook, portraits and optimistic revisions preserve unknown fields',async t=>{
 const {identity}=await setup(t);const a=await identity.upload(pixel);assert.equal(a.type,'image/png');assert.deepEqual((await identity.asset(a.hash)).bytes,pixel);
 let c=await identity.save({kind:'character',payload:card,portrait:a.hash,gallery:[a.hash,a.hash]});assert.deepEqual(c.gallery,[a.hash]);assert.deepEqual(c.payload,card);
 const changed=structuredClone(c.payload);changed.data.description='Edited';c=await identity.save({revision:0,payload:changed},c.id);assert.equal(c.revision,1);assert.deepEqual(c.payload.data.extensions,card.data.extensions);
 await assert.rejects(identity.save({revision:0,payload:card},c.id),e=>e.status===409);
 const l=await identity.save({kind:'lorebook',name:'World',payload:{entries:{0:{key:['moon'],content:'Lore',unknown:7}},extra:true}});assert.equal((await identity.get(l.id)).payload.entries[0].unknown,7);
 await assert.rejects(identity.upload(Buffer.from('<svg/>')));assert.equal((await identity.list()).items.length,2);
});
test('PNG text card extraction and unsupported images',()=>{
 const payload=Buffer.from('ccv3\0'+Buffer.from(JSON.stringify(card)).toString('base64')),len=Buffer.alloc(4);len.writeUInt32BE(payload.length);
 // Parser reads metadata; CRC validation is deliberately not a contract.
 const chunk=Buffer.concat([len,Buffer.from('tEXt'),payload,Buffer.alloc(4)]);
 const png=Buffer.concat([pixel.subarray(0,pixel.length-12),chunk,pixel.subarray(pixel.length-12)]);
 assert.deepEqual(pngCard(png),card);assert.throws(()=>pngCard(pixel));
});
test('facets and story bindings isolated; lock, branch, undo and backup',async t=>{
 const {root,data,identity,stories}=await setup(t);let p=await identity.save({kind:'persona',name:'Mell',description:'Original',facets:[{name:'Adult',description:'Adult description'},{name:'Wendy',description:'Wendy description'}]});
 const [adult,wendy]=p.facets;const c=await identity.save({kind:'character',payload:card});const l=await identity.save({kind:'lorebook',name:'World',payload:{entries:[]}});const a=await identity.upload(pixel);
 let s=await stories.create({title:'A',text:'First'}),other=await stories.create({title:'B',text:'Other'});
 const bind={character:c.id,persona:p.id,facet:adult.id,lorebooks:[l.id],media:[a.hash],locked:true};
 s=await stories.mutate(s.id,{revision:0,op:'identity',binding:bind});
 other=await stories.mutate(other.id,{revision:0,op:'identity',binding:{...bind,facet:wendy.id,locked:false}});
 assert.equal((await stories.snapshot(s.id)).identity.facet,adult.id);
 await assert.rejects(stories.mutate(s.id,{revision:s.revision,op:'identity',binding:{...bind,facet:wendy.id}}),e=>e.status===409);
 await assert.rejects(identity.save({revision:p.revision,facets:[]},p.id),e=>e.status===409);
 const branch=await stories.mutate(s.id,{revision:s.revision,op:'branch',message:(await stories.snapshot(s.id)).rowIds[0],title:'Branch'});assert.deepEqual(branch.identity,bind);
 s=await stories.mutate(s.id,{revision:s.revision,op:'identity',binding:{...bind,locked:false,unlock:true,facet:wendy.id}});
 s=await stories.mutate(s.id,{revision:s.revision,op:'undo'});assert.equal(s.identity.facet,adult.id);
 const b=join(root,'backup'),restored=join(root,'restored');await makeBackup(data,b);await restoreBackup(b,restored);
 const i2=createIdentity(restored),s2=createNarrative(restored,createLibrary(restored),i2);assert.equal((await i2.get(p.id)).facets[1].id,wendy.id);assert.deepEqual((await s2.snapshot(s.id)).identity,bind);assert.deepEqual((await i2.asset(a.hash)).bytes,pixel);
});

test('global, character, chat and embedded World Info scopes deduplicate without rewriting payloads',async t=>{
 const {identity}=await setup(t);const payload={entries:{0:{uid:0,content:'Lore',unknown:7}}};
 const g=await identity.save({kind:'lorebook',name:'Global',global:true,payload}),c=await identity.save({kind:'lorebook',name:'Character',payload}),b=await identity.save({kind:'lorebook',name:'Chat',payload});
 const character=await identity.save({kind:'character',payload:{name:'A',character_book:{entries:[{id:7,content:'Embedded'}]}},worldInfoBooks:[g.id,c.id],worldInfoIdentity:{filename:'A.png',tagIds:['tag1']}});
 const a=await identity.worldInfo({character:character.id,lorebooks:[g.id,c.id,b.id]});assert.deepEqual(a.books.map(x=>x.scope),['global','character','chat','embedded']);assert.equal(a.books.length,4);assert.deepEqual((await identity.get(g.id)).payload,payload);
 const next=await identity.worldInfo({});assert.deepEqual(next.books.map(x=>x.id),[g.id]);assert.equal(a.character.worldInfoIdentity.filename,'A.png');
});
test('persona portrait wardrobe swaps without changing identity, facets or locked binding',async t=>{
 const {identity,stories}=await setup(t);const a=await identity.upload(pixel),b=await identity.upload(Buffer.concat([pixel,Buffer.from('other outfit')]));
 let p=await identity.save({kind:'persona',name:'Mell',description:'Original',facets:[{name:'Adult',description:'Adult'}],portrait:a.hash,portraitVariants:[b.hash]});
 const s=await stories.create({title:'Wardrobe',text:'Hi',binding:{persona:p.id,facet:p.facets[0].id,locked:true}});
 const original=structuredClone(p);p=await identity.save({revision:p.revision,portrait:b.hash},p.id);
 assert.equal(p.portrait,b.hash);assert.deepEqual(p.portraitVariants,[a.hash]);assert.equal(p.id,original.id);assert.equal(p.description,original.description);assert.deepEqual(p.facets,original.facets);
 assert.deepEqual((await stories.snapshot(s.id)).identity,s.identity);
 p=await identity.save({revision:p.revision,portrait:a.hash},p.id);assert.deepEqual(p.portraitVariants,[b.hash]);
 assert.deepEqual((await identity.list()).items.find(x=>x.id===p.id).portraitVariants,[b.hash]);
 await assert.rejects(identity.save({revision:p.revision,portraitVariants:['0'.repeat(64)]},p.id));
});

test('facet wardrobe is independent, inherits parent and retains old portraits without changing bindings',async t=>{
 const {identity,stories}=await setup(t);const a=await identity.upload(pixel),b=await identity.upload(Buffer.concat([pixel,Buffer.from('facet one')])),c=await identity.upload(Buffer.concat([pixel,Buffer.from('facet two')]));
 let p=await identity.save({kind:'persona',name:'Mell',description:'Original',portrait:a.hash,facets:[{name:'Gretel',description:'Gretel',portrait:b.hash,portraitVariants:[c.hash]},{name:'Wendy',description:'Wendy'}]});
 const facet=p.facets[0].id,s=await stories.create({title:'Facet looks',text:'Hi',binding:{persona:p.id,facet,locked:true}});
 p=await identity.save({revision:p.revision,facets:p.facets.map(f=>f.id===facet?{...f,portrait:c.hash}:f)},p.id);
 assert.equal(p.portrait,a.hash);assert.equal(p.facets[0].portrait,c.hash);assert.deepEqual(p.facets[0].portraitVariants,[b.hash]);assert.equal(p.facets[1].portrait,undefined);
 p=await identity.save({revision:p.revision,facets:p.facets.map(f=>f.id===facet?{id:f.id,name:f.name,description:f.description}:f)},p.id);assert.equal(p.facets[0].portrait,c.hash);
 p=await identity.save({revision:p.revision,facets:p.facets.map(f=>f.id===facet?{...f,portrait:null}:f)},p.id);
 assert.equal(p.facets[0].portrait,null);assert.deepEqual(p.facets[0].portraitVariants,[b.hash,c.hash]);assert.deepEqual((await stories.snapshot(s.id)).identity,s.identity);
 const info=(await identity.list()).items.find(x=>x.id===p.id);assert.equal(info.facets[0].portrait,null);assert.deepEqual(info.facets[0].portraitVariants,[b.hash,c.hash]);
 await assert.rejects(identity.save({revision:p.revision,facets:p.facets.map(f=>f.id===facet?{...f,portrait:'0'.repeat(64)}:f)},p.id));
});

test('character favorites are native metadata, preserve card payload and persist through edits',async t=>{
 const {identity}=await setup(t);const v=await identity.save({kind:'character',payload:card});assert.equal(v.favorite,false);
 const fav=await identity.save({revision:v.revision,favorite:true},v.id);assert.equal(fav.favorite,true);assert.deepEqual(fav.payload,card);assert.equal(fav.updatedAt,v.updatedAt);assert.equal(fav.revision,v.revision+1);
 const next=await identity.save({revision:fav.revision,payload:card},v.id);assert.equal(next.favorite,true);
 const row=(await identity.list()).items.find(x=>x.id===v.id);assert.equal(row.favorite,true);assert.equal(row.updatedAt,next.updatedAt);
 const unpinned=await identity.save({revision:next.revision,favorite:false},v.id);assert.equal(unpinned.updatedAt,next.updatedAt);assert.equal(unpinned.revision,next.revision+1);assert.equal((await identity.list()).items.find(x=>x.id===v.id).favorite,false);assert.deepEqual(unpinned.payload,card);
 await assert.rejects(identity.save({revision:unpinned.revision,favorite:'yes'},v.id));
});


test('character wardrobe retains old portraits and never changes card definitions',async t=>{
 const {identity}=await setup(t);const a=await identity.upload(pixel),b=await identity.upload(Buffer.concat([pixel,Buffer.from('character outfit')]));
 let v=await identity.save({kind:'character',payload:{name:'Wardrobe',description:'Canon'},portrait:a.hash,portraitVariants:[b.hash]});const original=structuredClone(v.payload);
 v=await identity.save({revision:v.revision,portrait:b.hash},v.id);assert.equal(v.portrait,b.hash);assert.deepEqual(v.portraitVariants,[a.hash]);assert.deepEqual(v.payload,original);
 assert.deepEqual((await identity.list()).items.find(x=>x.id===v.id).portraitVariants,[a.hash]);
 v=await identity.save({revision:v.revision,portrait:a.hash},v.id);assert.deepEqual(v.portraitVariants,[b.hash]);
});

test('resetting a character avatar to the default preserves portrait variants, definitions and bound chats',async t=>{
 const {identity,stories}=await setup(t);
 const a=await identity.upload(pixel),b=await identity.upload(Buffer.concat([pixel,Buffer.from('alternate avatar')]));
 const original={name:'Reset avatar',description:'Unchanged'};
 let v=await identity.save({kind:'character',payload:original,portrait:a.hash,portraitVariants:[b.hash]});
 const story=await stories.create({title:'Keep chat',text:'Still here',binding:{character:v.id}});
 v=await identity.save({revision:v.revision,portrait:null,portraitVariants:[b.hash]},v.id);
 assert.equal(v.portrait,null);assert.deepEqual(v.portraitVariants,[b.hash]);assert.deepEqual(v.payload,original);
 assert.equal((await identity.list()).items.find(x=>x.id===v.id).portrait,null);
 const result=await identity.bulk({op:'delete',items:[{id:v.id,revision:v.revision}]});assert.equal(result.results[0].ok,true);
 assert.equal((await identity.list()).items.some(x=>x.id===v.id),false);assert.equal((await identity.get(v.id)).deleted,true);
 const after=await stories.snapshot(story.id);assert.equal(after.identity.character,v.id);assert.equal(after.messages,1);assert.equal(after.revision,story.revision);
});

test('identity list metadata follows revisions, trash and restore without exposing cached objects',async t=>{
 const {identity,data}=await setup(t);
 let p=await identity.save({kind:'persona',name:'Original',description:'Text',facets:[{name:'Facet',description:'Details'}]});
 const first=await identity.list();first.items[0].facets[0].name='Changed outside store';
 assert.equal((await identity.list()).items[0].facets[0].name,'Facet');
 p=await identity.save({revision:p.revision,name:'Renamed',description:'Longer description'},p.id);
 assert.equal((await identity.list()).items[0].name,'Renamed');
 assert.deepEqual(await identity.list(),await createIdentity(data).list());
 p=await identity.save({revision:p.revision},p.id,null,true);
 assert.equal((await identity.list()).items.length,0);
 assert.equal((await identity.list({trash:true})).items[0].id,p.id);
 p=await identity.save({revision:p.revision},p.id,null,false);
 assert.equal((await identity.list()).items[0].id,p.id);
 await rm(join(data,'identity',p.id),{recursive:true});
 assert.equal((await identity.list()).items.length,0);
});
