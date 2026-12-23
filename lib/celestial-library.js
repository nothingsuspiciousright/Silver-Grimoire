import {mkdir,readFile,open,rename,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {LibraryError} from './library-store.js';
import {retrieveDocuments} from './celestial-retrieval.js';
const idOK=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const MAX=2*1024*1024;
const fail=(s,status=400)=>{throw new LibraryError(s,status)};
const queues=new Map();
function validate(d){
 if(!d||!idOK(d.id)||!idOK(d.story)||typeof d.title!=='string'||!d.title.trim()||d.title.length>160||typeof d.text!=='string'||!d.text.trim()||d.text.includes('\u0000')||Buffer.byteLength(d.text)>128*1024||typeof d.enabled!=='boolean')fail('Invalid reference document');
 return {id:d.id,story:d.story,title:d.title,text:d.text,enabled:d.enabled};
}
const meta=({text,...d})=>({...d,bytes:Buffer.byteLength(text)});
export function createCelestialLibrary(root){
 const dir=resolve(root,'celestial-library'),path=join(dir,'library.json');
 async function read(){
  try{const raw=await readFile(path,'utf8');if(Buffer.byteLength(raw)>MAX)fail('Document library size limit',413);const v=JSON.parse(raw);
   if(v.schema!==1||!Number.isSafeInteger(v.revision)||v.revision<0||!Array.isArray(v.documents)||v.documents.length>40)fail('Invalid document library');
   const documents=v.documents.map(validate);if(new Set(documents.map(d=>d.id)).size!==documents.length)fail('Duplicate document ID');return {...v,documents};
  }catch(e){if(e.code==='ENOENT')return {schema:1,revision:0,documents:[]};throw e}
 }
 async function list(story){if(!idOK(story))fail('Invalid story');const v=await read();return {revision:v.revision,documents:v.documents.filter(d=>d.story===story).map(meta)}}
 async function search(story,query){if(!idOK(story)||typeof query!=='string'||query.length>16000)fail('Invalid document search');const v=await read();return {revision:v.revision,hits:retrieveDocuments(v.documents.filter(d=>d.story===story),query)}}
 async function mutate(body){
  if(!body||!idOK(body.story)||!Number.isSafeInteger(body.revision))fail('Invalid document request');
  const job=(queues.get(path)??Promise.resolve()).catch(()=>{}).then(async()=>{
   const old=await read();if(old.revision!==body.revision)fail('Document library changed; reload',409);
   let documents=old.documents.slice();
   if(body.op==='add'){
    if(documents.length>=40)fail('Document limit 40',413);
    if(documents.some(d=>d.story===body.story&&d.title===body.title&&d.text===body.text))fail('Document already attached',409);
    documents.push(validate({id:randomUUID().replaceAll('-',''),story:body.story,title:body.title,text:body.text,enabled:body.enabled===true}));
   }else{
    const i=documents.findIndex(d=>d.id===body.id&&d.story===body.story);if(i<0)fail('Document not found',404);
    if(body.op==='delete')documents.splice(i,1);
    else if(body.op==='enable'&&typeof body.enabled==='boolean')documents[i]={...documents[i],enabled:body.enabled};
    else fail('Unknown document action');
   }
   const v={schema:1,revision:old.revision+1,documents},data=JSON.stringify(v);if(Buffer.byteLength(data)>MAX)fail('Document library limit 2 MiB',413);
   await mkdir(dir,{recursive:true});const tmp=path+'.'+randomUUID()+'.tmp';
   try{const fd=await open(tmp,'wx',0o600);try{await fd.writeFile(data);await fd.sync()}finally{await fd.close()}await rename(tmp,path)}finally{await rm(tmp,{force:true})}
   return {revision:v.revision,documents:documents.filter(d=>d.story===body.story).map(meta)};
  });queues.set(path,job);try{return await job}finally{if(queues.get(path)===job)queues.delete(path)}
 }
 return {list,search,mutate};
}
