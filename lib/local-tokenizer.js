import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assets} from './tokenizer-pack.js';
const root=fileURLToPath(new URL('../tokenizer-local/',import.meta.url));
const req=createRequire(join(root,'package.json'));
const importPack=async name=>{const mod=await import(pathToFileURL(req.resolve(name)).href);return {...mod.default,...mod}};
export function tokenizerFamily(model){
 if(typeof model!=='string'||model.length>200)return null;
 const m=model.toLowerCase();
 if(/(?:^|[/:_-])(?:gemini|gemma|learnlm)(?:$|[/:_-])/.test(m))return 'gemma';
 if(/(?:^|[/:_-])claude(?:$|[/:_-])/.test(m))return 'claude';
 if(/^(?:gpt-|chatgpt-|o1(?:-|$)|o3(?:-|$)|o4-mini(?:-|$))/.test(m))return 'gpt';
 return null;
}
async function asset(name){
 const [,size,sha]=assets.find(a=>a[0]===name);
 const path=join(root,name),b=await readFile(path);
 if(b.length!==size||createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')!==sha)throw Error('Invalid tokenizer asset');
 return {path,b};
}
async function load(family,model){
 if(family==='gemma'){
  const {SentencePieceProcessor}=await importPack('@agnai/sentencepiece-js'),{path}=await asset('gemma.model');
  const tokenizer=new SentencePieceProcessor();await tokenizer.load(path);
  return {name:'Gemma / SentencePiece (SillyTavern)',approximate:true,count:text=>tokenizer.encodeIds(text).length};
 }
 if(family==='claude'){
  const {Tokenizer}=await importPack('@agnai/web-tokenizers'),{b}=await asset('claude.json');
  const tokenizer=await Tokenizer.fromJSON(b);
  return {name:'Claude / SillyTavern',approximate:true,count:text=>tokenizer.encode(text).length};
 }
 const api=await importPack('tiktoken'),tokenizer=api.encoding_for_model(model);
 return {name:'OpenAI tiktoken',approximate:false,count:text=>tokenizer.encode(text,[],[]).length,dispose:()=>tokenizer.free()};
}
// Numeric, process-local compiler counts are safe to transfer only between
// successful runs using the same installed tokenizer family. Hash exact
// UTF-16 code units, including malformed surrogate pairs.
export const compilerCountLimit=4096;
export const tokenizerCountKey=model=>{const family=tokenizerFamily(model);return family==='gpt'?model:family};
export function validatedCompilerCounts(value){
 if(!Array.isArray(value)||value.length>compilerCountLimit)return [];
 if(value.some(entry=>!Array.isArray(entry)||entry.length!==2||typeof entry[0]!=='string'||!/^[a-f0-9]{64}$/.test(entry[0])||!Number.isSafeInteger(entry[1])||entry[1]<0))return [];
 return value;
}
const countHash=text=>createHash('sha256').update(text,'utf16le').digest('hex');
export function createLocalTokenizer({loader=load,maxEntries=4096}={}){
 // Keep just one loaded model engine. Cache only numeric counts keyed by hash.
 let active=null;const cache=new Map();
 async function prepare(model){
  const family=tokenizerFamily(model);if(!family)return null;
  const key=tokenizerCountKey(model);
  if(active?.key!==key){active?.engine.dispose?.();active=null;active={key,engine:await loader(family,model)};cache.clear()}
  const engine=active.engine;
  const count=text=>{
   const hash=countHash(text);
   let n=cache.get(hash);if(n===undefined){n=text?engine.count(text):0;if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid tokenizer count')}
   cache.delete(hash);cache.set(hash,n);while(cache.size>maxEntries)cache.delete(cache.keys().next().value);return n;
  };
  return {name:engine.name,approximate:engine.approximate,count};
 }
 async function measure(model,messages,trace=[]){
  const family=tokenizerFamily(model);if(!family)return {status:'unsupported',model:model??null};
  if(!Array.isArray(messages)||messages.length>20000||messages.some(m=>typeof m.content!=='string')||messages.reduce((n,m)=>n+Buffer.byteLength(m.content),0)>4*1024*1024)return {status:'unavailable',model};
  try{
   const engine=await prepare(model),layers={instructions:0,history:0,memory:0,draft:0},blocks=[],seen=new Map();
   const latestHistory=messages.findLastIndex((m,i)=>trace[i]?.source?.startsWith('history:'));
   const latestText=latestHistory>=0?messages[latestHistory].content:'';
   for(let i=0;i<messages.length;i++){
    const content=messages[i].content,hash=countHash(content);
    const n=engine.count(content);
    const source=trace[i]?.source??'',group=source.startsWith('history:')?'history':source.startsWith('memory:')?'memory':source==='draft'?'draft':'instructions';
    layers[group]+=n;
    const first=seen.get(hash),duplicateOf=content.trim().length>=80&&first!==undefined?first:null;
    if(first===undefined)seen.set(hash,i);
    blocks.push({index:i,source,role:messages[i].role??null,group,tokens:n,duplicateOf,containsLastHistory:group==='instructions'&&latestText.length>=80&&content.includes(latestText)});
    if(i%32===31)await new Promise(resolve=>setImmediate(resolve));
   }
   return {status:'local-text',model,engine:engine.name,approximate:engine.approximate,textTokens:Object.values(layers).reduce((n,v)=>n+v,0),layers,blocks};
  }catch{return {status:'unavailable',model}}
 }
 function seedCounts(model,entries){
  if(!active||active.key!==tokenizerCountKey(model))return;
  for(const [hash,n] of validatedCompilerCounts(entries))if(!cache.has(hash))cache.set(hash,n);
  while(cache.size>maxEntries)cache.delete(cache.keys().next().value);
 }
 function snapshotCounts(model){return active&&active.key===tokenizerCountKey(model)?[...cache].slice(-compilerCountLimit):[]}
 return {measure,prepare,seedCounts,snapshotCounts,close(){active?.engine.dispose?.();active=null;cache.clear()}};
}
