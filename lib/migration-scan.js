// P09.9a: read-only inventory. Never return setting values, secrets or story text.
import {lstat,readdir,realpath,open} from 'node:fs/promises';
import {resolve,join,extname} from 'node:path';
import {LibraryError} from './library-store.js';
import {createHash} from 'node:crypto';
import {createMigrationManifest} from './migration-manifest.js';
const exists=async p=>{try{return await lstat(p)}catch(e){if(e.code==='ENOENT')return null;throw e}};
const directory=async p=>(await exists(p))?.isDirectory()===true;
const fail=s=>{throw new LibraryError(s)};
const image=new Set(['.png','.jpg','.jpeg','.webp','.gif','.bmp','.avif']);
const json=new Set(['.json']);
const families=[
 ['chats','chats',new Set(['.jsonl']),true],
 ['characters','characters',new Set(['.png','.json']),false],
 ['personaPortraits','User Avatars',image,false],
 ['attachments','user/images',image,true],
 ['files','user/files',null,true],
 ['backgrounds','backgrounds',image,true],
 ['lorebooks','worlds',json,false],
 ['presets','OpenAI Settings',json,false],
 ['systemPrompts','sysprompt',json,false],
 ['instruct','instruct',json,false],
 ['contextTemplates','context',json,false],
 ['reasoning','reasoning',json,false],
 ['chronicleExports','Starlight Memory',json,true],
 ['unsupportedGroupChats','group chats',new Set(['.jsonl']),true]
];
async function profile(p){return await directory(p)&&((await exists(join(p,'settings.json')))?.isFile()||await directory(join(p,'chats'))&&await directory(join(p,'characters')))}
const countArray=x=>Array.isArray(x)?x.length:0;
const countMap=x=>x&&typeof x==='object'&&!Array.isArray(x)?Object.keys(x).length:0;
export function settingsInventory(s){
 return {personas:countMap(s?.power_user?.personas),personaDescriptions:countMap(s?.power_user?.persona_descriptions),globalRegex:countArray(s?.extension_settings?.regex),connectionProfiles:countArray(s?.extension_settings?.connectionManager?.profiles),proxyProfiles:countArray(s?.proxies??s?.oai_settings?.proxies),hasSummarySettings:!!s?.extension_settings?.summarize};
}
export async function scanMigration(source,{profileName='',signal,maxEntries=100000,validate=false,manifestLimits={},internal=null}={}){
 if(typeof source!=='string'||!source.trim()||source.length>4096)fail('Choose a SillyTavern folder');
 if(!await directory(resolve(source)))fail('Source must be an existing directory, not a symbolic link');
 const root=await realpath(resolve(source));let userRoot=root;
 if(!await profile(root)){
  const data=await directory(join(root,'data'))?join(root,'data'):root,profiles=[];
  for(const entry of await readdir(data,{withFileTypes:true})){
   signal?.throwIfAborted();if(entry.isDirectory()&&await profile(join(data,entry.name)))profiles.push(entry.name);
   if(profiles.length>100)fail('Select a user directory directly');
  }
  profiles.sort();if(!profiles.length)fail('No SillyTavern user directory found');
  if(profiles.length>1&&!profileName)return {state:'choose-profile',profiles};
  const chosen=profileName||profiles[0];if(!profiles.includes(chosen))fail('Choose an enumerated profile');userRoot=join(data,chosen);
 }
 const counts={},issues=[];let settingsDigest=null,privateSettings=null;let visited=0,partial=false;
 const manifest=validate?createMigrationManifest(userRoot,{...manifestLimits,signal}):null;
 const issue=(path,reason)=>{if(issues.length<100)issues.push({path,reason});else partial=true};
 async function safeFolder(parts){let p=userRoot;for(const part of parts){p=join(p,part);const st=await exists(p);if(!st)return null;if(st.isSymbolicLink()){issue(parts.join('/'),'symbolic link skipped');return null}if(!st.isDirectory())return null}return p}
 async function walk(dir,label,c,allowed,recurse,key,depth=0){
  if(depth>32){partial=true;issue(label,'depth limit');return}
  let entries;try{entries=await readdir(dir,{withFileTypes:true})}catch{partial=true;issue(label,'unreadable directory');return}
  for(const e of entries){
   signal?.throwIfAborted();if(visited>=maxEntries){partial=true;return}visited++;
   const p=join(dir,e.name),rel=label+'/'+e.name,st=await exists(p);
   if(!st){partial=true;issue(rel,'disappeared during scan');continue}
   if(st.isSymbolicLink()){issue(rel,'symbolic link skipped');continue}
   if(st.isDirectory()){if(recurse)await walk(p,rel,c,allowed,true,key,depth+1);continue}
   if(st.isFile()&&(!allowed||allowed.has(extname(e.name).toLowerCase()))){c.count++;c.bytes+=st.size;await manifest?.file(key,p,st)}
  }
 }
 for(const [key,folder,allowed,recurse] of families){
  const c={count:0,bytes:0};counts[key]=c;const dir=await safeFolder(folder.split('/'));
  if(dir)await walk(dir,folder,c,allowed,recurse,key);
 }
 const settingsPath=join(userRoot,'settings.json'),st=await exists(settingsPath);let settings=null;
 if(st?.isFile()){
  // Read at most 32 MiB + one byte; never read secrets.json or return settings values.
  const limit=32*1024*1024;
  if(st.size>limit){partial=true;issue('settings.json','size limit')}
  else {let handle;try{handle=await open(settingsPath,'r');const buf=Buffer.alloc(st.size+1);let at=0;while(at<buf.length){signal?.throwIfAborted();const {bytesRead}=await handle.read(buf,at,buf.length-at,at);if(!bytesRead)break;at+=bytesRead}if(at!==st.size)throw Error('changed during scan');const raw=buf.subarray(0,at);privateSettings=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));settings=settingsInventory(privateSettings);settingsDigest=createHash('sha256').update(raw).digest('hex')}catch(e){signal?.throwIfAborted();partial=true;issue('settings.json','invalid or changed settings')}finally{await handle?.close()}}
 }else if(st?.isSymbolicLink())issue('settings.json','symbolic link skipped');
 const validation=manifest?.finish();if(validation){validation.fingerprint=createHash('sha256').update(JSON.stringify([validation.fingerprint,settingsDigest])).digest('hex');if(validation.limited)partial=true}if(internal)internal({userRoot,entries:manifest?.entries()??[],settings:privateSettings});
 return {state:'scanned',counts,settings,...(validation?{validation}:{}),settingsPresent:st?.isFile()===true,partial,issues,visited,readOnly:true,notYetCounted:['Chronicle/Genesis/Anima/Identity Registry exports and browser storage','Summary and chat metadata','embedded lorebooks and media references','exact per-chat bindings'],excluded:['themes','custom CSS','appearance preferences','other extension data','API secrets'],note:validate?'Read-only validation; no import or binding resolution performed':'Preliminary counts only; no import, content validation or deduplication performed'};
}
