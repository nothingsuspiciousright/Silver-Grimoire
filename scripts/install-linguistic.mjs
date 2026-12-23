import {readFile,mkdir,mkdtemp,writeFile,rename,rm,lstat,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const project=fileURLToPath(new URL('../',import.meta.url)),dest=join(project,'linguistic-local');
const index=JSON.parse(await readFile(new URL('../lib/linguistic-pack-index.json',import.meta.url),'utf8'));
const supplied=process.argv[2];if(!supplied)throw Error('Usage: npm run linguistic:install -- "/path/to/Recap-Chronicle" (or linguistic-local directory)');
let source=resolve(supplied);try{await lstat(join(source,'manifest.json'))}catch{source=join(source,'linguistic-local')}
source=await realpath(source);
try{await lstat(dest);throw Error('Pack already exists; move it aside explicitly before reinstalling')}catch(e){if(e.code!=='ENOENT')throw e}
const stage=await mkdtemp(join(project,'.linguistic-stage-'));let count=0,total=0;
try{
 for(const [name,size,sha] of index.files){
  const path=join(source,name),info=await lstat(path);
  if(!info.isFile()||info.size!==size)throw Error('Wrong file or size: '+name);
  const bytes=await readFile(path),hash=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  if(hash!==sha)throw Error('Source revision mismatch: '+name);
  const out=join(stage,name);await mkdir(dirname(out),{recursive:true});await writeFile(out,bytes,{flag:'wx'});
  total+=size;count++;if(count%64===0)console.log(count+'/'+index.files.length+' verified');
 }
 await writeFile(join(stage,'.constellations-pack.json'),JSON.stringify({commit:index.commit,files:count,bytes:total}));
 await rename(stage,dest);console.log('Linguistic Intelligence installed: '+count+' verified files, '+total+' bytes. No network used.');
}finally{await rm(stage,{recursive:true,force:true})}
