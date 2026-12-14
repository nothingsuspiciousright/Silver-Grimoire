// Transport-only display encoding. Never mutate stored narrative or hashes.
export const plainDisplaySpaces=text=>text.replace(/\u2800/gu,' ');
export const auxiliaryData=value=>plainDisplaySpaces(JSON.stringify(value));
export const DISPLAY_SPACE_SOURCE_RULE=' Source packets use ordinary ASCII spaces instead of U+2800 display blanks. Copy exact supplied wording and punctuation with ordinary spaces; the application restores verifiable original quotations. Do not invent quotes or change other characters.';

// U+2800 and U+0020 each occupy one UTF-16 code unit. Preserve offsets.
// Exact quotations remain valid; reject ambiguous normalized spellings.
export function restoreDisplayQuote(source,quote,{normalized=false}={}){
 if(typeof source!=='string'||typeof quote!=='string'||!quote.trim())return null;
 const exact=source.includes(quote);
 if(exact&&(!normalized||quote.includes('\u2800')||!source.includes('\u2800')))return quote;
 const full=plainDisplaySpaces(source),needle=plainDisplaySpaces(quote);
 const at=full.indexOf(needle);
 if(at<0)return null;
 const restored=source.slice(at,at+needle.length);
 let next=full.indexOf(needle,at+1);
 if(!exact&&next>=0)return null;
 while(next>=0){
  if(source.slice(next,next+needle.length)!==restored)return null;
  next=full.indexOf(needle,next+1);
 }
 return restored;
}
