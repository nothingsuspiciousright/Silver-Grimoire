import {splitMessage,markdownBlocks,inlineTokens,speechParts} from './manuscript-core.js';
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

// The native Markdown renderer uses inlineTokens recursively. Keep an exact
// source span for each token so deletion can remove empty wrappers without
// rewriting the surviving characters or guessing from styled display text.
function inlineTree(raw,depth=0,style=''){
 const nodes=[];let at=0,plain='',styles=[];
 for(const token of inlineTokens(raw)){
  const mark=token.kind==='text'?'':token.kind==='strong'?raw.slice(at,at+2):token.kind==='del'?'~~':token.kind==='code'?'`':raw[at];
  const original=mark+token.text+mark;
  if(raw.slice(at,at+original.length)!==original)return null;
  const tag=token.kind==='text'?style:style+'/'+token.kind;
  const child=mark&&token.kind!=='code'&&depth<8?inlineTree(token.text,depth+1,tag):null;
  if(mark&&token.kind!=='code'&&depth<8&&!child)return null;
  const visible=child?.plain??token.text;
  nodes.push({original,mark,child,visible});plain+=visible;styles.push(...(child?.styles??Array(visible.length).fill(tag)));at+=original.length;
 }
 return at===raw.length?{nodes,plain,styles}:null;
}
function eraseInline(tree,from,to){
 let at=0,result='';
 for(const n of tree.nodes){
  const end=at+n.visible.length,a=Math.max(0,from-at),b=Math.min(n.visible.length,to-at);
  if(a>=b)result+=n.original;
  else if(a>0||b<n.visible.length){const inner=n.child?eraseInline(n.child,a,b):n.visible.slice(0,a)+n.visible.slice(b);if(inner)result+=n.mark+inner+n.mark}
  at=end;
 }
 return result;
}
// Match a unique whole narrative paragraph first, never a stripped copy of
// the selected words in a hidden recap. Reparse the proposed source and check
// both remaining text and style ownership before allowing a write.
export function formattedSourceSelection(raw,selected,nodeText,offset,{userDirections=false}={}){
 const source=selectionSpaces(raw),node=selectionSpaces(nodeText),pick=selectionSpaces(selected);
 if(source.length>256000||node.length>32768||!Number.isInteger(offset)||offset<0||!pick.trim()||node.slice(offset,offset+pick.length)!==pick)return null;
 let candidate=null;
 for(const part of splitMessage(source,0,false,false,userDirections).parts){
  if(part.kind!=='prose')continue;
  for(const block of markdownBlocks(part.text)){
   if(block.kind!=='paragraph'||block.text.length>32768||/[<>]/.test(block.text))continue;
   const tree=inlineTree(block.text);if(!tree||tree.plain!==node)continue;
   if(candidate!==null)return null;candidate=block.text;
  }
 }
 if(candidate===null)return null;
 const start=source.indexOf(candidate);if(start<0||source.indexOf(candidate,start+1)>=0)return null;
 const end=start+candidate.length,original=raw.slice(start,end),tree=inlineTree(original);
 if(!tree||selectionSpaces(tree.plain)!==node)return null;
 const to=offset+pick.length,replacement=eraseInline(tree,offset,to),after=inlineTree(replacement);
 const expected=node.slice(0,offset)+node.slice(to),styles=tree.styles.slice(0,offset).concat(tree.styles.slice(to));
 if(replacement.trim()){const parts=splitMessage(selectionSpaces(replacement),0,false,false,userDirections).parts,blocks=parts.length===1&&parts[0].kind==='prose'?markdownBlocks(parts[0].text):[];if(blocks.length!==1||blocks[0].kind!=='paragraph')return null;}
 if(!after||selectionSpaces(after.plain)!==expected||after.styles.length!==styles.length||!after.styles.every((s,i)=>s===styles[i])||!(raw.slice(0,start)+replacement+raw.slice(end)).trim())return null;
 return {start,end,replacement};
}

// Build the same native paragraph/dialogue pieces as the reader, retaining
// source offsets. Do not cross a document, transition, hidden annotation,
// or unrecognized markup. A prose part must be locatable exactly in source.
function proseSelectionUnits(raw,dialogue){
 const source=selectionSpaces(raw),units=[];let cursor=0;
 for(const block of markdownBlocks(source)){
  if(block.kind!=='paragraph'||block.text.length>32768||/[<>]/.test(block.text))return null;
  const base=source.indexOf(block.text,cursor);
  if(base<0||source.slice(cursor,base).trim())return null;
  cursor=base+block.text.length;
  const speeches=dialogue?speechParts(block.text):[],split=speeches.some(p=>p.kind==='speech');
  let at=base;
  for(const piece of split?speeches:[{kind:'text',text:block.text}]){
   const end=at+piece.text.length,trimmed=split?piece.text.trim():piece.text;
   if(trimmed){
    const start=at+(split?piece.text.length-piece.text.trimStart().length:0),finish=start+trimmed.length;
    const tree=inlineTree(raw.slice(start,finish));
    if(!tree)return null;
    units.push({start,end:finish,kind:piece.kind==='speech'?'speech':'paragraph',tree,plain:selectionSpaces(tree.plain)});
   }
   at=end;
  }
  if(at!==cursor)return null;
 }
 return source.slice(cursor).trim()?null:units;
}
const unitText=units=>units.map(u=>u.plain).join('');
const unitStyles=units=>units.flatMap(u=>u.tree.styles);
// A multi-block DOM range is not a contiguous string: textContent discards
// paragraph separators and the dialogue renderer trims its fragments. Match
// the full consecutive rendered pieces, then erase their exact source span.
// Verify the complete remaining projection and style ownership before writing.
export function multiBlockSourceSelection(raw,pieces,from,to,{dialogue=true,userDirections=false,provenance=null,allowSingle=false}={}){
 if(raw.length>256000||!Array.isArray(pieces)||pieces.length<(allowSingle?1:2)||pieces.length>1000)return null;
 if(pieces.some(p=>!['paragraph','speech'].includes(p.kind)||typeof p.text!=='string'||!p.text.length))return null;
 const picks=pieces.map(p=>({...p,text:selectionSpaces(p.text)}));
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||from>=picks[0].text.length||to<=0||to>picks.at(-1).text.length||picks.length===1&&to<=from)return null;
 const source=selectionSpaces(raw),parsed=splitMessage(source,0,false,false,userDirections);
 if(parsed.large)return null;
 if(provenance&&(!Number.isInteger(provenance.ordinal)||provenance.ordinal<0||!Number.isInteger(provenance.unit)||provenance.unit<0))return null;
 let match=null,ordinal=-1;
 for(const [index,part] of parsed.parts.entries()){
  if(part.kind!=='prose')continue;
  ordinal++;if(provenance&&ordinal!==provenance.ordinal)continue;
  const base=source.indexOf(part.text);
  if(base<0||source.indexOf(part.text,base+1)>=0){if(!provenance)return null;continue;}
  const units=proseSelectionUnits(raw.slice(base,base+part.text.length),dialogue);
  if(!units){if(!provenance)return null;continue;}
  for(let i=provenance?provenance.unit:0;i+picks.length<=units.length;i++){
   if(provenance&&i!==provenance.unit)break;
   if(!picks.every((p,j)=>p.kind===units[i+j].kind&&p.text===units[i+j].plain))continue;
   if(match)return null;
   match={base,index,part,units,i};
  }
 }
 if(!match)return null;
 const {base,index,part,units,i}=match,last=i+picks.length-1,a=units[i],b=units[last];
 // Between rendered pieces only layout whitespace may be absent. Never
 // accidentally erase transport or other hidden material.
 for(let j=i;j<last;j++)if(source.slice(base+units[j].end,base+units[j+1].start).trim())return null;
 const start=base+a.start,end=base+b.end;
 const replacement=a===b?eraseInline(a.tree,from,to):eraseInline(a.tree,from,a.plain.length)+eraseInline(b.tree,0,to);
 const next=raw.slice(0,start)+replacement+raw.slice(end);
 if(!next.trim())return null;
 const revisedPart=source.slice(base,start)+selectionSpaces(replacement)+source.slice(end,base+part.text.length);
 const expected=unitText(units.slice(0,i))+a.plain.slice(0,from)+b.plain.slice(to)+unitText(units.slice(last+1));
 const styles=unitStyles(units.slice(0,i)).concat(a.tree.styles.slice(0,from),b.tree.styles.slice(to),unitStyles(units.slice(last+1)));
 const newParts=splitMessage(selectionSpaces(next),0,false,false,userDirections).parts;
 const expectedParts=parsed.parts.slice();if(revisedPart.trim())expectedParts[index]={kind:'prose',text:revisedPart.trim()};else expectedParts.splice(index,1);
 if(JSON.stringify(newParts)!==JSON.stringify(expectedParts))return null;
 const after=proseSelectionUnits(revisedPart.trim(),dialogue);
 if(!after||unitText(after)!==expected||unitStyles(after).length!==styles.length||!unitStyles(after).every((s,k)=>s===styles[k]))return null;
 return {start,end,replacement};
}

// A regex can legitimately alter another paragraph (e.g. typography or a
// strike-through filter). The entire displayed narrative need not be byte
// identical if this exact native selection can be proved independently.
// Never infer provenance from the selection string alone: the raw/projected
// narrative topology, child position, full units and unique original match
// must all agree. A changed/duplicated target still opens the editor.
export function localProjectionSourceSelection(raw,projection,pieces,from,to,{dialogue=true,userDirections=false,provenance=null}={}){
 if(typeof raw!=='string'||typeof projection!=='string'||raw.length>256000||projection.length>256000||
  !Array.isArray(pieces)||!pieces.length||pieces.length>1000||pieces.some(p=>!p||!['paragraph','speech'].includes(p.kind)||typeof p.text!=='string'||!p.text.length)||!provenance||!Number.isInteger(provenance.ordinal)||provenance.ordinal<0||!Number.isInteger(provenance.unit)||provenance.unit<0)return null;
 const a=splitMessage(selectionSpaces(raw),0,false,false,userDirections),b=splitMessage(selectionSpaces(projection),0,false,true,userDirections);
 if(a.large||b.large)return null;
 const narrative=p=>p.parts.filter(x=>['prose','transition','paper'].includes(x.kind));
 const ap=narrative(a),bp=narrative(b);
 if(ap.length!==bp.length||ap.some((x,i)=>x.kind!==bp[i].kind||x.kind!=='prose'&&JSON.stringify(x)!==JSON.stringify(bp[i])))return null;
 const originals=ap.filter(x=>x.kind==='prose'),projected=bp.filter(x=>x.kind==='prose'),sourcePart=originals[provenance.ordinal],displayPart=projected[provenance.ordinal];
 if(!sourcePart||!displayPart)return null;
 const originalUnits=proseSelectionUnits(sourcePart.text,dialogue),displayUnits=proseSelectionUnits(displayPart.text,dialogue);
 if(!originalUnits||!displayUnits||originalUnits.length!==displayUnits.length||originalUnits.some((u,i)=>u.kind!==displayUnits[i].kind))return null;
 const n=provenance.unit;
 if(n+pieces.length>originalUnits.length||pieces.some((p,i)=>p.kind!==originalUnits[n+i].kind||p.kind!==displayUnits[n+i].kind||selectionSpaces(p.text)!==originalUnits[n+i].plain||selectionSpaces(p.text)!==displayUnits[n+i].plain))return null;
 // The normal full-projection route may disambiguate repeated blocks by
 // provenance. With changed prose we deliberately require a unique raw
 // sequence as well, so a display replacement cannot redirect deletion.
 const args={dialogue,userDirections,allowSingle:true};
 const unique=multiBlockSourceSelection(raw,pieces,from,to,args),bound=multiBlockSourceSelection(raw,pieces,from,to,{...args,provenance});
 return unique&&bound&&unique.start===bound.start&&unique.end===bound.end&&unique.replacement===bound.replacement?bound:null;
}
