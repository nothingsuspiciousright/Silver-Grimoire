import {parentPort,workerData} from 'node:worker_threads';
import {activateLore} from './spectrum-core.js';
import {createLocalTokenizer} from './local-tokenizer.js';
try{
 const {books,history,settings,seed,tokenizerModel}=workerData,warnings=new Set();
 const tokenizer=createLocalTokenizer(),engine=tokenizerModel?await tokenizer.prepare(tokenizerModel):null;if(tokenizerModel&&!engine)throw Error('Selected tokenizer unavailable for lore scan');
 const result=activateLore(books,history,settings,seed,warnings,engine?s=>engine.count(s)+6:undefined);tokenizer.close();
 if(warnings.size)parentPort.postMessage({error:[...warnings].join('; ')});
 else parentPort.postMessage({text:result.active.map(x=>x.content).join('\n\n')});
}catch(e){parentPort.postMessage({error:String(e.message||e)})}
