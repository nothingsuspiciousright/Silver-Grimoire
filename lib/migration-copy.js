// An independent, staged data root; no mutation or merge of the active library.
import {createHash,randomUUID} from 'node:crypto';
import {constants,createReadStream} from 'node:fs';
import {open,mkdir,lstat,realpath,readFile,rename,rm,link,readdir} from 'node:fs/promises';
import {join,resolve,relative,isAbsolute,dirname,basename,extname} from 'node:path';
import {createInterface} from 'node:readline';
import {scanMigration} from './migration-scan.js';
import {MAX_SNAPSHOT_BYTES} from './migration-manifest.js';
import {statfs} from 'node:fs/promises';
import {createLibrary,LibraryError} from './library-store.js';
import {createIdentity,pngCard} from './identity-store.js';
import {createNarrative} from './narrative-store.js';
import {createSpectrum} from './spectrum-store.js';
import {importedAuthorNote,normalizeSettings} from './spectrum-core.js';
import {validateRules} from '../public/regex-core.js';
import {importLegacyMemory} from './migration-memory.js';
import {migrationIntegrity} from './migration-integrity.js';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const str=v=>typeof v==='string'?v:'';
const stem=p=>basename(p,extname(p));
const fail=(s,status=400)=>{throw new LibraryError(s,status)};
const exists=async p=>{try{return await lstat(p)}catch(e){if(e.code==='ENOENT')return null;throw e}};
const within=(root,p)=>{const r=relative(root,p);return !!r&&!isAbsolute(r)&&r!=='..'&&!r.startsWith('../')&&!r.startsWith('..\\')};
const safeParts=p=>typeof p==='string'&&p.split('/').every(x=>x&&x!=='.'&&x!=='..'&&!/[\\:\x00-\x1f]/.test(x));
const json=async p=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readFile(p)));
async function write(p,value){const h=await open(p,'wx',0o600);try{await h.writeFile(JSON.stringify(value,null,2)+'\n');await h.sync()}finally{await h.close()}}
async function copyVerified(root,row,dest,signal){
 if(!safeParts(row.path))fail('Unsupported source path');
 const p=resolve(root,...row.path.split('/'));if(!within(root,p)||!!relative(p,await realpath(p)))fail('Source path redirected');
 const before=await lstat(p);if(!before.isFile()||before.isSymbolicLink()||before.size!==row.bytes)fail('Source changed after preflight',409);
 let src,dst;
 try{
  src=await open(p,constants.O_RDONLY|(constants.O_NOFOLLOW??0));const initial=await src.stat();
  if(initial.dev!==before.dev||initial.ino!==before.ino||initial.size!==before.size)fail('Source changed after preflight',409);
  await mkdir(dirname(dest),{recursive:true,mode:0o700});if(relative(dirname(dest),await realpath(dirname(dest))))fail('Migration copy destination redirected');dst=await open(dest,'wx',0o600);
  const h=createHash('sha256'),buf=Buffer.allocUnsafe(64*1024);let at=0;
  while(at<row.bytes){signal?.throwIfAborted();const {bytesRead:n}=await src.read(buf,0,Math.min(buf.length,row.bytes-at),at);if(!n)fail('Source truncated',409);const b=buf.subarray(0,n);h.update(b);await dst.writeFile(b);at+=n}
  const end=await src.stat(),last=await lstat(p);
  if(end.size!==initial.size||end.mtimeMs!==initial.mtimeMs||end.ctimeMs!==initial.ctimeMs||last.dev!==initial.dev||last.ino!==initial.ino||!!relative(p,await realpath(p))||h.digest('hex')!==row.sha256)fail('Source hash changed after preflight',409);
  await dst.sync();
 }finally{await src?.close();await dst?.close()}
}
// Checkpoints contain only complete verified files. A temporary file is never a checkpoint.
// Unique owner markers avoid stealing a live process's lock. Competing
// contenders may both decline, but cannot both pass while their markers exist.
function processAlive(pid){if(!Number.isSafeInteger(pid)||pid<=0)return true;try{process.kill(pid,0);return true}catch(e){return e.code!=='ESRCH'}}
async function removeOwnedDirectory(parent,name){const p=join(parent,name),st=await exists(p);if(!st)return;if(!st.isDirectory()||st.isSymbolicLink()||relative(p,await realpath(p)))fail('Temporary migration path redirected',409);await rm(p,{recursive:true,force:true})}
async function acquireMigrationJob(parent,fingerprint){
 const prefix='.job-'+fingerprint+'-',name=prefix+process.pid+'-'+randomUUID(),path=join(parent,name);
 const marker=new RegExp('^'+prefix+'(\\d+)-[a-f0-9-]{36}$');
 const stages=new RegExp('^\\.stage-'+fingerprint+'-(\\d+)-[a-f0-9-]{36}$');
 await mkdir(path,{mode:0o700});
 try{
  for(const other of await readdir(parent)){
   const m=marker.exec(other);if(!m||other===name)continue;
   if(processAlive(Number(m[1])))fail('A migration of this archive is already running; retry after it finishes',409);
   await removeOwnedDirectory(parent,other);
  }
  for(const other of await readdir(parent)){
   const m=stages.exec(other);if(m&&!processAlive(Number(m[1])))await removeOwnedDirectory(parent,other);
  }
  return async()=>removeOwnedDirectory(parent,name);
 }catch(e){await removeOwnedDirectory(parent,name);throw e}
}
async function cleanPartialCopies(cache,candidates){
 const expected=new Set(candidates.map(r=>r.path)),dirs=new Map();
 for(const r of candidates){if(!safeParts(r.path))fail('Unsupported source path');const dir=dirname(r.path),names=dirs.get(dir)??new Set();names.add(basename(r.path));dirs.set(dir,names)}
 for(const [dir,names] of dirs){
  const p=join(cache,dir);if(!await exists(p))continue;
  if(relative(p,await realpath(p))||!(await lstat(p)).isDirectory())fail('Checkpoint parent redirected',409);
  for(const name of await readdir(p)){
   const m=/^(.*)\.part-[a-f0-9-]{36}$/.exec(name);
   if(!m||!names.has(m[1])||expected.has(dir==='.'?name:dir.replaceAll('\\','/')+'/'+name))continue;
   const file=join(p,name),st=await lstat(file);if(st.isFile()&&!st.isSymbolicLink())await rm(file);
  }
 }
}
async function checkpointValid(path,row,signal){
 const st=await exists(path);if(!st)return false;
 if(!st.isFile()||st.isSymbolicLink()||relative(path,await realpath(path)))fail('Checkpoint path redirected',409);
 if(st.size!==row.bytes)return false;
 const h=await open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
 try{
  const first=await h.stat();if(first.dev!==st.dev||first.ino!==st.ino||first.size!==st.size)return false;
  const digest=createHash('sha256'),buf=Buffer.allocUnsafe(64*1024);let at=0;
  while(at<first.size){signal?.throwIfAborted();const {bytesRead:n}=await h.read(buf,0,Math.min(buf.length,first.size-at),at);if(!n)return false;digest.update(buf.subarray(0,n));at+=n}
  const last=await h.stat(),current=await lstat(path);
  return last.size===first.size&&last.mtimeMs===first.mtimeMs&&last.ctimeMs===first.ctimeMs&&current.dev===first.dev&&current.ino===first.ino&&!relative(path,await realpath(path))&&digest.digest('hex')===row.sha256;
 }finally{await h.close()}
}
async function checkpointCopy(source,row,cache,dest,signal){
 if(!safeParts(row.path))fail('Unsupported source path');
 const p=join(cache,...row.path.split('/'));if(!within(cache,p))fail('Invalid checkpoint path');
 await mkdir(dirname(p),{recursive:true,mode:0o700});
 if(relative(dirname(p),await realpath(dirname(p))))fail('Checkpoint parent redirected',409);
 const reused=await checkpointValid(p,row,signal);
 if(!reused){
  const temp=p+'.part-'+randomUUID();
  try{await copyVerified(source,row,temp,signal);signal?.throwIfAborted();await rename(temp,p)}
  finally{await rm(temp,{force:true})}
 }
 await mkdir(dirname(dest),{recursive:true,mode:0o700});
 if(relative(dirname(dest),await realpath(dirname(dest))))fail('Migration copy destination redirected');
 try{await link(p,dest)}
 catch(e){
  if(!['EXDEV','EPERM','EACCES','ENOTSUP','EOPNOTSUPP','ENOSYS','EMLINK'].includes(e.code))throw e;
  await copyVerified(cache,row,dest,signal);
 }
 if(!await checkpointValid(dest,row,signal))fail('Checkpoint changed during staging',409);
 return reused;
}
const unique=(map,k,v)=>{if(map.has(k)&&map.get(k)!==v)map.set(k,null);else map.set(k,v)};
const one=(map,k)=>typeof k==='string'?map.get(k)??null:null;
function connectionProfiles(s){
 const profiles=[],unresolved=[];
 const all=s?.extension_settings?.connectionManager?.profiles;
 for(const p of Array.isArray(all)?all:[]){
  if(!obj(p))continue;
  const name=str(p.name).trim().slice(0,160),model=str(p.model).trim().slice(0,200);
  let u;try{u=new URL(str(p.endpoint||p.reverse_proxy||p.server_url||p.api_url))}catch{}
  if(!name||!model||!u||u.username||u.password||u.search||u.hash||!(u.protocol==='https:'||u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname))||profiles.length>=30){unresolved.push({name:name||'Unnamed profile',model,reason:'explicit safe API address/model required'});continue}
  profiles.push({id:randomUUID(),name,model,endpoint:u.toString(),stream:true,media:false,usage:false,keyless:false,reasoning:'',discoveryMode:'auto',adaptSystem:false});
 }
 return {profiles,unresolved};
}
async function headerAndSummary(path,headerOnly=false){
 const lines=createInterface({input:createReadStream(path),crlfDelay:Infinity});
 let header={},first=true,summary='';
 for await(let line of lines){line=line.replace(/^\uFEFF/,'');if(!line.trim())continue;const r=JSON.parse(line);
  if(first&&!Object.hasOwn(r,'mes')){header=r;first=false;if(headerOnly)break;continue}first=false;if(headerOnly)break;
  if(typeof r.extra?.memory==='string'&&r.extra.memory.trim())summary=r.extra.memory;
 }
 return {header,summary};
}
// A conservative estimate, not a guarantee: raw copies, originals, row objects,
// filesystem allocation overhead and version/index overhead.
export async function migrationCapacity(activeRoot,validation,{lazy=false}={}){
 const bytes=Number(validation?.candidateBytes??0),messages=Number(validation?.candidateMessages??0);
 const estimatedRequiredBytes=lazy?2*bytes+128*1024*1024:3*bytes+8192*messages+128*1024*1024;
 let availableBytes=null;
 try{const s=await statfs(dirname(resolve(activeRoot)),{bigint:true});availableBytes=Number(s.bavail*s.bsize);if(!Number.isFinite(availableBytes))availableBytes=null}catch{}
 return {estimatedRequiredBytes,availableBytes,spaceAllowed:availableBytes===null?null:availableBytes>=estimatedRequiredBytes};
}
export async function createMigrationSnapshot(activeRoot,{source,profileName='',fingerprint,signal,progress=()=>{},lazy=false}={}){
 if(typeof fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(fingerprint))fail('Run content preflight first');
 let privateData;const scan=await scanMigration(source,{profileName,signal,validate:true,manifestLimits:{progress},internal:x=>{privateData=x}});
 if(scan.state!=='scanned'||scan.partial||scan.validation?.fingerprint!==fingerprint)fail('Source changed, profile unresolved or scan incomplete; run preflight again',409);
 const {userRoot,entries,settings}=privateData;
 if(!lazy&&scan.validation.candidateBytes>MAX_SNAPSHOT_BYTES)fail('Large archive verified; resumable snapshot import not yet enabled above 512 MiB',409);
 const input=resolve(activeRoot),active=join(await realpath(dirname(input)),basename(input)),parent=active+'.migrations';
 if((await exists(active))?.isSymbolicLink())fail('Active data root is redirected');
 if(!relative(userRoot,active)||within(userRoot,parent)||within(active,userRoot)||within(userRoot,active))fail('Source and destination must be separate');
 await mkdir(parent,{recursive:true,mode:0o700});if((await lstat(parent)).isSymbolicLink()||relative(parent,await realpath(parent)))fail('Migration destination is redirected');
 const final=join(parent,fingerprint+(lazy?'-lazy':'')),ready=join(final,'migration-report.json');
 if(await exists(final)){
  if((await lstat(final)).isSymbolicLink())fail('Migration destination is redirected');
  const old=await json(ready);if(old.fingerprint!==fingerprint||old.state!=='ready')fail('Existing snapshot is not a committed migration',409);
  const integrity=await migrationIntegrity(final,{signal,progress});if(integrity.state==='failed')fail('Existing snapshot has damaged originals; preserve it for recovery',409);
  return {...old,root:final,reused:true,integrity:integrity.state};
 }
 const release=await acquireMigrationJob(parent,fingerprint);
 const cache=lazy?join(parent,'.resume-'+fingerprint):null,stage=join(parent,'.stage-'+fingerprint+'-'+process.pid+'-'+randomUUID());
 const candidates=entries.filter(r=>r.status==='candidate');
 try{
  signal?.throwIfAborted();
  // A competing process may have published while we were acquiring the marker.
  if(await exists(final))fail('Snapshot already exists; retry after verifying it',409);
  if(cache){await mkdir(cache,{recursive:true,mode:0o700});if((await lstat(cache)).isSymbolicLink()||relative(cache,await realpath(cache)))fail('Checkpoint root redirected',409);await cleanPartialCopies(cache,candidates)}
  const capacity=await migrationCapacity(activeRoot,scan.validation,{lazy});
  if(capacity.spaceAllowed===false)fail('Insufficient free space for conservative migration estimate',409);
  await mkdir(stage,{mode:0o700});
 }catch(e){await release();throw e}
 const copies=join(stage,'migration-sources'),report=[],mapping=[],assets=new Map(),lorebooks=new Map(),characters=new Map(),personas=new Map(),presets=new Map(),bg=new Map(),chatIds=new Map();
 const library=createLibrary(stage),identity=createIdentity(stage),narrative=createNarrative(stage,library,identity),spectrum=createSpectrum(stage,narrative,identity);
 const lazyStories=[];
 const backgrounds=[],storyBackgrounds={},connection=connectionProfiles(settings),stats={copied:0,reusedCopies:0,stories:0,lazyStories:0,characters:0,personas:0,lorebooks:0,presets:0,backgrounds:0,attachments:0,summaries:0,regex:0,memoryExports:0};
 const p=r=>join(copies,...r.path.split('/'));
 const family=k=>candidates.filter(r=>r.family===k);
 const warn=(r,reason)=>report.push({kind:r.family,path:r.path,reason});
 let published=false;
 try{
  for(const r of entries)if(r.status!=='candidate')warn(r,r.reason??r.status);
  for(const r of candidates){
   signal?.throwIfAborted();if(cache){if(await checkpointCopy(userRoot,r,cache,p(r),signal))stats.reusedCopies++}else await copyVerified(userRoot,r,p(r),signal);stats.copied++;
   progress({phase:'copy',done:stats.copied,total:candidates.length,reused:stats.reusedCopies});
  }
  const globalNames=Array.isArray(settings?.world_info?.globalSelect)?settings.world_info.globalSelect:[];
  for(const r of family('lorebooks')){
   signal?.throwIfAborted();const payload=await json(p(r)),name=stem(r.path);
   try{const item=await identity.save({kind:'lorebook',name,payload,global:globalNames.includes(name)});unique(lorebooks,name,item.id);mapping.push({path:r.path,id:item.id});stats.lorebooks++}catch{warn(r,'native lorebook validation refused; original copy retained')}
  }
  const tagMap=settings?.tag_map;
  for(const r of family('characters')){
   signal?.throwIfAborted();const name=stem(r.path);
   try{
    const b=await readFile(p(r)),png=r.format==='png-card',payload=png?pngCard(b):JSON.parse(b.toString('utf8')),d=payload.data??payload;
    const portrait=png?(await identity.upload(b)).hash:null,world=one(lorebooks,d.extensions?.world);
    const file=basename(r.path),tags=obj(tagMap)&&Object.hasOwn(tagMap,file)&&Array.isArray(tagMap[file])&&tagMap[file].every(x=>typeof x==='string')?tagMap[file]:null;
    const item=await identity.save({kind:'character',payload,portrait,worldInfoBooks:world?[world]:[],worldInfoIdentity:{filename:file,tagIds:tags}});
    unique(characters,name,item.id);unique(characters,file,item.id);mapping.push({path:r.path,id:item.id});stats.characters++;
    if(d.extensions?.world&&!world)warn(r,'character lorebook reference unresolved');
   }catch{warn(r,'native character validation refused; original copy retained')}
  }
  for(const k of ['personaPortraits','backgrounds','attachments'])for(const r of family(k)){
   signal?.throwIfAborted();try{
    const a=await identity.upload(await readFile(p(r)));assets.set(r.path,a.hash);mapping.push({path:r.path,hash:a.hash});
    if(k==='backgrounds'){unique(bg,basename(r.path),a.hash);if(!backgrounds.some(x=>x.hash===a.hash))backgrounds.push({hash:a.hash,name:basename(r.path)});stats.backgrounds++}
    if(k==='attachments')stats.attachments++;
   }catch{warn(r,'native asset validation refused; original copy retained')}
  }
  const pu=settings?.power_user??{};
  for(const [avatar,name] of Object.entries(obj(pu.personas)?pu.personas:{})){
   signal?.throwIfAborted();
   if(typeof name!=='string'||!name.trim()||!safeParts(avatar)||avatar.includes('/')){report.push({kind:'persona',reason:'invalid persona record'});continue}
   const d=pu.persona_descriptions?.[avatar],description=typeof d==='string'?d:str(d?.description);
   try{const item=await identity.save({kind:'persona',name,description,...(typeof d?.title==='string'&&d.title.length<=1000?{shortTitle:d.title}:{}),portrait:assets.get('User Avatars/'+avatar)??null});personas.set(avatar,item.id);mapping.push({kind:'persona',avatar,id:item.id});stats.personas++}catch{report.push({kind:'persona',reason:'native persona validation refused'})}
  }
  for(const r of family('presets')){
   signal?.throwIfAborted();try{const item=await spectrum.save({name:stem(r.path),preset:await json(p(r))});unique(presets,stem(r.path),item.id);mapping.push({path:r.path,id:item.id});stats.presets++}catch{warn(r,'native preset validation refused; original copy retained')}
  }
  const rules=settings?.extension_settings?.regex;
  if(Array.isArray(rules))try{validateRules(rules);await spectrum.regexStore.save({revision:0,enabled:false,rules});stats.regex=rules.length;report.push({kind:'regex',reason:'global scripts imported disabled; review and enable explicitly'})}catch{report.push({kind:'regex',reason:'native regex validation refused; original settings untouched'})}
  const chosenPreset=one(presets,settings?.oai_settings?.preset_settings_openai);
  for(const r of family('chats')){
   signal?.throwIfAborted();
   const {header,summary}=await headerAndSummary(p(r),lazy),meta=obj(header.chat_metadata)?header.chat_metadata:{};
   const folder=r.path.split('/')[1],character=one(characters,folder),persona=one(personas,meta.persona),book=one(lorebooks,meta.world_info);
   const binding={character,persona,lorebooks:book?[book]:[],locked:!!persona&&meta.persona_lock===true};
   const note=importedAuthorNote(meta,settings?.extension_settings?.note??{},folder);
   const presetSettings=chosenPreset?normalizeSettings({preset:chosenPreset,context:settings?.oai_settings?.openai_max_context,output:settings?.oai_settings?.openai_max_tokens,regex:false,note}):note?{note}:null;
   if(lazy){
    const id=createHash('sha256').update(fingerprint+'\n'+r.path).digest('hex').slice(0,32),updatedAt=new Date((await lstat(join(userRoot,...r.path.split('/')))).mtimeMs).toISOString();
    lazyStories.push({id,path:r.path,sha256:r.sha256,bytes:r.bytes,messages:r.messages,title:stem(r.path).slice(0,200),updatedAt,binding,spectrum:presetSettings});
    const background=one(bg,meta.background);if(background)storyBackgrounds[id]=background;
    if(!character)warn(r,'character folder did not resolve uniquely');if(meta.persona&&!persona)warn(r,'persona reference unresolved');if(meta.world_info&&!book)warn(r,'chat lorebook reference unresolved');if(meta.background&&!background)warn(r,'background reference unresolved');
    mapping.push({path:r.path,id,original:r.sha256,lazy:true});chatIds.set(r.path.slice('chats/'.length,-'.jsonl'.length),id);stats.stories++;stats.lazyStories++;
    progress({phase:'convert',done:stats.stories,total:family('chats').length});continue;
   }
   const original=await library.importStream(createReadStream(p(r)),basename(r.path));
   let story=await narrative.create({source:original.entry.id,title:stem(r.path),binding});
   const action=async a=>{await narrative.mutate(story.id,{revision:story.revision,...a});story=await narrative.snapshot(story.id)};
   if(presetSettings)await action({op:'spectrum',settings:presetSettings});
   if(summary)try{await action({op:'memory',action:{type:'summary-current-edit',text:summary}});stats.summaries++}catch{warn(r,'summary exceeds native limits; retained in original JSONL')}
   const background=one(bg,meta.background);if(background)storyBackgrounds[story.id]=background;
   if(!character)warn(r,'character folder did not resolve uniquely');
   if(meta.persona&&!persona)warn(r,'persona reference unresolved');
   if(meta.world_info&&!book)warn(r,'chat lorebook reference unresolved');
   if(meta.background&&!background)warn(r,'background reference unresolved');
   mapping.push({path:r.path,original:original.entry.id,id:story.id});chatIds.set(r.path.slice('chats/'.length,-'.jsonl'.length),story.id);stats.stories++;
   progress({phase:'convert',done:stats.stories,total:family('chats').length});
  }
  const lazyById=new Map(lazyStories.map(s=>[s.id,s]));
  for(const r of family('chronicleExports')){
   signal?.throwIfAborted();const key=r.path.slice('Starlight Memory/'.length,-'.json'.length),id=chatIds.get(key);stats.memoryExports++;
   if(!id){warn(r,'no exact matching chat relative path; original export retained');continue}
   if(lazy){const entry=lazyById.get(id);if(entry.memoryExport){warn(r,'multiple legacy exports for same chat; additional raw copy retained');continue}entry.memoryExport={path:r.path,sha256:r.sha256,bytes:r.bytes};warn(r,'legacy memory will be verified and restored on first open; review before activation');continue}
   await importLegacyMemory(narrative,await narrative.snapshot(id),await json(p(r)),report,signal);
  }
  for(const r of candidates.filter(x=>['systemPrompts','instruct','contextTemplates','reasoning'].includes(x.family)))warn(r,'raw template retained; native activation not mapped');
  if(connection.unresolved.length)report.push({kind:'connections',reason:'some profiles require manual endpoint/model mapping',count:connection.unresolved.length});
  if(lazy)await write(join(stage,'migration-lazy.json'),{schema:1,stories:lazyStories});
 else for(const r of family('chats')){signal?.throwIfAborted();const m=mapping.find(x=>x.path===r.path);await library.verify(m.original)}
  const list=await narrative.list();if(list.warnings||list.stories.length!==stats.stories)fail('Native story verification failed',500);
  await write(join(stage,'migration-browser.json'),{schema:1,backgrounds,storyBackgrounds,profiles:connection.profiles,unresolvedProfiles:connection.unresolved});
  await write(join(stage,'migration-map.json'),{schema:1,fingerprint,entries:mapping});
  const result={state:'ready',schema:1,fingerprint,lazy:!!lazy,stats,issues:report.slice(0,200),issueCount:report.length,sourceFiles:candidates.length,limitations:['Separate data root; no live merge','No API keys from settings or old theme settings','Unsupported raw templates/attachments and legacy memory metadata need explicit review','Profile selection and background registration require browser bridge; no automatic API requests']};
  await write(join(stage,'migration-integrity.json'),{schema:1,fingerprint,files:candidates.map(r=>({path:r.path,sha256:r.sha256,bytes:r.bytes}))});
  await write(join(stage,'migration-issues.json'),{schema:1,issues:report});
  await write(join(stage,'migration-report.json'),result);
  signal?.throwIfAborted();try{await rename(stage,final);published=true}catch(e){if(await exists(final))fail('Snapshot already exists; retry after verifying it',409);throw e}
  return {...result,root:final,reused:false};
 }finally{
  try{await spectrum.resetLinguistics();await rm(stage,{recursive:true,force:true});
   if(published&&cache){try{if(!relative(cache,await realpath(cache))&&!(await lstat(cache)).isSymbolicLink())await rm(cache,{recursive:true,force:true})}catch{/* published snapshot is authoritative; cache cleanup is optional */}}
  }finally{await release()}
 }
}
