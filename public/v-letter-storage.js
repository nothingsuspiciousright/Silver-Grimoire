import {letters,LETTER_MAX_INPUT,LETTER_MAX_REPLY} from './v-letters-core.js';
const ARCHIVE='starlight-v-letters-v1',DETAILS='starlight-v-correspondence-v1';
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key)||'null')??fallback}catch{return fallback}}
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
export function collected(){const a=read(ARCHIVE,[]);return Array.isArray(a)?[...new Set(a.filter(id=>letters.some(x=>x.id===id)))]:[]}
function entries(){const d=read(DETAILS,{});return d&&typeof d==='object'&&!Array.isArray(d)?d:{}}
function record(id){const d=entries()[id];return d&&typeof d==='object'&&!Array.isArray(d)?d:{}}
export function letterRecord(id,guardian='v'){
 const base=record(id),d=guardian==='doll'?base.doll??{}:base,raw=Array.isArray(d.turns)?d.turns:[],turns=[];
 for(let i=0;i+1<raw.length;i+=2){const a=raw[i],b=raw[i+1];if(a?.role!=='user'||b?.role!=='assistant'||typeof a.text!=='string'||typeof b.text!=='string'||a.text.length>LETTER_MAX_INPUT||b.text.length>LETTER_MAX_REPLY)break;turns.push(a,b)}
 return {received:typeof base.received==='string'?base.received:null,favorite:base.favorite===true,draft:typeof d.draft==='string'?d.draft.slice(0,LETTER_MAX_INPUT):'',turns};
}
export function patchLetter(id,patch,guardian='v'){
 if(!collected().includes(id))return false;
 const d=entries(),base=record(id);if(guardian==='doll'){const {draft,turns}=patch;d[id]={...base,doll:{...base.doll,...(draft!==undefined?{draft}:{}),...(turns!==undefined?{turns}:{})}}}else d[id]={...base,...patch};return write(DETAILS,d);
}
export function rememberLetter(id){
 const ids=collected();if(ids.includes(id))return true;
 if(!letters.some(l=>l.id===id)||!write(ARCHIVE,[...ids,id]))return false;
 patchLetter(id,{received:new Date().toISOString()});return true;
}

 // Gentle Fortune is separate from the collected archive and correspondence.
const FORTUNE='starlight-v-fortune-v1';
export function letterFortune(){
 const raw=read(FORTUNE,{}),ids=collected(),details=entries(),time=t=>Number.isSafeInteger(t)&&t>0?t:0;
 const legacy=ids.reduce((max,id)=>{const at=Date.parse(details[id]?.received??'');return Number.isFinite(at)?Math.max(max,at):max},0);
 const modern=Number.isSafeInteger(raw?.lastAttempt)||Number.isSafeInteger(raw?.lastReceived);
 // Migrate old visit-based pity counts without inheriting their rapid-fire odds.
 const misses=modern&&Number.isSafeInteger(raw?.misses)?Math.max(0,Math.min(19,raw.misses)):0;
 return {misses,pending:letters.some(l=>l.id===raw?.pending)?raw.pending:null,lastReceived:Math.max(time(raw?.lastReceived),legacy),lastAttempt:time(raw?.lastAttempt)};
}
export function saveLetterFortune(value){return write(FORTUNE,value)}
export function acknowledgeLetter(id){
 // Commit receipt first: on storage failure the envelope remains pending.
 if(!rememberLetter(id))return false;
 const s=letterFortune();if(s.pending===id)saveLetterFortune({misses:0,pending:null,lastReceived:Date.now(),lastAttempt:s.lastAttempt});
 return true;
}
