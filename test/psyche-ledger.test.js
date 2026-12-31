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
 const p=s.volumes[0].psyche;assert.equal(p.schema,5);assert.equal(p.records.length,1);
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
 const recovered=verifiedVolumePsyche([{v:{id:'legacy',source},start:0,end:2}],rows,recapEnvelope);
 assert.equal(recovered.records.length,0);assert.equal(recovered.warnings.length,1);assert.deepEqual(recovered.invalidVolumes,[]);assert.deepEqual(recovered.recoveredVolumes,['legacy']);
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

test('old volumes restore source annotations even before the next paid turn, while stale swipes remain excluded',async()=>{
 const {repairArchivePsyche}=await import('../lib/psyche-ledger.js');
 const rows=setup(),r=refs(rows),read=async ref=>rows.find(x=>x._memoryRef.id===ref.id);
 const v={id:'legacy',title:'Memory',text:'No psychology in the compression.',source:r.slice(0,2)};
 const state={...emptyMemory(),mode:'chronicle',recent:1,volumes:[v]};
 const projected=projectMemory(state,rows);
 assert.equal(projected.psyche.attributed,1);assert.deepEqual(projected.psyche.recoveredVolumes,['legacy']);assert.equal(state.volumes[0].psyche,undefined);
 const repaired=await repairArchivePsyche(state,r,read,recapEnvelope);
 assert.equal(repaired.volumes[0].text,v.text);assert.deepEqual(repaired.volumes[0].source,v.source);assert.equal(repaired.volumes[0].psyche.records[0].quote,line);
 assert.deepEqual(repaired.volumes[0].psyche.records[0].confirmedKnows,[]);assert.equal(repaired.volumes[0].psyche.records[0].hidden,true);assert.equal(repaired.facts.length,0);
 const changedRows=[row('a','changed','HIDDEN [BELIEF | owner: Al | known: Edward]: Al believed a different event.'),...rows.slice(1)];
 const stale=await repairArchivePsyche(state,refs(changedRows),()=>{throw Error('must not read changed source')},recapEnvelope);
 assert.equal(stale.volumes[0].psyche,undefined);assert.equal(projectMemory(repaired,changedRows).psyche.attributed,0);
 const mismatched=[{...rows[0],swipes:[rows[0].mes,'different active swipe'],swipe_id:1},...rows.slice(1)];
 assert.equal(projectMemory(state,mismatched).psyche.attributed,0);
});

test('source-bound legacy schemas recover newly recognized annotations without trusting a stored change of audience',async()=>{
 const {repairArchivePsyche,psycheSource}=await import('../lib/psyche-ledger.js');
 const body=line+'\nPrivately, Al suspected that Edward was hiding the letter.';
 const rows=[row('a','h1',body),row('b','h2','tail')],r=refs(rows),source=r.slice(0,1);
 const prev=psycheSource(rows[0],source[0],recapEnvelope,{schema:5});
 const volume={id:'legacy',source,text:'Compressed text',psyche:{schema:5,records:prev.records,warnings:prev.warnings}};
 const state={...emptyMemory(),mode:'chronicle',recent:1,volumes:[volume]};
 const next=await repairArchivePsyche(state,r,async()=>rows[0],recapEnvelope);
 assert.ok(next.volumes[0].psyche.records.length>prev.records.length,'new parser observations recovered');
 assert.equal(next.volumes[0].psyche.records.every(p=>p.confirmedKnows.length===0),true);
 const forged={...volume,psyche:{...volume.psyche,records:volume.psyche.records.map(x=>({...x,confirmedKnows:['Edward']}))}};
 const bad=await repairArchivePsyche({...state,volumes:[forged]},r,async()=>rows[0],recapEnvelope);
 assert.deepEqual(bad.volumes[0],forged);assert.equal(projectMemory({...state,volumes:[forged]},rows).psyche.attributed,0);
});

test('legacy native revision is rebuilt in the memory view and persisted on the ordinary next revision',async t=>{
 const {mkdtemp,rm,readFile,writeFile}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {createLibrary}=await import('../lib/library-store.js');
 const {createNarrative}=await import('../lib/narrative-store.js');
 const {createIdentity}=await import('../lib/identity-store.js');
 const root=await mkdtemp(join(tmpdir(),'starlight-psyche-backfill-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const open=()=>createNarrative(root,createLibrary(root),createIdentity(root));
 let n=open();
 let story=await n.create({title:'Backfill fixture',text:setup()[0].mes});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',text:'Protected current'});
 const act=async action=>{story=await n.mutate(story.id,{revision:story.revision,op:'memory',action});return (await n.memory(story.id)).memory};
 await act({type:'settings',mode:'chronicle',recent:1,budget:16000});let m=await act({type:'volume-draft',from:1,to:1});
 m=await act({type:'draft-edit',id:m.draft.id,text:'A historical description without annotations.'});
 m=await act({type:'volume-apply',id:m.draft.id});
 const original=structuredClone(m.volumes[0]);
 // Reproduce a schema-1 immutable legacy revision in this temporary test
 // directory only, not a real story or provider.
 delete m.volumes[0].psyche;delete m.volumes[0].psycheBackfill;
 const path=join(root,'stories',story.id,String(story.revision).padStart(10,'0')+'.json');
 const disk=JSON.parse(await readFile(path,'utf8'));delete disk.memoryLedger;delete disk.memoryPreview;disk.schema=1;disk.memory=m;
 await writeFile(path,JSON.stringify(disk));n=open();
 const view=await n.memory(story.id);assert.equal(view.revision,story.revision);assert.equal(view.memory.volumes[0].psyche.records[0].quote,line);
 assert.equal(view.memory.volumes[0].text,original.text);
 assert.equal(JSON.parse(await readFile(path,'utf8')).memory.volumes[0].psyche,undefined,'read-only view must not rewrite revision');
 story=await n.mutate(story.id,{revision:story.revision,op:'append',text:'New ordinary turn'});
 n=open();const saved=await n.memory(story.id);assert.ok(saved.memory.volumes[0].psycheBackfill);assert.equal(saved.memory.volumes[0].psyche.records[0].quote,line);
 assert.equal(saved.memory.volumes[0].text,original.text);assert.deepEqual(saved.memory.volumes[0].source,original.source);assert.equal(saved.memory.facts.length,0);
});

test('source keyed repair cache avoids rereading immutable archive ranges on subsequent views',async()=>{
 const {createHash}=await import('node:crypto'),{repairArchivePsyche}=await import('../lib/psyche-ledger.js');
 const rows=setup().map((r,i)=>({...r,_memoryRef:{id:'cache-fixture-'+i,hash:createHash('sha256').update(r.mes).digest('hex')}}));
 const source=refs(rows).slice(0,2),state={...emptyMemory(),mode:'chronicle',recent:1,volumes:[{id:'legacy-cache',text:'Ordinary prose',source}]};
 let reads=0;const read=async ref=>{reads++;return rows.find(r=>r._memoryRef.id===ref.id)};
 const a=await repairArchivePsyche(state,refs(rows),read,recapEnvelope);assert.equal(reads,2);
 const b=await repairArchivePsyche(state,refs(rows),read,recapEnvelope);assert.equal(reads,2);assert.deepEqual(a,b);
 await repairArchivePsyche(a,refs(rows),read,recapEnvelope);assert.equal(reads,2);
});

test('compiler projection preserves the player label and active swipe check for identical curated Psyche replay',async()=>{
 const {compilerRow}=await import('../lib/spectrum-store.js');
 const raw={...row('a','h','HIDDEN [BELIEF | owner: Al | known: Al]: Al suspected Edward hid the letter.\nHIDDEN [BELIEF | owner: Bea | known: Bea]: Bea suspected Edward hid the key.'),extra:{generation_identity:{user:'Al',character:'NPC',private:'not needed'}}};
 const source=[raw._memoryRef],psyche=await collectVolumePsyche(source,async()=>raw,recapEnvelope);
 assert.deepEqual(psyche.records.map(r=>r.owner),['Bea']);const projected=compilerRow({...raw,swipes:[]});
 assert.deepEqual(projected.extra.generation_identity,{user:'Al'});assert.equal(projected.worldPulseSwipeMismatch,false);
 const accepted=[{v:{id:'v',source,psyche},start:0,end:1}];const result=verifiedVolumePsyche(accepted,[projected],recapEnvelope);
 assert.deepEqual(result.invalidVolumes,[]);assert.deepEqual(result.records.map(x=>x.owner),['Bea']);
 const mismatch=compilerRow({...raw,swipes:[raw.mes,'other active text'],swipe_id:1});assert.equal(mismatch.worldPulseSwipeMismatch,true);
 assert.equal(verifiedVolumePsyche(accepted,[mismatch],recapEnvelope).records.length,0);
 assert.equal(compilerRow({...raw,worldPulseSwipeMismatch:true}).worldPulseSwipeMismatch,true);
});

test('request Psyche scans survive global LRU rollover without trusting a changed curated ledger',async()=>{
 const {createHash}=await import('node:crypto'),{createPsycheScanSession}=await import('../lib/psyche-ledger.js');
 let reads=0;
 const rows=Array.from({length:145},(_,i)=>{const mes=row('x','x',line+' Scene '+i+'.').mes;return {_memoryRef:{id:'session-range-'+i,hash:createHash('sha256').update(mes).digest('hex')},get mes(){reads++;return mes}}});
 const accepted=rows.map((r,i)=>({v:{id:'v'+i,source:[r._memoryRef]},start:i,end:i+1}));
 const scanSession=createPsycheScanSession(rows,recapEnvelope),opts={scanSession};
 const first=verifiedVolumePsyche(accepted,rows,recapEnvelope,opts);assert.equal(first.records.length,145);
 reads=0;const second=verifiedVolumePsyche(accepted,rows,recapEnvelope,opts),cachedReads=reads;assert.deepEqual(second,first);
 reads=0;assert.deepEqual(verifiedVolumePsyche(accepted,rows,recapEnvelope),first);assert(reads>cachedReads*2,'previous ranges would roll out of the global LRU');
 const old=accepted[0],stored=await collectVolumePsyche(old.v.source,async()=>rows[0],recapEnvelope);
 const valid={...old,v:{...old.v,psyche:stored}};assert.equal(verifiedVolumePsyche([valid],rows,recapEnvelope,opts).records.length,1);
 const forged=structuredClone(valid);forged.v.psyche.records[0].confirmedKnows=['Edward'];assert.deepEqual(verifiedVolumePsyche([forged],rows,recapEnvelope,opts).invalidVolumes,['v0']);
 const changed=rows.slice();changed[0]={...rows[0],worldPulseSwipeMismatch:true};assert.deepEqual(verifiedVolumePsyche([valid],changed,recapEnvelope,opts).invalidVolumes,['v0']);
 // The cached scan itself is not handed to projection consumers.
 second.records[0].confirmedKnows.push('Edward');assert.deepEqual(verifiedVolumePsyche(accepted,rows,recapEnvelope,opts),first);
});
