import {parentPort,workerData} from 'node:worker_threads';
import {tokenizedCompile} from './tokenized-compile.js';
import {inspectNavigator} from './memory-core.js';
import {projectScripts} from '../public/regex-core.js';
try{parentPort.postMessage({result:workerData.storedRegex?workerData.storedRegex.items.map(({value,placement,edit,name})=>projectScripts(value,workerData.storedRegex.rules,{placement,edit,mode:'ordinary',env:{...workerData.storedRegex.env,...(name?{char:name}:{}),input:value}}).text):workerData.navigatorOnly?inspectNavigator(workerData.memory,workerData.rows,workerData.query,workerData.linguistic,workerData.scope,workerData.astral,workerData.category):await tokenizedCompile(workerData,{isolatedSnapshot:true})})}catch(e){parentPort.postMessage({error:String(e.message||e)})}
