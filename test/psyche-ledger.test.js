import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyMemory,memoryAction,projectMemory,recapEnvelope} from '../lib/memory-core.js';
import {collectVolumePsyche,verifiedVolumePsyche} from '../lib/psyche-ledger.js';
const line='HIDDEN [BELIEF | owner: Al | known: Al]: Suspected Edward was happier in Munich.';
const row=(id,hash,body)=>({_memoryRef:{id,hash},mes:'<ru>ordinary story</ru><en><details closed><summary>recap</summary>\n'+body+'\n</details></en>'});
const setup=()=>[row('a','v1',line),row('b','v2','ordinary recap'),row('c','v3','protected')];
const refs=rows=>rows.map(r=>r._memoryRef);
test('volume apply persists source-bound Psyche metadata even if generated prose omits it',async()=>{
 const rows=setup(),r=refs(rows),read=async ref=>rows.find(x=>x._memoryRef.id===ref.id);
 let s={...emptyMemory(),mode:'chronicle',recent:1};
 s=await memoryAction(s,{type:'volume-draft',from:1,to:2},r,read);
 s=await memoryAction(s,{type:'draft-edit',id:s.draft.id,text:'Only ordinary story remained.'},r,read);
 s=await memoryAction(s,{type:'volume-apply',id:s.draft.id},r,read);
 const p=s.volumes[0].psyche;assert.equal(p.schema,2);assert.equal(p.records.length,1);
 assert.equal(p.records[0].kind,'belief');assert.equal(p.records[0].quote,line);assert.deepEqual(p.records[0].source,r[0]);assert.equal(p.records[0].status,'attributed');assert.deepEqual(p.records[0].confirmedKnows,[]);assert.equal(p.records[0].scope,'unknown');assert.equal(s.facts.length,0);
 const restored=JSON.parse(JSON.stringify(s));assert.equal(projectMemory(restored,rows).psyche.attributed,1);
 const edited=[row('a','changed','ordinary recap'),...rows.slice(1)];const result=projectMemory(restored,edited);assert.equal(result.psyche.attributed,0);assert.deepEqual(result.psyche.staleVolumes,[s.volumes[0].id]);
 assert.equal(projectMemory(restored,rows).psyche.attributed,1);
});
test('metadata is deterministic, does not grant declared permissions and cannot be forged at projection',async()=>{
 const rows=setup(),source=refs(rows).slice(0,2),read=async ref=>rows.find(x=>x._memoryRef.id===ref.id);
 const psyche=await collectVolumePsyche(source,read,recapEnvelope);
 assert.deepEqual(psyche,await collectVolumePsyche(source,read,recapEnvelope));
 const v={id:'volume',source,psyche};const accepted=[{v,start:0,end:2}];
 const verified=verifiedVolumePsyche(accepted,rows,recapEnvelope);assert.equal(verified.records.length,1);assert.equal(verified.records[0].message,1);
 v.psyche.records[0].confirmedKnows=['Edward'];
 const bad=verifiedVolumePsyche(accepted,rows,recapEnvelope);assert.equal(bad.records.length,0);assert.deepEqual(bad.invalidVolumes,['volume']);
});
test('ordinary legacy volumes are unaffected and malformed records stay diagnostic',async()=>{
 const rows=[row('a','h','HIDDEN [PRIVATE | owner: | known: Al]: invalid'),row('b','j','ordinary')];
 const source=refs(rows),read=async ref=>rows.find(x=>x._memoryRef.id===ref.id);
 const p=await collectVolumePsyche(source,read,recapEnvelope);assert.equal(p.records.length,0);assert.equal(p.warnings.length,1);
 assert.equal(await collectVolumePsyche(source.slice(1),read,recapEnvelope),null);
 assert.deepEqual(verifiedVolumePsyche([{v:{id:'legacy',source},start:0,end:2}],rows,recapEnvelope),{records:[],warnings:[],invalidVolumes:[]});
});


test('volume apply reads full object references, while persisting only source identity',async()=>{
 const rows=setup(),r=refs(rows).map((ref,i)=>({...ref,bytes:Buffer.byteLength(rows[i].mes)+1,memoryKind:'recap'}));
 const read=async ref=>{
  const i=r.findIndex(x=>x.id===ref.id);
  assert.ok(i>=0);
  assert.deepEqual(ref,r[i],'read requires the complete storage reference');
  return rows[i];
 };
 let s={...emptyMemory(),mode:'chronicle',recent:1};
 s=await memoryAction(s,{type:'volume-draft',from:1,to:2},r,read);
 assert.deepEqual(s.draft.source,refs(rows).slice(0,2));
 s=await memoryAction(s,{type:'volume-apply',id:s.draft.id},r,read);
 assert.deepEqual(s.volumes[0].psyche.records[0].source,refs(rows)[0]);
 assert.equal(projectMemory(s,rows).psyche.attributed,1);
});
test('native story store applies ordinary and Psyche volumes with real checksum validation',async t=>{
 const {mkdtemp,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {createLibrary}=await import('../lib/library-store.js');
 const {createNarrative}=await import('../lib/narrative-store.js');
 const {createIdentity}=await import('../lib/identity-store.js');
 const root=await mkdtemp(join(tmpdir(),'starlight-psyche-store-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root),createIdentity(root));
 let v=await n.create({title:'Psyche',text:setup()[0].mes});const id=v.id;
 for(const text of ['Ordinary message without recap','Protected current'])v=await n.mutate(id,{revision:v.revision,op:'append',text});
 const act=async action=>{v=await n.mutate(id,{revision:v.revision,op:'memory',action});return (await n.memory(id)).memory};
 await act({type:'settings',mode:'chronicle',recent:1,budget:16000});
 let m=await act({type:'volume-draft',from:1,to:1});m=await act({type:'volume-apply',id:m.draft.id});
 assert.equal(m.volumes[0].psyche.records[0].quote,line);
 m=await act({type:'volume-draft',from:2,to:2});m=await act({type:'volume-apply',id:m.draft.id});
 assert.equal(m.volumes[1].psyche,undefined);
 assert.equal(m.volumes.length,2);
});

test('Reader Veil preserves schema-1 volumes as visibility unspecified, without invalidating their source',async()=>{
 const rows=setup(),source=refs(rows).slice(0,2),read=async ref=>rows.find(x=>x._memoryRef.id===ref.id);
 const p=await collectVolumePsyche(source,read,recapEnvelope);
 const legacy={schema:1,records:p.records.map(({readerVisibility,visibilityBasis,...r})=>r),warnings:p.warnings};
 const v={id:'legacy',source,psyche:legacy};
 const out=verifiedVolumePsyche([{v,start:0,end:2}],rows,recapEnvelope);
 assert.deepEqual(out.invalidVolumes,[]);assert.equal(out.records[0].readerVisibility,'unspecified');
 assert.deepEqual(out.records[0].confirmedKnows,[]);
 assert.equal(out.records[0].hidden,true);
});
