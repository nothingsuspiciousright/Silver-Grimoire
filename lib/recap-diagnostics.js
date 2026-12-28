import {playerMeaningCandidate,meaningQuoteOverlap} from './player-meaning.js';
import {createHash} from 'node:crypto';
import {recapEnvelope} from './recap-envelope.js';
import {selectRecap} from './recap-source.js';
import {echoCandidatesForEntry,echoWritingArchive,sameEchoWriting} from './echoes.js';
import {reviewObservations} from './chronicle-observations.js';
import {readPsycheAnnotations} from './psyche-recap.js';

// Stable across edits to unrelated messages. Never store the private quote in a receipt.
export function echoReceipt(ref,quote){
 return createHash('sha256').update(JSON.stringify([ref.id,ref.hash,quote])).digest('hex');
}
export function knownEchoes(s){
 const seen=new Set();
 for(const list of [s.facts,s.candidates,s.evidenceQuarantine]){
  for(const c of list??[])if(c.category==='quote'&&c.source)seen.add(echoReceipt(c.source,c.quote));
 }
 for(const item of s.evidenceAuditLog??[])if(item.echoReceipt)seen.add(item.echoReceipt);
 return seen;
}

// Bound the report even for a very long story. Only retain two preceding rows
// for previous_user and original player dialogue verification. Never include free text in diagnostics.
export async function inspectRecaps(s,rows,total){
 const seen=knownEchoes(s),issues=new Map(),bySource=new Map();
 for(const f of s.facts??[])if(f.category==='quote'&&f.source){const list=bySource.get(f.source.id)??[];list.push(f);bySource.set(f.source.id,list);}
 const result={answers:0,recaps:0,psyche:0,echoes:0,known:0,recent:0,missing:0,documentsMissing:0,messages:[],issues:[]};
 const report=({message,line,code})=>{
  if(!issues.has(code))issues.set(code,{code,count:0,positions:[]});
  const issue=issues.get(code);issue.count++;
  if(issue.positions.length<12)issue.positions.push({message,line});
 };
 let previous,earlier,message=0;
 for await(const row of rows){
  const entry={row,message:++message},prior=previous,priorPlayer=earlier;earlier=previous;previous=entry;
  if(message<=total-s.recent)for(const f of bySource.get(row._memoryRef?.id)??[]){
   if(f.source.hash!==row._memoryRef.hash)continue;
   const document=echoWritingArchive(f,row);
   if(!document||sameEchoWriting(f.echoDocument,document))continue;
   result.documentsMissing++;
   if(result.messages.length<50&&result.messages.at(-1)!==message)result.messages.push(message);
  }
  if(row.is_user){
   const meaning=playerMeaningCandidate(entry,prior,priorPlayer);
   if(meaning){
    result.echoes++;report({message,code:'echo-player-meaning'});
    const key=echoReceipt(row._memoryRef,meaning.quote);
    if(seen.has(key)||[...s.facts,...s.candidates,...(s.evidenceQuarantine??[])].some(c=>c.category==='quote'&&c.source?.id===row._memoryRef?.id&&c.source?.hash===row._memoryRef?.hash&&meaningQuoteOverlap(c.quote,meaning.quote)))result.known++;
    else if(message>total-s.recent)result.recent++;
    else {seen.add(key);result.missing++;if(result.messages.length<50&&result.messages.at(-1)!==message)result.messages.push(message);}
   }
  }
  if(row.is_user||row.is_system||row.extra?.excludeFromContext===true||row.extra?.exclude_from_context===true||typeof row.mes!=='string')continue;
  result.answers++;
  const envelope=recapEnvelope(row.mes);
  if(!envelope||!row.mes.trimEnd().endsWith(envelope.wrapper)){
   if(/<\/?en\b/i.test(row.mes))report({message,code:'recap-envelope'});
   continue;
  }
  result.recaps++;
  if(envelope.noteError)report({message,code:envelope.noteError});
  const {reason}=selectRecap(row,envelope);
  if(reason)report({message,code:reason});
  const psyche=readPsycheAnnotations(row,envelope,{diagnostics:true});
  const checked=reviewObservations(row,prior?.row,psyche.records);
  result.psyche+=checked.records.length;
  for(const w of checked.excluded)report({message,...w});
  for(const {line} of checked.spoken)report({message,line,code:'psyche-speech'});
  for(const w of psyche.warnings)report({message,...w});
  for(const e of echoCandidatesForEntry(entry,prior,envelope,report)){
   result.echoes++;
   const source=e.message===message?row:prior.row;
   const key=echoReceipt(source._memoryRef,e.quote);
   if(seen.has(key)){result.known++;continue}
   if(message>total-s.recent){result.recent++;continue}
   seen.add(key);result.missing++;
   if(result.messages.length<50&&result.messages.at(-1)!==message)result.messages.push(message);
  }
 }
 result.issues=[...issues.values()];
 return result;
}
