// Worker-local observation of the real Node HTTP request made by node-fetch.
// No provider headers, URLs or credentials are emitted. No request mutation.
import http from 'node:http';
import https from 'node:https';
import {syncBuiltinESMExports} from 'node:module';
const LIMIT=8*1024*1024;
export function installWireCapture({endpoint,key='',publish}){
 const target=new URL(endpoint);let reported=false;
 function observe(mod){
  const original=mod.request;
  mod.request=function(...args){
   const req=Reflect.apply(original,this,args);
   // Scope strictly to the configured destination; never observe another request.
   if(reported||req.method!=='POST'||req.protocol!==target.protocol||
      String(req.getHeader('host')??'').toLowerCase()!==target.host.toLowerCase()||
      req.path!==target.pathname+target.search)return req;
   let chunks=[],size=0,invalid=false;
   const collect=(value,encoding)=>{
    if(value==null||typeof value==='function'||invalid)return;
    try{
     const bytes=typeof value==='string'?Buffer.from(value,typeof encoding==='string'?encoding:'utf8'):Buffer.from(value);
     size+=bytes.length;if(size>LIMIT){invalid=true;chunks=[];return}chunks.push(bytes);
    }catch{invalid=true;chunks=[]}
   };
   const write=req.write,end=req.end;
   req.write=function(chunk,encoding,...rest){collect(chunk,encoding);return Reflect.apply(write,this,[chunk,encoding,...rest])};
   req.end=function(...args){
    collect(args[0],args[1]);
    // Restore before calling end, so internal writes cannot double-count.
    req.write=write;req.end=end;
    return Reflect.apply(end,this,args);
   };
   req.once('finish',()=>{
    if(reported)return;reported=true;
    let body=null;
    try{
     if(!invalid){
      const bytes=Buffer.concat(chunks,size),text=new TextDecoder('utf-8',{fatal:true}).decode(bytes),json=JSON.parse(text);
      const containsKey=value=>typeof value==='string'?value.includes(key):value&&typeof value==='object'?Object.entries(value).some(([k,v])=>k.includes(key)||containsKey(v)):false;
      if(json&&typeof json==='object'&&!Array.isArray(json)&&(!key||!containsKey(json)))body=text;
     }
    }catch{}finally{chunks=[]}
    // A missing/oversized/credential-containing body is never represented as exact.
    try{publish(body)}catch{}
   });
   return req;
  };
 }
 observe(http);observe(https);syncBuiltinESMExports();
}
