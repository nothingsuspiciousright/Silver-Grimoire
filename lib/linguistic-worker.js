import {parentPort} from 'node:worker_threads';
import {createLocalLinguistics} from './linguistic-local.js';
const engine=createLocalLinguistics();
parentPort.on('message',async ({id,query})=>{try{parentPort.postMessage({id,result:await engine.prepare(query)})}catch{parentPort.postMessage({id,result:{anchors:[],status:{state:'analysis fallback'}}})}});
