// Read-only content preflight. This is not a native importer or a recovery journal.
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat,realpath,open} from 'node:fs/promises';
import {resolve,relative,isAbsolute,extname} from 'node:path';
import {MAX_BYTES,MAX_RECORD,MAX_ROWS} from './library-store.js';
import {imageType,pngCard} from './identity-store.js';

const MiB=1024*1024;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const fail=message=>{throw new Error(message)};
const same=(a,b)=>a.isFile()&&b.isFile()&&!b.isSymbolicLink()&&a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
const jsonFamilies=new Set(['characters','lorebooks','presets','systemPrompts','instruct','contextTemplates','reasoning','chronicleExports']);
const images=new Set(['personaPortraits','attachments','backgrounds']);
const imageExtensions=new Set(['.png','.jpg','.jpeg','.webp']);
const jsonLimit=8*MiB,imageLimit=12*MiB;
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
function parseJson(b){
 let v;try{v=JSON.parse(decode(b))}catch{fail('invalid UTF-8 or JSON')}
 if(!object(v))fail('expected JSON object');return v;
}
function card(v){
 if(!object(v)||v.spec&&!['chara_card_v2','chara_card_v3'].includes(v.spec))fail('unsupported character card format');
 const d=object(v.data)?v.data:v;
 if(typeof d.name!=='string'||!d.name.trim()||d.name.length>200)fail('invalid character name');
 for(const k of ['description','personality','scenario','first_mes','mes_example','system_prompt','post_history_instructions','creator_notes'])
  if(d[k]!==undefined&&(typeof d[k]!=='string'||d[k].length>100000))fail('invalid character text field');
 if(d.alternate_greetings!==undefined&&(!Array.isArray(d.alternate_greetings)||d.alternate_greetings.length>100||d.alternate_greetings.some(s=>typeof s!=='string'||s.length>100000)))fail('invalid alternate greetings');
}
function lore(v){
 if(!object(v)||!(Array.isArray(v.entries)||object(v.entries)))fail('missing lorebook entries');
 const rows=Object.values(v.entries);if(rows.length>5000||rows.some(x=>!object(x)))fail('invalid lorebook entries');
}
function chatParser(){
 let chunks=[],length=0,lineNo=0,messages=0,header=false;
 function line(){
  lineNo++;let raw;try{raw=decode(Buffer.concat(chunks,length))}catch{fail('invalid UTF-8 at line '+lineNo)}
  chunks=[];length=0;if(!raw.trim())return;
  let row;try{row=JSON.parse(raw)}catch{fail('invalid JSON at line '+lineNo)}
  if(!object(row))fail('invalid record at line '+lineNo);
  const m=row.chat_metadata;
  if(row.group_id!=null||row.group_chat===true||row.is_group===true||m?.group_id!=null||m?.group_chat===true||m?.is_group===true)fail('group chat is unsupported');
  if(!messages&&!header&&!Object.hasOwn(row,'mes')&&['chat_metadata','user_name','character_name'].some(k=>Object.hasOwn(row,k))){header=true;return}
  if(typeof row.mes!=='string')fail('missing mes at line '+lineNo);
  if(++messages>MAX_ROWS)fail('message count exceeds native limit');
 }
 function append(b){length+=b.length;if(length>MAX_RECORD)fail('record exceeds native limit');if(b.length)chunks.push(Buffer.from(b))}
 return {push(b){let start=0;for(let i=0;i<b.length;i++)if(b[i]===10){append(b.subarray(start,i));line();start=i+1}append(b.subarray(start))},
 finish(){if(length)line();return {messages,header}}};
}
function classify(family,path){
 const ext=extname(path).toLowerCase();
 if(family==='unsupportedGroupChats'||family==='files')return {defer:'excluded or requires a separate attachment adapter'};
 if(family==='chats')return {limit:MAX_BYTES,chat:true};
 if(family==='characters'&&ext==='.png')return {limit:imageLimit,card:true};
 if(images.has(family))return imageExtensions.has(ext)?{limit:imageLimit,image:true}:{defer:'image format not supported by native asset store'};
 if(jsonFamilies.has(family))return {limit:jsonLimit,json:true};
 return {defer:'no native adapter'};
}
export const MAX_VALIDATION_BYTES=8*1024*MiB;
export const MAX_SNAPSHOT_BYTES=512*MiB;
export function createMigrationManifest(root,{signal,maxBytes=MAX_VALIDATION_BYTES,maxFiles=20000,sampleLimit=100,progress=()=>{}}={}){
 const entries=[],counts={},seen=new Map(),sample=[];let bytesRead=0,limited=false,duplicates=0,candidateBytes=0,candidateMessages=0,lastProgress=0;
 const bucket=k=>counts[k]??=({candidate:0,invalid:0,deferred:0,duplicateContent:0});
 function notify(force=false){const now=Date.now();if(force||now-lastProgress>=350){lastProgress=now;progress({phase:'validate',files:entries.length,bytesRead,candidateBytes,candidateMessages})}}
 function add(row){
  entries.push(row);bucket(row.family)[row.status]++;
  if(row.sha256&&row.status==='candidate'){
   const key=row.family+':'+row.sha256;
   if(seen.has(key)){row.duplicateContent=true;duplicates++;bucket(row.family).duplicateContent++}
   else seen.set(key,row.path);
  }
  if(row.status==='candidate'){candidateBytes+=row.bytes;candidateMessages+=row.messages??0}
  if(sample.length<sampleLimit)sample.push(row);notify();
 }
 async function file(family,path,expected){
  signal?.throwIfAborted();
  const rel=relative(root,path);
  if(!rel||isAbsolute(rel)||rel==='..'||rel.startsWith('..\\')||rel.startsWith('../'))fail('source outside profile');
  const label=rel.split('\\').join('/');
  const row={family,path:label,bytes:expected.size};
  if(entries.length>=maxFiles){limited=true;return}
  const type=classify(family,path);
  if(type.defer){add({...row,status:'deferred',reason:type.defer});return}
  if(expected.size>type.limit){add({...row,status:'deferred',reason:'file exceeds native size limit'});return}
  if(bytesRead+expected.size>maxBytes){limited=true;add({...row,status:'deferred',reason:'validation byte budget reached'});return}
  let h;
  try{
   if(!!relative(resolve(path),await realpath(path)))fail('symbolic link or redirected source');
   h=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
   const initial=await h.stat();if(!same(expected,initial))fail('source changed since inventory');
   const hash=createHash('sha256'),buf=Buffer.allocUnsafe(64*1024),parts=[],parser=type.chat?chatParser():null;
   let at=0;
   // Read exactly the stat size; a growing file must never evade the budget.
   while(at<initial.size){
    signal?.throwIfAborted();
    const {bytesRead:n}=await h.read(buf,0,Math.min(buf.length,initial.size-at),at);
    if(!n)fail('source truncated during validation');at+=n;bytesRead+=n;notify();
    const b=buf.subarray(0,n);hash.update(b);if(parser)parser.push(b);else parts.push(Buffer.from(b));
   }
   if(!same(initial,await h.stat())||!same(initial,await lstat(path))||!!relative(resolve(path),await realpath(path)))fail('source changed during validation');
   const digest=hash.digest('hex');let details={};
   if(parser){details=parser.finish();if(!details.messages){add({...row,...details,sha256:digest,status:'deferred',reason:'empty chat requires a native story adapter'});return}}
   else {
    const b=Buffer.concat(parts);
    if(type.card){card(pngCard(b));details.format='png-card'}
    else if(type.image){details.format=imageType(b)}
    else {const v=parseJson(b);if(family==='characters')card(v);if(family==='lorebooks')lore(v);if(family==='chronicleExports'&&(v.format!=='sola-chronicle-memory-v1'||!Array.isArray(v.volumes)))fail('unsupported Chronicle export');details.format='json'}
   }
   add({...row,...details,sha256:digest,status:'candidate'});
  }catch(e){
   signal?.throwIfAborted();
   // Parser errors are fixed labels. Do not expose source contents or system paths.
   const message=e?.code?'source unavailable or unsafe':String(e?.message??'validation failed');
   const reason=/^[\p{L}\d ,./:_()-]{1,160}$/u.test(message)?message:'validation failed';
   add({...row,status:'invalid',reason});
  }finally{await h?.close()}
 }
 function finish(){
  notify(true);
  const ordered=[...entries].sort((a,b)=>a.family<b.family?-1:a.family>b.family?1:a.path<b.path?-1:a.path>b.path?1:0);
  // Exclude encounter-order dependent duplicate marker; stable across directory order.
  const hash=createHash('sha256');for(const {duplicateContent,...row} of ordered)hash.update(JSON.stringify(row)+'\n');
  return {schema:1,readOnly:true,limited,bytesRead,candidateBytes,candidateMessages,snapshotByteLimit:MAX_SNAPSHOT_BYTES,snapshotSizeAllowed:candidateBytes<=MAX_SNAPSHOT_BYTES,validationByteLimit:maxBytes,files:entries.length,counts,duplicateContent:duplicates,
   fingerprint:hash.digest('hex'),sample,sampleTruncated:entries.length>sample.length,
   note:'Candidate means basic format validation only. Hash duplicates are not permission to merge separate stories or identities. No data copied, no bindings resolved, no settings values validated.'};
 }
 return {file,finish,entries:()=>entries.map(r=>({...r}))};
}
