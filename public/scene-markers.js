// A model sometimes glues a closing cutaway delimiter to the final sentence.
// Recover only an exact terminal MEANWHILE marker after sentence punctuation,
// with an earlier standalone opener. Keep source offsets and all original bytes.
const opening=/^[\t \u2800]*\[MEANWHILE(?:[\t \u2800]*[-–—:][\t \u2800]*([^\]\r\n]+))?\][\t \u2800]*$/iu;
const glued=/[.!?…]["»”’]?[\t \u2800]*(\[MEANWHILE[\t \u2800]*[-–—:][\t \u2800]*END\])[\t \u2800]*(?=\r?$)/imu;
const document=/^[\t \u2800]*(?:\[(?:NOTE|LETTER|DIARY|DISPLAY)\b|\{(?:note|letter|diary|display)\b|<(?:details|section|article|div|letter|note|diary)\b)/iu;
export function inlineMeanwhileClosers(prose){
 const source=String(prose??'');
 if(!glued.test(source)||source.length>256000||source.split('\n').some(line=>document.test(line)))return [];
 const out=[];let active=false,ambiguous=false,fenced=false,offset=0;
 for(const line of source.split('\n')){
  const raw=line.replace(/\r$/u,'');
  if(/^\s*`{3}/u.test(raw)){fenced=!fenced;if(active)ambiguous=true;}
  else if(!fenced){
   // Do not recover a delimiter inside or after a potentially unclosed
   // embedded document. Normal, explicit headings are still parsed as before.
   if(active&&document.test(raw))ambiguous=true;
   const mark=opening.exec(raw);
   if(mark){
    if(/^END$/iu.test(mark[1]?.trim()??'')){active=false;ambiguous=false;}
    else if(active)ambiguous=true;
    else {active=true;ambiguous=false;}
   }else if(active&&!ambiguous&&!raw.includes('`')&&!/<\/?[a-z][^>]*>/iu.test(raw)){
    const m=glued.exec(raw);
    if(m){
     const at=offset+m.index+m[0].indexOf(m[1]);
     out.push({start:at,end:at+m[1].length,text:m[1]});
     active=false;ambiguous=false;
    }
   }
  }
  offset+=line.length+1;
 }
 return out;
}
// Projection only. In book/rich mode the regular inline parser intentionally
// does not reinterpret arbitrary brackets around imported markup.
export function displayMeanwhileClosers(prose){
 const s=String(prose??''),spans=inlineMeanwhileClosers(s);
 if(!spans.length)return s;
 let at=0,out='';for(const span of spans){out+=s.slice(at,span.start)+'\n';at=span.start;}
 return out+s.slice(at);
}
// Consumers keep their existing regex/group contracts. Synthetic regex
// match objects recover exactly the marker, at its original index; never
// adjust source offsets by inserting a newline in evidence or citations.
export function sceneMarkerMatches(prose,pattern){
 const source=String(prose??''),matches=[...source.matchAll(pattern)],spans=inlineMeanwhileClosers(source);
 for(const span of spans){
  if(matches.some(m=>m.index<=span.start&&m.index+m[0].length>=span.end))continue;
  const m=[...span.text.matchAll(pattern)][0];
  if(!m||m[0]!==span.text)continue;
  m.index=span.start;m.input=source;matches.push(m);
 }
 if(spans.length)matches.sort((a,b)=>a.index-b.index);
 return matches;
}
