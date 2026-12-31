import {createLocalTokenizer} from './local-tokenizer.js';
import {tokenizedCompile} from './tokenized-compile.js';
import {warmOriginalIndexInput} from './original-index-worker.js';
import {activateLore} from './spectrum-core.js';
const tokenizer=createLocalTokenizer();
let busy=false;
process.on('disconnect',()=>process.exit(0));
process.on('message',async message=>{
 if(busy||!message||!Number.isSafeInteger(message.id))return;busy=true;
 let payload;
 try{
  const {op,data}=message;let result;
  if(op==='compile'){
   const {compilerCountSeed=null,...input}=data;
   result=await tokenizedCompile(input,{tokenizer,compilerCounts:compilerCountSeed,isolatedSnapshot:true});
  }
  else if(op==='original-index')result=await warmOriginalIndexInput(data);
  else if(op==='measure')result=await tokenizer.measure(data.model,data.messages,data.trace);
  else if(op==='budget'){
   const {model,messages}=data;
   if(!Array.isArray(messages)||messages.length>20000||messages.some(m=>typeof m?.content!=='string')||messages.reduce((n,m)=>n+Buffer.byteLength(m.content),0)>68*1024*1024)throw Error('Auxiliary token budget input exceeds limit');
   const engine=await tokenizer.prepare(model);
   result=engine?{status:'local-text',engine:engine.name,estimated:messages.reduce((n,m)=>n+engine.count(m.content)+6,0)}:{status:'unavailable',model};
  }
  else if(op==='lore'){
   const {books,history,settings,seed,tokenizerModel}=data,warnings=new Set();
   const engine=tokenizerModel?await tokenizer.prepare(tokenizerModel):null;
   if(tokenizerModel&&!engine)throw Error('Selected tokenizer unavailable for lore scan');
   const lore=activateLore(books,history,settings,seed,warnings,engine?s=>engine.count(s)+6:undefined);
   if(warnings.size)throw Error([...warnings].join('; '));
   result=lore.active.map(x=>x.content).join('\n\n');
  }else throw Error('Unknown isolated runtime task');
  payload={id:message.id,result};
 }catch(e){payload={id:message.id,error:String(e?.message||e).slice(0,1000)}}
 busy=false;
 if(process.connected)process.send(payload,err=>{if(err)process.exit(1)});
});
