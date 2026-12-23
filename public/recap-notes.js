// Pure projections. Keep original bytes for raw view, swipe hashes and evidence.
// An unfinished reserved comment is invisible even during streaming.
export function stripMemoryNotes(text){
 if(typeof text!=='string'||!text.includes('<!--'))return text;
 return text.replace(/<!--[\s\u2800]*SC_MEMORY\b[\s\S]*?(?:-->|$)/giu,'');
}

// Only standalone technical lines inside a recap. Never remove matching words
// from the story, quoted dialogue or ordinary sentences in the summary.
const marker=/^(?:(?:ECHO|NOMINA|PROFILE)\s*:?\s*\{|(?:HIDDEN|INTERIOR)\s*[\[(]|(?:RESIDUE|UNRESOLVED|UPDATE)\s*\[|UPDATE\s*:)/iu;
export function isRecapNote(line){
 return marker.test(line.replace(/\u2800/g,' ').trimStart());
}
export function literaryRecap(text){
 if(!/(?:ECHO|NOMINA|PROFILE|HIDDEN|INTERIOR|RESIDUE|UNRESOLVED|UPDATE)/iu.test(text))return text;
 // The first line may begin directly after </summary> and the last one
 // can share a line with </details>. Preserve styled folds in rich views.
 const open=/^\s*<details\b[^>]*>\s*(?:<summary\b[^>]*>[\s\S]*?<\/summary\s*>)?/iu.exec(text)?.[0]??'';
 const close=/<\/details\s*>\s*$/iu.exec(text)?.[0]??'';
 return open+text.slice(open.length,text.length-close.length).split('\n').filter(line=>!isRecapNote(line)).join('\n')+close;
}
