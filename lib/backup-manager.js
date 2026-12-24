import {mkdir,lstat,readdir,readFile,realpath,rename,rm} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {randomUUID} from 'node:crypto';
import {makeBackup,verifyBackup} from './library-backup.js';
import {LibraryError} from './library-store.js';
const valid=id=>typeof id==='string'&&/^backup-[0-9]{8}T[0-9]{6}Z-[a-f0-9]{12}$/.test(id);
const exists=async p=>{try{return await lstat(p)}catch(e){if(e.code==='ENOENT')return null;throw e}};
export function createBackupManager(selection,root){
 const folder=selection.base+'.backups';
 async function checkedFolder(create=false){if(create)await mkdir(folder,{recursive:true,mode:0o700});const st=await exists(folder);if(!st)return false;if(!st.isDirectory()||st.isSymbolicLink()||relative(folder,await realpath(folder)))throw new LibraryError('Папка копий перенаправлена',409);return true}
 async function path(id){if(!valid(id)||!await checkedFolder())throw new LibraryError('Копия не найдена',404);const p=join(folder,id),st=await exists(p);if(!st?.isDirectory()||st.isSymbolicLink()||relative(p,await realpath(p)))throw new LibraryError('Копия недоступна',404);return p}
 async function metadata(id){const p=await path(id),m=join(p,'manifest.json'),st=await exists(m);if(!st?.isFile()||st.isSymbolicLink()||st.size>16*1024*1024||relative(m,await realpath(m)))throw Error('Invalid manifest');const v=JSON.parse(await readFile(m,'utf8'));if(v.schema!==1||typeof v.createdAt!=='string'||!Array.isArray(v.files)||!v.files.every(f=>f&&Number.isSafeInteger(f.bytes)&&f.bytes>=0))throw Error('Invalid manifest');return {id,createdAt:v.createdAt,files:v.files.length,bytes:v.files.reduce((n,f)=>n+f.bytes,0)}}
 async function list(){const entries=[];let warnings=0;if(await checkedFolder()){const names=await readdir(folder);warnings=names.filter(n=>n.startsWith('.')&&n.endsWith('.tmp')&&valid(n.slice(1,-4))).length;for(const id of names.filter(valid).sort().reverse().slice(0,200)){try{entries.push(await metadata(id))}catch{warnings++}}}return {entries,warnings}}
 async function create(){
  await checkedFolder(true);const id='backup-'+new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')+'-'+randomUUID().replaceAll('-','').slice(0,12),target=join(folder,id),stage=join(folder,'.'+id+'.tmp');
  // Publish only a fully verified copy. A process killed midway can leave a
  // nonselectable staging directory, never an apparently completed backup.
  let created=false;
  try{await makeBackup(root,stage);created=true;if(await exists(target))throw new LibraryError('Копия уже существует',409);await rename(stage,target);created=false;return metadata(id)}
  finally{if(created)await rm(stage,{recursive:true,force:true})}
 }
 async function verify(id){const p=await path(id);const v=await verifyBackup(p);return {id,files:v.files.length,verified:true}}
 async function restore(id){const p=await path(id);const result=await selection.restore(p);return {id:result.id,label:result.label,files:result.files}}
 return {list,create,verify,restore}
}
