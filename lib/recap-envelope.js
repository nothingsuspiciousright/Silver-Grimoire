// A recap is usable only when there is exactly one complete, unambiguous envelope.
export function recapEnvelope(text){
 if(typeof text!=='string')return null;
 const tags=[...text.matchAll(/<en(?:\s[^>]*)?>|<\/en\s*>/gi)];
 if(tags.length!==2||!/^<en(?:\s[^>]*)?>$/i.test(tags[0][0])||!/^<\/en\s*>$/i.test(tags[1][0]))return null;
 const start=tags[0].index,end=tags[1].index+tags[1][0].length;
 let body=text.slice(start+tags[0][0].length,tags[1].index).trim();
 const fold=/^<details(?:\s[^>]*)?>\s*(?:<summary(?:\s[^>]*)?>[\s\S]*?<\/summary>)?([\s\S]*?)<\/details>$/i.exec(body);
 if(fold)body=fold[1].trim();
 if(!body||/<\/?(?:en|details|summary)\b/i.test(body))return null;
 return {wrapper:text.slice(start,end),text:body};
}
