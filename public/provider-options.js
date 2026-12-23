// Optional request fields. Defaults deliberately preserve the old wire format.
import {gemini4} from './reasoning-capabilities.js';
export function providerOptions(model,protocol='openai'){
 const id=String(model??'').toLowerCase();
 const gpt=/(?:^|\/)gpt-(?:4o(?:-mini)?|4\.1(?:-mini|-nano)?|5(?:\.\d+)?(?:-mini|-nano)?)(?:$|-\d{4}-\d{2}-\d{2}$)/.test(id);
 const verbosity=protocol==='openai'&&/^gpt-5(?:\.\d+)?(?:-mini|-nano)?(?:$|-\d{4}-\d{2}-\d{2}$)/.test(id);
 const nativeGemini=protocol==='gemini'&&!!gemini4(id);
 return {imageQuality:nativeGemini?['low','medium','high']:protocol==='openai'&&gpt?['low','high']:[],thoughtSummary:nativeGemini,verbosity,webSearch:protocol==='anthropic'&&/^claude-(?:opus|sonnet|haiku)(?:-|$)/.test(id)};
}
export function safeReferences(items){
 const out=[],seen=new Set();
 for(const x of Array.isArray(items)?items:[]){
  if(out.length>=64)break;
  if(typeof x?.url!=='string'||x.url.length>4096)continue;
  let u;try{u=new URL(x.url)}catch{continue}
  if(!['https:','http:'].includes(u.protocol)||u.username||u.password||seen.has(u.href))continue;
  seen.add(u.href);out.push({url:u.href,title:typeof x.title==='string'?x.title.slice(0,300):u.hostname});
 }
 return out;
}
