import seedrandom from './vendor/seedrandom.cjs';
// SillyTavern c96a1d0: getStringHash (cyrb53), pick seed composition.
export function referenceHash(text,seed=0){
 if(typeof text!=='string')return 0;
 let h1=0xdeadbeef^seed,h2=0x41c6ce57^seed;
 for(let i=0;i<text.length;i++){const ch=text.charCodeAt(i);h1=Math.imul(h1^ch,2654435761);h2=Math.imul(h2^ch,1597334677)}
 h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);
 h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);
 return 4294967296*(2097151&h2)+(h1>>>0);
}
export function referencePickIndex(size,chatHash,contentHash,offset,reroll=null){
 if(!Number.isSafeInteger(size)||size<1)return -1;
 return Math.floor(seedrandom(String(referenceHash([chatHash,contentHash,offset,reroll||null].filter(x=>x!==null).join('-'))))()*size);
}
export function requestRandom(seed){return seedrandom(String(seed))()}
