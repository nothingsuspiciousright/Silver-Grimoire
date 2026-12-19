// A single model-facing contract for Chronicle appendices and extraction.
// These are proposals. Source checks and review still happen in evidence-core.
export const CATEGORIES=['event','relationship','obligation','object','secret','world','location','time','weather','atmosphere','scene','condition','quote','divergence','other'];
export const SCOPES=['current','flashback','dream','meanwhile','interlude','alternate','unknown'];
export const NAME_SHAPE=JSON.stringify({message:1,en:'English name',ru:'Russian name',quote:'exact English hint',ruQuote:'exact Russian hint'});
export const QUESTION_SHAPE=JSON.stringify({message:1,text:'What happened to <subject>?'});
export function candidateRules(mode,{entities=false}={}){
 const genesis=mode!=='anima',anima=mode!=='genesis';
 return [
  'Use exactly these field names. Replace all placeholders. One item = one sourced claim. No markdown or extra labels inside text.',
  JSON.stringify({kind:genesis?'genesis':'anima',message:1,quote:'exact contiguous source words',text:'one assertion',category:genesis?'event':'condition',scope:'current',slot:genesis?'':'condition:subject:state',due:'',hidden:false,knows:[]}),
  'kind '+(mode==='both'?'genesis or anima':mode)+'. category '+CATEGORIES.join('/')+'. scope '+SCOPES.join('/')+'. Use supplied message numbers. Keep quote in its exact original language, punctuation and supplied spacing. Never translate, correct or summarize a quote.',
  'Write text in concise English. Start with the exact named subject, then one predicate and its object or context. Keep negation, time and uncertainty. No invented motives, pronoun-only subjects or automatic conclusions.',
  'Use the matching text template below. Replace brackets with evidence only. Omit unsupported optional details. For both layers use due for the literal deadline or "".',
  genesis&&'Genesis slot="". event: "<actor> <past action> <target/outcome>." relationship: "<parties> <established change>." object: "<item> <past transfer/change> <parties>." obligation: "<obligor> <promised/fulfilled/cancelled> <duty> for <beneficiary>." world/secret/other: "<subject> <established fact>." divergence: "<actor> <decisive change> <consequence>." quote: "<speaker> → <addressee or unknown>: <occasion>; significance: <significance>" Actual dialogue goes in quote.',
  anima&&'Anima: "<subject> <last established state> <counterpart or context>." Reuse the exact slot for the same state and audience. New slots: condition:<subject>:<state>, relationship:<parties>:<aspect>, world:<subject>:<state>, object:<item>:<facet>, obligation:<obligor>:<duty>. obligation: "<obligor> <owes/fulfilled/cancelled> <duty> for <beneficiary>." One facet per object. Psychology: "<named NPC> <felt/decided/believed> <specific content>." Only lasting states with original evidence. Use category condition, scope current, hidden:true, slot condition:psyche:<owner-key>:<state-key>.',
  'Public hidden:false ALWAYS has knows:[]. Restricted hidden:true lists only supported knowers, or [] when uncertain. Never list mere witnesses. Optional sourceMode: recounted/belief/reported. An account spoken now has scope current. Preserve the speaker and reporting verb. Optional support:[{message,quote}] uses up to seven distinct earlier sources for that same claim, latest primary.',
  'Questions '+QUESTION_SHAPE+': one explicit unresolved question about a named subject, never an assertion.',
  entities&&'Public entity only: kind entity, message, quote, en, ru, aliases_en, aliases_ru, scope current, category other, hidden false, knows []. Never invent a translation or merge identities.'
 ].filter(Boolean).join('\n');
}

const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const has=(o,k)=>Object.hasOwn(o,k);
function fields(value,aliases){
 if(!record(value))throw Error('object');
 const result={...value};
 for(const [from,to] of Object.entries(aliases)){
  if(!has(result,from))continue;
  if(has(result,to)&&JSON.stringify(result[to])!==JSON.stringify(result[from]))throw Error('conflicting '+to);
  result[to]=result[from];delete result[from];
 }
 return result;
}
const refKeys={message_id:'message',messageId:'message',messageNumber:'message',sourceMessage:'message',source_message:'message'};
const quoteKeys={...refKeys,sourceQuote:'quote',source_quote:'quote'};
const factKeys={...quoteKeys,layer:'kind',type:'kind',statement:'text',assertion:'text',source_mode:'sourceMode',stateKey:'slot',state_key:'slot',isHidden:'hidden',is_hidden:'hidden',private:'hidden',knownBy:'knows',known_by:'knows',deadline:'due'};
const allowed=new Set(['kind','message','quote','text','category','scope','sourceMode','slot','due','hidden','knows','support','resonance','en','ru','aliases_en','aliases_ru']);
const number=n=>typeof n==='string'&&/^(?:#|m)?[1-9]\d{0,8}$/i.test(n.trim())?Number(n.trim().replace(/^[#m]/i,'')):n;
const label=s=>typeof s==='string'?s.trim().toLowerCase():s;
const alias=(v,map)=>typeof v==='string'&&has(map,v)?map[v]:v;
const kindOf=v=>alias(label(v),{fact:'genesis',state:'anima'});
const filled=x=>typeof x==='string'&&x.trim();
function source(row){
 const message=number(row.message);
 if(!Number.isSafeInteger(message)||message<1||!filled(row.quote))throw Error('source');
 return {message,quote:row.quote};
}
function item(raw){
 let x;
 try{
  x=fields(raw,factKeys);
  const kind=kindOf(x.kind);
  if(!['genesis','anima','entity'].includes(kind))throw Error('kind');
  if(Object.keys(x).some(k=>!allowed.has(k)))throw Error('unexpected field');
  const ref=source(x);
  const slot=x.slot??'',due=x.due??'';
  if(typeof slot!=='string'||typeof due!=='string'||kind!=='anima'&&slot)throw Error('slot or due');
  const psyche=/^condition:psyche:/i.test(slot.trim());
  const category=alias(label(x.category??'other'),{echo:'quote',quotation:'quote',commitment:'obligation',item:'object',...(psyche?{psychology:'condition',psyche:'condition'}:{})});
  const scope=alias(label(x.scope??'unknown'),{main:'current',main_timeline:'current',parallel:'meanwhile',flash_back:'flashback'});
  if(!CATEGORIES.includes(category)||!SCOPES.includes(scope))throw Error('category or scope');
  if(['quote','divergence'].includes(category)&&kind!=='genesis')throw Error('Genesis only');
  if(psyche&&(kind!=='anima'||category!=='condition'||scope!=='current'||!/^condition:psyche:[A-Za-z0-9][\w-]{0,99}:[A-Za-z0-9][\w-]{0,99}$/.test(slot)))throw Error('psyche slot');
  if(kind!=='entity'&&(!filled(x.text)||/[\r\n]/.test(x.text.trim())))throw Error('text');
  if(kind==='anima'&&['current','meanwhile'].includes(scope)&&!slot.trim())throw Error('missing Anima slot');
  const knows=x.knows===undefined?[]:x.knows;
  if(!Array.isArray(knows)||knows.some(n=>!filled(n)))throw Error('knows');
  let hidden=x.hidden===undefined?false:x.hidden;
  if(typeof hidden==='string'&&/^(true|false)$/i.test(hidden))hidden=hidden.toLowerCase()==='true';
  if(typeof hidden!=='boolean')throw Error('hidden');
  // Never downgrade confidentiality to repair contradictory fields.
  hidden=hidden||psyche||category==='secret'||knows.length>0;
  if(kind==='entity'&&hidden)throw Error('private entity');
  const result={kind,...ref,...(kind==='entity'?{en:x.en,ru:x.ru,aliases_en:x.aliases_en??[],aliases_ru:x.aliases_ru??[]}:{text:x.text}),category,scope,slot,due,hidden,knows};
  if(x.sourceMode!=null&&x.sourceMode!==''){
   const mode=label(x.sourceMode);
   if(!['recounted','reported','belief'].includes(mode))throw Error('sourceMode');
   result.sourceMode=mode;
  }
  if(x.support!=null){
   if(!Array.isArray(x.support)||x.support.length>7)throw Error('support');
   result.support=x.support.map(s=>source(fields(s,quoteKeys)));
  }
  if(x.resonance!==undefined)result.resonance=x.resonance;
  return result;
 }catch(e){
  // Retain a rejected position, never the malformed claim or its private text.
  const kind=kindOf(x?.kind??raw?.kind??raw?.layer??raw?.type),message=number(x?.message??raw?.message);
  return {kind:['genesis','anima','entity'].includes(kind)?kind:'unknown',message:Number.isSafeInteger(message)?message:undefined,formatIssue:e.message};
 }
}
// Optional malformed entries must not discard the other proposals. Preserve
// only the source number so the normal batch checks can record a rejection.
function optional(raw,parse){
 try{return parse(raw)}
 catch{const message=number(raw?.message);return Number.isSafeInteger(message)?{message}:{}}
}
function namePair(raw){
 const x=fields(raw,{...quoteKeys,ru_quote:'ruQuote',english:'en',russian:'ru'});
 if(Object.keys(x).some(k=>!['message','en','ru','quote','ruQuote'].includes(k)))throw Error('name fields');
 if(![x.en,x.ru,x.ruQuote].every(filled))throw Error('name');
 return {...source(x),en:x.en,ru:x.ru,ruQuote:x.ruQuote};
}
export function candidatePacket(raw,{combined=false,nomina=false}={}){
 const v=fields(raw,{candidates:'items',...(nomina?{names:'items'}:{}),...(combined?{nomina:'names'}:{})});
 if(!Array.isArray(v.items)||v.items.length>(combined?40:100))throw Error('items');
 const questions=!combined&&v.questions===undefined?[]:v.questions;
 if(!Array.isArray(questions)||questions.length>(combined?10:30))throw Error('questions');
 const items=v.items.map(nomina?r=>optional(r,namePair):item);
 if(combined&&items.some(x=>!['genesis','anima'].includes(x.kind)))throw Error('kind');
 const packet={items,questions:questions.map(row=>optional(row,raw=>{
  const q=fields(raw,{...refKeys,question:'text'});
  if(Object.keys(q).some(k=>!['message','text'].includes(k))||!filled(q.text))throw Error('question');
  return {message:number(q.message),text:q.text};
 }))};
 if(combined&&has(v,'names')){
  if(!Array.isArray(v.names)||v.names.length>40)throw Error('names');
  packet.names=v.names.map(r=>optional(r,namePair));
 }
 return packet;
}
