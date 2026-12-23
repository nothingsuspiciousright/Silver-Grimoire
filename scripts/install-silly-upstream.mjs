import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {verifyUpstreamPin,verifyUpstreamSource,verifyUpstreamInstallation,upstreamGit,upstreamPath} from '../lib/upstream-installation.js';
const cwd=fileURLToPath(new URL('../',import.meta.url));
try{
 if(!process.argv.includes('--verify')){
  await verifyUpstreamPin(cwd);
  const status=await upstreamGit(cwd,['submodule','status','--',upstreamPath]);
  if(!status||status.startsWith('+')||status.startsWith('U'))throw Error('Submodule has a different commit or conflict; inspect it manually before installing');
  if(!status.startsWith('-'))await verifyUpstreamSource(cwd);
  await upstreamGit(cwd,['submodule','update','--init','--checkout','--recursive','--',upstreamPath],180000);
  await verifyUpstreamSource(cwd);
  const cli=process.env.npm_execpath;
  if(!cli||!/[\\/]npm-cli\.js$/.test(cli))throw Error('Run this command through npm');
  await new Promise((resolve,reject)=>{
   const child=spawn(process.execPath,[cli,'ci','--omit=dev','--ignore-scripts','--no-audit','--no-fund'],{cwd:join(cwd,upstreamPath),stdio:'inherit',windowsHide:true});
   const timer=setTimeout(()=>{child.kill();reject(Error('Upstream dependency installation timed out'))},300000);
   child.once('error',e=>{clearTimeout(timer);reject(e)});
   child.once('close',code=>{clearTimeout(timer);code===0?resolve():reject(Error('Upstream npm ci failed'))});
  });
 }
 await verifyUpstreamInstallation(cwd);console.log('✧ Original Custom Gateway: pinned source and dependencies verified.');
}catch(e){console.error('Gateway installation: '+e.message);process.exitCode=1}
