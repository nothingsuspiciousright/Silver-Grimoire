// Display-only parser. Never mutates original source or executes imported HTML.
import {stripMemoryNotes,literaryRecap} from './recap-notes.js';
import {displayMeanwhileClosers} from './scene-markers.js';
const transitions=new Set(['TIMESKIP','DATE CHANGE','TIME OF DAY CHANGE','WEATHER CHANGE','LOCATION CHANGE','POV CHANGE','INTERLUDE','MEANWHILE','FLASHBACK','DREAM','MEMORY','DISPLAY','WORLDBUILDING','RUMOR','NEWS','FORESHADOW','SPECULATION','SPOILER','FACTS','TRIVIA','DIARY','NOTE','LETTER']);
export const displaySpaces=s=>String(s??'').replace(/\u2800/g,' ');
const clean=s=>displaySpaces(s).trim();
// Recognize the explicit Sola document envelope, not arbitrary HTML.
export const isSolaDocumentMarkup=text=>/^\s*<(?:details|section|article|div)\b[^>]*(?:\bdata-sola-document\s*=\s*['"](?:letter|note|diary|display)['"]|\bclass\s*=\s*['"][^'"]*\bsola-doc-card\b)/i.test(text);
const decode=s=>s.replace(/&(?:amp|lt|gt|quot|apos|#39);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&#39;':"'"})[x]);
// Local display effects derived exclusively from the header weather attribute.
export function headerStarfall(value){
 const s=displaySpaces(value).normalize('NFC').toLowerCase().slice(0,1000);
 return s.split(/[·;,\n]/u).some(part=>!/(?:^|\s)(?:без|нет|no|without|not)\s+(?:[а-яёa-z]+\s+){0,2}(?:зв[её]зд|метеор|star|meteor)/iu.test(part)&&/(?:зв[её]здопад[а-яё]*|метеорн[а-яё]*\s+(?:дожд[а-яё]*|поток[а-яё]*)|падающ[а-яё]*\s+зв[её]зд[а-яё]*|зв[её]здн[а-яё]*\s+неб[а-яё]*|млечн[а-яё]*\s+пут[а-яё]*|космическ[а-яё]*\s+пыл[а-яё]*|\bstarfall\b|\bshooting stars?\b|\bfalling stars?\b|\bmeteor showers?\b|\bmeteor showers?\b|\b(?:starlit|starry) sk(?:y|ies)\b|\bcosmic dust\b|\bmilky way\b|🌠)/iu.test(part))
}
// A sun icon is not evidence of visible sunlight when the text says otherwise.
const solarAbsent=[
 /(?:^|[^\p{L}])(?:после\s+заката|до\s+восхода|послезакатн[а-яё]*|предрассветн[а-яё]*|after sunset|before sunrise|pre-dawn|predawn)(?![\p{L}])/iu,
 /(?:^|[^\p{L}])(?:без|нет|ни|no|without|not)\s+(?:[\p{L}-]+\s+){0,3}(?:солнц[аеуы]|солнечн[а-яё]*\s+(?:луч[а-яё]*|свет[а-яё]*)|луч[а-яё]*\s+солнца|sun(?:light|beams?|rays?)?)(?![\p{L}])/iu,
 /(?:^|[^\p{L}])(?:солнц[ае]|солнечн[а-яё]*\s+(?:луч[а-яё]*|свет[а-яё]*)|луч[а-яё]*\s+солнца|sun(?:light|beams?|rays?)?)(?![\p{L}])\s+(?:[\p{L}-]+\s+){0,3}(?:село|зашло|закатилось|скрыл[а-яё]*|скрыт[а-яё]*|спрятал[а-яё]*|спрятан[а-яё]*|исчез[а-яё]*|погас[а-яё]*|померк[а-яё]*|не\s+(?:видно|виден|видны|взошло|светит|пробивает[а-яё]*|пробивается|достига[а-яё]*|проника[а-яё]*)|нет|set|gone\s+down|hidden|obscured|blocked|disappeared|not\s+(?:visible|shining|risen)|below\s+the\s+horizon)(?![\p{L}])/iu,
 /(?:^|[^\p{L}])(?:село|зашло|скрылось|скрыто|спряталось|не\s+видно)\s+(?:[\p{L}-]+\s+){0,3}солнце(?![\p{L}])/iu,
 /(?:^|[^\p{L}])(?:солнце\s+за\s+(?:(?:густ[а-яё]*|плотн[а-яё]*|тяж[её]л[а-яё]*)\s+)?(?:облаками|тучами|горизонтом)|sun\s+behind\s+(?:the\s+)?(?:clouds|horizon))(?![\p{L}])/iu
];
function solarState(value,{weather=false}={}){
 const s=displaySpaces(value).normalize('NFC').slice(0,1000);
 if(solarAbsent.some(re=>re.test(s)))return -1;
 const explicit=/(?:^|[^\p{L}])(?:солнечно|солнечн[а-яё]*\s+(?:луч[а-яё]*|свет[а-яё]*|сияни[а-яё]*|блик[а-яё]*|день|погода|утро)|луч[а-яё]*\s+солнца|солнце\s+(?:светит|сияет|пригревает|взошло|восходит|пробивается|выглянуло|выглядывает)|sunny|sunlight|sunbeams?|sunrays?|sun rays?|golden rays|shafts of light|morning sun|sun\s+(?:shines|shining|rises|rose|breaks through))(?![\p{L}])/iu;
 if(explicit.test(s))return 1;
 if(weather&&(/(?:^|[^\p{L}])(?:солнце|солнца|sun)(?![\p{L}])/iu.test(s)||/[☀🌤⛅🌥]/u.test(s)))return 1;
 return 0;
}
// Overcast is a visual mist cue, not a claim that meteorological fog
// exists. A vague "cloudy" sky, negated fog and actual precipitation stay
// distinct. Only the weather field activates this fallback.
const overcastCue=/(?:^|[^\p{L}])(?:пасмурно|пасмурн[а-яё]*\s+(?:погод[а-яё]*|неб[а-яё]*|ден[а-яё]*|утр[а-яё]*|вечер[а-яё]*)|сплошн[а-яё]*\s+облачност[а-яё]*|низк[а-яё]*\s+сплошн[а-яё]*\s+облак[а-яё]*|overcast|fully\s+clouded|solid\s+cloud\s+cover|heavy\s+clouds)(?![\p{L}])/iu;
const mistAbsent=/(?:^|[^\p{L}])(?:без|нет|no|without)\s+(?:густ[а-яё]*\s+|dense\s+)?(?:туман[а-яё]*|fog|mist)(?![\p{L}])|(?:туман[а-яё]*\s+(?:(?:уже|полностью)\s+)?(?:рассеял[а-яё]*|исчез[а-яё]*)|(?:fog|mist)\s+(?:has\s+)?(?:cleared|lifted|dispersed))/iu;
const overcastWeather=value=>{const s=displaySpaces(value).slice(0,500);return overcastCue.test(s)&&!mistAbsent.test(s)&&!/(?:^|[^\p{L}])(?:не\s+пасмурно|not\s+overcast)(?![\p{L}])/iu.test(s)};
const iceNoun=/(?:^|[^\p{L}])(?:л[её]д|льд(?:а|у|ом|е|ы|ов|ам|ами|ах)|льдин[а-яё]*|налед[а-яё]*|голол[её]д[а-яё]*|ледник[а-яё]*|ice|ice\s+floes?|glaciers?)(?![\p{L}])/iu;
const icePhysical=/(?:^|[^\p{L}])(?:морск[а-яё]*\s+(?:л[её]д|льд[а-яё]+|льдин[а-яё]*)|паковы[а-яё]*\s+л[её]д|дрейфующ[а-яё]*\s+льд[а-яё]+|льдин[а-яё]*|налед[а-яё]*|голол[её]д[а-яё]*|ледник[а-яё]*|sea\s+ice|pack\s+ice|drifting\s+ice|ice\s+floes?|glaciers?|ice-covered)(?![\p{L}])/iu;
const iceAbsent=/(?:^|[^\p{L}])(?:без|нет|no|without|not)\s+(?:[\p{L}-]+\s+){0,2}(?:л[её]д|льд[а-яё]+|льдин[а-яё]*|налед[а-яё]*|ice)(?![\p{L}])|(?:л[её]д|льды|льдины|льда|льдин)\s+(?:(?:уже|полностью|больше)\s+)?(?:растаял[а-яё]*|исчез[а-яё]*|разошл[а-яё]*|нет)|ice[- ]free|ice\s+(?:(?:has|have)\s+)?(?:melted|cleared|vanished)/iu;
function headerIce(fields){
 return fields.some(([key,value])=>{
  const k=key.toLowerCase(),weather=['weather','outdoor','outside'].includes(k);
  if(!weather&&!['location','atmosphere','ambience','ambient','sensory_palette','senses','effect','effects'].includes(k))return false;
  return displaySpaces(value).slice(0,1000).split(/[·;,\n]/u).some(part=>!(iceAbsent.test(part)||/ice\s+(?:cream|tea|coffee|cubes?)|л[её]д\s+в\s+(?:стакане|бокале|напитке)/iu.test(part))&&(weather?iceNoun:icePhysical).test(part));
 });
}
export function headerWeather(value){
 const s=displaySpaces(value).normalize('NFC').toLowerCase().slice(0,500).trim();
 if(!s||/^(?:[-—–]+|none|unknown|n\/a|нет|неизвестно)$/u.test(s))return '';
 if(/(?:без\s+осадков|осадков\s+нет|без\s+(?:снега|дождя|тумана)|no\s+(?:precipitation|rain|snow|fog)|(?:дождь|снег|ливень|метель)\s+(?:прекратил[а-яё]*|стих[а-яё]*|закончился|закончилась)|(?:rain|snow)\s+(?:has\s+)?stopped)/u.test(s))return overcastWeather(s)?'fog':'';
 if(headerStarfall(s))return 'starfall';
 const words=s.match(/[\p{L}\p{M}]+/gu)??[],has=re=>words.some(w=>re.test(w));
 if(has(/^(?:снег[а-яё]*|снеж[а-яё]*|метел[а-яё]*|вьюг[а-яё]*|пург[а-яё]*|snow(?:fall|y|ing|flakes?)?|blizzard|sleet)$/u)||/[❄🌨]/u.test(s))return 'snow';
 if(has(/^(?:дожд[а-яё]*|ливень|ливн[а-яё]*|морос[а-яё]*|гроза|грозов[а-яё]*|rain(?:fall|y|ing)?|drizzle|downpour|thunderstorm|shower[s]?)$/u)||/[🌧⛈]/u.test(s))return 'rain';
 if(!mistAbsent.test(s)&&(has(/^(?:туман[а-яё]*|дымк[а-яё]*|дым|мгл[а-яё]*|fog(?:gy)?|mist(?:y)?|haze|smoke|smoky)$/u)||s.includes('🌫')))return 'fog';
 if(has(/^(?:светляч[а-яё]*|светляк[а-яё]*|firefl(?:y|ies))$/u))return 'fireflies';
 if(has(/^(?:сакур[а-яё]*|sakura)$/u))return 'petals';
 if(has(/^(?:листопад[а-яё]*|момидзи|momiji)$/u)||s.includes('🍁'))return 'leaves';
 if(has(/^(?:пепел|пепл[а-яё]*|угольк[а-яё]*|ember[s]?|ash)$/u))return 'embers';
 if(overcastWeather(s))return 'fog';
 if(solarState(s,{weather:true})===1)return 'sun';
 return '';
}
export function headerFields(s){
 const out=[];for(const m of s.matchAll(/([a-zA-Z_][\w-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))out.push([m[1],decode(m[2]??m[3])]);return out;
}
export function recapText(s){
 s=literaryRecap(s);
 const m=/^\s*<details(?:\s[^>]*)?>\s*(?:<summary(?:\s[^>]*)?>[\s\S]*?<\/summary>)?([\s\S]*?)<\/details>\s*$/i.exec(s);
 return clean(m?m[1]:s);
}
// The signed Sola paper envelope has four fields after its type:
// date | body | place | signature. Do not guess at incomplete documents,
// arbitrary pipe-containing prose, or the separate DISPLAY protocol.
function signedPaperFields(name,text){
 if(!['NOTE','LETTER','DIARY'].includes(name))return null;
 const fields=text.split('|');
 if(fields.length!==4)return null;
 const [date,body,place,signature]=fields.map(clean);
 if(!body||!signature||[date,place,signature].some(v=>/[\r\n{}]/u.test(v))||date.length>120||place.length>160||signature.length>120)return null;
 return {date,body,place,signature};
}
// Known line-level document wrappers may close with a balanced brace.
function bracePaper(lines,start,expected,partial){
 const first=/^\s*\{(note|letter|diary|display)(?=\s|\||\})\s*\|?\s*/i.exec(lines[start]??'');
 if(!first||expected&&first[1].toUpperCase()!==expected)return null;
 let balance=1;const pieces=[];
 for(let j=start;j<lines.length;j++){
  const line=j===start?lines[j].slice(first[0].length):lines[j];
  for(let k=0;k<line.length;k++){
   if(line[k]==='\\'&&(line[k+1]==='{'||line[k+1]==='}')){k++;continue}
   if(line[k]==='{')balance++;
   else if(line[k]==='}'&&--balance===0){
    if(line.slice(k+1).trim())return null;
    pieces.push(line.slice(0,k));const name=first[1].toUpperCase(),text=pieces.join('\n');return {name,text,end:j,fields:signedPaperFields(name,text)};
   }
  }
  pieces.push(line);
 }
 return partial?{name:first[1].toUpperCase(),text:pieces.join('\n'),end:lines.length-1}:null;
}
// Locate the actual closing tag of a complete imported paper before handing
// its HTML to the isolated renderer. Never let a legacy [LETTER] transport
// marker put subsequent native narrative inside the non-dialogue paper path.
function importedPaper(lines,start,expected){
 const first=lines[start]??'';
 if(!expected&&!isSolaDocumentMarkup(first))return null;
 if(!/^\s*<(?:style|details|section|article|div)\b/i.test(first))return null;
 const source=lines.slice(start).join('\n');
 const prefix=/^\s*(?:<style\b(?:\"[^\"]*\"|'[^']*'|[^'\">])*?>[\s\S]*?<\/style\s*>\s*)*/i.exec(source)?.[0]??'';
 const root=/^<(details|section|article|div)\b(?:\"[^\"]*\"|'[^']*'|[^'\">])*?>/i.exec(source.slice(prefix.length));
 if(!root||root[0].endsWith('/>')||(!expected&&!isSolaDocumentMarkup(root[0])))return null;
 const tag=root[1].toLowerCase();
 // Skip comments and raw-text elements, where a literal closing tag is
 // not a document boundary. Quoted attributes are consumed as a unit.
 const tokens=/<!--[\s\S]*?-->|<(style|script|textarea|title)\b(?:\"[^\"]*\"|'[^']*'|[^'\">])*?>[\s\S]*?<\/\1\s*>|<(\/?)([a-z][\w:-]*)\b(?:\"[^\"]*\"|'[^']*'|[^'\">])*?>/gi;
 tokens.lastIndex=prefix.length+root[0].length;
 let depth=1,m;
 while((m=tokens.exec(source))){
  if(m[3]?.toLowerCase()!==tag)continue;
  if(m[2])depth--;else if(!m[0].endsWith('/>'))depth++;
  if(depth)continue;
  const end=tokens.lastIndex,raw=source.slice(0,end),lineEnd=source.indexOf('\n',end);
  return {text:raw,end:start+(raw.match(/\n/g)?.length??0),tail:source.slice(end,lineEnd<0?source.length:lineEnd)};
 }
 return null;
}
// Original Sola Anima display scrub (anima.mjs blob 7991a32e17799f81782b83becf3412aeafdb4cea).
const comment=()=>/<!--SC_WORLD_DELTA\s+([\s\S]*?)-->/g;
export function stripDelta(s){return typeof s==='string'?s.replace(/\r?\n[\t ]*<!--SC_WORLD_DELTA\s+[\s\S]*?-->[\t ]*(?=\r?\n)/g,'').replace(comment(),'').replace(/(?:\r?\n[\t ]*)?<!--SC_WORLD_DELTA\b(?:(?!-->)[\s\S])*$/g,''):s;}
// Only complete reserved envelopes; preserve the exact selected source bytes.
export function hiddenMemoryBlocks(source){
 const blocks=[];
 for(const match of String(source??'').matchAll(/<!--([\s\S]*?)-->/g)){
  const marker=/^[\s\u2800]*(SC_MEMORY|SC_WORLD_DELTA)[\s\u2800]+([\s\S]*?)$/i.exec(match[1]);
  if(marker?.[2].trim())blocks.push({kind:marker[1].toUpperCase(),text:match[0]});
 }
 return blocks;
}
export function readingText(source){
 const text=stripDelta(stripMemoryNotes(String(source??'')));
 // Also cover older answers with inline annotations, partial streams and
 // the plain-text fallback for large messages.
 return text.replace(/(<en(?:\s[^>]*)?>)([\s\S]*?)(?=<\/en\s*>|$)/giu,
  (_,tag,body)=>tag+literaryRecap(body));
}
// The model can run out of output tokens inside the final recap. Classify
// only the known trailing recap envelope for display; never repair storage or
// let an incomplete recap count as an approved Chronicle source.
export function incompleteRecapTail(text,{rich=false}={}){
 const s=String(text??'');
 const envelope=/^\s*<en(?:\s[^>]*)?>\s*<details(?:\s[^>]*)?>\s*<summary(?:\s[^>]*)?>\s*recap\s*<\/summary\s*>([\s\S]*)$/iu.exec(s);
 const bare=rich&&!envelope?/^\s*<details(?:\s[^>]*)?>\s*<summary(?:\s[^>]*)?>\s*recap\s*<\/summary\s*>([\s\S]*)$/iu.exec(s):null;
 const m=envelope??bare;
 if(!m||/<\/en\s*>/iu.test(m[1])||bare&&/<\/details\s*>/iu.test(m[1]))return null;
 return literaryRecap(m[1].replace(/<\/details\s*>\s*$/iu,'')).trim();
}
export function hasIncompleteFinalRecap(source){
 const s=readingText(source);if(s.length>256000)return false;
 const tag=[...s.matchAll(/<en(?:\s[^>]*)?>/giu)].at(-1);
 return !!tag&&incompleteRecapTail(s.slice(tag.index))!==null;
}
export function splitMessage(source,depth=0,partial=false,rich=false,userDirections=false){
 const s=readingText(source);
 // Bounded rich preview; preserve full raw text in raw mode.
 if(s.length>256000||depth>=4)return {parts:[{kind:'prose',text:s}],large:true};
 const parts=[];
 const re=/<mobile_header\b((?:"[^"]*"|'[^']*'|[^'">])*)\/\s*>|<(ru|en|statblock|sola_easel|letter|diary|note|reasoning|think)(?:\s[^>]*)?>([\s\S]*?)<\/\2\s*>|\[CURRENT POSES AND PHYSICAL CONTACT\]([\s\S]*?)\[\/CURRENT POSES AND PHYSICAL CONTACT\]/gi;
 function push(kind,text,extra={}){if(clean(text))parts.push({kind,text:clean(text),...extra})}
 function prose(text){
  // Model transitions retain their exact vocabulary. Only the user's own
  // standalone bracketed directions may use free-form wording.
  const lines=displaySpaces(userDirections?text:displayMeanwhileClosers(text)).split(/\r?\n/);let buf=[],paper=null,fenced=false;
  const activeTransitions=new Set();
  const rememberTransition=(name,detail)=>{if(/^END$/iu.test(detail?.trim()??''))activeTransitions.delete(name);else activeTransitions.add(name);};
  const flush=()=>{push('prose',buf.join('\n'));buf=[]};
  const finishUnclosed=()=>{const text=paper.lines.join('\n');if(isSolaDocumentMarkup(text)){flush();push('paper',text,{label:paper.label})}else buf.push(paper.original,...paper.lines);paper=null};
  for(let index=0;index<lines.length;index++){
   const line=lines[index],m=/^\s*\[([A-Z][A-Z ]{1,40})(?:\s*[-–—:]\s*([^\]]{0,500}))?\]\s*$/.exec(line);
   if(paper){
    if(m&&m[1].trim()===paper.name&&/^END$/i.test(m[2]||'')){push('paper',paper.lines.join('\n'),{label:paper.label});paper=null;continue}
    // A malformed/unclosed paper must not swallow subsequent scene transitions.
    // Explicitly closed papers may legitimately contain transition-like text.
    if(!paper.closed&&m&&transitions.has(m[1].trim())&&!['DIARY','LETTER','NOTE','DISPLAY'].includes(m[1].trim())){
     finishUnclosed();
    }else{paper.lines.push(line);continue}
   }
   // Literal examples in fenced code are not narrative directions.
   if(/^\s*\x60{3}/.test(line)){fenced=!fenced;buf.push(line);continue}
   if(fenced){buf.push(line);continue}
   const name=m?.[1].trim(),documentTag=['DIARY','LETTER','NOTE','DISPLAY'].includes(name)&&!/^END$/i.test(m?.[2]||'');
   let start=index;
   if(documentTag){start++;while(start<lines.length&&!lines[start].trim())start++}
   const html=importedPaper(lines,start,documentTag?name:null);
   if(html){
    flush();push('paper',html.text,{label:(documentTag?name:'DOCUMENT')+(documentTag&&m[2]?' · '+m[2]:''),imported:true});index=html.end;
    if(html.tail.trim())lines.splice(index+1,0,html.tail);
    const close=/^\s*\[(NOTE|LETTER|DIARY|DISPLAY)\s*[-–—:]\s*END\]\s*$/i.exec(lines[index+1]??'');
    if(documentTag&&close?.[1].toUpperCase()===name)index++;
    continue;
   }
   const doc=bracePaper(lines,start,documentTag?name:null,partial);
   if(doc){flush();push('paper',doc.text,{label:doc.name+(documentTag&&m[2]?' · '+m[2]:''),...(doc.fields?{fields:doc.fields}:{})});index=doc.end;
    const endMarker=/^\s*\[(NOTE|LETTER|DIARY|DISPLAY)\s*[-–—:]\s*END\]\s*$/i.exec(lines[index+1]??'');if(endMarker?.[1].toUpperCase()===doc.name)index++;
    else if(!userDirections){
     // A complete braced paper is already closed. Models sometimes repeat
     // its opening marker as a closing delimiter immediately before prose.
     // Only discard that redundant inline marker after the matching explicit
     // opener; never absorb, reconstruct, or hide the surviving prose.
     const inlineEnd=/^\s*\[(NOTE|LETTER|DIARY|DISPLAY)(\s*[-–—:]\s*END)?\][ \t]+(\S.*)$/i.exec(lines[index+1]??'');
     if(inlineEnd?.[1].toUpperCase()===doc.name&&(inlineEnd[2]||documentTag&&name===doc.name)&&!/^[[{<\x60]/.test(inlineEnd[3]))lines[index+1]=inlineEnd[3];
    }
    continue}
   if(m&&transitions.has(m[1].trim())){
    flush();const name=m[1].trim(),label=name+(m[2]?' · '+m[2]:'');
    if(['DIARY','LETTER','NOTE','DISPLAY'].includes(name)&&!/^END$/i.test(m[2]||'')){paper={name,label,lines:[],original:line,closed:lines.slice(index+1).some(l=>{const end=/^\s*\[(NOTE|LETTER|DIARY|DISPLAY)\s*[-–—:]\s*END\]\s*$/i.exec(l);return end?.[1].toUpperCase()===name})};continue}
    rememberTransition(name,m[2]);push('transition',label);continue
   }
   if(userDirections){
    const direction=!fenced&&/^\s*\[([^\[\]<>\n]{1,500})\]\s*$/.exec(line);
    if(direction&&direction[1].trim()&&/\p{L}/u.test(direction[1])&&!/^(?:\/?(?:LETTER|NOTE|DIARY|DISPLAY|CURRENT POSES AND PHYSICAL CONTACT)(?:\s*[-–—:]\s*END)?)$/i.test(direction[1].trim())){
     flush();push('transition',direction[1]);continue;
    }
   }
   // A model may put a known scene marker between two sentences instead
   // of giving it a dedicated line. Split the display projection only.
   // Do not interpret inline code, HTML attributes or document delimiters.
   let offset=0;
   if((!rich||!userDirections)&&!/<\/?[a-z][^>]*>/i.test(line)){
    // Display Regex can change an unrelated word and mark the entire message
    // rich. Only a clear sentence boundary licenses a native inline divider
    // there, and never inside speech, styled thoughts, code or imported HTML.
    const tokens=rich?/\x60+[^\x60]*\x60+|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|~~[^~]+~~|\[([A-Z][A-Z ]{1,40})(?:[ \t]*[-–—:][ \t]*([^\[\]]{0,500}))?\]/g:/\x60+[^\x60]*\x60+|\[([A-Z][A-Z ]{1,40})(?:[ \t]*[-–—:][ \t]*([^\[\]]{0,500}))?\]/g;
    let protectedSpeech,speechIndex=0,quotedWords,wordIndex=0;
    for(const hit of line.matchAll(tokens)){
     const name=hit[1]?.trim();
     if(!transitions.has(name)||['DIARY','LETTER','NOTE','DISPLAY'].includes(name)||line[hit.index-1]==='\\')continue;
     if(rich){
      const before=line.slice(Math.max(offset,hit.index-256),hit.index),after=line.slice(hit.index+hit[0].length,hit.index+hit[0].length+256);
      if(!(hit.index-offset<=256&&/^\s*$/u.test(before))&&!/[.!?…]["»”’]?[ \t]*$/u.test(before))continue;
      if(/^END$/iu.test(hit[2]?.trim()??'')&&!activeTransitions.has(name))continue;
      if(!/^[ \t]*(?:$|[\p{Lu}\p{N}"«“„—–\[])/u.test(after))continue;
      protectedSpeech??=(()=>{let at=0;return speechParts(line).flatMap(p=>{const start=at;at+=p.text.length;return p.kind==='speech'?[{start,end:at}]:[]})})();
      while(speechIndex<protectedSpeech.length&&protectedSpeech[speechIndex].end<=hit.index)speechIndex++;
      if(protectedSpeech[speechIndex]?.start<=hit.index)continue;
      quotedWords??=[...line.matchAll(/«[^»]+»|“[^”]+”|„[^“]+“/gu)].map(m=>({start:m.index,end:m.index+m[0].length}));
      while(wordIndex<quotedWords.length&&quotedWords[wordIndex].end<=hit.index)wordIndex++;
      if(quotedWords[wordIndex]?.start<=hit.index)continue;
     }
     buf.push(line.slice(offset,hit.index));flush();
     rememberTransition(name,hit[2]);push('transition',name+(hit[2]?' · '+hit[2].trim():''));
     offset=hit.index+hit[0].length;
    }
   }
   buf.push(line.slice(offset));
  }
  if(paper)finishUnclosed();flush();
 }
 let end=0;
 for(const m of s.matchAll(re)){
  prose(s.slice(end,m.index));end=m.index+m[0].length;
  if(m[1]!==undefined){const fields=headerFields(m[1]);if(fields.length)parts.push({kind:'header',fields});else prose(m[0]);continue}
  if(m[4]!==undefined){push('stat',m[4],{label:'CURRENT POSES AND PHYSICAL CONTACT'});continue}
  const tag=m[2].toLowerCase(),body=m[3];
  if(tag==='ru'){for(const part of splitMessage(body,depth+1,partial,rich,userDirections).parts)parts.push(part)}
  else if(tag==='en')push('recap',rich&&/<details\b[^>]*(?:class|style)\s*=/i.test(body)?body:recapText(body));
  else if(tag==='statblock'||tag==='sola_easel')push('stat',body,{label:tag==='sola_easel'?'SOLA EASEL':'SCENE STATE'});
  else if(tag==='think'||tag==='reasoning')push('reasoning',body);
  else push('paper',body,{label:tag.toUpperCase()});
 }
 const tail=s.slice(end);
 const unfinished=depth===0&&!userDirections&&parts.some(p=>p.kind==='stat')?incompleteRecapTail(tail,{rich}):null;
 if(unfinished!==null){parts.push({kind:'recap',text:clean(unfinished),incomplete:true})}else prose(tail);
 return {parts,large:false};
}
// A deliberately small Markdown subset. AST contains only text and known formats.
export function inlineTokens(s){
 const out=[];let end=0;const re=/\x60([^\x60\n]+)\x60|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*]+)\*|_([^_]+)_|~~([^~]+)~~/g;
 for(const m of s.matchAll(re)){if(m.index>end)out.push({kind:'text',text:s.slice(end,m.index)});const n=m.slice(1).findIndex(x=>x!==undefined);out.push({kind:['code','strong','strong','em','em','del'][n],text:m[n+1]});end=m.index+m[0].length}
 if(end<s.length)out.push({kind:'text',text:s.slice(end)});return out;
}
export function markdownBlocks(s){
 const out=[];let fence=null,lines=[];
 function flush(){if(lines.length){out.push({kind:'paragraph',text:lines.join('\n')});lines=[]}}
 for(const l of displaySpaces(s).split(/\r?\n/)){
  if(/^\s*\x60{3}/.test(l)){if(fence){out.push({kind:'codeblock',text:fence.join('\n')});fence=null}else{flush();fence=[]}continue}
  if(fence){fence.push(l);continue}
  if(!l.trim()){flush();continue}
  const h=/^(#{1,4})\s+(.+)$/.exec(l),q=/^>\s?(.*)$/.exec(l),li=/^\s*([-*]|\d+\.)\s+(.+)$/.exec(l);
  if(h||q||li){flush();out.push(h?{kind:'heading',level:h[1].length,text:h[2]}:q?{kind:'quote',text:q[1]}:{kind:'list',marker:li[1],text:li[2]});continue}
  if(/^\s*(?:---+|\*\*\*+)\s*$/.test(l)){flush();out.push({kind:'rule',text:''});continue}
  lines.push(l);
 }
 if(fence)lines.push('\x60\x60\x60',...fence);flush();return out;
}

export function streamProjection(source){
 let s=readingText(source);
 const partial=s.slice(s.lastIndexOf('<'));
 if(partial&&['<!--SC_MEMORY','<!--SC_WORLD_DELTA'].some(x=>x.startsWith(partial)))s=s.slice(0,-partial.length);
 if(s.length>256000)return s;
 const last=s.lastIndexOf('<'),end=s.lastIndexOf('>');
 if(last>end){const tail=s.slice(last);if(/^<\/?[a-z_]*$/i.test(tail)||/^<\/?(?:mobile_header|ru|en|statblock|sola_easel|letter|diary|note|reasoning|think|details|summary)\b[^>]*$/i.test(tail))s=s.slice(0,last)}
 const stack=[];for(const m of s.matchAll(/<(\/?)(ru|en|statblock|sola_easel|letter|diary|note|reasoning|think|details|summary)(?:\s[^>]*)?>/gi)){const tag=m[2].toLowerCase();if(m[1]){if(stack.at(-1)===tag)stack.pop()}else if(!m[0].endsWith('/>'))stack.push(tag)}
 if(stack.length>16)return s;
 if(/\[CURRENT POSES AND PHYSICAL CONTACT\]/i.test(s)&&!/\[\/CURRENT POSES AND PHYSICAL CONTACT\]/i.test(s))s+='\n[/CURRENT POSES AND PHYSICAL CONTACT]';
 for(const tag of stack.reverse())s+='</'+tag+'>';
 return s;
}
// Russian guillemets may denote titles and mentioned words, not just speech.
const speechCue=/(?:^|[^\p{L}])(?:сказал[аи]?|повторил[аи]?|повторив|согласил(?:ся|ась|ись)|прочитал[аи]?|перечислил[аи]?|подытожил[аи]?|выдохнул[аи]?|отчеканил[аи]?|сказав|ответил[аи]?|спросил[аи]?|прошептал[аи]?|шепнул[аи]?|произн[её]с(?:ла|ли)?|воскликнул[аи]?|добавил[аи]?|заметил[аи]?|пробормотал[аи]?|признал(?:ся|ась|ись)|отозвал(?:ся|ась|ись)|крикнул[аи]?|буркнул[аи]?|проговорил[аи]?|продолжил[аи]?|промолвил[аи]?|поинтересовал(?:ся|ась|ись)|переспросил[аи]?|уточнил[аи]?|выпалил[аи]?|говорит|спрашивает|said|repeated|agreed|asked|replied|whispered|answered|murmured|added)(?![\p{L}])/iu;
// Only a bounded, speech-attributed author clause can license a bare
// continuation dash. Quoted labels/titles and unrelated dashes remain prose.
function speechAttribution(s,close){
 const after=s.slice(close,close+320);
 const lead=/^[\t \u00a0\u2800]*[,!?….]*[\t \u00a0\u2800]*[—–-][\t \u00a0\u2800]*/u.exec(after);
 if(!lead)return null;
 const following=after.slice(lead[0].length);
 const clause=/^[^.!?;:\r\n]{1,140}/u.exec(following)?.[0];
 if(!clause)return null;
 const resume=/[,.!?…][\t \u00a0\u2800]*([—–])[\t \u00a0\u2800]+(?=[^\s\u2800«“„"])/u.exec(following);
 const quoted=/[.!?…][\t \u00a0\u2800]+(?:[—–][\t \u00a0\u2800]+)?(?=[«“„"])/u.exec(following);
 const immediate=resume&&resume.index<=clause.length,immediateQuoted=quoted&&quoted.index<=clause.length;
 const next=immediate&&immediateQuoted?(resume.index<quoted.index?resume:quoted):immediate?resume:immediateQuoted?quoted:null;
 if(!speechCue.test(next?following.slice(0,next.index):clause))return null;
 const offset=close+lead[0].length;
 return {resume:next===resume&&immediate?offset+resume.index+resume[0].indexOf(resume[1]):null,quotedResume:next===quoted&&immediateQuoted?offset+quoted.index+quoted[0].length:null};
}
function guillemetSpeech(s,start,close,attribution){
 const before=s.slice(Math.max(0,start-240),start),after=s.slice(close,close+240);
 if(/:[\s\u2800]*$/u.test(before)&&speechCue.test(before.split(/[.!?;\n]/u).at(-1)))return true;
 if(attribution)return true;
 return (start===0||/^[\s\u2800]*$/u.test(s.slice(0,start)))&&/^[\t \u00a0\u2800]*(?:[.!?…]+(?:\s|\u2800|$)|$)/u.test(after);
}
// If a continuation has one more explicit author attribution, stop before
// that author's dash. Never consume a different paragraph or line.
function bareSpeechEnd(s,start){
 const boundary=s.indexOf('\n',start),lineEnd=boundary<0?s.length:boundary;
 const line=s.slice(start,lineEnd);
 for(const m of line.matchAll(/[,!?…][\t \u00a0\u2800]*([—–])[\t \u00a0\u2800]+/gu)){
  const after=line.slice(m.index+m[0].length,m.index+m[0].length+140),clause=/^[^.!?;:\r\n]{1,140}/u.exec(after)?.[0];
  if(clause&&speechCue.test(clause.split(/[,][\t \u00a0\u2800]*[—–]/u)[0]))return start+m.index+1;
 }
 return lineEnd;
}
// Straight quotes have no distinct opening/closing glyph. Inside a speech
// span, a quote at a word's opening boundary can introduce a nested quotation.
// Keep the inner pair with its outer speech; never search across a line.
const straightOpening=(s,i)=>/[\s\u2800([{«“„:—–]/u.test(s[i-1]??'')&&/[\p{L}\p{N}«“„(…—–]/u.test(s[i+1]??'');
// An accidental space just inside a quoted label is common in typed
// dialogue. Recognize it only with a bounded inner phrase and a grammatical
// continuation; otherwise the ordinary closing quote keeps its meaning.
function paddedStraightOpening(s,i){
 const before=s.slice(Math.max(0,i-160),i);
 if(!/[\p{L}\p{N}][\t \u00a0\u2800]+$/u.test(before))return false;
 const after=s.slice(i+1,i+201);
 const inner=/^[\t \u00a0\u2800]+([\p{L}\p{N}][^"«»“”„.!?…;:\r\n<>\[\]{}*~]{0,150})"(?=[,;:?!…]|[\t \u00a0\u2800]+\p{Ll})/u.exec(after);
 if(!inner||speechCue.test(inner[1]))return false;
 // A capitalized sentence followed by an apparent new spaced quote can
 // instead be narration between replies. Require punctuation in that case.
 if(/^[\t \u00a0\u2800]/u.test(after[inner[0].length]??'')&&/^\p{Lu}/u.test(inner[1]))return false;
 return true;
}
function nestedStraightEnd(s,firstClose){
 const opens=i=>straightOpening(s,i)||paddedStraightOpening(s,i);
 if(!opens(firstClose))return {close:firstClose+1};
 let depth=2,i=firstClose+1;
 for(;i<s.length&&s[i]!=='\n'&&s[i]!=='\r';i++){
  if(s[i]!=='"')continue;
  if(opens(i))depth++;
  else if(--depth===0)return {close:i+1};
 }
 // Ambiguous/malformed input: retain the ordinary pair rather than consume
 // unrelated prose or a different line looking for another delimiter.
 return {close:firstClose+1,exhaustedUntil:i};
}
// Recover a fully closed speech with a hard line break (for example a
// quoted poem). Stay inside one Markdown paragraph; never borrow the opener
// of a new speech, bridge a blank line, or infer a missing closing quote.
function multilineSpeechEnd(s,start,opener,nextClose){
 const closer=({'"':'"','«':'»','“':'”','„':'“'})[opener];
 if(!closer)return null;
 // Remember the next closing glyph, including its absence, while scanning
 // forward. Malformed strings with many unmatched openers stay bounded.
 let at=nextClose.get(closer);
 if(at===undefined||at!==-1&&at<=start){at=s.indexOf(closer,start+1);nextClose.set(closer,at);}
 if(at<0||at-start>32768)return null;
 const body=s.slice(start+1,at+1);
 if(!/[\r\n]/u.test(body)||/\r?\n[\t \u00a0\u2800]*(?:\r?\n|["«“„])/u.test(body))return null;
 if(opener==='"'&&straightOpening(s,at))return null;
 return at+1;
}
// Some model replies close the previous speech normally, then omit only
// the opening glyph of a new turn on that same line. Recover a narrowly
// bounded residual spoken span, not arbitrary narrated prose. Require a
// complete preceding sentence, an unambiguous terminal closing glyph and
// a speaking cue (direct pronoun, question or short response).
const directTurnCue=/(?:^|[^\p{L}\p{N}])(?:я|мы|ты|вы|меня|мне|мной|нам|нас|тебе|тебя|тобой|вам|вас|мой|моя|моё|мои|наш|наша|наше|наши|твой|твоя|ваш|ваша|i|me|my|mine|we|us|our|ours|you|your|yours)(?![\p{L}\p{N}])/iu;
function omittedTurnOpener(s,from,previousClose){
 const closer=s[previousClose-1];
 if(!['"','»','”','“'].includes(closer)||!/[.!?…]/u.test(s[previousClose-2]??''))return null;
 const tail=s.slice(from,from+2048);
 const gap=/^[\t \u00a0\u2800]+/u.exec(tail)?.[0];
 if(!gap)return null;
 const start=from+gap.length,rest=tail.slice(gap.length),at=rest.indexOf(closer);
 if(at<2)return null;
 const body=rest.slice(0,at);
 if(!/^\p{Lu}/u.test(body)||!/[.!?…]$/u.test(body)||/["«»“”„\r\n<>\[\]{}\x60*~]/u.test(body))return null;
 if(!directTurnCue.test(body)&&!body.includes('?')&&!/^(?:Да|Нет|Ладно|Хорошо|Yes|No|Okay|Sure)[.!?…]+$/iu.test(body))return null;
 const end=start+at+1,after=s.slice(end,end+320);
 // The orphan closer must terminate the line or have its own explicit
 // author attribution. Never steal the opener of the next quoted phrase.
 const trailing=/^[\t \u00a0\u2800]*/u.exec(after)[0];
 if(end+trailing.length!==s.length&&!/^[\t \u00a0\u2800]*\r?\n/u.test(after)&&!speechAttribution(s,end))return null;
 return {start,end};
}
export function speechParts(s){
 const out=[],nextClose=new Map();let end=0,exhaustedUntil=0,quotedResume=null;
 // A complete Markdown span owns its contents: quotation marks inside an
 // italic thought must never split the span into separate dialogue blocks.
 // A quotation beginning outside a span still owns its inline formatting.
 const re=/(\x60[^\x60\n]*\x60|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|~~[^~]+~~)|«[^»\n]+»|“[^”\n]+”|„[^“\n]+“|"[^"\n]+"|(["«“„])/g;
 let hit;
 while((hit=re.exec(s))){
  if(hit.index<end||hit[1]!==undefined)continue;
  let close=hit.index+hit[0].length;
  if(hit[2]){
   close=multilineSpeechEnd(s,hit.index,hit[2],nextClose);
   if(close===null)continue;
  }
  if(!hit[2]&&hit[0].startsWith('"')&&close>exhaustedUntil){
   const nested=nestedStraightEnd(s,close-1);close=nested.close;
   if(nested.exhaustedUntil!==undefined)exhaustedUntil=nested.exhaustedUntil;
  }
  const attribution=speechAttribution(s,close);
  const linked=hit.index===quotedResume;
  if(hit[0].startsWith('«')&&!linked&&!guillemetSpeech(s,hit.index,close,attribution))continue;
  quotedResume=attribution?.quotedResume??null;
  if(hit.index>end)out.push({kind:'text',text:s.slice(end,hit.index)});
  const suffix=/^[\t \u00a0]*[,.!?;:…]+/u.exec(s.slice(close))?.[0]??'';
  end=close+suffix.length;
  out.push({kind:'speech',text:s.slice(hit.index,end)});
  const resume=attribution?.resume;
  if(Number.isInteger(resume)&&resume>end){
   const resumedEnd=bareSpeechEnd(s,resume);
   if(resumedEnd>resume){out.push({kind:'text',text:s.slice(end,resume)});out.push({kind:'speech',text:s.slice(resume,resumedEnd)});end=resumedEnd;}
  }else if(!attribution){
   const orphan=omittedTurnOpener(s,end,close);
   if(orphan){out.push({kind:'text',text:s.slice(end,orphan.start)});out.push({kind:'speech',text:s.slice(orphan.start,orphan.end)});end=orphan.end;}
  }
  re.lastIndex=end;
 }
 if(end<s.length)out.push({kind:'text',text:s.slice(end)});
 return out;
}

export function recapInlineTokens(s){
 // Match on the visible text rather than individual Markdown tokens: a model
 // may bold the whole transition, just its label, or split the tag across styles.
 const tokens=inlineTokens(displaySpaces(s).replace(/<\/?q(?:\s[^>]*)?>/gi,''));
 let offset=0;const spans=tokens.map(t=>{const span={...t,start:offset,end:offset+t.text.length};offset=span.end;return span});
 const plain=tokens.map(t=>t.text).join(''),out=[];let end=0;
 function emit(from,to){for(const t of spans){if(t.end<=from)continue;if(t.start>=to)break;const text=plain.slice(Math.max(from,t.start),Math.min(to,t.end));if(text)out.push({kind:t.kind,text})}}
 // Parenthetical prose must not swallow square-bracket transitions nested inside it.
 for(const m of plain.matchAll(/\[[^\]\r\n]{1,550}\]|\([^()[\]\r\n]{1,550}\)/g)){
  const body=m[0].slice(1,-1).trim();
  const label=body.split(/\s*[-–—:·]\s*/,1)[0].trim().toUpperCase().replace(/\s+/g,' ');
  const name=label.replace(/^(?:START|END) /,'').replace(/ (?:START|END)$/,'');
  if(!transitions.has(name)&&label!=='CORE ITEM')continue;
  // Models frequently wrap recap transitions in backticks. Only recognized
  // markers override code styling; ordinary inline code remains untouched.
  emit(end,m.index);out.push({kind:'bracket',text:m[0]});end=m.index+m[0].length;
 }
 emit(end,plain.length);return out;
}


// Deliberately limited legacy inline HTML. No browser HTML parser, attributes
// or arbitrary CSS are passed through. Unknown markup remains literal text.
export function legacyStyles(source){
 const out={};
 const color=/^(?:#[0-9a-f]{3,4}|#[0-9a-f]{6}|#[0-9a-f]{8}|(?:white|black|silver|gray|grey|ivory|transparent|red|gold|blue|green|purple|pink|orange|cyan|yellow|currentcolor))$/i;
 for(const part of String(source??'').slice(0,1024).split(';')){
  const i=part.indexOf(':');if(i<0)continue;const key=part.slice(0,i).trim().toLowerCase(),v=part.slice(i+1).trim();
  if(key==='color'&&color.test(v))out.color=v;
  if(key==='opacity'&&/^(?:0(?:\.\d{1,3})?|\.\d{1,3}|1(?:\.0{1,3})?)$/.test(v)&&Number(v)>=.2)out.opacity=v;
  if(key==='text-shadow'){
   const m=/^(-?\d{1,2}(?:\.\d{1,2})?(?:px)?)\s+(-?\d{1,2}(?:\.\d{1,2})?(?:px)?)\s+(\d{1,2}(?:\.\d{1,2})?(?:px)?)\s+(.+)$/i.exec(v);
   if(m&&color.test(m[4])&&m.slice(1,4).every(x=>Math.abs(parseFloat(x))<=12&&(/px$/i.test(x)||parseFloat(x)===0)))out.textShadow=v;
  }
  if(key==='font-style'&&/^(?:normal|italic)$/.test(v))out.fontStyle=v;
  if(key==='font-weight'&&/^(?:normal|bold|[1-7]00)$/.test(v))out.fontWeight=v;
  if(key==='text-decoration'&&/^(?:none|underline|line-through)$/.test(v))out.textDecoration=v;
 }
 return out;
}
export function legacyInlineTokens(source){
 const s=String(source??''),out=[];let end=0;
 const re=/\x60[^\x60\n]*\x60|<(?:br\s*\/?\s*|\/(?:span|b|strong|i|em|u|s|del|sub|sup|small|mark|q)\s*|(?:span|b|strong|i|em|u|s|del|sub|sup|small|mark|q)(?:\s+style\s*=\s*(?:"[^"]{0,1024}"|'[^']{0,1024}'))?\s*)>/gi;
 const stack=[];
 for(const m of s.matchAll(re)){
  if(m[0][0]==='\x60')continue;
  if(m.index>end)out.push({kind:'text',text:s.slice(end,m.index)});
  end=m.index+m[0].length;
  const tag=/^<(\/?)([a-z]+)/i.exec(m[0]),name=tag[2].toLowerCase();
  if(name==='br'){out.push({kind:'break'});continue}
  if(tag[1]){
   if(stack.at(-1)===name){stack.pop();out.push({kind:'close',name})}
   else out.push({kind:'text',text:m[0]});
   continue;
  }
  if(stack.length>=12){out.push({kind:'text',text:m[0]});continue}
  const style=/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[0]);
  stack.push(name);out.push({kind:'open',name,style:legacyStyles(style?.[1]??style?.[2])});
 }
 if(end<s.length)out.push({kind:'text',text:s.slice(end)});
 return out;
}

// Known technical blocks are excluded; unknown or malformed markup stays literal.
export function cleanCopy(source){
 const raw=String(source??'');
 const stripped=raw.replace(/<mobile_header\b(?:"[^"]*"|'[^']*'|[^'">])*\/\s*>/gi,'').replace(/<(en|statblock|sola_easel|reasoning|think)(?:\s[^>]*)?>[\s\S]*?<\/\1\s*>/gi,'').replace(/\[CURRENT POSES AND PHYSICAL CONTACT\][\s\S]*?\[\/CURRENT POSES AND PHYSICAL CONTACT\]/gi,'');
 const {parts}=splitMessage(stripped);return parts.filter(p=>p.kind==='prose'||p.kind==='paper'||p.kind==='transition').map(p=>p.kind==='transition'?'['+p.text+']':p.kind==='paper'?p.label+'\n'+p.text:p.text).join('\n\n').replace(/<\/?ru(?:\s[^>]*)?>/gi,'').trim();
}

/** Header-only dramatic interference. Match complete words / explicit stems; avoid matching ordinary "бой" inside "любой". */
export function headerGlitch(fields){
 if(!Array.isArray(fields))return false;
 const relevant=new Set(['weather','atmosphere','mood','emotion','emotional_state','state','tension','sensory_palette','senses','effect','effects','ambience','ambient','scene','status']);
 const words=/(?:^|[^\p{L}\p{N}])(?:глитч[а-яё]*|помех[а-яё]*|искажени[а-яё]*|сбой[а-яё]*|рассинхрон[а-яё]*|статика|статический\s+шум|мерцани[а-яё]*|стресс[а-яё]*|тревог[а-яё]*|тревож[а-яё]*|паник[а-яё]*|паническ[а-яё]*|шок[а-яё]*|ужас[а-яё]*|страх[а-яё]*|адреналин[а-яё]*|перегруз[а-яё]*|дезориентац[а-яё]*|диссоциац[а-яё]*|дереализац[а-яё]*|деперсонализац[а-яё]*|галлюцинац[а-яё]*|наваждени[а-яё]*|параной[а-яё]*|параноид[а-яё]*|срыв[а-яё]*|бой|боя|бою|боем|боев[а-яё]*|битв[а-яё]*|сражени[а-яё]*|схватк[а-яё]*|перестрелк[а-яё]*|обстрел[а-яё]*|взрыв[а-яё]*|засад[а-яё]*|погон[а-яё]*|нападени[а-яё]*|хаос[а-яё]*|агония|контузи[а-яё]*|лихорадк[а-яё]*|бред[а-яё]*|glitch(?:es|ing|y)?|interference|static|signal\s+loss|distortion|malfunction|flicker(?:ing)?|stress(?:ed|ful)?|anxiety|anxious|panic(?:ked|king)?|shock(?:ed)?|terror|horror|fear|adrenaline|overload|disorientation|disoriented|dissociation|derealization|depersonalization|hallucination[s]?|paranoia|paranoid|breakdown|combat|battle|fighting|fight|skirmish|gunfire|shootout|shelling|explosion[s]?|ambush|pursuit|attack[s]?|chaos|agony|concussion|delirium)(?=$|[^\p{L}\p{N}])/iu;
 return fields.some(pair=>Array.isArray(pair)&&relevant.has(String(pair[0]).toLowerCase())&&String(pair[1]??'').slice(0,1000).split(/[·;,\n]/u).some(part=>{const s=displaySpaces(part).trim();return !/^(?:без|нет|никак[а-яё]*|no|without|not|absence of)\s+/iu.test(s)&&words.test(s)}));
}

const originalHeaderPatterns={"embers":"embers|ash|ashes|sparks|flames|campfire|bonfire|inferno|burning|blaze|искры|искр|пепел|пепла|пламя|костер|костёр|костра|пожар|угли|углей|очаг[а-яё]*|камин[а-яё]*|жаровн[а-яё]*|угольк[а-яё]*|тлеющ[а-яё]*|зол[а-яё]*|hearth|fireplace|coals|glowing coals|smouldering|smoldering","petals":"sakura|cherry blossom|cherry blossoms|pink petals|сакур[а-я]+|лепестк[а-я]+ сакуры|лепестки|cherry blossom petals","leaves":"autumn leaves|fallen leaves|falling leaves|maple leaves|momiji|осенние листья|листопад|кленовые листья|момидзи|кленов[а-яё]* лист[а-яё]*|кл[её]нов[а-яё]* лист[а-яё]*|fall foliage","sun":"sunbeams|sunrays|golden rays|shafts of light|morning sun|sunlight|солнечные лучи|лучи солнца|солнечный свет|солнечно","fireflies":"fireflies|firefly|glowworms|светляч[а-я]+","frost":"frost|frosty|frosted|hoarfrost|rime|ice crystals|frost patterns|иней|инея|инеем|инее|изморозь|изморози|изморозью|морозные узоры|ледяные узоры","vhs":"vhs|retro film|film grain|old film|старая пл[её]нка|пл[её]ночное зерно|видеокассет[а-яё]*"};
const originalWeatherRegex=Object.fromEntries(Object.entries(originalHeaderPatterns).map(([k,v])=>[k,new RegExp('(?:^|[^\\p{L}\\p{N}])(?:'+v+')(?=$|[^\\p{L}\\p{N}])','iu')]));
const atmospherePatterns={
 moonveil:/лунн[а-яё]*\s+(?:свет[а-яё]*|луч[а-яё]*|ноч[а-яё]*|сияни[а-яё]*|дорожк[а-яё]*|вуал[а-яё]*)|moonlight|moonlit|lunar glow|moonveil|🌙/iu,
 aurora:/северн[а-яё]*\s+сияни[а-яё]*|полярн[а-яё]*\s+сияни[а-яё]*|aurora|northern lights/iu,
 tempest:/гроза|гроз[а-яё]*\s+(?:неб[а-яё]*|туч[а-яё]*|облак[а-яё]*)|молни[а-яё]*|thunderstorm|lightning|⛈/iu,
 rainveil:/дожд[а-яё]*\s+(?:за стеклом|за окном|по стеклу)|капл[а-яё]*\s+(?:на стекле|на окне|по стеклу)|rain on (?:the )?(?:window|glass)|rainveil|raindrops on glass/iu,
 sylph:/пушинк[а-яё]*|одуванчик[а-яё]*|тополин[а-яё]*\s+пух|летн[а-яё]*\s+(?:ветер|ветерок)|dandelion|floating seeds|summer breeze|sylph/iu,
 surf:/(?:^|[^\p{L}\p{N}])(?:прибой|прибо[яюе]|прибоем|морск[а-яё]*\s+(?:волн[а-яё]*|пен[а-яё]*|вет[её]р[а-яё]*|бриз[а-яё]*|берег[а-яё]*|побережь[а-яё]*|брызг[а-яё]*)|бел[а-яё]*\s+греб[а-яё]*\s+волн[а-яё]*|океанск[а-яё]*\s+волн[а-яё]*|сол[её]н[а-яё]*\s+(?:брызг[а-яё]*|пен[а-яё]*)|sea\s+(?:foam|spray|breeze|waves?)|ocean\s+(?:surf|waves?|foam)|breaking waves|shorebreak|sea surf|surf|salt(?:y)? foam)(?![\p{L}\p{N}])/iu,
 abyss:/подводн[а-яё]*|под водой|толщ[а-яё]*\s+воды|underwater|submerged|water caustics/iu,
 dust:/золот[а-яё]*\s+пыл[а-яё]*|пыл[а-яё]*\s+в луч[а-яё]*|пылинк[а-яё]*|пыльн[а-яё]*\s+луч[а-яё]*|golden dust|dust motes|dust in (?:the )?light/iu,
 vesper:/свеч[а-яё]*|подсвечник[а-яё]*|candle(?:light|s)?|vesper/iu,
 arcana:/магическ[а-яё]*\s+(?:взвес[а-яё]*|частиц[а-яё]*|искр[а-яё]*|пыл[а-яё]*|сияни[а-яё]*)|волшебн[а-яё]*\s+(?:пыл[а-яё]*|искр[а-яё]*)|магия в воздухе|magical (?:dust|particles|sparks)|arcane motes/iu,
 ashen:/пепельн[а-яё]*\s+(?:пелен[а-яё]*|дожд[а-яё]*|дымк[а-яё]*)|падающ[а-яё]*\s+пепел|хлопь[а-яё]*\s+пепла|пепел падает|falling ash|ashfall|ashen veil/iu,
 rosarium:/лепестк[а-яё]*\s+роз|розов[а-яё]*\s+лепестк[а-яё]*|rose petals|rosarium/iu,
 sirocco:/песчан[а-яё]*\s+(?:бур[а-яё]*|ветер|дымк[а-яё]*)|песок в воздухе|sandstorm|sand wind|sirocco/iu,
 stars:/зв[её]здн[а-яё]*\s+(?:ноч[а-яё]*|неб[а-яё]*)|мерцани[а-яё]*\s+зв[её]зд|starry (?:night|sky)|twinkling stars|starlit sky/iu
};
// Moon Garden combines the guardian's visual with narrative season and light.
// Date/season are story fields, not the reader's device date or location name.
const gardenSummer=/(?:^|[^\p{L}])(?:лето|лета|летом|летн[а-яё]*|summer(?:time)?|май|мая|мае|майск[а-яё]*|июн[а-яё]*|июл[а-яё]*|авг[а-яё]*|june|jun|july|jul|august|aug)(?![\p{L}])/iu;
const gardenMay=/(?:^|[^\p{L}])(?:may)(?![\p{L}])/iu;
const gardenDate=/(?:^|[^\d])(?:\d{4}[-/.]0?[5-8][-/.]\d{1,2}|\d{1,2}\.0?[5-8](?:\.\d{2,4})?)(?![\d])/u;
const gardenMoon=/(?:^|[^\p{L}])(?:лун(?:а|ы|е|у|ой|ою)|лунн[а-яё]*|месяц\s+в\s+небе|лунный\s+серп|moon|moonlight|moonlit|lunar\s+(?:glow|light|night|halo)|crescent\s+moon)(?![\p{L}])|[☾☽🌙🌕🌖🌗🌘🌒🌓🌔]/iu;
const gardenNight=/(?:^|[^\p{L}])(?:ночь|ночи|ночью|ночн[а-яё]*|полуноч[а-яё]*|вечер[а-яё]*|сумер[а-яё]*|закат[а-яё]*|после\s+заката|night(?:time|fall)?|midnight|evening|twilight|dusk|sunset|after\s+dark|blue\s+hour)(?![\p{L}])/iu;
const gardenNoMoon=/(?:^|[^\p{L}])(?:безлун[а-яё]*|новолуни[а-яё]*|moonless|new\s+moon|(?:без|нет|no|without)\s+(?:[\p{L}-]+\s+){0,2}(?:луны|лунн[а-яё]*\s+свет[а-яё]*|moon(?:light)?)|лун[а-яё]*\s+(?:не\s+видно|скрыт[а-яё]*|скрылась|за\s+тучами)|moon\s+(?:is\s+)?(?:hidden|not\s+visible|obscured|behind\s+(?:the\s+)?clouds))(?![\p{L}])/iu;
function moonGardenCue(fields,{daytime,night,twilight,clockNight,clockTwilight,explicitSun,weather}){
 const inputs=fields.filter(([k])=>['date','season','time','time_of_day','weather','atmosphere','ambience','ambient','sensory_palette','senses','effect','effects'].includes(k.toLowerCase())).map(([k,v])=>[k.toLowerCase(),displaySpaces(v).normalize('NFC').slice(0,1000)]);
 const hasSeason=inputs.some(([k,v])=>gardenSummer.test(v)||(['date','season'].includes(k)&&(gardenMay.test(v)||gardenDate.test(v)))||/\b(?:in|during|late|early) may\b|\bmay (?:night|evening|dusk|twilight)\b/iu.test(v));
 if(!hasSeason||daytime||explicitSun)return false;
 const palette=inputs.filter(([k])=>!['date','season'].includes(k)).map(([,v])=>v);
 if(palette.some(v=>gardenNoMoon.test(v)))return false;
 const explicit=palette.some(v=>gardenMoon.test(v));
 const festivalNight=fields.some(([k,v])=>k.toLowerCase()==='location'&&/(?:^|[^\p{L}])(?:ханами|hanami|ярмарк[а-яё]*|праздник[а-яё]*|фестивал[а-яё]*|festival[s]?|fair|fairs|night\s+market)(?![\p{L}])/iu.test(displaySpaces(v))&&gardenNight.test(displaySpaces(v)));
 const dim=night||twilight||clockNight||clockTwilight||palette.some(v=>gardenNight.test(v))||festivalNight;
 // Do not invent moonlight in an explicitly rainy/snowy or clouded scene.
 // Actual moon wording may coexist with precipitation; that layer remains eligible.
 const obscured=['rain','snow'].includes(weather)||palette.some(overcastWeather)||palette.some(v=>/плотн[а-яё]*\s+туч[а-яё]*|сплошн[а-яё]*\s+облачност[а-яё]*|пасмурно|гроза|overcast|thunderstorm|heavy\s+clouds/iu.test(v));
 return explicit||(dim&&!obscured);
}

export function headerEffects(fields){
 if(!Array.isArray(fields))return [];
 const relevant=new Set(['weather','atmosphere','location','ambience','ambient','sensory_palette','senses','effect','effects']);
 const values=fields.filter(([k])=>relevant.has(k.toLowerCase())).flatMap(([,v])=>displaySpaces(v).slice(0,1000).split(/[·;,\n]/u)).map(v=>v.trim()).filter(v=>! /^(?:без|нет|no|without|not)\s+/iu.test(v));
 const weatherText=fields.find(([k])=>k.toLowerCase()==='weather')?.[1],weather=headerWeather(weatherText);
 const solarFields=fields.filter(([k])=>relevant.has(k.toLowerCase())&&k.toLowerCase()!=='location').map(([k,v])=>solarState(v,{weather:k.toLowerCase()==='weather'}));
 // At twilight, a weather pictogram (or generic golden light) is not proof
 // of direct sunshine. Explicit narrative time takes precedence over the clock.
 const times=fields.filter(([k])=>['time','time_of_day'].includes(k.toLowerCase())).map(([,v])=>displaySpaces(v).normalize('NFC'));
 const night=times.some(v=>/(?:^|[^\p{L}])(?:ночь|ночью|ночн[а-яё]*|полночь|полуноч[а-яё]*|night(?:time)?|midnight)(?![\p{L}])/iu.test(v));
 const twilight=times.some(v=>/(?:^|[^\p{L}])(?:вечер[а-яё]*|сумер[а-яё]*|рассвет[а-яё]*|закат[а-яё]*|заря|заре|восход[а-яё]*|evening|twilight|dusk|dawn|sunrise|sunset)(?![\p{L}])/iu.test(v));
 const daytime=times.some(v=>/(?:^|[^\p{L}])(?:утро|утром|утренн[а-яё]*|день|днём|днем|дневн[а-яё]*|полдень|morning|daytime|day|noon|afternoon)(?![\p{L}])/iu.test(v));
 const clock=times.map(v=>v.match(/(?:^|[^\d])([01]?\d|2[0-3]):[0-5]\d(?!\d)/u)).find(Boolean);
 const hour=clock?Number(clock[1]):null;
 const clockNight=!daytime&&!twilight&&hour!==null&&(hour<5||hour>=22);
 const clockTwilight=!daytime&&hour!==null&&(hour<7||hour>=18);
 const explicitSun=fields.some(([k,v])=>relevant.has(k.toLowerCase())&&k.toLowerCase()!=='location'&&/(?:^|[^\p{L}])(?:солнечно|солнечн[а-яё]*\s+(?:луч[а-яё]*|свет[а-яё]*|сияни[а-яё]*|блик[а-яё]*|день|погода|утро)|луч[а-яё]*\s+солнца|(?:закатн[а-яё]*|рассветн[а-яё]*|вечерн[а-яё]*|утренн[а-яё]*)\s+солнце|солнце\s+(?:светит|сияет|пригревает|взошло|восходит|пробивается|выглянуло|выглядывает|садится)|sunny|sunlight|sunbeams?|sunrays?|sun rays?|(?:morning|evening|setting|rising) sun|sun\s+(?:shines|shining|rises|rose|breaks through|is setting|sets))(?![\p{L}])/iu.test(displaySpaces(v)));
 const solar=(!overcastWeather(weatherText)||explicitSun)&&!night&&!clockNight&&!times.some(v=>solarAbsent.some(re=>re.test(v)))&&!solarFields.includes(-1)&&((twilight||clockTwilight)?explicitSun:solarFields.includes(1));
 const garden=moonGardenCue(fields,{daytime,night,twilight,clockNight,clockTwilight,explicitSun,weather});
 const marineContext=values.join(' · ');
 // Unqualified shores and beach textures are intentional visual cues. Explicit
 // inland, desert or underwater context takes precedence over ambiguous sand.
 const inland=/(?:^|[^\p{L}\p{N}])(?:рек[аиуеой]|реки|речн[а-яё]*|оз[её]р[а-яё]*|пруд[а-яё]*|болот[а-яё]*|аквариум[а-яё]*|пустын[а-яё]*|бархан[а-яё]*|дюн[а-яё]*|песчан[а-яё]*\s+бур[а-яё]*|river|lake|pond|swamp|aquarium|desert|sandstorm)(?![\p{L}\p{N}])/iu.test(marineContext);
 const underwater=values.some(v=>atmospherePatterns.abyss.test(v));
 const explicitSurf=values.some(v=>atmospherePatterns.surf.test(v));
 const shorePalette=/(?:^|[^\p{L}\p{N}])(?:берег[а-яё]*|прибреж[а-яё]*|побереж[а-яё]*|пляж[а-яё]*|песок|песк[а-яё]+|водоросл[а-яё]*|мокр[а-яё]*\s+(?:кам[её]н[а-яё]*|камн[а-яё]*|гальк[а-яё]*)|shore|shores|shoreline|coast|coastal|beach|beaches|sand|seaweed|kelp|wet\s+(?:stones?|rocks?|pebbles|shingle))(?![\p{L}\p{N}])/iu.test(marineContext);
 const matches=k=>k==='moongarden'?garden:k==='moonveil'&&garden?false:k==='surf'?!underwater&&(explicitSurf||(!inland&&shorePalette)):values.some(v=>atmospherePatterns[k]?.test(v));
 const old=k=>values.some(v=>originalWeatherRegex[k]?.test(v));
 const out=[];const add=k=>{if(k&&!out.includes(k)&&out.length<2)out.push(k)};
 const specific=['tempest','rainveil','aurora','sirocco','ashen','abyss','surf','moongarden','moonveil','stars','sylph'].find(matches);
 const stopped=values.some(v=>/огонь погас|кост[её]р потух|fire went out|flames died|extinguished/iu.test(v));
 const melted=values.some(v=>/иней растаял|иней исчез|frost melted|frost vanished/iu.test(v));
 // "зол..." used to match golden objects as well as ash; match only actual ash forms.
 const hearth=values.some(v=>originalWeatherRegex.embers.test(v.replace(/золот[а-яё]*/giu,''))&&!atmospherePatterns.ashen.test(v)&&!atmospherePatterns.arcana.test(v))&&!stopped;
 if(hearth)add('embers');
 if((old('frost')||headerIce(fields))&&!melted)add('frost');
 if(specific)add(specific);
 const meteor=values.some(v=>/зв[её]здопад|метеорн[а-яё]*\s+(?:дожд|поток)|падающ[а-яё]*\s+зв[её]зд|starfall|shooting stars?|falling stars?|meteor shower|🌠/iu.test(v));
 if(meteor)add('starfall');
 if(weather&&(weather!=='sun'||solar)&&!(weather==='rain'&&['tempest','rainveil'].some(k=>out.includes(k)))&&!(weather==='embers'&&matches('ashen'))&&!(weather==='starfall'&&matches('stars')&&!meteor)&&!(weather==='fog'&&['sirocco','ashen'].some(k=>out.includes(k))))add(weather);
 if(garden)add('moongarden');
 for(const k of ['surf','vesper','dust','arcana','rosarium','sylph','moonveil','stars','aurora','abyss','rainveil','tempest','ashen','sirocco'])if(matches(k)&&!(k==='rainveil'&&out.includes('tempest'))&&!(k==='vesper'&&out.includes('embers')))add(k);
 for(const k of ['leaves','petals','fireflies','sun','vhs'])if((k==='sun'?solar:old(k))&&!(k==='petals'&&(out.includes('rosarium')||out.includes('moongarden'))))add(k);
 if(!out.length&&values.some(headerStarfall))add('starfall');
 return out;
}
export function headerEffect(fields){return headerEffects(fields)[0]||''}
export function headerDisplayField(key,value){const k=key.toLowerCase();if(k==='inside'||k==='indoor')return 'I: '+value;if(k==='outside'||k==='outdoor')return 'O: '+value;if(k==='atmosphere'||['location','time','date','weather'].includes(k))return value;return key+' · '+value}
