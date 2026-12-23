import {readFile} from 'node:fs/promises';
import {runSTscript} from '../lib/vendor/silly-stscript/index.js';
try{
 const args=process.argv.slice(2);
 if(args.length!==1&&!(args.length===2&&args[0]==='--file'))throw Error('Usage: node scripts/stscript.mjs "/pass Hello | /echo" or --file script.txt');
 const source=args[0]==='--file'?await readFile(args[1],'utf8'):args[0];
 const result=await runSTscript(source);
 console.log(JSON.stringify(result,null,2));
}catch(e){console.error('STscript failed: '+(e.name==='SlashCommandParserError'?'parse error':e.name==='SlashCommandExecutionError'?'execution error':String(e.message).slice(0,160)));process.exitCode=1}
