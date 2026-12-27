import {createReadStream} from 'node:fs';
import {lstat,readdir} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const own=(v,k)=>Object.hasOwn(v,k);
const keys=s=>new Set(s.split(' '));
const HEADER=keys('user_name character_name chat_metadata create_date');
const META=keys('note_prompt note_interval note_position note_depth note_role variables world_info persona main_chat timedWorldInfo extensions regex_scripts regexScripts integrity tainted');
const ROW=keys('name mes is_user is_system send_date swipes swipe_id swipe_info extra gen_started gen_finished is_name force_avatar original_avatar title');
const EXTRA=keys('type isSmallSys bias reasoning reasoning_type reasoning_duration reasoning_signature token_count memory summary image media media_index inline_image title api model time_to_first_token generation_ms excludeFromContext exclude_from_context is_hidden usage references finish_reason audit_id generation_mode generation_identity generation_preset generation_connection_profile recovered_partial');
const VARIANT=keys('reasoning reasoning_type reasoning_duration reasoning_signature bias memory summary api model time_to_first_token generation_ms generation_connection_profile');
const TAGS=keys('en ru details summary think thought reasoning');
const MACROS=keys('char user original getvar setvar addvar incvar decvar getglobalvar setglobalvar random roll pick if else /if persona description personality scenario input lastmessage');
function inventory(target,v,allowed){if(obj(v))for(const k of Object.keys(v)){const n=allowed.has(k)?k:'other';target[n]=(target[n]??0)+1}}
function duplicateKeys(s){
 const stack=[];let n=0;
 for(const [x] of s.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:,]|[^{}\[\]:,\s"]+/g)){
  const top=stack.at(-1);
  if(x==='{'||x==='[')stack.push({object:x==='{',keys:new Set(),expect:x==='{'});
  else if(x==='}'||x===']')stack.pop();
  else if(x===','&&top?.object)top.expect=true;
  else if(top?.object&&top.expect&&x.startsWith('"')){const k=JSON.parse(x);if(top.keys.has(k))n++;top.keys.add(k);top.expect=false}
 }
 return n;
}
function unpaired(s){for(let i=0;i<s.length;i++){const n=s.charCodeAt(i);if(n>=0xd800&&n<=0xdbff){const a=s.charCodeAt(i+1);if(!(a>=0xdc00&&a<=0xdfff))return true;i++}else if(n>=0xdc00&&n<=0xdfff)return true}return false}
function inspectText(s,hit,scope){
 if(typeof s!=='string')return;
 if(unpaired(s))hit('WARN','UNPAIRED_SURROGATE',scope);
 if(s.includes('\ufeff'))hit('INFO','EMBEDDED_BOM',scope);
 if(s.includes('\r'))hit('INFO','TEXT_CR',scope);
 if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s))hit('WARN','TEXT_CONTROL',scope);
 if(/[\u200b-\u200d\u00a0\u2800]/.test(s))hit('INFO','SPECIAL_SPACING',scope);
 if(s!==s.normalize('NFC'))hit('INFO','NON_NFC',scope);
 if(s!==s.trim())hit('INFO','BOUNDARY_WHITESPACE',scope);
 const stack=[];
 for(const m of s.matchAll(/<(\/?)([a-z][\w-]*)(?=[\s/>])(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi)){
  const tag=m[2].toLowerCase();if(!TAGS.has(tag))continue;
  if(m[2]!==tag)hit('INFO','TAG_CASE',scope+':'+tag);
  if(/\/\s*>$/.test(m[0]))continue;
  if(m[1]){if(stack.at(-1)===tag)stack.pop();else hit('WARN','UNMATCHED_CLOSE',scope+':'+tag)}else stack.push(tag);
 }
 for(const tag of new Set(stack))hit('WARN','UNCLOSED_TAG',scope+':'+tag);
 for(const m of s.matchAll(/\{\{([^{}]{1,512})\}\}/g)){
  const h=m[1].trim().toLowerCase(),k=h.startsWith('//')?'comment':h.split(/[:\s]/,1)[0];
  hit('INFO','RAW_MACRO',scope+':'+(MACROS.has(k)||k==='comment'?k:'other'));
 }
}
async function* lines(path,maxLine=16*1024*1024){
 const chunks=[];let length=0,large=false,line=0;
 for await(const chunk of createReadStream(path,{highWaterMark:64*1024})){
  let at=0;
  while(at<chunk.length){
   const end=chunk.indexOf(10,at),part=chunk.subarray(at,end<0?chunk.length:end);
   length+=part.length;if(length>maxLine){large=true;chunks.length=0}else if(!large)chunks.push(part);
   if(end<0)break;
   yield {line:++line,bytes:large?null:Buffer.concat(chunks,length),eol:true};
   chunks.length=0;length=0;large=false;at=end+1;
  }
 }
 if(length||large)yield {line:++line,bytes:large?null:Buffer.concat(chunks,length),eol:false};
}
function decode(record){
 if(!record.bytes)return {error:'LINE_LIMIT'};
 let s;try{s=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(record.bytes)}catch{return {error:'INVALID_UTF8'}}
 const bom=s.startsWith('\ufeff');if(bom)s=s.slice(1);
 if(!s.trim())return {blank:true,bom};
 let value;try{value=JSON.parse(s)}catch{return {error:'INVALID_JSON',bom}}
 if(!obj(value))return {error:'NON_OBJECT',bom};
 return {value,bom,duplicate:duplicateKeys(s)};
}
export async function auditLegacyFile(path){
 const stats={bytes:(await lstat(path)).size,lines:0,messages:0,swipes:0,hidden:0,lf:0,crlf:0,noFinalEol:false,roleRuns:{raw:{user:0,assistant:0,max:0},visible:{user:0,assistant:0,max:0}},distinctNames:{user:0,assistant:0}};
 const schema={header:{},metadata:{},message:{},extra:{},swipeExtra:{}},findings=new Map(),names={user:new Set(),assistant:new Set()},runs={raw:{last:null,len:0},visible:{last:null,len:0}};
 let line=0,first=true;
 const hit=(severity,code,scope='record')=>{const k=severity+'|'+code+'|'+scope;let v=findings.get(k);if(!v){v={severity,code,scope,count:0,lineIndices:[]};findings.set(k,v)}v.count++;if(v.lineIndices.length<20&&v.lineIndices.at(-1)!==line)v.lineIndices.push(line)};
 function run(kind,role){const a=runs[kind],b=stats.roleRuns[kind];if(a.last!==role){a.last=role;a.len=0;b[role]++}a.len++;b.max=Math.max(b.max,a.len)}
 for await(const record of lines(path)){
  line=record.line;stats.lines++;
  if(record.eol){if(record.bytes?.at(-1)===13)stats.crlf++;else stats.lf++}else stats.noFinalEol=true;
  const p=decode(record);if(p.bom)hit(line===1?'INFO':'WARN',line===1?'FILE_BOM':'LINE_BOM');
  if(p.error){hit('ERROR',p.error);first=false;continue}if(p.blank){hit('INFO','BLANK_LINE');continue}
  if(p.duplicate)hit('ERROR','DUPLICATE_JSON_KEY');
  const r=p.value;
  if(!own(r,'mes')&&(own(r,'chat_metadata')||own(r,'user_name')||own(r,'character_name'))){
   if(!first)hit('ERROR','EXTRA_HEADER');first=false;inventory(schema.header,r,HEADER);
   const m=r.chat_metadata;inventory(schema.metadata,m,META);
   if(own(r,'chat_metadata')&&!obj(m))hit('WARN','METADATA_TYPE');
   if(obj(m))for(const k of META)if(own(m,k)&&m[k]!=null&&m[k]!=='')hit('INFO','CHAT_METADATA_FIELD',k);
   continue;
  }
  if(first)hit('INFO','HEADER_ABSENT');first=false;
  stats.messages++;inventory(schema.message,r,ROW);inventory(schema.extra,r.extra,EXTRA);
  if(typeof r.mes!=='string')hit('ERROR','MESSAGE_TEXT_TYPE');
  for(const k of ['is_user','is_system'])if(typeof r[k]!=='boolean')hit('INFO','ROLE_FLAG_NON_BOOLEAN',k);
  if(r.is_user===true&&r.is_system===true)hit('WARN','ROLE_FLAG_CONFLICT');
  if(r.is_system===true)stats.hidden++;
  const role=r.is_user===true?'user':'assistant';run('raw',role);
  if(r.is_system!==true){if(typeof r.name==='string')names[role].add(r.name);if(typeof r.mes==='string'&&r.mes.trim())run('visible',role);else hit('WARN','EMPTY_VISIBLE_MESSAGE')}
  for(const k of ['is_name','force_avatar','original_avatar','title'])if(own(r,k))hit('INFO','LEGACY_ROW_FIELD',k);
  if(own(r,'extra')&&!obj(r.extra))hit('WARN','EXTRA_TYPE');
  if(obj(r.extra))for(const k of EXTRA)if(own(r.extra,k)&&r.extra[k]!=null)hit('INFO','EXTRA_FIELD',k);
  inspectText(r.mes,hit,'active');
  if(own(r,'swipes')&&!Array.isArray(r.swipes))hit('ERROR','SWIPES_TYPE');
  if(Array.isArray(r.swipes)){
   stats.swipes+=r.swipes.length;
   if(r.swipes.length){if(!Number.isInteger(r.swipe_id)||r.swipe_id<0||r.swipe_id>=r.swipes.length)hit('ERROR','SWIPE_INDEX');else if(r.mes!==r.swipes[r.swipe_id])hit('ERROR','SWIPE_DESYNC')}
   for(let i=0;i<r.swipes.length;i++){const s=r.swipes[i];if(typeof s!=='string')hit('ERROR','SWIPE_TEXT_TYPE');else if(!s.trim())hit('WARN','EMPTY_SWIPE');if(i!==r.swipe_id)inspectText(s,hit,'alternative')}
  }
  if(own(r,'swipe_info')&&!Array.isArray(r.swipe_info))hit('WARN','SWIPE_INFO_TYPE');
  if(Array.isArray(r.swipe_info)){
   if(!Array.isArray(r.swipes)||r.swipe_info.length!==r.swipes.length)hit('WARN','SWIPE_INFO_LENGTH');
   for(const x of r.swipe_info){if(!obj(x)){hit('INFO','SWIPE_INFO_MISSING');continue}inventory(schema.swipeExtra,x.extra,EXTRA)}
   const a=r.swipe_info[r.swipe_id]?.extra;
   if(obj(a)&&obj(r.extra))for(const k of VARIANT)if((own(a,k)||own(r.extra,k))&&!isDeepStrictEqual(a[k],r.extra[k]))hit('WARN','SWIPE_EXTRA_DIFF',k);
  }
 }
 if(stats.lf&&stats.crlf)hit('INFO','MIXED_EOL');
 for(const k of ['user','assistant'])stats.distinctNames[k]=names[k].size;
 return {stats,schema,findings:[...findings.values()]};
}
async function* records(path){for await(const l of lines(path)){const p=decode(l);if(p.blank)continue;yield p}}
export async function compareLegacyFiles(a,b){
 const x=records(a),y=records(b);let pairs=0,equal=0,different=0,unreadable=0,onlyA=0,onlyB=0;const sample=[];
 try{while(true){const [u,v]=await Promise.all([x.next(),y.next()]);if(u.done&&v.done)break;if(u.done){onlyB++;continue}if(v.done){onlyA++;continue}pairs++;if(u.value.error||v.value.error||u.value.duplicate||v.value.duplicate)unreadable++;else if(isDeepStrictEqual(u.value.value,v.value.value))equal++;else{different++;if(sample.length<20)sample.push(pairs)}}}
 finally{await Promise.allSettled([x.return(),y.return()])}
 return {pairs,equal,different,unreadable,onlyA,onlyB,differentRecordSamples:sample,alignment:'nonblank-record-position'};
}
export async function* legacyPaths(path){
 const st=await lstat(path);if(st.isSymbolicLink())return;
 if(st.isFile()){if(extname(path).toLowerCase()==='.jsonl')yield path;return}
 if(!st.isDirectory())return;
 const list=await readdir(path,{withFileTypes:true});list.sort((a,b)=>a.name.localeCompare(b.name));
 for(const entry of list){if(entry.isDirectory()||entry.isFile()&&extname(entry.name).toLowerCase()==='.jsonl')yield* legacyPaths(join(path,entry.name))}
}
