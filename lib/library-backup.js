import {createHash} from 'node:crypto';
import {migrationIntegrity} from './migration-integrity.js';
import {createMemoryLedger} from './infinite-ledger.js';
import {createReadStream,constants} from 'node:fs';
import {mkdir,readdir,lstat,copyFile,readFile,writeFile,rm,realpath} from 'node:fs/promises';
import {join,resolve,dirname,relative,isAbsolute} from 'node:path';
const idPattern=/^[a-f0-9]{64}$/;
const workPattern=/^(?:assistant-profile\.json|archive-stories\/[a-f0-9]{32}\.json|luminance\/collection\.json|presets\/(?:shared-rp|trash|story-format)\.json|regex\/global\.json|variables\/global\.json|quick-replies\/library\.json|celestial-library\/library\.json|chronicle-settings\/shared\.json|(?:summary-jobs|chronicle-jobs|drafts|recovery-vault|audit-verdict-receipts)\/[a-f0-9]{32}\.json|(?:stories|identity|presets)\/[a-f0-9]{32}\/\d{10}\.json|objects\/[a-f0-9]{64}\.json|assets\/[a-f0-9]{64}\.bin)$/;
const pathPattern=/^entries\/([a-f0-9]{64})\/(original\.jsonl|meta\.json|state\/\d{10}\.json)$/;
async function checksum(path){const hash=createHash('sha256');let bytes=0;for await(const b of createReadStream(path)){hash.update(b);bytes+=b.length}return {sha256:hash.digest('hex'),bytes}}
async function regular(path){if(!(await lstat(path)).isFile())throw Error('Not a regular file: '+path)}
async function directory(path){if(!(await lstat(path)).isDirectory())throw Error('Not a regular directory: '+path)}
async function destination(source,target){
 const src=await realpath(source),parent=await realpath(dirname(resolve(target))),dst=join(parent,resolve(target).split(/[\\/]/).at(-1));
 const rel=relative(src,dst),back=relative(dst,src);
 const inside=r=>r===''||(!r.startsWith('..')&&!isAbsolute(r));
 if(inside(rel)||inside(back))throw Error('Source and destination must be separate directories');
 return {src,dst};
}
const migrationMeta=new Set(['migration-lazy.json','migration-report.json','migration-map.json','migration-browser.json','migration-integrity.json','migration-issues.json']);
const migrationPath=p=>migrationMeta.has(p)||typeof p==='string'&&p.startsWith('migration-sources/')&&p.split('/').every(x=>x&&x!=='.'&&x!=='..'&&!/[\\:\x00-\x1f]/.test(x));
async function archivePaths(root){
 const out=[];for(const name of [...migrationMeta].sort()){try{await regular(join(root,name));out.push(name)}catch(e){if(e.code!=='ENOENT')throw e}}
 async function walk(rel){const p=join(root,rel);let names;try{await directory(p);names=await readdir(p)}catch(e){if(e.code==='ENOENT'&&rel==='migration-sources')return;throw e}
  if(relative(p,await realpath(p)))throw Error('Archive directory redirected');
  for(const name of names.sort()){const path=rel+'/'+name;if(!migrationPath(path))throw Error('Invalid migration path');const full=join(root,path),st=await lstat(full);if(st.isSymbolicLink())throw Error('Archive link refused');if(st.isDirectory())await walk(path);else if(st.isFile())out.push(path);else throw Error('Invalid migration file')}
 }
 await walk('migration-sources');return out;
}
async function inventory(root){
 const dir=join(root,'entries');const paths=[];await directory(dir).catch(e=>{if(e.code!=='ENOENT')throw e});
 for(const id of (await readdir(dir).catch(e=>{if(e.code==='ENOENT')return [];throw e})).sort()){
  if(!idPattern.test(id))throw Error('Unexpected library entry: '+id);
  const entry=join(dir,id);await directory(entry);
  paths.push('entries/'+id+'/original.jsonl','entries/'+id+'/meta.json');
  const state=join(entry,'state');let names;
  try{await directory(state);names=await readdir(state)}catch(e){if(e.code==='ENOENT')continue;throw e}
  for(const name of names.sort())if(/^\d{10}\.json$/.test(name))paths.push('entries/'+id+'/state/'+name);else if(!name.endsWith('.tmp'))throw Error('Unexpected revision file: '+name);
 }
 try{await regular(join(root,'luminance','collection.json'));paths.push('luminance/collection.json')}catch(e){if(e.code!=='ENOENT')throw e}
 try{await regular(join(root,'regex','global.json'));paths.push('regex/global.json')}catch(e){if(e.code!=='ENOENT')throw e}
 try{await regular(join(root,'variables','global.json'));paths.push('variables/global.json')}catch(e){if(e.code!=='ENOENT')throw e}
 try{await regular(join(root,'quick-replies','library.json'));paths.push('quick-replies/library.json')}catch(e){if(e.code!=='ENOENT')throw e}
 try{await regular(join(root,'celestial-library','library.json'));paths.push('celestial-library/library.json')}catch(e){if(e.code!=='ENOENT')throw e}
 try{await regular(join(root,'chronicle-settings','shared.json'));paths.push('chronicle-settings/shared.json')}catch(e){if(e.code!=='ENOENT')throw e}
 for(const kind of ['objects','stories','identity','assets','presets','summary-jobs','chronicle-jobs','drafts','recovery-vault','audit-verdict-receipts']){
  const base=join(root,kind);let names;try{await directory(base);names=await readdir(base)}catch(e){if(e.code==='ENOENT')continue;throw e}
  for(const name of names.sort()){
   if(name.endsWith('.tmp'))continue;
   if(kind==='presets'&&['shared-rp.json','trash.json','story-format.json'].includes(name)){paths.push('presets/'+name);continue}
   if(kind==='summary-jobs'||kind==='chronicle-jobs'||kind==='drafts'||kind==='recovery-vault'||kind==='audit-verdict-receipts'){if(!/^[a-f0-9]{32}\.json$/.test(name))throw Error('Unexpected summary checkpoint');paths.push(kind+'/'+name)}
   else if(kind==='objects'||kind==='assets'){if(!(kind==='objects'?/^[a-f0-9]{64}\.json$/:/^[a-f0-9]{64}\.bin$/).test(name))throw Error('Unexpected object');paths.push(kind+'/'+name)}
   else{if(!/^[a-f0-9]{32}$/.test(name))throw Error('Unexpected story');const sub=join(base,name);await directory(sub);for(const rev of (await readdir(sub)).sort()){if(rev.endsWith('.tmp'))continue;if(!/^\d{10}\.json$/.test(rev))throw Error('Unexpected story revision');paths.push(kind+'/'+name+'/'+rev)}}
  }
 }
 try{await regular(join(root,'assistant-profile.json'));paths.push('assistant-profile.json')}catch(e){if(e.code!=='ENOENT')throw e}
 try{await directory(join(root,'archive-stories'));for(const name of (await readdir(join(root,'archive-stories'))).sort()){if(name.endsWith('.tmp'))continue;if(!/^[a-f0-9]{32}\.json$/.test(name))throw Error('Invalid archive story');paths.push('archive-stories/'+name)}}catch(e){if(e.code!=='ENOENT')throw e}
 paths.push(...await archivePaths(root));return paths;
}
async function inspect(root,paths){
 const files=[];
 if(paths.includes('migration-integrity.json')){const result=await migrationIntegrity(root,{requireManifest:true});if(result.state!=='verified')throw Error('Migrated originals failed their original SHA-256 manifest')}
 for(const path of paths){
  const m=pathPattern.exec(path);if(!m&&!workPattern.test(path)&&!migrationPath(path))throw Error('Invalid backup path');
  const full=join(root,path);await regular(full);if(relative(full,await realpath(full)))throw Error('Backup file redirected');const data=await checksum(full);
  if((path.startsWith('objects/')&&data.sha256!==path.slice(8,-5))||(path.startsWith('assets/')&&data.sha256!==path.slice(7,-4)))throw Error('Object checksum mismatch');
  if(m?.[2]==='original.jsonl'&&data.sha256!==m[1])throw Error('Original checksum mismatch: '+m[1]);
  if(m?.[2]==='meta.json'){const meta=JSON.parse(await readFile(full,'utf8'));if(meta.id!==m[1]||meta.schema!==1)throw Error('Invalid original metadata: '+m[1])}
  files.push({path,...data});
 }
 // Every immutable story revision (including old/undo history) must reference
 // objects present in this inventory, as must every packed memory revision.
 // Checksums above validate contents; reject an incomplete backup rather than
 // create a valid-looking manifest for missing messages, headers or pages.
 const byPath=new Map(files.map(f=>[f.path,f])),verified=new Set();
 const checkRef=(ref,label='Infinite Ledger')=>{
  const f=typeof ref?.hash==='string'&&idPattern.test(ref.hash)?byPath.get('objects/'+ref.hash+'.json'):null;
  if(!f||f.bytes+1!==ref.bytes||f.sha256!==ref.hash)throw Error('Missing or damaged '+label+' object');
  return f;
 };
 const ledger=createMemoryLedger({put:async()=>{throw Error('Read-only backup verification')},read:async ref=>{const f=checkRef(ref);const buf=await readFile(join(root,f.path));if(buf.length!==f.bytes||createHash('sha256').update(buf).digest('hex')!==f.sha256)throw Error('Ledger changed during backup');return buf.toString('utf8')}});
 for(const f of files)if(/^stories\/[a-f0-9]{32}\/\d{10}\.json$/.test(f.path)){
  const v=JSON.parse(await readFile(join(root,f.path),'utf8')),parts=f.path.split('/');
  if(!v||![1,2].includes(v.schema)||v.id!==parts[1]||v.revision!==Number(parts[2].slice(0,10))||!Array.isArray(v.rows))throw Error('Invalid story revision: '+f.path);
  if(v.header!==null&&v.header!==undefined)checkRef(v.header,'story header ('+f.path+')');
  const rowLabel='story row ('+f.path+')';for(const row of v.rows)checkRef(row,rowLabel);
  if(v.schema!==2)continue;
  const ref=v.memoryLedger;checkRef(ref);if(verified.has(ref.hash))continue;
  const m=await ledger.manifest(ref);checkRef(m.header);
  for(const section of Object.values(m.collections))for(const p of section.pages)checkRef(p);
  verified.add(ref.hash);
 }
 return files;
}
function equal(a,b){return a.length===b.length&&a.every((x,i)=>x.path===b[i].path&&x.sha256===b[i].sha256&&x.bytes===b[i].bytes)}
async function copySet(src,dst,files){
 await mkdir(dst,{mode:0o700}); // exclusive: never overwrite an existing directory
 try{
  await mkdir(join(dst,'entries'));
  for(const f of files){const dest=join(dst,f.path);await mkdir(dirname(dest),{recursive:true});await copyFile(join(src,f.path),dest,constants.COPYFILE_EXCL)}
  if(!equal(files,await inspect(dst,await inventory(dst))))throw Error('Copied bytes failed verification');
 }catch(e){await rm(dst,{recursive:true,force:true});throw e}
}
export async function makeBackup(source,target){
 const {src,dst}=await destination(source,target);const files=await inspect(src,await inventory(src));
 await copySet(src,dst,files);
 try{
  if(!equal(files,await inspect(src,await inventory(src))))throw Error('Source changed during backup; stop server and retry');
  await writeFile(join(dst,'manifest.json'),JSON.stringify({schema:1,createdAt:new Date().toISOString(),files},null,2)+'\n',{flag:'wx',mode:0o600});
 }catch(e){await rm(dst,{recursive:true,force:true});throw e}
 return {directory:dst,files:files.length};
}
export async function verifyBackup(source){
 const src=await realpath(source);const manifestPath=join(src,'manifest.json');await regular(manifestPath);
 if((await lstat(manifestPath)).size>16*1024*1024)throw Error('Manifest too large');
 const manifest=JSON.parse(await readFile(manifestPath,'utf8'));
 if(manifest.schema!==1||!Array.isArray(manifest.files)||!manifest.files.every(f=>f&&(pathPattern.test(f.path)||workPattern.test(f.path)||migrationPath(f.path))&&idPattern.test(f.sha256)&&Number.isSafeInteger(f.bytes)&&f.bytes>=0))throw Error('Invalid manifest');
 const files=await inspect(src,await inventory(src));
 if(!equal(manifest.files,files))throw Error('Backup manifest mismatch');
 return {createdAt:manifest.createdAt,files};
}
export async function restoreBackup(source,target){
 const {src,dst}=await destination(source,target);const {files}=await verifyBackup(src);
 await copySet(src,dst,files);
 return {directory:dst,files:files.length};
}
