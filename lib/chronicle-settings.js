// Shared configuration only. Story memory, credentials and enable switches are never shared.
import {mkdir,readFile,open,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {LibraryError} from './library-store.js';
import {psychePreferences} from './psyche-settings.js';
const fail=(s,status=400)=>{throw new LibraryError(s,status)};
export function validateChronicleSettings(v){
 if(!v||typeof v!=='object')fail('Invalid Chronicle settings');
 const num=(key,min,max)=>{const n=v[key];if(!Number.isInteger(n)||n<min||n>max)fail('Invalid Chronicle '+key);return n};
 const profile=typeof v.profile==='string'?v.profile:'',prompt=typeof v.prompt==='string'?v.prompt:'';
 if(profile.length>200||prompt.length>16000)fail('Invalid auxiliary profile or prompt');
 const context=num('context',4096,200000),maxOutput=num('maxOutput',256,32000);if(maxOutput>=context)fail('Output must be smaller than context');
 const defaults={chronicle:'medium',epoch:'medium',extraction:'low',audit:'low'},memoryReasoning={};
 for(const [key,fallback] of Object.entries(defaults)){const val=v.memoryReasoning?.[key]??fallback;if(!['auto','inherit','low','medium','high','xhigh'].includes(val))fail('Invalid memory reasoning '+key);memoryReasoning[key]=val;}
 const recallBudget=v.recallBudget===undefined?4000:num('recallBudget',0,32000),maxRecall=v.maxRecall===undefined?3:num('maxRecall',0,12);
 return {...psychePreferences(v),auditorMode:['manual','intelligent','silent'].includes(v.auditorMode)?v.auditorMode:'intelligent',autoExtractEvidence:v.autoExtractEvidence!==false,genesisEnabled:v.genesisEnabled!==false,animaEnabled:v.animaEnabled!==false,worldPulseEnabled:v.worldPulseEnabled!==false,autoGenerate:v.autoGenerate!==false,askBeforeGeneration:v.askBeforeGeneration!==false,autoApplyVolumes:v.autoApplyVolumes!==false,includePreset:v.includePreset===true,brailleVolumes:v.brailleVolumes===true,originalVolumes:v.originalVolumes===true,autoGenerateEpochs:v.autoGenerateEpochs!==false,autoApplyEpochs:v.autoApplyEpochs!==false,stableEnabled:v.stableEnabled===true,livingEnabled:v.livingEnabled===true,awakeningEnabled:typeof v.awakeningEnabled==='boolean'?v.awakeningEnabled:undefined,epochEnabled:v.epochEnabled===true,epochTarget:v.epochTarget===undefined?40:num('epochTarget',10,75),recallBudget,maxRecall,recent:num('recent',1,1000),budget:num('budget',256,200000),recapsPerVolume:num('recapsPerVolume',1,200),autoPrepare:v.autoPrepare===true,autoEpoch:v.autoEpoch===true,volumesPerEpoch:num('volumesPerEpoch',2,100),reservePercent:num('reservePercent',0,90),profile,context,maxOutput,prompt,memoryReasoning};
}
export function effectiveChronicle(memory,shared){
 // A user-facing Chronicle uses the unified allocator and annotation chest.
 // Old per-story experiment flags are ignored on read, without rewriting
 // any source history, approved evidence, or revision. The master pause
 // and Living Context switch still control whether the layers run.
 if(memory.mode==='chronicle')memory={...memory,sharedAllocatorEnabled:true,prevolumeNotesEnabled:true};
 if(!shared?.settings||memory.mode==='palimpest')return memory;
 const s=shared.settings;
 // Honor the explicit Summary-only mode, including older saved revisions.
 const paused=memory.mode==='off'&&memory.summaryEnabled===true&&(memory.evidencePausedForSummary===true||memory.evidencePausedForSummary==null&&memory.evidenceConfig?.genesis===false&&memory.evidenceConfig?.anima===false);
 // Keep the original target on legacy auto-drafts when shared settings change.
 const draft=memory.draft;
 const previous=draft?.automatic&&!draft.target?{draft:{...draft,target:memory.chronicleConfig?.recapsPerVolume??20}}:{};
 return {...memory,...previous,...psychePreferences(s),evidencePausedForSummary:paused,evidenceConfig:{genesis:!paused&&s.genesisEnabled,anima:!paused&&s.animaEnabled},worldPulseEnabled:!paused&&s.worldPulseEnabled!==false,chronicleScope:'shared',epochConfig:{...memory.epochConfig,enabled:s.epochEnabled,target:s.epochTarget},stableConfig:{...memory.stableConfig,enabled:s.stableEnabled,living:s.livingEnabled===true,awakening:s.awakeningEnabled,recallBudget:s.recallBudget,maxRecall:s.maxRecall},recent:s.recent,budget:s.budget,chronicleConfig:{autoPrepare:s.autoPrepare,autoEpoch:s.autoEpoch,recapsPerVolume:s.recapsPerVolume,volumesPerEpoch:s.volumesPerEpoch,reservePercent:s.reservePercent},chronicleAux:{profile:s.profile,context:s.context,maxOutput:s.maxOutput,prompt:s.prompt,memoryReasoning:s.memoryReasoning,includePreset:s.includePreset===true,brailleVolumes:s.brailleVolumes===true,originalVolumes:s.originalVolumes===true},chronicleStatus:memory.chronicleSharedRevision===shared.revision?memory.chronicleStatus:null,chronicleSharedRevision:shared.revision};
}
export function createChronicleSettings(root){
 const dir=join(root,'chronicle-settings'),path=join(dir,'shared.json');let queue=Promise.resolve();
 async function get(){try{const v=JSON.parse(await readFile(path,'utf8'));if(v.schema!==1||!Number.isInteger(v.revision)||v.revision<1)fail('Invalid shared settings file',500);return {...v,settings:v.settings===null?null:validateChronicleSettings(v.settings)}}catch(e){if(e.code==='ENOENT')return {schema:1,revision:0,settings:null};throw e}}
 async function save(body){
  const task=queue.catch(()=>{}).then(async()=>{const old=await get();if(body.revision!==old.revision)fail('Shared settings changed; reopen Chronicle',409);
   const v={schema:1,revision:old.revision+1,settings:body.checkpointRestore===true&&body.settings===null?null:validateChronicleSettings(body.settings)};
   await mkdir(dir,{recursive:true,mode:0o700});const tmp=path+'.'+randomUUID()+'.tmp';
   try{const h=await open(tmp,'wx',0o600);try{await h.writeFile(JSON.stringify(v));await h.sync()}finally{await h.close()}await rename(tmp,path)}finally{await rm(tmp,{force:true})}
   return v;
  });queue=task;return task;
 }
 return {get,save};
}
