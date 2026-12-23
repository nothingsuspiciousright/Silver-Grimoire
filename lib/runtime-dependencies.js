// The launcher installs declared dependencies only when missing or wrong.
import {readFile,access} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {spawn} from 'node:child_process';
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
export async function ensureRuntimeDependencies(cwd,{log=console.log,signal}={}){
 const missing=await missingRuntimeDependencies(cwd);
 if(!missing.length)return true;
 const cli=await npmCLI();if(!cli){log('✧ Runtime dependencies missing; npm unavailable. Portable fallback remains available.');return false}
 log('✧ Installing required runtime dependencies (no lifecycle scripts)…');
 const ok=await new Promise(resolve=>{
  const child=spawn(process.execPath,[cli,'install','--omit=dev','--ignore-scripts','--no-audit','--no-fund','--package-lock=false','--no-save','--fetch-retries=0','--fetch-timeout=30000'],{cwd,stdio:'inherit',windowsHide:true,signal});
  const timer=setTimeout(()=>{try{child.kill()}catch{}},120000);
  child.once('error',()=>{clearTimeout(timer);resolve(false)});
  child.once('close',code=>{clearTimeout(timer);resolve(code===0)});
 });
 if(!ok||(await missingRuntimeDependencies(cwd)).length){log('✧ Runtime dependencies unavailable; portable fallback remains available.');return false}
 return true;
}
