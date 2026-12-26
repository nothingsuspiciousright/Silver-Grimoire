import {createHash} from 'node:crypto';
import {assets,upstream} from './tokenizer-pack.js';
export const validTokenizerAsset=(b,size,sha)=>b.length===size&&createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')===sha;
// Raw GitHub occasionally returns 503 in CI. Retry briefly, then request the
// same pinned Git blob from the official GitHub API. Both paths must pass the
// size and exact Git object hash; never install a substitute vocabulary.
export async function downloadTokenizerAsset(name,{fetcher=fetch,pause=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 const asset=assets.find(x=>x[0]===name);if(!asset)throw Error('Unrecognized tokenizer asset');
 const [,size,sha]=asset,raw='https://raw.githubusercontent.com/SillyTavern/SillyTavern/'+upstream+'/src/tokenizers/'+name,blob='https://api.github.com/repos/SillyTavern/SillyTavern/git/blobs/'+sha;
 let last;
 for(const [url,mode] of [[raw,'raw'],[raw,'raw'],[blob,'blob'],[blob,'blob']]){
  try{
   const response=await fetcher(url,{signal:AbortSignal.timeout(30000),headers:{Accept:mode==='blob'?'application/vnd.github+json':'application/octet-stream','User-Agent':'Silver-Grimoire'}});
   if(!response.ok){last='HTTP '+response.status;await pause(1000);continue;}
   let data;
   if(mode==='raw')data=Buffer.from(await response.arrayBuffer());
   else{
    const payload=await response.json();if(payload.sha!==sha||payload.size!==size||payload.encoding!=='base64'||typeof payload.content!=='string'||payload.content.length>Math.ceil(size/3)*4+Math.ceil(size/40)+64)throw Error('Tokenizer blob metadata mismatch: '+name);
    data=Buffer.from(payload.content,'base64');
   }
   // Byte mismatch is not a transient HTTP failure. Fail closed, including
   // a purported official response with an incorrect hash.
   if(!validTokenizerAsset(data,size,sha))throw Error('Tokenizer file differs from pinned upstream: '+name);
   return data;
  }catch(error){if(/Tokenizer (?:blob metadata mismatch|file differs)/.test(error.message))throw error;last=error?.name??'network failure';await pause(1000);}
 }
 throw Error('Tokenizer download failed for '+name+' ('+last+')');
}
