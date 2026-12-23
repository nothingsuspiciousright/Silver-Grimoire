// Only recognize a single, genuinely open recap after a closed narrative.
// A malformed composite is not a safe continuation target.
export function openRecapContinuation(text){
 if(typeof text!=='string')return false;
 const ru=[...text.matchAll(/<\/?ru\b[^>]*>/giu)],en=[...text.matchAll(/<\/?en\b[^>]*>/giu)];
 return ru.length===2&&/^<ru\b/i.test(ru[0][0])&&/^<\/ru\s*>$/i.test(ru[1][0])&&en.length===1&&/^<en\b/i.test(en[0][0])&&en[0].index>ru[1].index;
}
export function restartedRecapContinuation(before,fragment){
 return openRecapContinuation(before)&&/<(?:mobile_header|ru|en)\b[^>]*>/iu.test(fragment);
}
