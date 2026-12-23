import {parentPort,workerData} from 'node:worker_threads';
let pending=null;
parentPort.on('message',m=>{if(pending&&m?.type==='dialog-response'){const p=pending;pending=null;p.resolve(m.reply)}});
function requestDialog(dialog){
 if(pending)throw Error('Dialog already pending');
 return new Promise(resolve=>{pending={resolve};parentPort.postMessage({dialog})});
}
try{
 const {runSTscript,supportedCommands}=await import('./vendor/silly-stscript/index.js');
 const result=workerData.catalog?{commands:supportedCommands()}:await runSTscript(workerData.source,{...workerData.context,trace:workerData.trace===true,requestDialog:workerData.interactive?requestDialog:null});
 parentPort.postMessage({result});
}catch(e){parentPort.postMessage({error:e?.name==='SlashCommandParserError'?'Script parse error':e?.name==='SlashCommandExecutionError'?'Script execution error':e?.code==='ERR_MODULE_NOT_FOUND'?'STscript dependencies unavailable':'STscript initialization or execution failed'})}
