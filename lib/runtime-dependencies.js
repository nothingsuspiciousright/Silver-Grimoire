// The launcher installs declared dependencies only when missing or wrong.
import {readFile,access} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {drainChildConsole} from './console-output.js';
import {spawn} from 'node:child_process';
const packageName=/^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/;
const exactVersion=/^\d+\.\d+\.\d+$/;
const lockedVersion=/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const entries=v=>Object.entries(v??{}).sort(([a],[b])=>a.localeCompare(b));
const equalMap=(a,b)=>JSON.stringify(entries(a))===JSON.stringify(entries(b));
export function validRegistryOverrides(v){
 return v==null||object(v)&&Object.entries(v).every(([name,version])=>packageName.test(name)&&typeof version==='string'&&exactVersion.test(version));
}
// Only plain npm v3 lockfiles from the public registry. No Git, file,
// workspace, aliased, bundled or linked dependencies and no unverified URLs.
export function validateRegistryLock(pkg,lock){
 if(!object(lock)||lock.lockfileVersion!==3||!object(lock.packages)||!object(lock.packages[''])||!validRegistryOverrides(pkg.overrides))return false;
 const root=lock.packages[''];
 if(!equalMap(root.dependencies,pkg.dependencies)||!equalMap(root.devDependencies,pkg.devDependencies)||!equalMap(root.optionalDependencies,pkg.optionalDependencies)||!equalMap(root.peerDependencies,pkg.peerDependencies))return false;
 const packages=Object.entries(lock.packages);
 if(packages.length>4000)return false;
 for(const [path,entry] of packages){
  if(!object(entry)||entry.link||entry.inBundle||entry.hasShrinkwrap)return false;
  for(const field of ['dependencies','devDependencies','optionalDependencies','peerDependencies']){
   if(entry[field]!==undefined&&(!object(entry[field])||Object.entries(entry[field]).some(([name,spec])=>!packageName.test(name)||typeof spec!=='string'||!spec.trim()||!/^[0-9A-Za-z<>=~^*.\s|+-]+$/.test(spec))))return false;
  }
  if(!path)continue;
  if(!/^(?:node_modules\/(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+\/)*node_modules\/(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/.test(path)||typeof entry.version!=='string'||!lockedVersion.test(entry.version)||typeof entry.integrity!=='string'||!/^sha512-[A-Za-z0-9+/]{86}==$/.test(entry.integrity))return false;
  const name=path.split(/(?:^|\/)node_modules\//).at(-1);
  let u;try{u=new URL(entry.resolved)}catch{return false}
  try{if(u.origin!=='https://registry.npmjs.org'||u.username||u.password||u.search||u.hash||decodeURIComponent(u.pathname)!=='/'+name+'/-/'+name.split('/').at(-1)+'-'+entry.version+'.tgz')return false}catch{return false}
  if(Object.hasOwn(pkg.overrides??{},name)&&pkg.overrides[name]!==entry.version)return false;
 }
 for(const [name,version] of Object.entries(pkg.dependencies??{})){
  if(!packageName.test(name)||!exactVersion.test(version)||lock.packages['node_modules/'+name]?.version!==version)return false;
 }
 return true;
}
export function runtimeInstallArgs({locked=false}={}){
 return [locked?'ci':'install','--omit=dev','--ignore-scripts','--no-audit','--no-fund',...(locked?['--registry=https://registry.npmjs.org']:['--package-lock=false','--no-save']),'--fetch-retries=0','--fetch-timeout=30000'];
}
export async function missingRuntimeDependencies(cwd){
 const pkg=JSON.parse(await readFile(join(cwd,'package.json'),'utf8'));
 const missing=[];
 for(const [name,version] of Object.entries(pkg.dependencies??{})){
  if(!/^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/.test(name)||!/^\d+\.\d+\.\d+$/.test(version))throw Error('Unpinned runtime dependency');
  try{const installed=JSON.parse(await readFile(join(cwd,'node_modules',name,'package.json'),'utf8'));if(installed.version!==version)missing.push(name)}catch{missing.push(name)}
 }
 return missing;
}
async function npmCLI(){
 const candidates=[process.env.npm_execpath,join(dirname(process.execPath),'node_modules','npm','bin','npm-cli.js'),join(dirname(process.execPath),'..','lib','node_modules','npm','bin','npm-cli.js')].filter(Boolean);
 for(const path of candidates){if(!/[\\/]npm-cli\.js$/.test(path))continue;try{await access(path);return path}catch{}}
 return null;
}
export async function ensureRuntimeDependencies(cwd,{log=console.log,signal,force=false,locked=false}={}){
 const missing=await missingRuntimeDependencies(cwd);
 if(!missing.length&&!force)return true;
 if(locked){const pkg=JSON.parse(await readFile(join(cwd,'package.json'),'utf8')),lock=JSON.parse(await readFile(join(cwd,'package-lock.json'),'utf8'));if(!validateRegistryLock(pkg,lock))throw Error('Unsupported registry lockfile')}
 const cli=await npmCLI();if(!cli){log('✧ Runtime dependencies missing; npm unavailable. Portable fallback remains available.');return false}
 log('✧ Installing required runtime dependencies (no lifecycle scripts)…');
 const ok=await new Promise(resolve=>{
  const child=drainChildConsole(spawn(process.execPath,[cli,...runtimeInstallArgs({locked})],{cwd,stdio:['inherit','pipe','pipe'],windowsHide:true,signal}));
  const timer=setTimeout(()=>{try{child.kill()}catch{}},120000);
  child.once('error',()=>{clearTimeout(timer);resolve(false)});
  child.once('close',code=>{clearTimeout(timer);resolve(code===0)});
 });
 if(!ok||(await missingRuntimeDependencies(cwd)).length){log('✧ Runtime dependencies unavailable; portable fallback remains available.');return false}
 return true;
}
