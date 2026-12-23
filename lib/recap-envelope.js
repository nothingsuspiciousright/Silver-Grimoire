import {isRecapNote,stripMemoryNotes} from '../public/recap-notes.js';

// SC_WORLD_DELTA must stay immediately adjacent to <en> for World Pulse.
// A note block is accepted only on the same complete turn, outside the story.
const startNote=/<!--[\s\u2800]*SC_MEMORY\b/giu;
function readNotes(text,start,end){
 const markers=[...text.matchAll(startNote)];
 if(!markers.length)return {};
 const invalid={noteError:'recap-notes'};
 const at=markers[0].index,bodyAt=at+markers[0][0].length,close=text.indexOf('-->',bodyAt);
 if(markers.length!==1||text.slice(end).trim()||close<0||close+3>start||close-bodyAt>32768)return invalid;
 const before=text.slice(0,at),after=text.slice(close+3,start).trim();
 const ru=[...before.matchAll(/<\/?ru\b[^>]*>/giu)];
 if(!before.trim()||before.includes('<!--SC_WORLD_DELTA'))return invalid;
 if(ru.length&&(ru.length!==2||!/^<ru\b/iu.test(ru[0][0])||!/^<\/ru\s*>/iu.test(ru[1][0])))return invalid;
 if(after&&(!/^<!--SC_WORLD_DELTA\s/u.test(after)||after.indexOf('-->')!==after.length-3))return invalid;
 const notes=text.slice(bodyAt,close).replace(/^[\s\u2800]+|[\s\u2800]+$/gu,'');
 if(!notes||notes.includes('<!--')||notes.split(/\r?\n/u).some(line=>/[^\s\u2800]/u.test(line)&&!isRecapNote(line)))return invalid;
 return {notes,noteBlock:text.slice(at,close+3)};
}

// Legacy inline records keep their exact lines, including the line numbers
// used in saved Psyche ledgers. During a format transition prefer the block.
export function annotationLines(recap){
 const old=recap.text.split(/\r?\n/u);
 if(!recap.notes)return old;
 const lines=recap.notes.split(/\r?\n/u);
 const key=line=>line.replace(/\u2800/g,' ').trim();
 const seen=new Set(lines.map(key));
 return lines.concat(old.filter(line=>!seen.has(key(line))));
}

// A recap is usable only when there is exactly one complete, unambiguous envelope.
export function recapEnvelope(text){
 if(typeof text!=='string')return null;
 const tags=[...text.matchAll(/<en(?:\s[^>]*)?>|<\/en\s*>/gi)];
 if(tags.length!==2||!/^<en(?:\s[^>]*)?>$/i.test(tags[0][0])||!/^<\/en\s*>$/i.test(tags[1][0]))return null;
 const start=tags[0].index,end=tags[1].index+tags[1][0].length;
 let body=stripMemoryNotes(text.slice(start+tags[0][0].length,tags[1].index)).trim();
 const fold=/^<details(?:\s[^>]*)?>\s*(?:<summary(?:\s[^>]*)?>[\s\S]*?<\/summary>)?([\s\S]*?)<\/details>$/i.exec(body);
 if(fold)body=fold[1].trim();
 if(!body||/<\/?(?:en|details|summary)\b/i.test(body))return null;
 return {wrapper:text.slice(start,end),text:body,...readNotes(text,start,end)};
}
