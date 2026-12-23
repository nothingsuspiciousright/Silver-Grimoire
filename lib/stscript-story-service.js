// A script runs on a snapshot. Only one durable store may be changed per
// execution until a cross-store transaction journal exists.
import {validateVariables} from './variable-store.js';
import {LibraryError} from './library-store.js';
import {runScriptPreview} from './stscript-service.js';
import {availableReplies} from '../public/command-core.js';
import {applyLoreField,validateAction} from './stscript-actions.js';
const same=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&a[k]===b[k]);
export function planScriptCommit(beforeLocal,beforeGlobal,result){
 if(result.aborted)return {kind:'none'};
 const local=validateVariables(result.local),global=validateVariables(result.global),lc=!same(beforeLocal,local),gc=!same(beforeGlobal,global);
 const actions=result.actions??[];if(!Array.isArray(actions)||actions.length>1)throw new LibraryError('Only one application action per script');
 if(actions.length&&(lc||gc))throw new LibraryError('Application action and variable writes must be separate. Nothing saved.',409);
 if(actions.length)return {kind:'action',action:validateAction(actions[0])};
 if(lc&&gc)throw new LibraryError('Script changes both chat and global variables; split into two runs. Nothing saved.',409);
 return lc?{kind:'local',values:local}:gc?{kind:'global',values:global}:{kind:'none'};
}
export function createStoryScriptService(narrative,identity,variables,replies,execute=runScriptPreview,spectrum=null){
 let running=false;const automatedRevisions=new Map();
 return async (body,options={})=>{
  if(running)throw new LibraryError('Another story script is running',409);
  if(!body||(body.automation!=='after-answer'&&(typeof body.source!=='string'||body.source.length>32768))||typeof body.story!=='string'||!/^[a-f0-9]{32}$/.test(body.story)||!Number.isSafeInteger(body.revision)||body.revision<0)throw new LibraryError('Invalid script request');
  running=true;
  try{
   const snap=await narrative.snapshot(body.story);
   if(snap.revision!==body.revision||snap.lazy||snap.trashed||snap.assistant)throw new LibraryError('Active roleplay chat changed or is unavailable',409);
   const automation=body.automation==='after-answer';
   const replyState=await replies.get(),library=availableReplies(replyState.replies,snap.id).filter(x=>x.kind==='script');
   let source=body.source;
   if(automation){
    const candidates=library.filter(x=>x.trigger==='after-answer'),chosen=candidates.find(x=>x.story===snap.id)??candidates.find(x=>x.story===null);
    if(!chosen||automatedRevisions.get(snap.id)===snap.revision)return {pipe:'',events:[],revision:snap.revision,committed:'none',skipped:true};
    source=chosen.text;automatedRevisions.set(snap.id,snap.revision);
    if(automatedRevisions.size>1024)automatedRevisions.delete(automatedRevisions.keys().next().value);
   }
   const globals=await variables.get(),local=validateVariables(snap.macroVariables??{}),global=validateVariables(globals.values);
   const binding=snap.identity??{}, {character,persona,books=[]}=await identity.worldInfo(binding),char=character?.payload?.data??character?.payload??{},facet=persona?.facets?.find(x=>x.id===binding.facet),user=String(facet?.name??persona?.name??'You'),name=String(char.name??'Narrator');
   const last=await narrative.lastChatRow(snap);
   const env={user,char:name,group:name,groupnotmuted:name,notchar:user,persona:String(facet?.description??persona?.description??''),description:String(char.description??''),personality:String(char.personality??''),scenario:String(snap.spectrum?.scenario||char.scenario||''),charprompt:String(char.system_prompt??''),charinstruction:String(char.post_history_instructions??''),charfirstmessage:String(char.first_mes??''),macroGreetings:Array.isArray(char.alternate_greetings)?char.alternate_greetings:[],charcreatornotes:String(char.creator_notes??''),charversion:String(char.character_version??''),lastmessage:String(last?.mes??'').slice(0,100000),lastmessageid:snap.messages?String(snap.messages-1):'',allchatrange:snap.messages?'0-'+(snap.messages-1):'',ismobile:String(body.isMobile===true),macroNow:Date.now()};
   
   // Shadow global replies by chat-specific replies with the same label.
   const scripts=Object.fromEntries([...library.filter(x=>x.story===null),...library.filter(x=>x.story===snap.id)].map(x=>[x.name,x.text]));
   // Keep snapshot data bounded; only active books are exposed to explicitly run scripts.
   const storyRows=narrative.scriptRows?await narrative.scriptRows(snap.id,snap.revision):{start:snap.messages,count:snap.messages,rows:[]};
   let loreBytes=0;const lore=[];
   for(const b of books){
    const entries=Object.create(null),rawEntries=b.payload?.entries??{};
    const scopes=[...new Set([b.scope,...(binding.lorebooks??[]).includes(b.id)?['chat']:[],...(character?.worldInfoBooks??[]).includes(b.id)?['character']:[]])];
    for(const [key,entry] of Object.entries(rawEntries)){
     if(!entry||typeof entry!=='object')continue;
     const selected=Object.fromEntries(Object.entries(entry).filter(([k])=>!['__proto__','constructor','prototype'].includes(k)));
     const size=Buffer.byteLength(JSON.stringify(selected))+Buffer.byteLength(key);
     if(loreBytes+size>512*1024)break;
     loreBytes+=size;entries[String(entry.uid??entry.id??key)]=selected;
    }
    lore.push({id:b.id,revision:b.revision,name:String(b.name??char.name??'Embedded lorebook'),scopes,entries});
   }
   const shared=spectrum?await spectrum.shared():null,presets=spectrum?(await spectrum.list()).items.slice(0,1000):[];
   const story={...storyRows,title:String(snap.title??''),preset:shared?.preset??snap.spectrum?.preset??null,presets,books:lore};
   const result=await execute({source,trace:body.trace===true},{env,local,global,scripts,story,automation},options);
   if(options.signal?.aborted)throw new LibraryError('Script cancelled; nothing saved',409);
   const plan=planScriptCommit(local,global,result);
   const latest=await narrative.snapshot(snap.id);
   if(latest.revision!==snap.revision||(await variables.get()).revision!==globals.revision)throw new LibraryError('Script snapshot changed; nothing saved',409);
   if(automation&&(await replies.get()).revision!==replyState.revision)throw new LibraryError('Automation configuration changed; nothing saved',409);
   if(automation&&plan.kind==='action')throw new LibraryError('Automation application action refused',409);
   let revision=snap.revision;
   if(plan.kind==='local')revision=(await narrative.mutate(snap.id,{op:'variables',revision,values:plan.values})).revision;
   if(plan.kind==='global')await variables.save({revision:globals.revision,values:plan.values});
   if(plan.kind==='action'){
    const a=plan.action;
    if(a.kind==='lore'){
     const book=books.find(x=>x.id===a.book&&x.revision===a.revision);
     if(!book||book.scope==='embedded')throw new LibraryError('Only standalone active lorebooks can be changed');
     const current=await identity.get(a.book);
     if(current.revision!==a.revision||current.kind!=='lorebook')throw new LibraryError('Lorebook changed; nothing saved',409);
     await identity.save({revision:current.revision,payload:applyLoreField(current.payload,a.uid,a.field,a.value)},a.book);
    }else if(a.kind==='preset'){
     if(!spectrum||shared||await spectrum.shared())throw new LibraryError('Shared preset settings are active; script cannot change them',409);
     if(!(await spectrum.list()).items.some(p=>p.id===a.preset))throw new LibraryError('Preset unavailable',409);
     revision=(await narrative.mutate(snap.id,{op:'spectrum',revision,settings:{...snap.spectrum,preset:a.preset}})).revision;
    }else{
     if(a.kind!=='append'&&!storyRows.rows.some(x=>x.id===a.message))throw new LibraryError('Message outside script snapshot');
     const payload=a.kind==='append'?{op:'append',role:a.role,text:a.text}:a.kind==='edit'?{op:'edit',message:a.message,text:a.text}:{op:'select',message:a.message,variant:a.variant};
     revision=(await narrative.mutate(snap.id,{...payload,revision})).revision;
    }
   }
   // Do not return complete variable dictionaries to the client.
   return {pipe:result.pipe,events:result.events,steps:result.steps,...(result.trace?{trace:result.trace}:{}),aborted:result.aborted,revision,committed:plan.kind};
  }finally{running=false}
 };
}
