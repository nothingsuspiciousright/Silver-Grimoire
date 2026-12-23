import {mkdir,readFile,open,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {normalizeAnchor,overlap} from '../public/margin-core.js';
import {LibraryError} from './library-store.js';
const kinds=['moon','quote','note','ribbon'],valid=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
const fail=(s,status=400)=>{throw new LibraryError(s,status)};
const hash=s=>createHash('sha256').update(s).digest('hex');
export function createLuminance(root,narrative){
 const dir=join(root,'luminance'),path=join(dir,'collection.json');let queue=Promise.resolve();
 async function read(){try{const v=JSON.parse(await readFile(path,'utf8'));if(v.schema!==1||!Array.isArray(v.items)||v.items.length>2000)throw Error('Invalid collection');return v.items}catch(e){if(e.code==='ENOENT')return [];throw e}}
 async function publish(items){const bytes=JSON.stringify({schema:1,items});if(Buffer.byteLength(bytes)>8*1024*1024)fail('Коллекция достигла лимита 8 MiB',413);await mkdir(dir,{recursive:true,mode:0o700});const tmp=path+'.'+randomUUID()+'.tmp';try{const h=await open(tmp,'wx',0o600);try{await h.writeFile(bytes);await h.sync()}finally{await h.close()}await rename(tmp,path)}finally{await rm(tmp,{force:true})}}
 async function list({story='',kind='',query='',offset=0,limit=40}={}){
  const q=String(query).toLocaleLowerCase().slice(0,200),rows=(await read()).filter(x=>kinds.includes(x.kind)&&(!story||x.story===story)&&(!kind||x.kind===kind)&&(!q||[x.title,x.text,x.excerpt].some(t=>String(t??'').toLocaleLowerCase().includes(q))));
  const at=Math.max(0,Math.min(2000,Math.trunc(Number(offset)||0))),n=Math.max(1,Math.min(100,Math.trunc(Number(limit)||40)));
  return {items:rows.slice(at,at+n),total:rows.length,next:at+n<rows.length?at+n:null};
 }
 async function marks(story){if(!valid(story))fail('Invalid story');return (await read()).filter(x=>x.story===story&&x.kind!=='quote'&&kinds.includes(x.kind)).map(({id,kind,message,variant,variantId,text,anchor})=>({id,kind,message,variant,variantId,anchor,text:kind==='note'?text:undefined}))}
 function mutate(body){
  const task=queue.catch(()=>{}).then(async()=>{
   const items=await read();
   if(body.op==='remove'||body.op==='update'){
    const at=items.findIndex(x=>x.id===body.id);if(at<0)fail('Запись не найдена',404);
    if(body.op==='remove')items.splice(at,1);else{if(items[at].kind!=='note'||typeof body.text!=='string'||!body.text.trim()||body.text.length>4000)fail('Некорректная заметка');items[at]={...items[at],text:body.text}}
    await publish(items);return {ok:true};
   }
   if(body.op!=='add'||!kinds.includes(body.kind)||!valid(body.story)||!valid(body.message)||!Number.isInteger(body.revision))fail('Invalid mark');
   const source=await narrative.annotationSource(body.story,body.message,body.revision);
   const {kind}=body,anchor=kind==='note'&&body.anchor!=null?normalizeAnchor(body.anchor,source.text):null;
   if(kind==='note'&&body.anchor!=null&&!anchor)fail('Выделение устарело или некорректно',409);
   if(kind==='gold'&&source.role!=='assistant')fail('Только варианты рассказчика');
   if(kind==='gold'&&source.ambiguous)fail('Импортированный активный вариант неоднозначен; сначала выбери вариант явно',409);
   const found=items.find(x=>x.story===body.story&&x.message===body.message&&x.kind===kind&&(kind!=='note'||(!anchor&&!x.anchor)||anchor&&x.variant===source.variant&&x.anchor?.source===anchor.source&&x.anchor?.display===anchor.display&&x.anchor?.body===anchor.body&&x.anchor?.start===anchor.start&&x.anchor?.end===anchor.end&&x.anchor?.mode===anchor.mode));
   if(found&&(kind==='moon'||kind==='ribbon')){items.splice(items.indexOf(found),1);await publish(items);return {ok:true,active:false}}
   if(kind==='ribbon'){for(let i=items.length-1;i>=0;i--)if(items[i].kind==='ribbon'&&items[i].story===body.story)items.splice(i,1);}
   let text='';
   if(kind==='note'||kind==='quote'){if(typeof body.text!=='string'||!body.text.trim()||body.text.length>4000)fail('Введи текст до 4000 символов');text=body.text}
   if(kind==='note'&&found){found.text=text;await publish(items);return {ok:true,active:true}}
   if(anchor&&items.some(x=>x.story===body.story&&x.message===body.message&&x.kind==='note'&&x.variant===source.variant&&overlap(x.anchor,anchor)))fail('Выделение пересекает другую маргиналию',409);
   if(items.length>=2000)fail('Коллекция достигла лимита 2000 записей',413);
   const item={id:randomUUID().replaceAll('-',''),kind,story:body.story,message:body.message,revision:body.revision,title:source.title,variant:source.variant,variantId:source.variantId,sourceHash:hash(source.text),excerpt:anchor?.quote??source.text.slice(0,600),...(anchor?{anchor}:{}),text,quoteType:kind==='quote'?(source.text.includes(text)?'source':'display'):null,createdAt:new Date().toISOString()};
   items.unshift(item);await publish(items);return {ok:true,active:true,item};
  });queue=task;return task;
 }
 async function locate(id){
  const item=(await read()).find(x=>x.id===id);if(!item)fail('Запись не найдена',404);
  const source=await narrative.annotationSource(item.story,item.message,undefined,item.kind==='gold'?item.variant:undefined,item.variantId);
  return {story:item.story,message:item.message,index:source.index,revision:source.revision,variant:source.variant,chosen:source.chosen,changed:hash(source.text)!==item.sourceHash,kind:item.kind};
 }
 return {list,marks,mutate,locate};
}
