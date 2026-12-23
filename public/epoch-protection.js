// Read-only partition of an archive. All protected spans are exact offsets
// into the original volume; nothing is rewritten on disk.
export const secretMarker=/\b(?:hidden|secret|nobody|knows|knowledge permissions?|confidential|undisclosed)\b|секрет|тайн[аыуеой]|никто не зна|скрыт|осведомлён/iu;
const marked=t=>secretMarker.test(t.replaceAll('\u2800',' '));
export function epochProtection(text){
 if(typeof text!=='string'||!text.trim())return null;
 if(!marked(text))return {compressible:text,pins:[]};
 // Ambiguous inline-only restrictions or fenced markup cannot be safely split.
 if(/^\s*(?:`{3,}|~{3,})/m.test(text))return null;
 const headings=[...text.matchAll(/^(#{1,6})[ \t\u2800]+([^\r\n]+)(?:\r?$)/gm)];
 const sections=[];
 for(let i=0;i<headings.length;i++){
  const h=headings[i];if(!marked(h[2]))continue;
  let j=i+1;while(j<headings.length&&headings[j][1].length>h[1].length)j++;
  const end=headings[j]?.index??text.length;
  if(!sections.length||h.index>=sections.at(-1).end)sections.push({start:h.index,end,kind:'section'});
 }
 if(!sections.length)return null;
 const pins=[],ordinary=[];let at=0;
 function rest(from,to){
  const raw=text.slice(from,to);let pos=from;
  // Keep marked paragraphs outside the restricted headings as exact excerpts.
  // A declaration whose extent is unclear fails closed.
  for(const part of raw.split(/(\r?\n[ \t\u2800]*\r?\n(?:[ \t\u2800]*\r?\n)*)/)){
   if(marked(part)){
    if(/(?:^|\n)\s*(?:[-*]\s*)?(?:\[\s*(?:hidden|secret|скрыто|секрет)\b|\*{0,2}(?:hidden|secret|скрыто|секрет)\s*:)/iu.test(part))return false;
    pins.push({start:pos,end:pos+part.length,kind:'marked passage'});
    ordinary.push('\n\n[Original marked passage retained separately.]\n\n');
   }else ordinary.push(part);
   pos+=part.length;
  }
  return true;
 }
 for(const section of sections){
  if(!rest(at,section.start))return null;
  pins.push(section);ordinary.push('\n\n[Original restricted section retained separately.]\n\n');at=section.end;
 }
 if(!rest(at,text.length))return null;
 return {compressible:ordinary.join('').trim(),pins:pins.map(p=>({...p,text:text.slice(p.start,p.end)}))};
}
export const intersectsProtected=(offset,pins=[])=>Array.isArray(offset)&&pins.some(p=>offset[0]<p.end&&offset[1]>p.start);

// Aegis v2 is opt-in by persisted epoch format, not by changing v1.
// Split only self-contained, explicitly numbered historical event bullets.
// Every suspicious line remains verbatim; nested/continued/ambiguous lists
// and entire restricted sections retain the original conservative partition.
const extraRestricted=/\b(?:private(?:ly)?|conceal(?:ed|s|ing)?|withheld|unspoken|unaware|ignorant|only|not\s+(?:told|aware|known|revealed)|knowledge|disclos\w*|confid\w*|secret\w*|believ\w*|suspect\w*|rumou?r\w*|uncertain|unknown|lie[ds]?|lied|deceiv\w*|unresolved|promise\w*|obligation\w*|vow\w*|relationship\w*|flashback|alternate|dream|vision|prophecy)\b|тайн|секрет|скры|личн|не\s+зна|не\s+сказ|довер|подозр|счита|обещан|обязательств|сомнен|неизвест|сон|видени|флешбэк/iu;
const eventLine=/^[-*][ \t\u2800]+\*{2}(?:E\d+|Event[ \t\u2800]+\d+)(?=[ \t\u2800(:—–-])[^*\r\n]+\*{2}/iu;
function splitMarkedEvents(pin){
 const lines=[...pin.text.matchAll(/[^\r\n]+/g)];
 const body=lines.filter(m=>m[0].trim());
 // A date heading at the start is context; keep it in the ordinary input.
 const first=body[0]?.[0]??'';
 const events=/^#{2,6}[ \t\u2800]+(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),[ \t\u2800]/i.test(first)?body.slice(1):body;
 if(events.length<2||events.some(m=>!eventLine.test(m[0])||!/\[m\d+(?:[–-]m?\d+)?(?:,[ \t]*m\d+(?:[–-]m?\d+)?)*\]/i.test(m[0])))return null;
 // A global audience or continuation could cover the entire paragraph.
 // Only independent single-line events can be released. A marked event is
 // still kept as a whole, even when its marker seems purely incidental.
 const keep=events.filter(m=>marked(m[0])||extraRestricted.test(m[0].replaceAll('\u2800',' ')));
 if(!keep.length||keep.length===events.length)return null;
 return keep.map(m=>({start:pin.start+m.index,end:pin.start+m.index+m[0].length,kind:'marked event',text:m[0]}));
}
export function epochProtectionVersion(epoch){return epoch?.partitionVersion===2?2:1}
export function epochProtectionFor(text,version=1){
 const legacy=epochProtection(text);if(!legacy||version!==2)return legacy;
 const pins=legacy.pins.flatMap(pin=>pin.kind==='marked passage'?(splitMarkedEvents(pin)??[pin]):[pin]);
 if(pins.length===legacy.pins.length&&pins.every((p,i)=>p.start===legacy.pins[i].start&&p.end===legacy.pins[i].end))return legacy;
 let at=0,ordinary='';
 for(const pin of pins){ordinary+=text.slice(at,pin.start)+'\n\n[Original restricted passage retained separately.]\n\n';at=pin.end}
 ordinary+=text.slice(at);
 return {compressible:ordinary.trim(),pins};
}
