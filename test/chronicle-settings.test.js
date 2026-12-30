import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {makeBackup,restoreBackup} from '../lib/library-backup.js';

const settings={recent:1,budget:16000,autoPrepare:true,recapsPerVolume:2,autoEpoch:false,volumesPerEpoch:5,reservePercent:48,profile:'saved-profile',context:100000,maxOutput:16384,prompt:'Shared prompt'};
test('shared Chronicle settings override legacy local settings, preserve activation, and survive backup',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-shared-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const data=join(root,'data'),n=createNarrative(data,createLibrary(data));
 let a=await n.create({title:'A',text:'<en>A first</en>'}),b=await n.create({title:'B',text:'<en>B first</en>'});
 await n.chronicleSettings.save({revision:0,settings});
 const mem=async v=>(await n.memory(v.id)).memory;
 assert.equal((await mem(a)).chronicleConfig.recapsPerVolume,2);
 assert.equal((await mem(b)).chronicleAux.profile,'saved-profile');
 assert.equal((await mem(b)).mode,'off');
 a=await n.mutate(a.id,{revision:a.revision,op:'memory',action:{type:'chronicle-scope',scope:'shared',enabled:true}});
 await assert.rejects(n.mutate(b.id,{revision:b.revision,op:'memory',action:{type:'chronicle-scope',scope:'local',enabled:false,settings:{...settings,recapsPerVolume:40}}}),e=>e.status===409);
 await n.chronicleSettings.save({revision:1,settings:{...settings,recapsPerVolume:3}});
 assert.equal((await mem(a)).chronicleConfig.recapsPerVolume,3);assert.equal((await mem(b)).chronicleConfig.recapsPerVolume,3);
 for(const text of ['<en>A second</en>','<en>A third</en>','Tail'])a=await n.mutate(a.id,{revision:a.revision,op:'append',text});
 assert.equal((await mem(a)).draft.to,3);assert.equal((await mem(b)).draft,null);
 const newChat=await n.create({title:'New',text:'New story'});assert.equal((await mem(newChat)).chronicleConfig.recapsPerVolume,3);assert.equal((await mem(newChat)).mode,'off');
 await assert.rejects(n.chronicleSettings.save({revision:1,settings}),e=>e.status===409);
 b=await n.mutate(b.id,{revision:b.revision,op:'memory',action:{type:'chronicle-scope',scope:'shared',enabled:false}});
 assert.equal((await mem(b)).chronicleConfig.recapsPerVolume,3);assert.equal((await mem(b)).mode,'off');
 const backup=join(root,'backup'),restored=join(root,'restored');await makeBackup(data,backup);await restoreBackup(backup,restored);
 const r=createNarrative(restored,createLibrary(restored));assert.equal((await r.chronicleSettings.get()).revision,2);assert.equal((await r.memory(a.id)).memory.chronicleAux.prompt,'Shared prompt');assert.equal((await r.memory(b.id)).memory.draft,null);
});

test('Chronicle activation immediately plans existing sources without changing shared settings or another chat',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-activation-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const data=join(root,'data'),n=createNarrative(data,createLibrary(data));
 let a=await n.create({title:'A',text:'<en>A first</en>'}),b=await n.create({title:'B',text:'<en>B first</en>'});
 await n.chronicleSettings.save({revision:0,settings});
 for(const text of ['<en>A second</en>','Tail'])a=await n.mutate(a.id,{revision:a.revision,op:'append',text});
 const mem=async v=>(await n.memory(v.id)).memory;
 const toggle=async(v,enabled)=>n.mutate(v.id,{revision:v.revision,op:'memory',action:{type:'chronicle-enable',enabled}});
 assert.equal((await mem(a)).mode,'off');assert.equal((await mem(a)).draft,null);
 a=await toggle(a,true);
 const activated=await mem(a);assert.equal(activated.mode,'chronicle');assert.equal(activated.draft.to,2);
 assert.equal((await mem(b)).mode,'off');assert.equal((await n.chronicleSettings.get()).revision,1);
 a=await toggle(a,false);assert.equal((await mem(a)).mode,'off');assert.equal((await mem(a)).draft.id,activated.draft.id);
 a=await toggle(a,true);assert.equal((await mem(a)).draft.id,activated.draft.id);
});

test('global edits replace old local configuration and prepare uses new threshold and API settings',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-global-profile-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let a=await n.create({title:'A',text:'<en>First</en>'}),b=await n.create({title:'B',text:'<en>Other</en>'});
 a=await n.mutate(a.id,{revision:a.revision,op:'memory',action:{type:'chronicle-scope',scope:'local',enabled:true,settings:{...settings,autoPrepare:false,recapsPerVolume:20,maxOutput:8192}}});
 const global={...settings,autoPrepare:false,recapsPerVolume:40,maxOutput:16000,profile:'current-profile',epochEnabled:true,epochTarget:40,stableEnabled:true};
 await n.chronicleSettings.save({revision:0,settings:global});
 for(const text of ['<en>Second</en>','Tail'])a=await n.mutate(a.id,{revision:a.revision,op:'append',text});
 a=await n.mutate(a.id,{revision:a.revision,op:'memory',action:{type:'chronicle-prepare'}});
 for(const v of [a,b]){const m=(await n.memory(v.id)).memory;assert.equal(m.chronicleConfig.recapsPerVolume,40);assert.equal(m.chronicleAux.maxOutput,16000);assert.equal(m.chronicleAux.profile,'current-profile');assert.equal(m.epochConfig.enabled,true);assert.equal(m.stableConfig.enabled,true)}
 const m=(await n.memory(a.id)).memory;assert.equal(m.chronicleStatus.target,40);assert.equal(m.draft,null);assert.equal((await n.memory(b.id)).memory.mode,'off');
 const restarted=createNarrative(root,createLibrary(root));assert.equal((await restarted.memory(a.id)).memory.chronicleAux.maxOutput,16000);
});

test('Genesis and Anima default on globally, survive restart and respect explicit Summary-only mode',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-evidence-shared-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let a=await n.create({title:'A',text:'Scene'}),b=await n.create({title:'B',text:'Other'});
 await n.chronicleSettings.save({revision:0,settings});
 const mem=async v=>(await n.memory(v.id)).memory;
 for(const v of [a,b])assert.deepEqual((await mem(v)).evidenceConfig,{genesis:true,anima:true});
 a=await n.mutate(a.id,{revision:a.revision,op:'memory',action:{type:'summary-only'}});
 assert.deepEqual((await mem(a)).evidenceConfig,{genesis:false,anima:false});
 assert.deepEqual((await mem(b)).evidenceConfig,{genesis:true,anima:true});
 await n.chronicleSettings.save({revision:1,settings:{...settings,genesisEnabled:false,animaEnabled:true}});
 assert.deepEqual((await mem(b)).evidenceConfig,{genesis:false,anima:true});
 const restarted=createNarrative(root,createLibrary(root));
 assert.deepEqual((await restarted.memory(b.id)).memory.evidenceConfig,{genesis:false,anima:true});
 a=await n.mutate(a.id,{revision:a.revision,op:'memory',action:{type:'chronicle-enable',enabled:true}});
 assert.deepEqual((await mem(a)).evidenceConfig,{genesis:false,anima:true});
 assert.equal((await mem(a)).candidates.length,0);
});

test('Braille volume output is an opt-in shared setting that survives restart',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-braille-settings-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root)),a=await n.create({title:'A',text:'Scene'}),b=await n.create({title:'B',text:'Scene'});
 await n.chronicleSettings.save({revision:0,settings});
 assert.equal((await n.chronicleSettings.get()).settings.brailleVolumes,false);
 await n.chronicleSettings.save({revision:1,settings:{...settings,brailleVolumes:true}});
 const restarted=createNarrative(root,createLibrary(root));
 for(const v of [a,b])assert.equal((await restarted.memory(v.id)).memory.chronicleAux.brailleVolumes,true);
});

test('original volume source is independent of Braille format and shared across chats',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-original-settings-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root)),a=await n.create({title:'A',text:'Scene'}),b=await n.create({title:'B',text:'Scene'});
 await n.chronicleSettings.save({revision:0,settings});
 assert.equal((await n.chronicleSettings.get()).settings.originalVolumes,false);
 await n.chronicleSettings.save({revision:1,settings:{...settings,originalVolumes:true,brailleVolumes:false}});
 const restarted=createNarrative(root,createLibrary(root));
 for(const v of [a,b]){const aux=(await restarted.memory(v.id)).memory.chronicleAux;assert.equal(aux.originalVolumes,true);assert.equal(aux.brailleVolumes,false)}
});

test('master Chronicle switch suppresses every memory layer without deleting data or changing global settings',async()=>{
 const {memoryState,memoryAction,projectMemory}=await import('../lib/memory-core.js');
 const {effectiveChronicle}=await import('../lib/chronicle-settings.js');
 const {evidenceEnabled}=await import('../lib/evidence-core.js');
 const {compile,defaultPreset}=await import('../lib/spectrum-core.js');
 const before=memoryState({schema:1,mode:'chronicle',summaryEnabled:true,summary:{manual:true,text:'SUMMARY_SENTINEL'},facts:[{kind:'genesis',text:'FACT_SENTINEL'}],volumes:[{id:'archive',text:'ARCHIVE_SENTINEL'}],draft:{id:'draft'},evidenceConfig:{genesis:true,anima:true},worldPulseEnabled:true});
 const paused=await memoryAction(before,{type:'chronicle-enable',enabled:false},[],async()=>{throw Error('unexpected read')});
 const shared={revision:1,settings:{...settings,genesisEnabled:true,animaEnabled:true,worldPulseEnabled:true,stableEnabled:true,epochEnabled:true}};
 const effective=effectiveChronicle(paused,shared);
 assert.equal(effective.memoryPaused,true);assert.deepEqual(evidenceEnabled(effective),{genesis:false,anima:false});
 const projection=projectMemory(effective,[],'LEGACY_SENTINEL');
 assert.deepEqual(projection.blocks,[]);assert.deepEqual(projection.optional,[]);assert.deepEqual(projection.covered,[]);assert.equal(projection.tokens,0);assert.equal(projection.blocked,false);
 const preset=defaultPreset();const main=preset.prompts?.find(p=>p.identifier==='main');if(main)main.content='{{summary}} {{palimpest}}';
 const compiled=compile({rows:[{mes:'Ordinary scene',is_user:true}],memory:effective,preset,settings:{context:100000,output:8000,summary:'LEGACY_SENTINEL'}});
 assert(!JSON.stringify(compiled.messages).includes('LEGACY_SENTINEL'));
 assert(!JSON.stringify(compiled.messages).includes('SUMMARY_SENTINEL'));
 for(const key of ['archive','verified','summary','recall','worldPulse'])assert.equal(compiled.budget.layers[key],0);
 assert.deepEqual(paused.volumes,before.volumes);assert.deepEqual(paused.facts,before.facts);assert.deepEqual(paused.summary,before.summary);assert.deepEqual(paused.draft,before.draft);
 const enabled=await memoryAction(paused,{type:'chronicle-enable',enabled:true},[],async()=>{throw Error('unexpected read')});
 assert.equal(enabled.memoryPaused,false);assert.deepEqual(enabled.volumes,before.volumes);assert.equal(enabled.summaryEnabled,true);
 assert.equal(memoryState({schema:1,mode:'off',volumes:before.volumes}).memoryPaused,true);
 assert.equal(memoryState({schema:1,mode:'off',volumes:before.volumes,evidencePausedForSummary:true}).memoryPaused,false);
});

test('independent memory reasoning defaults migrate and custom preferences survive restart',async t=>{
 const {validateChronicleSettings,createChronicleSettings}=await import('../lib/chronicle-settings.js');
 assert.deepEqual(validateChronicleSettings(settings).memoryReasoning,{chronicle:'medium',epoch:'medium',extraction:'low',audit:'low'});
 const root=await mkdtemp(join(tmpdir(),'starlight-memory-effort-'));t.after(()=>rm(root,{recursive:true,force:true}));
 await createChronicleSettings(root).save({revision:0,settings:{...settings,memoryReasoning:{audit:'medium',epoch:'inherit'}}});
 assert.deepEqual((await createChronicleSettings(root).get()).settings.memoryReasoning,{chronicle:'medium',epoch:'inherit',extraction:'low',audit:'medium'});
});

test('Psyche preferences default on and shared choices persist across chats without modifying archives',async t=>{
 const {validateChronicleSettings,createChronicleSettings,effectiveChronicle}=await import('../lib/chronicle-settings.js');
 const root=await mkdtemp(join(tmpdir(),'starlight-psyche-settings-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const v=validateChronicleSettings(settings);assert.equal(v.psycheEnabled,true);assert.equal(v.psycheMotifsEnabled,true);assert.equal(v.psycheResonanceEnabled,true);
 await createChronicleSettings(root).save({revision:0,settings:{...settings,psycheEnabled:false,psycheMotifsEnabled:false,psycheResonanceEnabled:false}});
 const saved=await createChronicleSettings(root).get();
 const memory={mode:'chronicle',volumes:[{id:'preserved'}],facts:[{id:'fact'}]};
 const effective=effectiveChronicle(memory,saved);
 for(const key of ['psycheEnabled','psycheMotifsEnabled','psycheResonanceEnabled'])assert.equal(effective[key],false);
 assert.deepEqual(effective.volumes,memory.volumes);assert.deepEqual(effective.facts,memory.facts);
 assert.equal(effectiveChronicle({...memory,mode:'palimpest'},saved).psycheEnabled,undefined);
});

import {validateChronicleSettings} from '../lib/chronicle-settings.js';
test('ordinary epochs default to automatic application while explicit opt-out survives',()=>{
 assert.equal(validateChronicleSettings(settings).autoApplyEpochs,true);
 assert.equal(validateChronicleSettings({...settings,autoApplyEpochs:false}).autoApplyEpochs,false);
 assert.equal(validateChronicleSettings({...settings,autoApplyEpochs:true}).autoApplyEpochs,true);
});

test('Awakening toggle is shared, persisted and independent from story memory activation',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-awakening-switch-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root)),a=await n.create({title:'A',text:'Scene'}),b=await n.create({title:'B',text:'Other'});
 await n.chronicleSettings.save({revision:0,settings:{...settings,livingEnabled:true,awakeningEnabled:true}});
 for(const story of [a,b]){
  const m=(await n.memory(story.id)).memory;
  assert.equal(m.stableConfig.awakening,true);assert.equal(m.mode,'off');
 }
 const reopened=createNarrative(root,createLibrary(root));
 assert.equal((await reopened.chronicleSettings.get()).settings.awakeningEnabled,true);
 await reopened.chronicleSettings.save({revision:1,settings:{...settings,livingEnabled:true,awakeningEnabled:false}});
 for(const story of [a,b])assert.equal((await reopened.memory(story.id)).memory.stableConfig.awakening,false);
 assert.equal((await reopened.snapshot(a.id)).revision,a.revision);
});

test('time travel switch is local, defaults off, survives restart and shared settings changes',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-time-travel-switch-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let a=await n.create({title:'Time travel',text:'First scene'});const b=await n.create({title:'Ordinary story',text:'Other scene'});
 await n.chronicleSettings.save({revision:0,settings});
 assert.equal((await n.memory(a.id)).memory.temporalTravelEnabled,false);
 assert.equal((await n.memory(b.id)).memory.temporalTravelEnabled,false);
 a=await n.mutate(a.id,{revision:a.revision,op:'memory',action:{type:'temporal-travel',enabled:true}});
 assert.equal((await n.memory(a.id)).memory.temporalTravelEnabled,true);
 assert.equal((await n.memory(b.id)).memory.temporalTravelEnabled,false);
 assert.equal((await n.chronicleSettings.get()).revision,1);
 const reopened=createNarrative(root,createLibrary(root));
 await reopened.chronicleSettings.save({revision:1,settings:{...settings,budget:20000}});
 assert.equal((await reopened.memory(a.id)).memory.temporalTravelEnabled,true);
 assert.equal((await reopened.memory(b.id)).memory.temporalTravelEnabled,false);
 a=await reopened.mutate(a.id,{revision:a.revision,op:'memory',action:{type:'temporal-travel',enabled:false}});
 assert.equal((await reopened.memory(a.id)).memory.temporalTravelEnabled,false);
 assert.equal((await reopened.snapshot(a.id)).messages,1);
 assert.equal((await reopened.snapshot(b.id)).revision,b.revision);
});

test('global checkpoint can restore an initially absent Chronicle configuration without editing story revisions',async t=>{
 const root=await mkdtemp(join(tmpdir(),'checkpoint-shared-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root)),story=await n.create({title:'Keep',text:'Original'});
 const before=await n.snapshot(story.id);
 await n.chronicleSettings.save({revision:0,settings});
 await assert.rejects(n.chronicleSettings.save({revision:1,settings:null}));
 const cleared=await n.chronicleSettings.save({revision:1,settings:null,checkpointRestore:true});
 assert.equal(cleared.revision,2);assert.equal(cleared.settings,null);
 assert.deepEqual(await createNarrative(root,createLibrary(root)).chronicleSettings.get(),cleared);
 assert.deepEqual(await n.snapshot(story.id),before);
 await assert.rejects(n.chronicleSettings.save({revision:1,settings}),e=>e.status===409);
});

test('Chronicle promotes both memory layers on every roleplay read without rewriting legacy records',async t=>{
 const {effectiveChronicle}=await import('../lib/chronicle-settings.js');
 const {emptyMemory}=await import('../lib/memory-core.js');
 const legacy={...emptyMemory(),mode:'chronicle',sharedAllocatorEnabled:false,prevolumeNotesEnabled:false,shadowRecallKeysEnabled:false,volumes:[{id:'preserved'}],facts:[{id:'fact'}]};
 const original=JSON.stringify(legacy);
 for(const shared of [null,{revision:1,settings:validateChronicleSettings({...settings,livingEnabled:true})}]){
  const effective=effectiveChronicle(legacy,shared);
  assert.equal(effective.sharedAllocatorEnabled,true);assert.equal(effective.prevolumeNotesEnabled,true);assert.equal(effective.shadowRecallKeysEnabled,false);
  assert.deepEqual(effective.volumes,legacy.volumes);assert.deepEqual(effective.facts,legacy.facts);assert.equal(JSON.stringify(legacy),original);
  const off=effectiveChronicle({...legacy,mode:'off',memoryPaused:true},shared);assert.equal(off.mode,'off');assert.equal(off.memoryPaused,true);assert.equal(off.sharedAllocatorEnabled,false);
 }
 const root=await mkdtemp(join(tmpdir(),'starlight-chronicle-main-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root)),fresh=await n.create({title:'Fresh RP',text:'Greeting',roleplay:true}),assistant=await n.create({assistant:true});
 let a=await n.create({title:'Legacy',text:'Existing source'});const b=await n.create({title:'Other',text:'Other scene'});
 // Existing state was stored with the old false flags before Chronicle mode changed.
 a=await n.mutate(a.id,{revision:a.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:16000}});
 const verify=async (n,v)=>{const m=(await n.memory(v.id)).memory;assert.equal(m.mode,'chronicle');assert.equal(m.sharedAllocatorEnabled,true);assert.equal(m.prevolumeNotesEnabled,true);return m};
 await verify(n,fresh);await verify(n,a);assert.equal((await n.memory(assistant.id)).memory.mode,'off');
 assert.equal((await n.memory(b.id)).memory.mode,'off');
 const originalRows=(await n.snapshot(a.id)).rowIds;
 for(const type of ['shared-allocator','prevolume-notes']){
  a=await n.mutate(a.id,{revision:a.revision,op:'memory',action:{type,enabled:false}});await verify(n,a);
 }
 assert.deepEqual((await n.snapshot(a.id)).rowIds,originalRows);assert.equal((await n.snapshot(b.id)).revision,b.revision);
 const shared=await n.chronicleSettings.save({revision:0,settings:{...settings,livingEnabled:true}});
 assert.equal(shared.settings.livingEnabled,true);
 const restarted=createNarrative(root,createLibrary(root));await verify(restarted,a);
 const fork=await restarted.mutate(a.id,{revision:a.revision,op:'branch',message:originalRows[0],title:'Fork'});
 const clone=await restarted.mutate(a.id,{revision:a.revision,op:'clone',title:'Clone'});
 await verify(restarted,fork);await verify(restarted,clone);
 a=await restarted.mutate(a.id,{revision:a.revision,op:'memory',action:{type:'chronicle-enable',enabled:false}});
 assert.equal((await restarted.memory(a.id)).memory.memoryPaused,true);
 a=await restarted.mutate(a.id,{revision:a.revision,op:'memory',action:{type:'chronicle-enable',enabled:true}});await verify(restarted,a);
});
