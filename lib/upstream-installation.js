// Verify the exact supported upstream before selecting the original router.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile,realpath,access} from 'node:fs/promises';
import {join} from 'node:path';
const exec=promisify(execFile);
export const upstreamPath='vendor/sillytavern';
export const upstreamPin='c96a1d0c6a8fccf458591829146f9df4acea4d9f';
const router='src/endpoints/backends/chat-completions.js';
const upstreamBlob='22b0f92ecdfc8a72efc04f5cec5c87b78ee70e99';
export async function upstreamGit(cwd,args,timeout=15000){
 const result=await exec('git',args,{cwd,timeout,windowsHide:true,maxBuffer:1024*1024,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never'}});
 return result.stdout.trim();
}
export async function verifyUpstreamPin(cwd){
 const row=await upstreamGit(cwd,['ls-tree','HEAD','--',upstreamPath]);
 if(row!=='160000 commit '+upstreamPin+'\t'+upstreamPath)throw Error('Unsupported upstream gitlink; inspect current branch');
 const staged=await upstreamGit(cwd,['diff','--cached','--name-only','HEAD','--','.gitmodules',upstreamPath]);
 const changed=await upstreamGit(cwd,['diff','--name-only','--','.gitmodules']);
 if(staged||changed)throw Error('Local upstream configuration changes; no installation performed');
 const url=await upstreamGit(cwd,['config','-f','.gitmodules','--get','submodule.vendor/sillytavern.url']);
 if(url!=='https://github.com/SillyTavern/SillyTavern.git')throw Error('Unexpected upstream URL');
}
export async function verifyUpstreamSource(cwd){
 await verifyUpstreamPin(cwd);
 const path=join(cwd,upstreamPath);
 if(await realpath(await upstreamGit(path,['rev-parse','--show-toplevel']))!==await realpath(path))throw Error('Original submodule is not initialized');
 if(await upstreamGit(path,['rev-parse','HEAD'])!==upstreamPin)throw Error('Original submodule has the wrong commit');
 if(await upstreamGit(path,['status','--porcelain=v1','--untracked-files=no']))throw Error('Original upstream has local tracked modifications');
 if(await upstreamGit(path,['hash-object',router])!==upstreamBlob)throw Error('Original router content does not match the pinned source');
}
export async function verifyUpstreamInstallation(cwd){
 await verifyUpstreamSource(cwd);
 const path=join(cwd,upstreamPath);
 const lock=JSON.parse(await readFile(join(path,'package-lock.json'),'utf8'));
 const manifest=JSON.parse(await readFile(join(path,'node_modules','express','package.json'),'utf8'));
 if(!lock.packages?.['node_modules/express']?.version||manifest.version!==lock.packages['node_modules/express'].version)throw Error('Original Express dependency does not match the lockfile');
 await access(join(path,router));return true;
}
