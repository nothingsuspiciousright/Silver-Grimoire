import {mkdir,readFile,open,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {LibraryError} from './library-store.js';
import {validateRules,nativeSettings} from '../public/regex-core.js';
export function createRegexStore(root){
 const dir=join(root,'regex'),path=join(dir,'global.json');let queue=Promise.resolve();
 async function get(){try{const v=JSON.parse(await readFile(path,'utf8'));validateRules(v.rules);return {...v,native:nativeSettings(v.native)}}catch(e){if(e.code==='ENOENT')return {revision:0,enabled:true,rules:[],native:nativeSettings()};throw e}}
 async function save(body){const task=queue.catch(()=>{}).then(async()=>{const old=await get();if(old.revision!==body.revision)throw new LibraryError('Global scripts changed; reopen Regex Studio',409);let rules;try{rules=validateRules(body.rules)}catch(e){throw new LibraryError(e.message,400)}const v={revision:old.revision+1,enabled:body.enabled!==false,rules,native:nativeSettings(body.native??old.native)};const data=JSON.stringify(v);if(Buffer.byteLength(data)>8*1024*1024)throw new LibraryError('Regex storage limit',413);await mkdir(dir,{recursive:true});const tmp=path+'.'+randomUUID()+'.tmp';try{const h=await open(tmp,'wx',0o600);try{await h.writeFile(data);await h.sync()}finally{await h.close()}await rename(tmp,path)}finally{await rm(tmp,{force:true})}return v});queue=task;return task}
 return {get,save};
}
