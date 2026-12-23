// Native bridge for the original SillyTavern World Info evaluator.
import {createHash} from 'node:crypto';
import {entryView,unsupportedEntry} from '../public/lore-core.js';
import {scanWorldInfo,parseDecorators} from './silver-lore-engine.js';
const str=x=>typeof x==='string'?x:'';
const clamp=(v,d,min,max)=>Number.isFinite(Number(v))&&v!==null&&v!==''?Math.max(min,Math.min(max,Math.trunc(Number(v)))):d;
const keys=v=>Array.isArray(v)?v.filter(x=>typeof x==='string'&&x.length<=1000):[];
const signature=e=>createHash('sha256').update(JSON.stringify(e)).digest('hex');
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0};
const positions=['before','after','note-before','note-after','depth','examples-before','examples-after','outlet'];
const role=v=>typeof v==='number'?['system','user','assistant'][v]??'system':['system','user','assistant'].includes(v)?v:'system';
const deliveryKey=e=>JSON.stringify([e.content.replace(/\r\n/g,'\n').trim(),positions[e.position],role(e.role),e.position===4?clamp(e.depth,4,0,1000):null,e.position===7?str(e.outletName):null]);
const defaultMeasure=s=>Math.ceil(Buffer.byteLength(s,'utf8')/3)+6;
function filterCharacter(e,meta,warnings,label){
 const f=e.characterFilter;if(!f)return true;
 const names=keys(f.names),tags=keys(f.tags);
 if(names.length&&!(typeof meta?.filename==='string'&&meta.filename.trim())){warnings.add('World Info character filename mapping required: '+label);return false}
 if(tags.length&&!Array.isArray(meta?.tagIds)){warnings.add('World Info character tag mapping required: '+label);return false}
 const exclude=f.isExclude===true;
 return (!names.length||names.includes(meta.filename)!==exclude)&&(!tags.length||tags.some(t=>meta.tagIds.includes(t))!==exclude);
}
export function activateSilverLore(books,history,settings,seed,warnings,measure=defaultMeasure){
 const trace=[],entries=[],seen=new Set(),bySource=new Map(),byKey=new Map();
 const clock=clamp(settings.loreClock,history.length,0,Number.MAX_SAFE_INTEGER-100000);
 for(const book of books)for(const [id,raw] of Object.entries(book.payload?.entries??book.entries??{})){
  if(!raw||typeof raw!=='object')continue;
  const e=entryView(raw),uid=String(raw.uid??raw.id??id),world=String(book.id),source='lore:'+world+':'+uid,label=str(e.comment||id),rec={source,label,active:false,reason:'no matching keys',scope:book.scope??'chat'};trace.push(rec);
  if(seen.has(source)){warnings.add('Duplicate World Info entry ID: '+label);rec.reason='duplicate ID';continue}seen.add(source);
  if(e.disable===true){rec.reason='disabled';continue}
  const pending=unsupportedEntry(e);
  if(e.triggers?.length&&!settings.generationType)pending.push('generation triggers');
  if(pending.length){warnings.add('Unsupported lore state/override: '+label+' ('+pending.join(', ')+')');rec.reason='unsupported state';continue}
  if(!positions[e.position]){warnings.add('Unsupported lore position: '+label);rec.reason='unsupported position';continue}
  if(!filterCharacter(e,settings.loreCharacter,warnings,label)){rec.reason='character filter';continue}
  const [decorators,content]=parseDecorators(str(e.content));
  // Hash the unchanged native entry representation for existing revision timer compatibility.
  const sig=signature(e),entry={...e,world,uid,hash:sig,source,rec,decorators,content,order:clamp(e.order,100,-10000,100000),
   key:keys(e.key),keysecondary:keys(e.keysecondary),group:str(e.group),groupWeight:clamp(e.groupWeight,100,0,100000),
   sticky:clamp(e.sticky,0,0,100000),cooldown:clamp(e.cooldown,0,0,100000),delay:clamp(e.delay,0,0,100000),
   probability:clamp(e.probability,100,0,100),scanDepth:e.scanDepth==null?null:clamp(e.scanDepth,0,0,1000),selectiveLogic:clamp(e.selectiveLogic,0,0,3)};
  if(byKey.has(world+'.'+uid)){warnings.add('Ambiguous World Info key: '+label);rec.reason='duplicate key';continue}
  bySource.set(source,entry);byKey.set(world+'.'+uid,entry);entries.push(entry);
 }
 const strategy=clamp(settings.loreStrategy,0,0,2),scope=e=>e.rec.scope==='embedded'?'character':e.rec.scope;
 const priority=e=>scope(e)==='chat'?0:scope(e)==='persona'?1:strategy===1?(scope(e)==='character'?2:3):strategy===2?(scope(e)==='global'?2:3):2;
 entries.sort((a,b)=>(strategy===0?0:priority(a)-priority(b))||b.order-a.order||a.source.localeCompare(b.source));
 const prior={sticky:Object.create(null),cooldown:Object.create(null)};
 for(const x of Array.isArray(settings.loreEffects)?settings.loreEffects:[]){
  const e=bySource.get(x?.source);if(!e||x.signature!==e.hash||!['sticky','cooldown'].includes(x.phase)||!Number.isSafeInteger(x.start)||!Number.isSafeInteger(x.end)||x.start<0||x.end<=x.start)continue;
  prior[x.phase][e.world+'.'+e.uid]={hash:e.hash,start:x.start,end:x.end,protected:x.protected===true};
 }
 // Normalize old previews that stored overlapping phases before the single-phase contract was restored.
 for(const key of Object.keys(prior.sticky))delete prior.cooldown[key];
 const env=settings.loreMacroEnv??{},substitute=s=>str(s).replace(/\{\{\s*([^{}]+?)\s*\}\}/g,(m,k)=>Object.hasOwn(env,k.toLowerCase())?String(env[k.toLowerCase()]):m);
 const scanData=settings.loreScanData??{};
 const globalScanData={trigger:settings.generationType??'normal',personaDescription:scanData.matchPersonaDescription??'',characterDescription:scanData.matchCharacterDescription??'',characterPersonality:scanData.matchCharacterPersonality??'',characterDepthPrompt:scanData.matchCharacterDepthPrompt??'',scenario:scanData.matchScenario??'',creatorNotes:scanData.matchCreatorNotes??''};
 const chat=history.slice(-1000).reverse().map(r=>(settings.loreNames&&r.name?r.name+': ':'')+str(r.content));
 let randomIndex=0;const countTokens=s=>s?measure(s):0;
 const tokenBudget=clamp(settings.loreBudget,4000,0,100000);
 const scan=scanWorldInfo({entries,chat,clock,prior,tokenBudget,settings,globalScanData,injections:[settings.summaryScan??'',settings.loreNoteScan??''],countTokens,substituteParams:substitute,substituteContent:substitute,random:()=>hash(String(seed)+':silver-lore:'+(randomIndex++))/4294967296,
 deliveryKey,note:(e,reason,original)=>{if(e.rec&&reason){e.rec.reason=original?reason+' · '+original:reason;if(original)e.rec.duplicateOf=original}}});
 const active=[],delivered=new Map();
 for(const e of scan.activated){
  const rec=e.rec,content=e.content,pos=positions[e.position],depth=clamp(e.depth,4,0,1000),entryRole=role(e.role),outletName=str(e.outletName);
  if(!content.trim()){rec.reason='empty';continue}
  if(pos==='outlet'&&!outletName){rec.reason='missing outlet name';continue}
  const delivery=deliveryKey(e);
  if(delivered.has(delivery)){rec.reason='duplicate content · '+delivered.get(delivery).source;rec.duplicateOf=delivered.get(delivery).source;continue}
  delivered.set(delivery,rec);rec.active=true;rec.reason=/^(activated|sticky ·|recursion )/.test(rec.reason)?rec.reason:'matched';
  active.push({rec,content,pos,depth,role:entryRole,order:e.order,outletName});
 }
 const effectRows=metadata=>Object.entries(metadata??{}).flatMap(([phase,items])=>Object.entries(items??{}).flatMap(([key,x])=>{
  const e=byKey.get(key);return e&&x.hash===e.hash?[{source:e.source,signature:e.hash,phase,start:x.start,end:x.end,protected:x.protected===true}]:[];
 }));
 const effects=effectRows(scan.previous??scan.metadata),before=new Set(effects.map(x=>x.source+'\0'+x.phase)),nextEffects=effectRows(scan.metadata).filter(x=>!before.has(x.source+'\0'+x.phase)&&bySource.get(x.source)?.rec.active);
 active.sort((a,b)=>a.order-b.order||a.rec.source.localeCompare(b.rec.source));
 return {active,trace,used:active.reduce((n,x)=>n+measure(x.content),0),effects,nextEffects,clock,engine:'silly-original',loops:scan.loops,overflow:scan.overflow};
}
