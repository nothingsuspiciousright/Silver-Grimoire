import {splitMessage} from './manuscript-core.js';
// Local annotation anchors: fingerprints are change detectors, not authentication.
export function fingerprint(value){const s=String(value??'');let a=2166136261,b=0x9e3779b9;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,2246822519)}return s.length+':'+(a>>>0).toString(16)+':'+(b>>>0).toString(16)}
export function normalizeAnchor(a,source){if(!a||!Number.isInteger(a.body)||a.body<0||a.body>1000||!Number.isInteger(a.start)||!Number.isInteger(a.end)||a.start<0||a.end<=a.start||a.end>4000000||typeof a.quote!=='string'||a.quote.length!==a.end-a.start||a.quote.length>4000||!a.quote.trim()||typeof a.display!=='string'||!/^\d{1,8}:[a-f0-9]{1,8}:[a-f0-9]{1,8}$/.test(a.display)||!['raw','reader'].includes(a.mode)||a.source!==fingerprint(source))return null;return {body:a.body,start:a.start,end:a.end,quote:a.quote,display:a.display,mode:a.mode,source:a.source}}
export function anchorMatches(a,raw,bodyText,mode){
 if(a?.source!==fingerprint(raw)||a.mode!==mode)return false;
 if(a.display===fingerprint(bodyText)&&bodyText.slice(a.start,a.end)===a.quote)return true;
 // Both raw-reader display versions preserve UTF-16 offsets. Accept the
 // other version only when the complete source and display fingerprints agree.
 if(mode!=='raw')return false;
 const normalized=raw.replace(/\u2800/g,' ');
 const previous=bodyText===raw?normalized:bodyText===normalized?raw:null;
 return previous!==null&&a.display===fingerprint(previous)&&previous.slice(a.start,a.end)===a.quote;
}
export function overlap(a,b){return !!a&&!!b&&a.source===b.source&&a.display===b.display&&a.body===b.body&&a.mode===b.mode&&a.start<b.end&&b.start<a.end}
// One UTF-16 code unit per horizontal space: preserve original source offsets.
export const selectionSpaces=s=>s.replace(/[\t\u00a0\u1680\u2000-\u200a\u202f\u205f\u2800\u3000]/g,' ');
// A projection may remove hidden memory or restyle only metadata. Compare
// the entire narrative sequence, not the raw transport envelope. Any changed
// prose, transition or in-story document still requires manual editing.
export function selectionProjectionSafe(raw,projection,{assistant=false,userDirections=false}={}){
 const original=selectionSpaces(raw),projected=selectionSpaces(projection);
 if(original===projected)return true;
 if(assistant)return false;
 const a=splitMessage(original,0,false,false,userDirections),b=splitMessage(projected,0,false,true,userDirections);
 if(a.large||b.large)return false;
 const narrative=parts=>parts.filter(p=>['prose','transition','paper'].includes(p.kind));
 return JSON.stringify(narrative(a.parts))===JSON.stringify(narrative(b.parts));
}
export function sourceSelection(raw,selected,nodeText,offset){const source=selectionSpaces(raw),node=selectionSpaces(nodeText),pick=selectionSpaces(selected);if(!pick.trim()||node.slice(offset,offset+pick.length)!==pick)return null;const at=source.indexOf(node);if(at<0||source.indexOf(node,at+1)>=0)return null;const start=at+offset,end=start+pick.length;if(source.slice(start,end)!==pick||!raw.slice(0,start).concat(raw.slice(end)).trim())return null;return {start,end}}
