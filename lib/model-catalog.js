// Independent route discovery. Only explicit GET catalog requests, no inference.
// All candidate URLs are generated on the user-selected origin, with redirects denied.
import {LibraryError} from './library-store.js';
const fail=(s,status=400)=>{throw new LibraryError(s,status)};
const known=['anthropic','gcp/claude','aws/claude','aws','google-ai','gcp/gemini','vertex-ai','vertex','openai','azure/openai','openrouter','deepseek','xai','mistral','mistral-ai','glm','zai','moonshot','qwen','groq','nvidia','cohere'];
const labels={'google-ai':'Google AI','gcp/gemini':'GCP Gemini','gcp/claude':'GCP Claude','aws/claude':'AWS Claude',anthropic:'Anthropic',moonshot:'Moonshot',openai:'OpenAI',openrouter:'OpenRouter',xai:'xAI',deepseek:'DeepSeek'};
const routePattern=/^[a-z0-9_-]+(?:\/[a-z0-9_-]+){0,2}$/i;
export function endpoint(value){
 let u;try{u=new URL(value)}catch{fail('Invalid endpoint')}
 if(u.username||u.password||u.search||u.hash||!(u.protocol==='https:'||u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname)))fail('Use HTTPS or local HTTP; no credentials in URL');
 return u;
}
export function normalizeBase(value,mode='auto'){
 const u=endpoint(value);let p=u.pathname.replace(/\/+$/,'').replace(/\/(?:chat\/completions|models)$/,'');
 const root=mode==='proxy'||(mode==='auto'&&(!p||/\/proxy(?:\/|$)/.test(p)));
 if(root)p=p.replace(/\/proxy(?:\/.*)?$/,'');
 u.pathname=p||'/';return {base:u.href.replace(/\/$/,''),proxy:root};
}
const nativeFor=route=>/google-ai|gemini|^google$/.test(route)?'gemini':/anthropic|claude|^aws$/.test(route)?'anthropic':'openai';
const label=r=>labels[r]||r.split(/[\/_-]/).map(s=>s[0].toUpperCase()+s.slice(1)).join(' ');
function headers(key,protocol){return {...(key?{Authorization:'Bearer '+key}:{}),...(protocol==='anthropic'?{'anthropic-version':'2023-06-01',...(key?{'x-api-key':key}:{})}:{}),...(protocol==='gemini'&&key?{'x-goog-api-key':key}:{})}}
async function bounded(fetcher,url,key,protocol,signal){
 const res=await fetcher(url,{method:'GET',headers:headers(key,protocol),redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(4500)])});
 if(!res.ok){void res.body?.cancel().catch(()=>{});throw Error('HTTP '+res.status)}
 const reader=res.body?.getReader();if(!reader)throw Error('Empty response');let size=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2*1024*1024)throw Error('Catalog too large');chunks.push(Buffer.from(value))}}finally{void reader.cancel().catch(()=>{});reader.releaseLock()}
 return Buffer.concat(chunks).toString('utf8');
}
export function parseCatalog(raw,base,route,protocol){
 const list=Array.isArray(raw)?raw:raw?.data??raw?.models;if(!Array.isArray(list))throw Error('Not a model catalog');
 if(protocol==='openai'&&list.some(x=>x?.supportedGenerationMethods||typeof x?.name==='string'&&x.name.startsWith('models/')))throw Error('Native Gemini catalog');
 const out=[];
 for(const item of list.slice(0,2000)){
  const id=typeof item==='string'?item:protocol==='gemini'?item?.name?.replace(/^models\//,''):item?.id??item?.name;
  if(typeof id!=='string'||!id.trim()||id.length>200||/[\r\n]/.test(id))continue;
  if(protocol==='gemini'&&(!/^[a-zA-Z0-9._-]+$/.test(id)||Array.isArray(item?.supportedGenerationMethods)&&!item.supportedGenerationMethods.includes('generateContent')))continue;
  const name=String(item?.displayName??item?.display_name??item?.name??id).replace(/^models\//,'').slice(0,200);
  out.push({id,name,route,protocol,base,label:route?label(route):'Direct',key:JSON.stringify([base,protocol,id])});
 }
 return out;
}
export async function discoverModels(body,signal,fetcher=fetch){
 if(typeof body.key!=='string'||body.key.length>8192||/[\r\n]/.test(body.key)||!body.key&&!body.keyless)fail('API key required or explicitly select keyless server');
 const mode=['auto','direct','proxy'].includes(body.mode)?body.mode:'auto',spec=normalizeBase(body.endpoint,mode),base=spec.base;
 const errors=[],models=[],found=new Set();
 const add=(rows)=>{for(const r of rows)if(!found.has(r.key)&&models.length<2000){found.add(r.key);models.push(r)}};
 async function probe(b,r,protocol){
  const suffix=protocol==='gemini'?'/v1beta':'/v1',api=protocol==='gemini'?b.replace(/\/v1(?:beta)?$/,'')+suffix:b.endsWith('/v1')?b:b+suffix;
  try{const raw=JSON.parse(await bounded(fetcher,api+'/models',body.key,protocol,signal));const rows=parseCatalog(raw,api,r,protocol);add(rows);return rows.length}
  catch(e){errors.push({route:r||'Direct',protocol,error:String(e.message||e).slice(0,100)});return 0}
 }
 if(!spec.proxy){
  // Preserve custom prefixes like /api/v1; try exact /models before /v1/models.
  try{const direct=base.replace(/\/$/,'');add(parseCatalog(JSON.parse(await bounded(fetcher,direct+'/models',body.key,'openai',signal)),direct,'','openai'))}catch{await probe(base,'','openai')}
 }else{
  const routes=new Set(known);
  // Public status page only, no key. Extract path names, never trust advertised origins.
  for(const path of ['/status','/']){if(signal.aborted)break;try{const html=await bounded(fetcher,base+path,'','openai',signal);for(const m of html.matchAll(/\/proxy\/([a-z0-9_-]+(?:\/[a-z0-9_-]+){0,4})/gi)){const route=m[1].split(/\/(?:v1beta|v1|models|chat|messages|completions)(?:\/|$)/i)[0].toLowerCase();if(routePattern.test(route)&&routes.size<32)routes.add(route)}}catch{}}
  const jobs=[...routes];let cursor=0;
  // Root direct gateway may also serve an aggregate catalog.
  await probe(base,'','openai');
  await Promise.all(Array.from({length:5},async()=>{while(cursor<jobs.length&&!signal.aborted){const r=jobs[cursor++],b=base+'/proxy/'+r,protocol=nativeFor(r);if(protocol==='gemini'){await probe(b,r,'openai');if(!signal.aborted)await probe(b,r,'gemini')}else await probe(b,r,protocol)}}));
 }
 return {base,models:models.sort((a,b)=>a.name.localeCompare(b.name)||a.label.localeCompare(b.label)),errors,partial:signal.aborted||errors.length>0,updatedAt:new Date().toISOString()};
}
// A selected model may only change the API path on the same origin; never forward a key to another host.
export function resolveModelEndpoint(body){
 const original=endpoint(body.endpoint),choice=body.selection;
 if(!choice)return {url:original,protocol:'openai'};
 const chosen=endpoint(choice.base),protocol=choice.protocol;
 if(chosen.origin!==original.origin||choice.id!==body.model||!['openai','gemini','anthropic'].includes(protocol))fail('Model route does not match connection');
 const spec=normalizeBase(body.endpoint,body.discoveryMode),path=chosen.pathname.replace(/\/+$/,'');
 const root=endpoint(spec.base).pathname.replace(/\/+$/,'');
 if(protocol==='gemini'&&!path.endsWith('/v1beta')||protocol==='anthropic'&&!path.endsWith('/v1'))fail('Invalid native route');
 if(spec.proxy){
  const tail=path.slice(root.length);
  if(!path.startsWith(root+'/')||!/^\/(?:v1|proxy\/[a-z0-9_-]+(?:\/[a-z0-9_-]+){0,2}\/v1(?:beta)?)$/i.test(tail))fail('Invalid model route');
 }else if(path!==root&&path!==root+'/v1')fail('Invalid direct route');
 return {url:chosen,protocol};
}

 // Read-only capability probe; never creates or retrieves cache content.
 export async function probeExplicitCache(body,fetcher=fetch){
  const {url,protocol}=resolveModelEndpoint(body);
  if(protocol!=='gemini')fail('Select a Native Gemini route first',422);
  if(typeof body.key!=='string'||!body.key||body.key.length>8192||/[\r\n]/.test(body.key))fail('API key required',422);
  url.pathname=url.pathname.replace(/\/+$/,'')+'/cachedContents';
  url.searchParams.set('pageSize','1');
  const response=await fetcher(url,{method:'GET',headers:headers(body.key,'gemini'),redirect:'error',signal:AbortSignal.timeout(10000)});
  const status=response.status;
  let reason=null;
  if(!response.ok&&response.body){
   const reader=response.body.getReader(),chunks=[];let bytes=0;
   try{
    while(bytes<8192){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>8192)break;chunks.push(Buffer.from(value))}
    if(bytes<=8192){
     const parsed=JSON.parse(Buffer.concat(chunks).toString('utf8')),error=parsed?.error;
     const message=typeof error==='string'?error:typeof error?.message==='string'?error.message:'';
     const clean=message.split(body.key).join('[redacted]').replace(/https?:\/\/[^\s]+/gi,'[URL]').replace(/(?:bearer\s+|(?:api[_ -]?key|token)\s*[:=]\s*)[^\s,;]+/gi,'[redacted]');
     reason=clean.replace(/[\r\n\t]/g,' ').slice(0,300)||null;
    }
   }catch{}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
  }else await response.body?.cancel().catch(()=>{});
  return {status,listAccepted:response.ok,creationVerified:false,reason};
 }

// Paid, explicitly confirmed synthetic probe. No story, compiler, tools or retry.
let syntheticRunning=false;
export async function probeSyntheticCache(body,fetcher=fetch,wait=ms=>new Promise(r=>setTimeout(r,ms))){
 if(body.confirmSyntheticCache!==true)fail('Explicit paid probe confirmation required',422);
 const {url,protocol}=resolveModelEndpoint(body);
 if(protocol!=='gemini')fail('Select Native Gemini first',422);
 if(typeof body.model!=='string'||!/^[a-zA-Z0-9._-]{1,200}$/.test(body.model))fail('Invalid model',422);
 if(typeof body.key!=='string'||!body.key||body.key.length>8192||/[\r\n]/.test(body.key))fail('API key required',422);
 const scenario=body.syntheticScenario??'single';
 if(!['single','multi-turn','medium-context','long-context'].includes(scenario))fail('Invalid synthetic scenario',422);
 if(syntheticRunning)fail('Synthetic probe already running',409);
 syntheticRunning=true;
 try{
  url.pathname=url.pathname.replace(/\/+$/,'')+'/models/'+body.model+':generateContent';
  // Distinct, deterministic, neutral sentences rather than highly compressible repeated words.
  const subjects=['A coastal surveyor','A museum archivist','A garden keeper','A railway engineer','A library assistant','A field botanist','A map illustrator'];
  const objects=['the northern footpath','an old stone bridge','the cedar grove','a quiet reading room','the river terrace','a public courtyard','the western meadow'];
  const passage=(count,offset)=>Array.from({length:count},(_,i)=>{const n=i+offset;return subjects[n%7]+' recorded observation '+n+' near '+objects[Math.floor(n/7)%7]+'. The notes describe ordinary weather, distances, materials and the condition of the surrounding landscape. The record was filed in chronological order for later reference.'}).join('\n');
  const long=scenario==='long-context',medium=scenario==='medium-context';
  const systemInstruction={parts:[{text:passage(long?340:medium?170:65,0)+'\nFor this technical test, respond with the requested short word only.'}]};
  const first={role:'user',parts:[{text:passage(110,1000)+'\nReply only OK1.'}]};
  const turn=(role,text)=>({role,parts:[{text}]});
  // Keep the same system text and 110 synthetic observations as the single-turn control.
  // Short user turns are intentional; the first is a literal dot.
  const count=long?44:medium?44:22,perTurn=long?32:medium?14:5;
  const base=scenario==='single'?[first]:[
   ...Array.from({length:count},(_,i)=>[
    turn('user',i%3===0?'.':'Continue the survey.'),
    turn('model',passage(perTurn,1000+i*perTurn))
   ]).flat(),
   turn('user','Reply only OK1.')
  ];
  const rows=[];
  for(let i=0;i<2;i++){
   if(i)await wait(4000);
   const contents=i?[...base,turn('model','OK1'),turn('user','Reply only OK2.')]:base;
   const payload={systemInstruction,contents,generationConfig:{maxOutputTokens:64}};
   let response;
   try{response=await fetcher(url,{method:'POST',headers:{...headers(body.key,'gemini'),'Content-Type':'application/json'},body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(long?180000:90000)})}catch{rows.push({request:i+1,status:null,error:'Network or timeout; no retry'});break}
   if(!response.ok){await response.body?.cancel().catch(()=>{});rows.push({request:i+1,status:response.status});break}
   let v;try{v=await response.json()}catch{rows.push({request:i+1,status:response.status,error:'Invalid JSON'});break}
   const u=v?.usageMetadata??{},num=n=>Number.isSafeInteger(n)&&n>=0?n:null;
   const candidate=v?.candidates?.[0],finish=candidate?.finishReason??null;
   const reply=candidate?.content?.parts?.filter(p=>!p.thought).map(p=>p.text??'').join('').trim()??'';
   const proxyCode=[finish,reply,v?.error?.message].map(s=>typeof s==='string'?s.match(/(?:Proxy error\s*\(HTTP\s*|HTTP\s+)([45]\d{2})\b/i):null).find(Boolean);
   const embeddedStatus=proxyCode?Number(proxyCode[1]):null;
   const expectedReply=reply==='OK'+(i+1);
   const success=!v?.error&&!embeddedStatus&&finish==='STOP'&&expectedReply&&num(u.promptTokenCount)!==null;
   rows.push({request:i+1,status:response.status,embeddedStatus,success,input:num(u.promptTokenCount),cached:num(u.cachedContentTokenCount),output:num(u.candidatesTokenCount),reasoning:num(u.thoughtsTokenCount),total:num(u.totalTokenCount),finish:embeddedStatus?'Proxy error (HTTP '+embeddedStatus+')':finish==='STOP'||finish==='MAX_TOKENS'?finish:null,expectedReply,...(!success?{error:embeddedStatus?'Embedded proxy error; stopped': 'Unexpected or incomplete provider response; stopped'}:{})});
   if(!success)break;
  }
  return {format:'Starlight Synthetic Cache Probe v1',model:body.model,protocol,scenario,systemChars:systemInstruction.parts[0].text.length,historyChars:base.reduce((n,t)=>n+t.parts[0].text.length,0),baseTurns:base.length,firstUserChars:base[0].parts[0].text.length,rows};
 }finally{syntheticRunning=false}
}
