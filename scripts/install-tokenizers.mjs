import {mkdir,readFile,writeFile,rename,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {assets,dependencies,upstream} from '../lib/tokenizer-pack.js';
const dest=fileURLToPath(new URL('../tokenizer-local/',import.meta.url));
const source=process.argv[2]?resolve(process.argv[2],'src','tokenizers'):null;
const valid=(b,size,sha)=>b.length===size&&createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')===sha;
await mkdir(dest,{recursive:true});
for(const [name,size,sha] of assets){
 const path=join(dest,name);
 let data=await readFile(path).catch(()=>null);
 if(data&&valid(data,size,sha))continue;
 if(source){data=await readFile(join(source,name))}
 else{
  const url='https://raw.githubusercontent.com/SillyTavern/SillyTavern/'+upstream+'/src/tokenizers/'+name;
  const res=await fetch(url,{signal:AbortSignal.timeout(60000)});if(!res.ok)throw Error('Tokenizer download HTTP '+res.status);
  data=Buffer.from(await res.arrayBuffer());
 }
 if(!valid(data,size,sha))throw Error('Tokenizer file differs from pinned upstream: '+name+'; run without the local path to use the verified release.');
 const temp=path+'.tmp';try{await writeFile(temp,data);await rename(temp,path)}finally{await rm(temp,{force:true})}
}
await writeFile(join(dest,'package.json'),JSON.stringify({private:true,dependencies},null,2));
const npm=process.platform==='win32'?'npm.cmd':'npm';
await new Promise((resolve,reject)=>{const child=spawn(npm,['install','--no-audit','--no-fund','--ignore-scripts'],{cwd:dest,stdio:'inherit',shell:process.platform==='win32'});child.once('error',reject);child.once('close',code=>code===0?resolve():reject(Error('Tokenizer dependencies not installed')))});
console.log('Tokenizer pack installed. Restart Starlight.');
