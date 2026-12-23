// Device-local encrypted credentials, independent of the selected story library.
// The private device key allows automatic API calls; a separate user-chosen
// password protects the explicit reveal interface. Neither is sent to providers.
import {mkdir,readFile,open,rename,rm,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID,randomBytes,createCipheriv,createDecipheriv,scrypt as scryptCallback} from 'node:crypto';
import {promisify} from 'node:util';
import {endpoint} from './model-catalog.js';
import {LibraryError} from './library-store.js';
const scrypt=promisify(scryptCallback);
const valid=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
const fail=(s,status=400)=>{throw new LibraryError(s,status)};
const nameOf=(name,origin)=>String(name??'').trim().slice(0,160)||new URL(origin).hostname;
const keyOK=k=>typeof k==='string'&&k.length>0&&k.length<=8192&&!/[\r\n]/.test(k);
const bindingKey=(id,origin)=>JSON.stringify([id,origin]);
function seal(key,value,aad){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);
 c.setAAD(Buffer.from(aad));const data=Buffer.concat([c.update(value),c.final()]);
 return {iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:data.toString('base64')};
}
function unseal(key,value,aad){
 const d=createDecipheriv('aes-256-gcm',key,Buffer.from(value.iv,'base64'));
 d.setAAD(Buffer.from(aad));d.setAuthTag(Buffer.from(value.tag,'base64'));
 return Buffer.concat([d.update(Buffer.from(value.data,'base64')),d.final()]);
}
async function atomic(file,value){
 const tmp=file+'.'+randomUUID()+'.tmp';
 try{const h=await open(tmp,'wx',0o600);try{await h.writeFile(value);await h.sync()}finally{await h.close()}await rename(tmp,file)}finally{await rm(tmp,{force:true})}
}
async function optional(file){try{return await readFile(file)}catch(e){if(e.code==='ENOENT')return null;throw e}}
export function createCredentials(root,{legacyRoots=[]}={}){
 const dir=join(root,'credentials'),file=join(dir,'vault-v1.json'),device=join(dir,'device-v1.key');
 const legacyDirs=[...new Set([dir,...legacyRoots.map(r=>join(r,'credentials'))])];
 let queue=Promise.resolve(),failures=0,retryAt=0;
 const serial=fn=>{const task=queue.then(fn,fn);queue=task.catch(()=>{});return task};
 async function load(){
  await mkdir(dir,{recursive:true,mode:0o700});
  const raw=await optional(file);let master=await optional(device);
  if(!master){
   if(raw)fail('Credential device key missing; restore the original credentials directory',409);
   const candidate=randomBytes(32);
   try{const h=await open(device,'wx',0o600);try{await h.writeFile(candidate);await h.sync()}finally{await h.close()}}catch(e){if(e.code!=='EEXIST')throw e}
   master=await readFile(device);
  }
  if(master.length!==32)fail('Invalid credential device key',409);
  const v=raw?JSON.parse(raw.toString('utf8')):{version:1,entries:[],bindings:{},recovery:null};
  if(v.version!==1||!Array.isArray(v.entries)||!v.bindings||typeof v.bindings!=='object')fail('Invalid credential vault',409);
  const save=()=>atomic(file,JSON.stringify(v));
  const decrypt=e=>unseal(master,e.secret,e.id+'\n'+e.origin).toString('utf8');
  function add(origin,key,name){
   const same=v.entries.find(e=>e.origin===origin&&decrypt(e)===key);
   if(same)return same;
   if(v.entries.length>=1000)fail('Credential pool limit reached',413);
   const id=randomUUID(),e={id,origin,name:nameOf(name,origin),secret:seal(master,Buffer.from(key),id+'\n'+origin)};
   v.entries.push(e);return e;
  }
  // Commit the encrypted copy before removing any legacy plaintext file.
  // If a previous migration was interrupted, deduplication makes it repeatable.
  for(const legacyDir of legacyDirs){
   const files=await readdir(legacyDir).catch(e=>{if(e.code==='ENOENT')return [];throw e});
   for(const name of files){
    if(!name.endsWith('.json')||!valid(name.slice(0,-5)))continue;
    const oldFile=join(legacyDir,name),rawOld=await optional(oldFile);if(!rawOld)continue;
    const old=JSON.parse(rawOld.toString('utf8'));
    if(!keyOK(old.key)||typeof old.origin!=='string')fail('Invalid legacy credential; original retained',409);
    const origin=endpoint(old.origin).origin,id=name.slice(0,-5);
    const e=add(origin,old.key,'Imported · '+new URL(origin).hostname);
    v.bindings[bindingKey(id,origin)]??=e.id;
    await save();await rm(oldFile);
   }
  }
  return {v,master,save,add,decrypt};
 }
 function profile(id){if(!valid(id))fail('Invalid profile ID');return id}
 function get(v,id){const e=v.entries.find(e=>e.id===id);if(!e)fail('Unknown credential',404);return e}
 function attached(v,id,origin){return v.entries.find(e=>e.id===v.bindings[bindingKey(id,origin)]&&e.origin===origin)}
 async function set(id,address,key,name){return serial(async()=>{
  profile(id);const origin=endpoint(address).origin;if(!keyOK(key))fail('Invalid API key');
  const {v,save,add}=await load(),e=add(origin,key,name);v.bindings[bindingKey(id,origin)]=e.id;await save();return {saved:true};
 })}
 async function status(id,address){return serial(async()=>{
  profile(id);const origin=endpoint(address).origin,{v,decrypt}=await load(),e=attached(v,id,origin);
  return {saved:!!e&&keyOK(decrypt(e))};
 })}
 async function list(id,address){return serial(async()=>{
  profile(id);const origin=address?endpoint(address).origin:null,{v,decrypt}=await load(),e=origin?attached(v,id,origin):null;
  return {entries:v.entries.map(({id,name,origin})=>({id,name,origin})),attachedId:e&&keyOK(decrypt(e))?e.id:null,passwordConfigured:!!v.recovery};
 })}
 async function attach(id,address,entryId){return serial(async()=>{
  profile(id);const origin=endpoint(address).origin,{v,save,decrypt}=await load(),e=get(v,entryId);
  if(e.origin!==origin||!keyOK(decrypt(e)))fail('Credential belongs to a different server',422);
  v.bindings[bindingKey(id,origin)]=e.id;await save();return {saved:true};
 })}
 // Reuse this profile's existing key at a deliberately changed address. The
 // old binding remains valid, and no plaintext credential leaves the vault.
 async function rebind(id,fromAddress,address,consent){return serial(async()=>{
  profile(id);if(consent!==true)fail('Confirm reuse of the saved key at the new address',403);
  const from=endpoint(fromAddress).origin,to=endpoint(address).origin,{v,save,add,decrypt}=await load(),source=attached(v,id,from);
  if(!source)fail('Saved key for the previous address was not found',404);
  const secret=decrypt(source);if(!keyOK(secret))fail('Invalid stored API key',422);
  if(from===to)return {saved:true};
  // An existing association at the destination was explicitly saved before.
  // Preserve it instead of silently replacing a different key.
  const existing=attached(v,id,to);if(existing&&keyOK(decrypt(existing)))return {saved:true,reusedExisting:true};
  const target=add(to,secret,source.name);v.bindings[bindingKey(id,to)]=target.id;await save();return {saved:true};
 })}
 async function renameKey(entryId,name){return serial(async()=>{
  const {v,save}=await load(),e=get(v,entryId);if(typeof name!=='string'||!name.trim())fail('Enter a key name');
  e.name=nameOf(name,e.origin);await save();return {saved:true};
 })}
 async function clear(id){return serial(async()=>{
  profile(id);const {v,save}=await load();for(const k of Object.keys(v.bindings))if(JSON.parse(k)[0]===id)delete v.bindings[k];
  await save(); // Deleting a profile never deletes a pooled key.
 })}
 const derive=(password,salt)=>scrypt(password,Buffer.from(salt,'base64'),32,{N:32768,r:8,p:1,maxmem:64*1024*1024});
 function checkPassword(password){if(typeof password!=='string'||password.length<5||password.length>256)fail('Password must contain 5–256 characters')}
 async function setupPassword(password){return serial(async()=>{
  checkPassword(password);const {v,master,save}=await load();if(v.recovery)fail('Recovery password already configured',409);
  const salt=randomBytes(16).toString('base64'),k=await derive(password,salt);
  try{v.recovery={salt,wrapped:seal(k,master,'starlight-recovery-v1')};await save()}finally{k.fill(0)}
  return {passwordConfigured:true};
 })}
 async function reveal(entryId,password){return serial(async()=>{
  checkPassword(password);if(Date.now()<retryAt)fail('Too many attempts; try again later',429);
  const {v}=await load();if(!v.recovery)fail('Set a recovery password first',409);
  const e=get(v,entryId),k=await derive(password,v.recovery.salt);let recovered;
  try{recovered=unseal(k,v.recovery.wrapped,'starlight-recovery-v1')}
  catch{failures++;retryAt=Date.now()+Math.min(30000,1000*2**Math.min(failures-1,5));fail('Incorrect recovery password',403)}
  finally{k.fill(0)}
  try{const key=unseal(recovered,e.secret,e.id+'\n'+e.origin).toString('utf8');failures=0;retryAt=0;return {key}}finally{recovered.fill(0)}
 })}
 async function resolve(config){
  if(!config||typeof config!=='object')fail('Connection required');
  if(config.key||!config.profileId)return config;
  if(config.keyless&&!valid(config.profileId))return {...config,key:''};
  return serial(async()=>{
   profile(config.profileId);const origin=endpoint(config.endpoint).origin,{v,decrypt}=await load(),e=attached(v,config.profileId,origin);
   if(!e){if(config.keyless)return {...config,key:''};fail('API key not saved for this server',422)}
   const key=decrypt(e);if(!keyOK(key))fail('Invalid stored API key',422);return {...config,key};
  });
 }
 return {set,status,list,attach,rebind,renameKey,clear,setupPassword,reveal,resolve};
}
