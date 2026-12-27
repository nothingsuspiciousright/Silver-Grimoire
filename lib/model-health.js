// Public health adapters + observed real generation outcomes. No inference probes.
import {createHmac,randomBytes} from 'node:crypto';
import {endpoint} from './model-catalog.js';
const secret=randomBytes(32),cache=new Map(),observations=new Map(),pending=new Map();
const scope=(origin,key)=>createHmac('sha256',secret).update(JSON.stringify([origin,key])).digest('hex');
const trim=s=>typeof s==='string'?s.slice(0,200):'';
const date=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():null;
const code=v=>Number.isInteger(v)&&v>=100&&v<=599?v:null;
function boundedSet(map,k,v,max){map.delete(k);map.set(k,v);while(map.size>max)map.delete(map.keys().next().value)}
export function healthProvider(host){
 return host==='pestcore.org'||host==='www.pestcore.org'?'pestcore':host==='jewproxy.tech'||host.endsWith('.jewproxy.tech')?'jewproxy':'generic';
}
export function parsePestcoreHealth(payload){
 if(!Array.isArray(payload?.data))throw Error('Unrecognized health response');
 return {rows:payload.data.slice(0,2500).filter(r=>typeof r?.id==='string'&&r.id.length<=200).map(r=>({id:r.id,provider:trim(r.provider),healthy:typeof r.healthy==='boolean'?r.healthy:null,errorCount:Number.isSafeInteger(r.error_count)&&r.error_count>=0?r.error_count:null,lastStatus:code(r.last_status_code),lastSuccess:date(r.last_success_at),lastError:date(r.last_error_at),checked:date(r.checked_at)})),windowSeconds:Number.isSafeInteger(payload.window_seconds)?payload.window_seconds:null,threshold:Number.isSafeInteger(payload.error_threshold)?payload.error_threshold:null};
}
function baseFor(config){
 const u=new URL(config.url);u.search='';u.hash='';u.pathname=u.pathname.replace(/\/(?:chat\/completions|messages|models\/[^/]+)$/,'').replace(/\/$/,'');return u.href.replace(/\/$/,'');
}
export function recordModelHealth(config,{success=false,httpStatus=null}={}){
 try{
 const origin=new URL(config.url).origin,k=scope(origin,config.key??''),base=baseFor(config),id=config.model;
 const rows=observations.get(k)??new Map(),rowKey=JSON.stringify([base,config.protocol,id]),old=rows.get(rowKey),now=new Date().toISOString();
 boundedSet(rows,rowKey,{base,protocol:config.protocol,id,success,httpStatus:code(httpStatus),checked:now,lastSuccess:success?now:old?.lastSuccess??null,lastError:success?old?.lastError??null:now},2500);
 boundedSet(observations,k,rows,16);
 }catch{}
}
async function remote(u,key,fetcher){
 const r=await fetcher(new URL('/models/health',u.origin),{method:'GET',headers:{Authorization:'Bearer '+key,Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});
 if(!r.ok){void r.body?.cancel().catch(()=>{});return {status:'http-error',httpStatus:r.status,rows:[]}}
 const reader=r.body?.getReader();if(!reader)throw Error('Empty health response');let n=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>2*1024*1024)throw Error('Health response too large');chunks.push(Buffer.from(value))}}finally{void reader.cancel().catch(()=>{});reader.releaseLock()}
 return {status:'ok',...parsePestcoreHealth(JSON.parse(Buffer.concat(chunks).toString('utf8')))};
}
export function parseJewproxyHealth(html,checked=new Date().toISOString()){
 if(typeof html!=='string'||html.length>2*1024*1024)throw Error('Invalid status page');
 // A malformed response can contain thousands of opening <main> tags
 // without a closing tag. Never backtrack over the whole page for each
 // possible start. Scan bounded individual tags once; ignore remote code.
 const rows=[];let inMain=false,inSection=false,closed=false,route=null,pending=[];
 const flush=()=>{if(route)for(const row of pending){if(rows.length>=2500)break;rows.push({...row,provider:route})}pending=[];route=null};
 for(const m of html.matchAll(/<[^<>]{1,4096}>/g)){
  const tag=m[0];
  if(!inMain){if(/^<main\b/i.test(tag)&&/\bid="providers"/i.test(tag))inMain=true;continue}
  if(/^<\/main\s*>$/i.test(tag)){flush();closed=true;break}
  if(/^<div\s+class="p(?:\s[^"]*)?">$/i.test(tag)){flush();inSection=true;continue}
  if(!inSection)continue;
  if(!route)route=tag.match(/\bdata-copy="https:\/\/(?:[a-z0-9-]+\.)?jewproxy\.tech\/proxy\/([a-z0-9_-]+(?:\/[a-z0-9_-]+){0,2})"/i)?.[1]??null;
  if(!/^<span\b/i.test(tag)||! /\bclass="tag(?:\s[^"]*)?"/i.test(tag)||rows.length+pending.length>=2500)continue;
  const id=tag.match(/\bdata-model-id="([a-zA-Z0-9._:/-]{1,200})"/)?.[1],classes=tag.match(/\bclass="([^"]*)"/)?.[1].split(/\s+/)??[];
  if(!id)continue;
  const tip=tag.match(/\bdata-tip="([^"]*)"/)?.[1]??'',ready=tip.match(/(\d+) ready now for a fresh Standard request/i),cool=tip.match(/recovers in\s+((?:\d+\s*(?:h(?:ours?)?|min(?:utes?)?|sec(?:onds?)?)[,\s]*){1,3})/i);
  const state=classes.includes('dead')?'bad':classes.includes('pending')?'unknown':classes.includes('w')?'warn':ready&&Number(ready[1])===0?'warn':classes.length===1?'good':'unknown';
  const seconds=cool?Array.from(cool[1].matchAll(/(\d+)\s*(h|min|sec)/gi)).reduce((n,x)=>n+Number(x[1])*(x[2].toLowerCase()==='h'?3600:x[2].toLowerCase()==='min'?60:1),0):null;
  pending.push({id,state,healthy:state==='good'?true:state==='bad'?false:null,ready:ready?Number(ready[1]):null,cooldownSeconds:Number.isSafeInteger(seconds)&&seconds>=0?seconds:null,checked});
 }
 if(!inMain||!closed)throw Error('Provider list absent or incomplete');
 if(!rows.length)throw Error('No recognized model tags');
 return {rows};
}
async function jewproxyRemote(u,fetcher){
 // Dashboard data is public. Never send credentials, even to the same origin.
 const r=await fetcher(new URL('/',u.origin),{method:'GET',headers:{Accept:'text/html'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!r.ok){void r.body?.cancel().catch(()=>{});return {status:'http-error',httpStatus:r.status,rows:[]}}
 const reader=r.body?.getReader();if(!reader)throw Error('Empty status response');let n=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>2*1024*1024)throw Error('Status response too large');chunks.push(Buffer.from(value))}}finally{void reader.cancel().catch(()=>{});reader.releaseLock()}
 return {status:'ok',...parseJewproxyHealth(Buffer.concat(chunks).toString('utf8'))};
}

export async function modelHealth(body,fetcher=fetch){
 const u=endpoint(body.endpoint),provider=healthProvider(u.hostname),key=typeof body.key==='string'?body.key:'';
 if(key.length>8192||/[\r\n]/.test(key))throw Error('Invalid key');
 const k=scope(u.origin,key),local=[...(observations.get(k)?.values()??[])];let state={status:'unsupported',rows:[],checked:null};
 if(u.protocol==='https:'&&(provider==='pestcore'&&key||provider==='jewproxy')){
  const remoteKey=provider==='jewproxy'?scope(u.origin,'public-jewproxy-health'):k;
  const old=cache.get(remoteKey);if(body.force!==true&&old&&Date.now()-old.at<300000)state=old.state;
  else{
   if(!pending.has(remoteKey)){
    if(pending.size>=8)return {provider,status:'busy',rows:[],local};
    const job=(async()=>{let v;try{v=provider==='jewproxy'?await jewproxyRemote(u,fetcher):await remote(u,key,fetcher)}catch{v={status:'unavailable',rows:[]}}v.checked=new Date().toISOString();boundedSet(cache,remoteKey,{at:Date.now(),state:v},16);return v})().finally(()=>pending.delete(remoteKey));pending.set(remoteKey,job);
   }
   state=await pending.get(remoteKey);
  }
 }else if(provider==='pestcore')state.status='key-required';
 return {provider,...state,local};
}
