import {restoreDisplayQuote} from './auxiliary-display-spaces.js';
import {stripMemoryNotes} from '../public/recap-notes.js';
// Original narrative, rather than display telemetry or generated recaps.
export function primaryProse(row){
 const raw=String(row?.mes??'');
 if(row?.is_user)return raw;
 const ru=[...raw.matchAll(/<ru(?:\s[^>]*)?>([\s\S]*?)<\/ru\s*>/giu)];
 if(ru.length===1)return ru[0][1];
 if(ru.length||/<\/?ru\b/iu.test(raw))return '';
 const plain=stripMemoryNotes(raw).replace(/<en(?:\s[^>]*)?>[\s\S]*?<\/en\s*>/giu,'').trim();
 return /<[^>]+>/.test(plain)?'':plain;
}
const auditStopWords=new Set(['about','after','before','there','their','which','would','could','should','still','while','these','those','under','where','through','current','state','object','condition','relationship','obligation','message','known','knows']);
const auditWords=s=>new Set((String(s??'').toLowerCase().match(/[\p{L}\p{N}]{5,}/gu)??[]).filter(w=>!auditStopWords.has(w)));
// Name aliases are retrieval hints only, never proof of identity or disclosure.
export function auditAnchors(claims,registry=[]){
 const context=claims.map(c=>[c.text,c.slot,c.quote,...(c.knows??[])].join(' ')).join('\n').toLowerCase();
 const hints=new Set(auditWords(context));
 for(const e of registry){const names=[e.en,e.ru,...(e.aliases_en??[]),...(e.aliases_ru??[])].filter(n=>typeof n==='string'&&n.trim().length>=3);if(names.some(n=>context.includes(n.toLowerCase())))for(const n of names)hints.add(n.toLowerCase());}
 return [...hints].filter(n=>n.length<=100).slice(0,160);
}
export function originalPacket(row,{max=9000,anchors=[]}={}){
 const prose=primaryProse(row);
 if(!prose)return {text:'',complete:false};
 if(prose.length<=max)return {text:prose,complete:true};
 const half=Math.floor(max/2);
 const edges=()=>[[0,half],[prose.length-half,prose.length]];
 // Reserve half the packet for edges, and spend the other half on relevant
 // middle passages. Score distinct anchors, not repeated common names.
 // Offsets are UTF-16 source offsets; normalize only a same-length search copy.
 const edge=Math.floor(max/4),width=Math.floor((max-2*edge)/2),lower=prose.replace(/\u2800/gu,' ').toLowerCase();
 if(!anchors.length||width<80||lower.length!==prose.length)return {excerpts:edges().map(([from,to])=>({from,to,text:prose.slice(from,to)})),complete:false};
 const hits=[];
 for(const anchor of new Set(anchors)){if(typeof anchor!=='string'||anchor.length<3)continue;let at=-1,count=0;while((at=lower.indexOf(anchor.toLowerCase(),at+1))>=0&&count++<48){if(at>=edge&&at<prose.length-edge)hits.push({at,anchor});}}
 const candidates=[];for(const h of hits){const from=Math.max(edge,Math.min(h.at-Math.floor(width/2),prose.length-edge-width)),to=from+width;const score=new Set(hits.filter(x=>x.at>=from&&x.at<to).map(x=>x.anchor)).size;candidates.push({from,to,score});}
 candidates.sort((a,b)=>b.score-a.score||a.from-b.from);
 const spans=[[0,edge],[prose.length-edge,prose.length]];
 for(const c of candidates){if(spans.length>=4)break;if(spans.some(([a,b])=>c.from<b&&c.to>a))continue;spans.push([c.from,c.to]);}
 const chosen=spans.length>2?spans.sort((a,b)=>a[0]-b[0]):edges();
 return {excerpts:chosen.map(([from,to])=>({from,to,text:prose.slice(from,to)})),complete:false};
}
export function relevantExisting(c,f){
 return c.id!==f.id&&(!!c.slot&&c.slot===f.slot||c.source?.id===f.source?.id||c.hidden&&f.hidden&&c.knows?.some(n=>f.knows?.includes(n))||c.text===f.text);
}

// Only use text that was actually sent in an original-prose field, or a
// raw excerpt whose entire span occurs verbatim in the current original.
// Whitespace restoration is lossless and requires a unique exact spelling.
// Never promote a recap, display metadata or unsent prose into proof.
export function resolveAuditProof(packet,proof,originals,{normalized=false}={}){
 if(!proof||!Number.isInteger(proof.message)||typeof proof.quote!=='string'||!proof.quote.trim())return null;
 const original=originals.get(proof.message);
 if(typeof original!=='string'||!original)return null;
 const passages=[];
 for(const r of [...(packet.records??[]),...(packet.evidence??[])]){
  if(r.message!==proof.message)continue;
  if(r.sourceKind==='original'&&typeof r.text==='string')passages.push(r.text);
  if(typeof r.original?.text==='string')passages.push(r.original.text);
  for(const x of r.original?.excerpts??[])if(typeof x.text==='string')passages.push(x.text);
  for(const x of r.excerpts??[])if(typeof x.text==='string'&&original.includes(x.text))passages.push(x.text);
 }
 const supplied=passages.filter(p=>p&&original.includes(p));
 if(normalized){const exact=restoreDisplayQuote(original,proof.quote,{normalized:true});return exact!==null&&supplied.some(p=>p.includes(exact))?{...proof,quote:exact}:null;}
 if(supplied.some(p=>p.includes(proof.quote)))return {...proof};
 const norm=s=>s.replace(/\u2800/gu,' ');
 const needle=norm(proof.quote),full=norm(original),at=full.indexOf(needle);
 if(at<0||full.indexOf(needle,at+1)>=0)return null;
 const exact=original.slice(at,at+needle.length);
 if(!supplied.some(p=>p.includes(exact)))return null;
 return {...proof,quote:exact};
}
// Prefer later scenes that cover the actual mutable assertions, rather than
// the first six generic keyword hits. Candidate order is not chronology.
export function rankAuditStateSources(records,claims,registry=[]){
 const words=auditWords;
 const mutable=claims.filter(c=>c.kind==='anima').map(c=>({message:c.message,terms:words(c.text+' '+c.slot),names:registry.filter(e=>e.en&&String(c.text).toLowerCase().includes(e.en.toLowerCase())).map(e=>e.en.toLowerCase())}));
 const ranked=[];
 for(const r of records){
  if(r.sourceKind!=='recap'||r.partial)continue;
  const terms=words(r.text),lower=r.text.toLowerCase();
  let score=0,matched=0;
  for(const c of mutable){if(r.message<=c.message)continue;
   const overlap=[...c.terms].filter(w=>terms.has(w)).length;
   const names=c.names.filter(n=>lower.includes(n)).length;
   if(overlap<2&&!(overlap>=1&&names))continue;
   matched++;score+=Math.min(overlap,8)+Math.min(names,3)*2;
  }
  if(matched)ranked.push({message:r.message,score,matched});
 }
 return ranked.sort((a,b)=>b.score-a.score||b.matched-a.matched||b.message-a.message).map(r=>r.message);
}


// Bounded archive retrieval. Search every stored usable row, retaining only
// the best earlier and later matches per candidate; lexical hits are hints.
const recoveryWords=text=>new Set((String(text??'').toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)??[]).filter(w=>!auditStopWords.has(w)&&!['that','with','from','were','this','have','said','then','they','there','their','anne','om inis','себастьян','оминис'].includes(w)));
export function createRecoverySearch(candidates){
 const targets=candidates.filter(c=>c.recoveryReason!==undefined).map(c=>({id:c.id,message:c.message,terms:recoveryWords(c.text+' '+c.quote),earlier:[],later:[]}));
 return {
  visit(message,row){
   if(!targets.length)return;
   const terms=recoveryWords(row.mes);
   for(const t of targets){
    if(message===t.message)continue;
    const overlap=[...t.terms].filter(w=>terms.has(w)).length,near=Math.abs(message-t.message)<=2;
    if(overlap<2&&!near)continue;
    const score=Math.min(overlap,24)+(near?4:0);
    const side=message<t.message?t.earlier:t.later;
    side.push({message,row,score,distance:Math.abs(message-t.message)});
    side.sort((a,b)=>b.score-a.score||a.distance-b.distance||a.message-b.message);
    if(side.length>3)side.pop();
   }
  },
  results(){return new Map(targets.map(t=>[t.id,[...t.earlier,...t.later]]))}
 };
}
