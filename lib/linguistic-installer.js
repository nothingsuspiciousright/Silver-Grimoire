import {readFile,mkdir,mkdtemp,writeFile,rename,rm,lstat,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {readyPack} from './linguistic-bundle.js';
const projectDefault=fileURLToPath(new URL('../',import.meta.url));
const packIndex=JSON.parse(await readFile(new URL('./linguistic-pack-index.json',import.meta.url),'utf8'));
const remote='https://github.com/nothingsuspiciousright/Recap-Chronicle.git';
const exists=async p=>{try{return await lstat(p)}catch(e){if(e.code==='ENOENT')return null;throw e}};
const hash=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
async function verified(root,name,size,sha){
 try{const p=join(root,name),info=await lstat(p);if(!info.isFile()||info.size!==size)return null;const b=await readFile(p);return b.length===size&&hash(b)===sha?b:null}catch{return null}
}
function git(cwd,args,signal){
 return new Promise((resolve,reject)=>{
  const child=spawn('git',args,{cwd,signal,windowsHide:true,stdio:'ignore',env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never',GIT_LFS_SKIP_SMUDGE:'1'}});
  child.once('error',e=>reject(Error(e.code==='ENOENT'?'Git not found; install Git or choose the local Chronicle folder':'Git unavailable or download cancelled')));
  child.once('close',code=>code===0?resolve():reject(Error('Git download failed. Check access to the private Chronicle repository, network, or choose its local folder.')));
 })
}
async function checkout(project,index,signal,progress){
 const cache=join(project,'.linguistic-git');await mkdir(cache,{recursive:true});
 if(!await exists(join(cache,'.git')))await git(cache,['init'],signal);
 // Fixed remote only; do not accept URLs from browser input or store tokens in them.
 await git(cache,['config','remote.origin.url',remote],signal);
 await git(cache,['config','remote.origin.promisor','true'],signal);
 await git(cache,['config','remote.origin.partialclonefilter','blob:none'],signal);
 await git(cache,['config','core.sparseCheckout','true'],signal);
 await mkdir(join(cache,'.git','info'),{recursive:true});
 await writeFile(join(cache,'.git','info','sparse-checkout'),'/linguistic-local/\n');
 progress({phase:'fetch',detail:'Downloading pinned dictionary revision via Git',done:0});
 await git(cache,['fetch','--depth=1','--filter=blob:none','origin',index.commit],signal);
 await git(cache,['checkout','--detach','--force',index.commit],signal);
 return join(cache,'linguistic-local');
}
export function createLinguisticInstaller({project=projectDefault,index=packIndex,fetchSource=checkout,onInstalled=()=>{}}={}){
 const dest=join(project,'linguistic-local'),backup=join(project,'.linguistic-previous'),total=index.files.length,bytes=index.files.reduce((n,x)=>n+x[1],0);
 let running=false,last=null,cached=null,pending=null,generation=0;
 function invalidate(){generation++;cached=null;pending=null}
 async function inspect(){
  if(readyPack(join(project,'linguistic-bundled'),index))return {state:'ready',origin:'bundled'};
  let marker=null;try{marker=JSON.parse(await readFile(join(dest,'.constellations-pack.json'),'utf8'))}catch{}
  const present=!!await exists(dest),ready=marker?.commit===index.commit&&marker.files===total&&marker.bytes===bytes;
  return {state:ready?'ready':present?'update required':'not installed'};
 }
 async function status({refresh=false}={}){
  // Pack inventory is static during ordinary play. Coalesce concurrent
  // panels/tabs and invalidate only around explicit install or recheck.
  if(refresh&&!pending)invalidate();
  let inventory=cached;
  if(!inventory){
   if(!pending){
    const epoch=generation,task=inspect().then(value=>{if(epoch===generation&&!running)cached=value;return value}).finally(()=>{if(pending===task)pending=null});
    pending=task;
   }
   const epoch=generation;inventory=await pending;if(epoch!==generation)return status();
  }
  // An old in-flight read must not claim a stale inventory after install.
  return {...inventory,revision:index.commit,files:total,bytes,running,last};
 }
 async function install({mode='download',source='',signal,progress=()=>{}}={}){
  if(running)throw Error('Dictionary installation already running');
  if(!['download','local'].includes(mode))throw Error('Invalid install mode');
  if(mode==='local'&&(typeof source!=='string'||!source.trim()||source.length>4096))throw Error('Choose a local Chronicle folder');
  running=true;invalidate();let stage=null,oldMoved=false;
  const emit=x=>{last={...x,total,bytes};progress(last)};
  try{
   if(readyPack(join(project,'linguistic-bundled'),index)){emit({phase:'done',done:total,reused:total,detail:'Included with Constellations'});return await status()}
   if(!await exists(dest)&&await exists(backup))await rename(backup,dest);
   if(await exists(backup))throw Error('Previous dictionary backup exists; preserve it before retrying');
   const current=await status({refresh:true});if(current.state==='ready'){emit({phase:'done',done:total,reused:total,detail:'Already installed'});return current}
   let origin;
   if(mode==='local'){origin=resolve(source);if(!await exists(join(origin,'manifest.json')))origin=join(origin,'linguistic-local');origin=await realpath(origin)}
   stage=await mkdtemp(join(project,'.linguistic-stage-'));let done=0,reused=0,verifiedBytes=0;
   // Reuse existing verified files, so only missing/changed resources need a source.
   emit({phase:'verify',done,verifiedBytes,reused,detail:'Checking existing dictionary files'});
   for(const [name,size,sha] of index.files){
    signal?.throwIfAborted();let b=await verified(dest,name,size,sha);
    if(b)reused++;else{
     if(!origin)origin=await fetchSource(project,index,signal,emit);
     b=await verified(origin,name,size,sha);if(!b)throw Error('Missing or mismatched pinned resource: '+name);
    }
    const p=join(stage,name);await mkdir(dirname(p),{recursive:true});await writeFile(p,b,{flag:'wx'});
    verifiedBytes+=size;done++;emit({phase:'verify',done,verifiedBytes,reused,detail:'Verified '+done+' / '+total+' files'});
   }
   signal?.throwIfAborted();await writeFile(join(stage,'.constellations-pack.json'),JSON.stringify({commit:index.commit,files:total,bytes}));
   // Same-filesystem swap. Retain the old pack if publication fails.
   if(await exists(dest)){await rename(dest,backup);oldMoved=true}
   try{await rename(stage,dest);stage=null}catch(e){if(oldMoved){await rename(backup,dest);oldMoved=false}throw e}
   onInstalled();
   if(oldMoved){try{await rm(backup,{recursive:true,force:true})}catch{/* valid new pack remains; old backup preserved */}}
   emit({phase:'done',done,total,verifiedBytes,reused,detail:'All dictionary files verified'});
   return await status();
  }catch(e){emit({phase:'error',detail:signal?.aborted?'Download cancelled or timed out':String(e.message).slice(0,240)});throw e}
  finally{if(stage)await rm(stage,{recursive:true,force:true}).catch(()=>{});running=false;invalidate()}
 }
 return {status,install};
}
