// Aegis II: strictly structured cross-layer projection, not semantic merging.
// Caller supplies only source-validated active Genesis/Anima records and
// accepted archive ranges. The only authority is the still-mandatory verified
// record. This function changes ephemeral block/line strings, never the ledger,
// epoch signatures, source offsets or stored text.
const citationLine=/^- HIDDEN \[m([1-9]\d*)\] \[KNOWS: \[.+\]\]: .+$/u;
const single=s=>typeof s==='string'&&s.length>0&&!/[\r\n<>\[\]]/u.test(s);
// An unchanged restricted verdict still carries auditRevision. It is not a
// rewritten claim if the original text and exact audience were preserved.
export function unchangedPrivateAudit(f){
 const a=f?.auditRevision;
 return !a||Object.keys(a).every(k=>['originalText','originalKnows','reason'].includes(k))&&a.originalText===f.text&&JSON.stringify(a.originalKnows)===JSON.stringify(f.knows);
}
export const eligiblePrivateAnchor=f=>f?.kind==='genesis'&&f.hidden===true&&f.scope==='current'&&['secret','event'].includes(f.category)&&!f.sourceBasis&&!f.sourceMode&&!f.historyOnly&&!f.lifecycle&&!f.slot&&!f.due&&!f.uncertainty&&!f.unconfirmedKnows?.length&&!f.support?.length&&unchangedPrivateAudit(f)&&f.source?.id&&f.source?.hash&&single(f.text)&&typeof f.quote==='string'&&f.quote.trim()&&Array.isArray(f.knows)&&f.knows.length>0&&f.knows.every(n=>single(n))&&new Set(f.knows).size===f.knows.length&&Array.isArray(f.permissionProof)&&f.permissionProof.length===f.knows.length&&f.knows.every(n=>f.permissionProof.some(p=>p.name===n&&p.source?.id===f.source.id&&p.source?.hash===f.source.hash&&typeof p.quote==='string'&&p.quote.trim()));
const occurrences=(text,part)=>{const at=text.indexOf(part);return at>=0&&text.lastIndexOf(part)===at?at:-1};
export function foldEpochSecretCopies({state,accepted,blocks,records,rowMap,snapshot,measure}){
 const candidates=new Map(),volumes=new Map(accepted.map(a=>[a.v.id,a]));
 const diag={references:0,records:0,saved:0};
 const refs=new Map();let serial=0;
 for(const rec of records){
  const f=rec.f;if(rec.linked||!eligiblePrivateAnchor(f))continue;
  const hit=rowMap.get(f.source.id);
  if(!hit||hit.hash!==f.source.hash||hit.index!==rec.index||hit.index<0||!Number.isSafeInteger(hit.index))continue;
  const exact='- HIDDEN [m'+(hit.index+1)+'] [KNOWS: '+JSON.stringify(f.knows)+']: '+f.text;
  candidates.set(exact,candidates.has(exact)?null:rec);
 }
 if(!candidates.size)return diag;
 for(const b of blocks){
  if(!b.source?.startsWith('memory:epoch:'))continue;
  const p=snapshot(state,b.source.slice('memory:epoch:'.length));
  if(!p||!p.volumes.every(v=>volumes.has(v.id)))continue;
  for(const [i,v] of p.volumes.entries()){
   const a=volumes.get(v.id);
   for(const pin of p.partitions[i].pins){
    // Do not reinterpret ordinary prose, narrative subheadings, ranges,
    // multiline secrets, contextual lists or shared audience declarations.
    if(pin.kind!=='section')continue;
    const lines=pin.text.split('\n');
    if(!/^#{1,6} Hidden Knowledge\r?$/i.test(lines[0])||lines.slice(1).some(l=>l.trim()&&!citationLine.test(l)))continue;
    const hot='[PROTECTED ORIGINAL · '+v.title+' · #'+v.from+'–'+v.to+' · '+pin.kind+'; obey original knowledge restrictions; not public disclosure]\n'+pin.text+'\n[/PROTECTED ORIGINAL]';
    const cold='[PROTECTED ORIGINAL · '+v.title+' · #'+v.from+'–'+v.to+'; preserve original restrictions; narrator context, not disclosure]\n'+pin.text+'\n[/PROTECTED ORIGINAL]';
    const original=b.content.startsWith('[COLD EPOCH · ')?cold:hot,at=occurrences(b.content,original);
    if(at<0)continue;
    const planned=new Map(),changed=[];let count=0;
    const next=lines.map(line=>{
     const rec=candidates.get(line);if(!rec)return line;
     if(rec.index<a.start||rec.index>=a.end||v.source[rec.index-a.start]?.id!==rec.f.source.id||v.source[rec.index-a.start]?.hash!==rec.f.source.hash)return line;
     let ref=refs.get(rec.id)??planned.get(rec.id);
     if(!ref){ref='A'+(serial+planned.size+1);planned.set(rec.id,ref);changed.push(rec)}
     count++;
     return '- [m'+(rec.index+1)+'] HIDDEN: same assertion and audience as verified AEGIS '+ref+'.';
    }).join('\n');
    if(!count)continue;
    const replacement='[PROTECTED ARCHIVE · '+v.title+' · #'+v.from+'–'+v.to+'; exact excerpts and same-source references; no new disclosure]\n'+next+'\n[/PROTECTED ARCHIVE]';
    const content=b.content.slice(0,at)+replacement+b.content.slice(at+original.length);
    const additions=changed.map(r=>({r,line:r.line+' · AEGIS '+planned.get(r.id)+' (m'+(r.index+1)+')'}));
    const saving=measure(b.content)-measure(content)+additions.reduce((n,x)=>n+measure(x.r.line)-measure(x.line),0);
    if(saving<=0)continue;
    b.content=content;
    for(const x of additions){x.r.line=x.line;refs.set(x.r.id,planned.get(x.r.id))}
    serial+=planned.size;diag.references+=count;diag.records+=planned.size;diag.saved+=saving;
   }
  }
 }
 return diag;
}
