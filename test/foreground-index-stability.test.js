import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createRoleplaySpectrum} from '../lib/spectrum-store.js';
const envelope=(ru,en)=>'<ru>'+ru+'</ru>\n<en><details><summary>recap</summary>'+en+'</details></en>';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
test('successful roleplay send preview never schedules an idle original index process, even with Awakening enabled',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-no-idle-model-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity);
 // Legacy caller option must not reactivate the abandoned idle worker.
 let idleAdmissions=0;
 const s=createRoleplaySpectrum(root,n,identity,{canWarmOriginal:()=>{idleAdmissions++;return false}});
 t.after(()=>s.resetLinguistics());
 let v=await n.create({title:'No idle indexing',text:envelope('Ada entered the laboratory.','Ada entered the laboratory.')});
 const act=async action=>{v=await n.mutate(v.id,{revision:v.revision,op:'memory',action});return (await n.memory(v.id)).memory};
 await act({type:'settings',mode:'chronicle',recent:1,budget:16000});
 await act({type:'stable-config',enabled:false,living:true,recallBudget:4000,maxRecall:3});
 await n.chronicleSettings.save({revision:0,settings:{recent:1,budget:16000,autoPrepare:false,recapsPerVolume:20,autoEpoch:false,volumesPerEpoch:5,reservePercent:0,context:100000,maxOutput:16000,livingEnabled:true,awakeningEnabled:true}});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'assistant',text:envelope('Ada examined a porcelain astrolabe.','Ada examined a porcelain astrolabe.')});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'assistant',text:envelope('Ada went home.','Ada went home.')});
 const draft=await act({type:'volume-draft',from:1,to:2,title:'Earlier history'});
 await act({type:'volume-generated-apply',id:draft.draft.id,sourceFrom:1,finish:'stop',jobId:'fixture',text:'# Narrative Chronicle\n\n- Ada examined a porcelain astrolabe [m2].',bundledEvidence:{kind:'both',items:[],questions:[],names:[],questionUpdates:[]}});
 const original=(await n.memory(v.id)).memory;
 assert.equal(original.volumes.length,1);assert.equal(original.stableConfig.awakening,true);
 const p=await s.preview({story:v.id,revision:v.revision,generationMode:'send',draft:'Ada, where is the porcelain astrolabe?'});
 assert.equal(p.blocked,false,p.warnings?.join('; '));
 // The actual preview still runs the foreground compiler. Its source memory
 // is unchanged and no delayed child job is attached to the result.
 assert(p.memory);
 assert.deepEqual((await n.memory(v.id)).memory.volumes,original.volumes);
 await wait(2350);assert.equal(idleAdmissions,0);
 assert(!p.memory.awakening?.originalBackground);
});
