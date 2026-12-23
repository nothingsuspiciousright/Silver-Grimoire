// Persistent, bounded selection among the original root and committed sibling snapshots.
import {mkdir,lstat,realpath,readdir,readFile,open,rename,rm} from 'node:fs/promises';
import {resolve,dirname,basename,join,relative} from 'node:path';
import {randomUUID} from 'node:crypto';
import {LibraryError} from './library-store.js';
import {migrationIntegrity} from './migration-integrity.js';
import {restoreBackup} from './library-backup.js';
const valid=id=>typeof id==='string'&&/^(?:[a-f0-9]{64}(?:-lazy)?|restore-[a-f0-9]{32})$/.test(id);
const fail=(s,status=409)=>{throw new LibraryError(s,status)};
const exists=async p=>{try{return await lstat(p)}catch(e){if(e.code==='ENOENT')return null;throw e}};
async function regular(p,max){const st=await exists(p);if(!st?.isFile()||st.isSymbolicLink()||st.size>max||relative(p,await realpath(p)))fail('Library metadata missing or redirected');return JSON.parse(await readFile(p,'utf8'))}
export async function createLibrarySelection(input){
 const abs=resolve(input);await mkdir(dirname(abs),{recursive:true});const base=join(await realpath(dirname(abs)),basename(abs)),parent=base+'.migrations',pointer=join(parent,'active-library.json');
 async function checkParent(create=false){
  if(create)await mkdir(parent,{recursive:true,mode:0o700});
  const st=await exists(parent);if(!st)return false;if(!st.isDirectory()||st.isSymbolicLink()||relative(parent,await realpath(parent)))fail('Migration directory redirected');return true;
 }
 async function snapshot(id){
  if(!valid(id)||!await checkParent())fail('Unknown migrated library',404);
  const root=join(parent,id),st=await exists(root);if(!st?.isDirectory()||st.isSymbolicLink()||relative(root,await realpath(root)))fail('Migrated library unavailable',404);
  if(id.startsWith('restore-')){const marker=await regular(join(root,'restored-library.json'),4096);if(marker.schema!==1||marker.id!==id||typeof marker.createdAt!=='string')fail('Restored library not committed');return {id,root,label:'Восстановленная библиотека · '+marker.createdAt.slice(0,16).replace('T',' '),restored:true,lazy:marker.lazy===true}}
  const report=await regular(join(root,'migration-report.json'),4*1024*1024);
  if(report.schema!==1||report.state!=='ready'||report.fingerprint!==id.replace(/-lazy$/,'')||!!report.lazy!==id.endsWith('-lazy'))fail('Library not committed');
  if(report.lazy){const catalog=await regular(join(root,'migration-lazy.json'),64*1024*1024);if(catalog.schema!==1||!Array.isArray(catalog.stories)||catalog.stories.length!==report.stats?.lazyStories)fail('Lazy catalog missing or incomplete');}
  return {id,root,label:'Перенесённая библиотека · '+id.slice(0,8),stats:report.stats??{},lazy:!!report.lazy};
 }
 async function original(){const st=await exists(base);if(st&&(!st.isDirectory()||st.isSymbolicLink()||relative(base,await realpath(base))))fail('Original library redirected');return {id:'original',root:base,label:'Исходная библиотека Starlight'}}
 async function resolveId(id){return id==='original'?original():snapshot(id)}
 async function current({ignore=false}={}){
  if(ignore||!await checkParent()||!await exists(pointer))return original();
  const v=await regular(pointer,4096);if(v.schema!==1||v.id!=='original'&&!valid(v.id))fail('Invalid active library selection');return resolveId(v.id);
 }
 async function list(){
  const entries=[await original()];let warnings=0;
  if(await checkParent())for(const id of (await readdir(parent)).filter(valid).sort().slice(0,200)){try{entries.push(await snapshot(id))}catch{warnings++}}
  return {entries,warnings};
 }
 async function select(id,expected,{ignore=false}={}){
  const before=await current({ignore});if(before.id!==expected)fail('Active library changed; refresh');
  const next=await resolveId(id);await checkParent(true);
  if(await exists(pointer)){const st=await lstat(pointer);if(!st.isFile()||st.isSymbolicLink())fail('Selection file redirected')}
  const tmp=join(parent,'.selection-'+randomUUID()+'.tmp');
  try{const h=await open(tmp,'wx',0o600);try{await h.writeFile(JSON.stringify({schema:1,id:next.id})+'\n');await h.sync()}finally{await h.close()}await rename(tmp,pointer)}
  finally{await rm(tmp,{force:true})}
  return next;
 }
 async function restore(source){
  await checkParent(true);const id='restore-'+randomUUID().replaceAll('-',''),stage=join(parent,'.'+id+'.tmp'),target=join(parent,id);let created=false;
  try{const result=await restoreBackup(source,stage);created=true;const lazy=!!await exists(join(stage,'migration-lazy.json'));const marker={schema:1,id,createdAt:new Date().toISOString(),lazy};const h=await open(join(stage,'restored-library.json'),'wx',0o600);try{await h.writeFile(JSON.stringify(marker)+'\n');await h.sync()}finally{await h.close()}await rename(stage,target);created=false;return {...await snapshot(id),files:result.files}}
  finally{if(created)await rm(stage,{recursive:true,force:true})}
 }
 async function audit(id,options){const target=await resolveId(id);if(id==='original')return {state:'unavailable',verified:0};return migrationIntegrity(target.root,options)}
 return {base,current,list,select,audit,restore};
}
