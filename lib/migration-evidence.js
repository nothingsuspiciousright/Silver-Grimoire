import {selectedEvidenceRow} from './source-selection.js';
// Conservative review-only adapter for legacy Chronicle main exports.
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const norm=s=>String(s??'').replace(/\u2800/g,' ').replace(/\s+/gu,' ').trim();
const str=(v,max=1000)=>typeof v==='string'&&v.trim()&&v.length<=max?v.trim():null;
const names=(v,max=50)=>Array.isArray(v)&&v.length<=max&&v.every(x=>str(x,200))?[...new Set(v.map(x=>x.trim()))]:null;
const rx=()=>/<en\s*>\s*<details\b[^>]*>\s*<summary\s*>\s*recap\s*<\/summary\s*>([\s\S]*?)<\/details\s*>\s*<\/en\s*>/gi;
function source(row){
 if(!row||row.is_system||row.extra?.excludeFromContext===true||row.extra?.exclude_from_context===true||typeof row.mes!=='string'||!selectedEvidenceRow(row))return '';
 if(row.is_user)return row.mes;
 const m=[...row.mes.matchAll(rx())];
 return m.length===1&&norm(m[0][1])&&!/<\/?(?:en|details|summary)\b/i.test(m[0][1])?m[0][1]:'';
}
// Convert normalized legacy quotes back to exact spans. Never fuzzy match.
export function quoteSpan(raw,quote){
 const q=norm(quote);if(!q||!raw||q.length>16000||raw.length>200000)return null;
 let flat='',starts=[],ends=[];
 for(let i=0;i<raw.length;i++){
  const c=raw[i];if(c==='\u2800'||/\s/u.test(c)){if(flat&&flat.at(-1)!==' '){flat+=' ';starts.push(i);ends.push(i+1)}else if(flat.endsWith(' '))ends[ends.length-1]=i+1}
  else {flat+=c;starts.push(i);ends.push(i+1)}
 }
 const at=flat.indexOf(q);if(at<0||flat.indexOf(q,at+1)>=0)return null;
 const exact=raw.slice(starts[at],ends[at+q.length-1]);return exact.length<=16000?exact:null;
}
export function legacyPrefixStamp(rows,end,fingerprint){
 if(!Number.isSafeInteger(end)||end<0||end>rows.length)return '';
 let a=2166136261,b=5381;
 for(let i=0;i<end;i++){const m=rows[i];if(!selectedEvidenceRow(m))return '';const f=fingerprint(m);for(let j=0;j<f.length;j++){const c=f.charCodeAt(j);a=Math.imul(a^c,16777619);b=Math.imul(b,33)^c}a=Math.imul(a^i,16777619)}
 return end+':'+(a>>>0)+':'+(b>>>0);
}
// An attested name must be a whole name, not a prefix inside another one.
function wholeName(raw,name){
 const q=norm(name),text=norm(raw);if(!q||!text)return false;
 const word=c=>c!==undefined&&/[\p{L}\p{N}\p{M}_]/u.test(c);
 let count=0,at=-1;while((at=text.indexOf(q,at+1))>=0){if(!word(text[at-1])&&!word(text[at+q.length]))count++}
 return count===1;
}
function exactEvidence(rows,e,max){
 if(!Array.isArray(e)||!e.length||e.length>4)return null;
 const seen=new Set(),out=[];
 for(const x of e){
  if(!obj(x)||!Number.isSafeInteger(x.ref)||x.ref<0||x.ref>max||seen.has(x.ref)||typeof x.quote!=='string'||norm(x.quote).length<8||x.quote.length>500||/[<>]/.test(x.quote)||x.quote.includes('--'))return null;
  const quote=quoteSpan(source(rows[x.ref]),x.quote);if(!quote)return null;
  seen.add(x.ref);out.push({message:x.ref+1,quote});
 }
 return out.sort((a,b)=>a.message-b.message);
}
function checkpointValid(cp,rows,fingerprint){
 if(!obj(cp)||cp.format!==1||cp.reviewed!==true||!Number.isSafeInteger(cp.at)||cp.at<1||cp.at>rows.length||typeof cp.branch!=='string'||!cp.stamp||cp.stamp!==legacyPrefixStamp(rows,cp.at,fingerprint)||!Array.isArray(cp.ops)||cp.ops.length>160||JSON.stringify(cp.ops).length>200000||!Array.isArray(cp.refs)||cp.refs.length>cp.at||cp.refs.some(n=>!Number.isSafeInteger(n)||n<0||n>=cp.at||!source(rows[n])))return false;
 if(!cp.ops.every(o=>obj(o)&&exactEvidence(rows,o.evidence,cp.at-1)&&o.evidence.every(e=>cp.refs.includes(e.ref))))return false;
 const c=cp.sourceCoverage;
 if(cp.partialReview===true)return cp.ops.length>0&&Array.isArray(c?.original)&&Array.isArray(c?.archive)&&!c.original.length&&!c.archive.length&&cp.refs.every(n=>cp.ops.some(o=>o.evidence.some(e=>e.ref===n)));
 if(cp.partialReview!==undefined)return false;
 if(c===undefined)return true;
 if(!obj(c)||!Array.isArray(c.original)||!Array.isArray(c.archive))return false;
 const all=[...c.original,...c.archive],set=new Set(all);
 return all.length<=cp.at&&set.size===all.length&&all.every(n=>Number.isSafeInteger(n)&&n>=0&&n<cp.at&&!!source(rows[n]))&&c.original.every(n=>cp.refs.includes(n))&&cp.refs.every(n=>set.has(n));
}
const kinds=new Map([['task','obligation'],['thread','obligation'],['state','condition'],['day','time'],['knowledge','secret'],['relationship','relationship'],['item','object'],['health','condition'],['location','location'],['trait','other'],['preference','other'],['belief','other']]);
export function prepareLegacyEvidence(payload,rows,{verifiedVolumes=new Map(),fingerprint,signal,limit=200}={}){
 const items=[],deferred={checkpoints:0,operations:0,ledger:0,identities:0,limit:0},seen=new Set();
 const add=(item,key)=>{if(seen.has(key))return;if(items.length>=limit){deferred.limit++;return}seen.add(key);items.push(item)};
 // Only source-verified ADD observations from the main branch. Later mutation of
 // the same ID is not equivalent to a native current-state observation.
 const cps=Array.isArray(payload?.animaCheckpoints)?payload.animaCheckpoints:[];
 const changed=new Set();
 for(const cp of cps)for(const o of Array.isArray(cp?.ops)?cp.ops:[])if(o?.op!=='ADD'&&typeof o?.id==='string')changed.add(o.id);
 // Inline deltas can supersede an earlier checkpoint even if that later delta
 // was not included in the exported checkpoints. Treat these IDs conservatively.
 for(const row of rows){
  signal?.throwIfAborted();
  for(const m of String(row?.mes??'').matchAll(/<!--SC_WORLD_DELTA\s+([\s\S]*?)-->/g)){
   try{const ops=JSON.parse(m[1]);for(const o of Array.isArray(ops)?ops:[])if(o?.op!=='ADD'&&typeof o?.id==='string')changed.add(o.id)}catch{}
  }
 }
 for(const cp of cps.slice(0,100)){
  signal?.throwIfAborted();
  if(!checkpointValid(cp,rows,fingerprint)||cp.branch!=='main'){deferred.checkpoints++;continue}
  for(const o of cp.ops){
   const text=str(o.text,400),knows=names(o.known??[],24);
   if(o.op!=='ADD'||!kinds.has(o.kind)||!text||!knows||changed.has(o.id)||!['KNOWN','HIDDEN','UNSPECIFIED'].includes(o.scope)||o.scope==='KNOWN'&&!knows.length||o.scope==='UNSPECIFIED'&&knows.length||o.due||o.slot||o.subject){deferred.operations++;continue}
   // Native facts cannot represent a positive holder list with unspecified
   // privacy. Retain explicit scopes in a narrator-only candidate instead.
   const refs=exactEvidence(rows,o.evidence,cp.at-1),primary=refs.at(-1),support=refs.slice(0,-1);
   if(primary.message-refs[0].message>=200){deferred.operations++;continue}
   const category=kinds.get(o.kind)==='secret'&&o.scope!=='HIDDEN'?'other':kinds.get(o.kind);
   add({kind:'anima',category,scope:'unknown',hidden:o.scope==='HIDDEN'||o.scope==='UNSPECIFIED'||o.scope==='KNOWN',knows,text:'[Legacy '+o.scope+'; historical observation, current state unverified] '+text,...primary,support},JSON.stringify(['checkpoint',o.id,text,knows,o.scope]));
  }
 }
 if(cps.length>100)deferred.checkpoints+=cps.length-100;
 for(const v of Array.isArray(payload?.volumes)?payload.volumes:[]){
  signal?.throwIfAborted();
  const verified=verifiedVolumes.get(v?.start);
  const ledger=Array.isArray(v?.ledger)?v.ledger:[];
  if(!verified||verified.end!==v.end||v.ledgerStale){deferred.ledger+=ledger.length;continue}
  for(const l of ledger.slice(0,300)){
   const fact=str(l?.fact),holders=names(l?.holders??[]);
   // Only literal claims with explicit original holders. Beliefs, disclosures,
   // transitions and compound temporal claims have no lossless native mapping.
   if(!fact||!holders||!['HIDDEN','KNOWN'].includes(l.kind)||!Array.isArray(l.refs)||!l.refs.length||l.refs.length>8||l.refs.some(n=>!Number.isSafeInteger(n)||n<v.start||n>v.end)||l.supersedes||l.equivalentTo||l.disclosures?.length||l.revealedTo?.length||l.initialHolders?.length||l.epistemic||l.scope||l.eventTime||l.learned||l.state&&l.state!=='unknown'||l.identities?.length){deferred.ledger++;continue}
   const exact=l.refs.map(n=>({message:n+1,quote:quoteSpan(source(rows[n]),fact)})).filter(x=>x.quote);
   if(exact.length!==1){deferred.ledger++;continue}
   add({kind:'genesis',category:l.kind==='HIDDEN'?'secret':'other',scope:'unknown',hidden:true,knows:holders,text:'[Legacy '+l.kind+'; verify scope] '+fact,...exact[0]},JSON.stringify(['ledger',fact,holders,l.kind,exact[0].message]));
  }
  if(ledger.length>300)deferred.ledger+=ledger.length-300;
 }
 // Native registry lacks private/proposed/blocked alias distinction and redirects.
 // Only dual names explicitly attested in ONE exact source and public confirmed
 // aliases are candidates; never merge entries. Everything else stays in export.
 const registry=payload?.identityRegistry;
 const records=registry?.version===1&&Array.isArray(registry.records)?registry.records:[];
 for(const r of records.slice(0,500)){
  signal?.throwIfAborted();
  const en=str(r?.name_en,200),ru=str(r?.name_ru,200),aliases=Array.isArray(r?.aliases)?r.aliases:null;
  if(!r||r.active===false||r.redirectTo||!en||!ru||!aliases||!/[A-Za-z]/u.test(en)||!/[А-Яа-яЁё]/u.test(ru)||r.generatedNames?.length||r.blockedAliases?.length||r.mergeAdded?.length||r.mergeBlocked?.length||aliases.some(a=>a?.active!==false&&(!['manual','source','literal'].includes(a.origin)||a.privacy&&a.privacy!=='public'||a.details?.some(d=>d.privacy!=='public')))){deferred.identities++;continue}
  const confirmed=aliases.filter(a=>a?.active!==false&&['manual','source','literal'].includes(a.origin)&&str(a.name,200));
  const refs=[...new Set(confirmed.flatMap(a=>Array.isArray(a.refs)?a.refs:[]))].filter(n=>Number.isSafeInteger(n)&&n>=0&&n<rows.length).slice(0,100);
  let candidate=null;
  for(const n of refs){
   const body=source(rows[n]);if(!body||body.length>16000||!wholeName(body,en)||!wholeName(body,ru))continue;
   const aliasNames=confirmed.map(a=>a.name).filter(a=>a!==en&&a!==ru&&wholeName(body,a));
   candidate={kind:'entity',message:n+1,quote:body,en,ru,aliases_en:[...new Set(aliasNames.filter(a=>/[A-Za-z]/u.test(a)&&!/[А-Яа-яЁё]/u.test(a)))].slice(0,40),aliases_ru:[...new Set(aliasNames.filter(a=>/[А-Яа-яЁё]/u.test(a)&&!/[A-Za-z]/u.test(a)))].slice(0,40),scope:'unknown',hidden:false};break
  }
  if(candidate)add(candidate,JSON.stringify(['entity',r.id]));else deferred.identities++;
 }
 if(records.length>500)deferred.identities+=records.length-500;
 return {items,deferred};
}
