// One-time repository maintenance; not an installation step for players.
import {readFile,mkdir,mkdtemp,writeFile,rename,rm,lstat,realpath} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync,spawnSync} from 'node:child_process';
import {projectRoot,packIndex,packMarker,verifyPack,verifiedPackFile} from '../lib/linguistic-bundle.js';
const args=process.argv.slice(2),publish=args.includes('--publish'),verifyOnly=args.includes('--verify'),sourceArg=args.filter(x=>!x.startsWith('--'))[0];
const dest=join(projectRoot,'linguistic-bundled'),remote='https://github.com/nothingsuspiciousright/Recap-Chronicle.git',branch='dev/first-light-0.0.2';
const exists=async p=>{try{return await lstat(p)}catch(e){if(e.code==='ENOENT')return null;throw e}};
const git=(cwd,...argv)=>execFileSync('git',argv,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
function run(cwd,...argv){const r=spawnSync('git',argv,{cwd,stdio:'inherit',windowsHide:true});if(r.error||r.status!==0)throw Error('Git step failed: '+argv[0]);}
async function sourceFolder(p){if(!p)return null;let root=resolve(p);if(!await exists(join(root,'manifest.json')))root=join(root,'linguistic-local');if(!await exists(join(root,'manifest.json')))return null;return realpath(root)}
if(verifyOnly){
 if(!await exists(dest)){console.log('Bundled dictionary not yet present');if(args.includes('--required'))process.exitCode=2}
 else{const m=await verifyPack(dest),actual=JSON.parse(await readFile(join(dest,'.constellations-pack.json'),'utf8'));if(JSON.stringify(m)!==JSON.stringify(actual))throw Error('Wrong bundle marker');console.log('Verified '+m.files+' bundled files · '+m.bytes+' bytes')}
}else{
 if(publish){
  if(git(projectRoot,'branch','--show-current')!==branch)throw Error('Switch to '+branch+' first');
  const origin=git(projectRoot,'remote','get-url','origin');
  if(!/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)nothingsuspiciousright\/Starlight-Constellations(?:\.git)?$/i.test(origin))throw Error('Unexpected origin; refusing to publish');
  if(git(projectRoot,'status','--porcelain','--untracked-files=no'))throw Error('Commit or stash unrelated tracked edits first');
  run(projectRoot,'fetch','origin',branch);
  if(git(projectRoot,'rev-parse','HEAD')!==git(projectRoot,'rev-parse','origin/'+branch))throw Error('Local branch is not at remote head. Update first.');
 }
 let tmp=null,stage=null;
 try{
  if(await exists(dest)){await verifyPack(dest);console.log('Existing bundle verified')}
  else{
   let origin=await sourceFolder(sourceArg);
   if(sourceArg&&!origin)throw Error('Dictionary folder not found; supply the installed Recap-Chronicle folder');
   if(!origin){
    for(const p of [join(projectRoot,'linguistic-local'),join(projectRoot,'..','Recap-Chronicle'),join(projectRoot,'..','SillyTavern','data','default-user','extensions','Recap-Chronicle'),join(projectRoot,'..','SillyTavern','public','scripts','extensions','third-party','Recap-Chronicle')]){
     const candidate=await sourceFolder(p);if(candidate){try{await verifyPack(candidate);origin=candidate;break}catch{}}
    }
   }
   if(!origin){
    tmp=await mkdtemp(join(tmpdir(),'starlight-chronicle-'));run(tmp,'init');run(tmp,'-c','core.autocrlf=false','fetch','--depth=1',remote,packIndex.commit);run(tmp,'-c','core.autocrlf=false','checkout','--detach','FETCH_HEAD');origin=join(tmp,'linguistic-local');
   }
   stage=await mkdtemp(join(projectRoot,'.linguistic-stage-'));let n=0;
   for(const [name,size,sha] of packIndex.files){const bytes=await verifiedPackFile(origin,name,size,sha),out=join(stage,name);await mkdir(dirname(out),{recursive:true});await writeFile(out,bytes,{flag:'wx'});if(++n%64===0)console.log(n+'/'+packIndex.files.length+' verified')}
   await writeFile(join(stage,'.constellations-pack.json'),JSON.stringify(packMarker()));await rename(stage,dest);stage=null;
  }
  const m=await verifyPack(dest);await writeFile(join(dest,'.constellations-pack.json'),JSON.stringify(m));
  console.log('Verified '+m.files+' files. '+m.bytes+' bytes.');
  if(publish){
   run(projectRoot,'add','--','linguistic-bundled');
   // Verify the exact staged object hashes; CRLF filters must not alter resources.
   for(const [name,,sha] of packIndex.files)if(git(projectRoot,'rev-parse',':linguistic-bundled/'+name)!==sha)throw Error('Staged byte mismatch: '+name);
   if(git(projectRoot,'diff','--cached','--name-only','--','linguistic-bundled'))run(projectRoot,'commit','-m','Vendor verified Sola Chronicle linguistic pack','--','linguistic-bundled');
   run(projectRoot,'push','origin','HEAD:'+branch);console.log('Dictionary bundle published to '+branch);
  }else console.log('Bundle prepared locally. Use --publish only from the private development checkout to commit and push it.');
 }finally{if(stage)await rm(stage,{recursive:true,force:true});if(tmp)await rm(tmp,{recursive:true,force:true})}
}
