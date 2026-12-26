import {createHash} from 'node:crypto';
const digest=text=>createHash('sha256').update(text,'utf16le').digest('hex');
const stackAt=(ref,key)=>Array.isArray(ref?.eraseUndo?.[key])?ref.eraseUndo[key]:[];
// A swipe's immutable id distinguishes equal-looking variants. Imported rows
// without a consistent active swipe get a private base key until normalized.
export function eraseVariant(row,ref){const i=row.swipe_id;return Number.isInteger(i)&&row.swipes?.[i]===row.mes&&ref.swipes?.[i]||'base'}
function activeStack(row,ref){const stack=stackAt(ref,eraseVariant(row,ref));return stack.length&&stack.at(-1).after===digest(row.mes)?stack:[]}
export function currentEraseStack(row,ref){return activeStack(row,ref)}
function counts(ref,row,stacks){
 const result={...ref};delete result.eraseUndo;delete result.eraseUndoCount;
 if(Object.keys(stacks).length){result.eraseUndo=stacks;const count=activeStack(row,result).length;if(count)result.eraseUndoCount=count}
 return result;
}
// Carry only histories whose exact surviving text still exists. An ordinary
// edit must never let the arrow overwrite later work; changing swipe is safe.
export function carryEraseHistory(ref,old,row){
 if(!old?.eraseUndo)return ref;
 const stacks={},variants=Array.isArray(row.swipes)?row.swipes:[];
 for(const [key,stack] of Object.entries(old.eraseUndo)){
  const after=stack?.at(-1)?.after;if(!after)continue;
  if(key==='base'){
   if(eraseVariant(row,ref)==='base'&&digest(row.mes)===after){stacks.base=stack;continue}
   const matching=variants.flatMap((s,i)=>typeof s==='string'&&digest(s)===after?[i]:[]);
   // Generation/alternate may convert an unversioned original into a swipe.
   if(!old.swipes?.length&&matching.length===1&&ref.swipes[matching[0]])stacks[ref.swipes[matching[0]]]=stack;
  }else{const i=ref.swipes.indexOf(key);if(i>=0&&typeof variants[i]==='string'&&digest(variants[i])===after)stacks[key]=stack}
 }
 return counts(ref,row,stacks);
}
export function setEraseStack(ref,row,stack){
 const stacks={...ref.eraseUndo},key=eraseVariant(row,ref);if(stack.length)stacks[key]=stack;else delete stacks[key];return counts(ref,row,stacks);
}
export function eraseStep(before,after){return {before:{hash:before.hash,bytes:before.bytes},after:digest(after)}}
export function eraseCounts(rows){return Object.fromEntries(rows.filter(r=>Number.isSafeInteger(r.eraseUndoCount)&&r.eraseUndoCount>0).map(r=>[r.id,r.eraseUndoCount]))}
// Only accept a real deletion of existing code units, including Markdown
// delimiters. The client proves exact source offsets; never rerun edit regex.
export function validatedErase(previous,edit,next){
 if(!edit||typeof edit!=='object'||!Number.isInteger(edit.start)||!Number.isInteger(edit.end)||edit.start<0||edit.end<=edit.start||edit.end>previous.length||typeof edit.replacement!=='string'||typeof next!=='string')return false;
 const original=previous.slice(edit.start,edit.end);if(edit.replacement.length>=original.length||previous.slice(0,edit.start)+edit.replacement+previous.slice(edit.end)!==next)return false;
 let at=0;for(let i=0;i<original.length&&at<edit.replacement.length;i++)if(original[i]===edit.replacement[at])at++;
 return at===edit.replacement.length;
}
