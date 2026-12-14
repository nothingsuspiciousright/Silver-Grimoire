// Content-free observations only. No validation, repair, provider calls or retry.
// Both known formats (separate pose block and embedded statblocks) are supported.
// Without RP markers, do not infer that a particular structure was required.
export function observedStructure(value){
 if(typeof value!=='string')return null;
 const tags=[...value.matchAll(/<\/?(?:ru|en)>|<details\b[^>]*>|<\/details>|\[\/?CURRENT POSES AND PHYSICAL CONTACT\]|<\/?statblock>/g)];
 const counts={};for(const m of tags){const tag=m[0].startsWith('<details')?'<details>':m[0];counts[tag]=(counts[tag]??0)+1;}
 const pairs=[['<ru>','</ru>'],['<en>','</en>'],['<details>','</details>'],['[CURRENT POSES AND PHYSICAL CONTACT]','[/CURRENT POSES AND PHYSICAL CONTACT]'],['<statblock>','</statblock>']];
 const missing=[],malformed=[],stack=[];
 const opening=new Map(pairs),closing=new Map(pairs.map(([a,b])=>[b,a]));
 for(const m of tags){const tag=m[0].startsWith('<details')?'<details>':m[0];if(opening.has(tag))stack.push(tag);else if(stack.at(-1)===closing.get(tag))stack.pop();else malformed.push(tag);}
 for(const tag of stack)missing.push(opening.get(tag));
 const tagged=!!(counts['<ru>']||counts['</ru>']||counts['<en>']||counts['</en>']||/<mobile_header\b/i.test(value));
 if(!tagged)return {status:'not-tagged',missing:[],malformed:[]};
 for(const [a,b] of pairs.slice(0,2)){if(!counts[a])missing.push(a);if(!counts[b]&&!missing.includes(b))missing.push(b);if((counts[a]??0)>1||(counts[b]??0)>1)malformed.push(a+' repeated');}
 const ruEnd=value.indexOf('</ru>'),enStart=value.indexOf('<en>');
 if(ruEnd>=0&&enStart>=0&&enStart<ruEnd)malformed.push('recap-before-ru-end');
 const recap=/<en>([\s\S]*?)<\/en>/.exec(value);
 const emptyRecap=!!recap&&!recap[1].replace(/<summary\b[^>]*>[\s\S]*?<\/summary>/gi,'').replace(/<[^>]*>/g,'').replace(/[\s\u2800]/gu,'');
 if(emptyRecap)missing.push('recap text');
 return {status:malformed.length?'malformed':missing.length?'incomplete':'complete',missing:[...new Set(missing)],malformed:[...new Set(malformed)]};
}
export function responseShape(value){
 if(typeof value!=='string')return null;
 return {chars:value.length,header:/<mobile_header\b/i.test(value),ruOpen:value.includes('<ru>'),ruClose:value.includes('</ru>'),poseOpen:value.includes('[CURRENT POSES AND PHYSICAL CONTACT]'),poseClose:value.includes('[/CURRENT POSES AND PHYSICAL CONTACT]'),recapOpen:value.includes('<en>'),recapClose:value.includes('</en>'),detailsClose:value.includes('</details>'),structure:observedStructure(value)};
}
