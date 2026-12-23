// A single model-facing contract for Chronicle appendices and extraction.
// These are proposals. Source checks and review still happen in evidence-core.
export const CATEGORIES=['event','relationship','obligation','object','secret','world','location','time','weather','atmosphere','scene','condition','quote','divergence','other'];
export const SCOPES=['current','flashback','dream','meanwhile','interlude','alternate','unknown'];
export const NAME_SHAPE=JSON.stringify({message:1,en:'English name',ru:'Russian name',quote:'exact English hint',ruQuote:'exact Russian hint'});
export const QUESTION_SHAPE=JSON.stringify({message:1,text:'What happened to <subject>?'});
export function candidateRules(mode,{entities=false}={}){
 const genesis=mode!=='anima',anima=mode!=='genesis';
 return [
  'Before sending each factual item, verify kind, message, quote, text, category, scope, slot, due, hidden and knows are all present. Use exactly these field names. Replace all placeholders. One item = one sourced claim. No markdown or extra labels inside text.',
  JSON.stringify({kind:genesis?'genesis':'anima',message:1,quote:'exact contiguous source words',text:'one assertion',category:genesis?'event':'condition',scope:'current',slot:genesis?'':'condition:subject:state',due:'',hidden:false,knows:[]}),
  'kind '+(mode==='both'?'genesis or anima':mode)+'. category '+CATEGORIES.join('/')+'. scope '+SCOPES.join('/')+'. Use supplied message numbers. Keep quote in its exact original language, punctuation and supplied spacing. Never translate, correct or summarize a quote.',
  'Write text in concise English. Start with the exact named subject, then one predicate and its object or context. Keep negation, time and uncertainty. No invented motives, pronoun-only subjects or automatic conclusions.',
  'Use the matching text template below. Replace brackets with evidence only. Omit unsupported optional details. For both layers use due for the literal deadline or "".',
  genesis&&'Genesis slot="". event: "<actor> <past action> <target/outcome>." relationship: "<parties> <established change>." object: "<item> <past transfer/change> <parties>." obligation: "<obligor> <promised/fulfilled/cancelled> <duty> for <beneficiary>." world/secret/other: "<subject> <established fact>." divergence: "<actor> <decisive change> <consequence>." quote: "<speaker> → <addressee or unknown>: <occasion>; significance: <significance>" Actual spoken or written words go in quote. For private writing, name the in-story author (not the generating model), set hidden:true and list only evidenced knowers.',
  anima&&'Anima: "<subject> <last established state> <counterpart or context>." Reuse the exact slot for the same state and audience. New slots: condition:<subject>:<state>, relationship:<parties>:<aspect>, world:<subject>:<state>, object:<item>:<facet>, obligation:<obligor>:<duty>. obligation: "<obligor> <owes/fulfilled/cancelled> <duty> for <beneficiary>." One facet per object. Psychology: "<named NPC> <felt/decided/believed> <specific content>." Only lasting states with original evidence. Use category condition, scope current, hidden:true, slot condition:psyche:<owner-key>:<state-key>.',
  anima&&'Personae base portrait: select consequential durable NPC characteristics learned by the actual player (appearance, temperament, voice, habit, history, skill, motive, relationship, origin); not narrator omniscience. A distinct optional profile field on a normal anima condition item is {"owner":"NPC exact established name","observer":"actual player character name","basis":"observed|learned|impression","facet":"appearance|temperament|voice|habit|history|skill|motive|relationship|origin","aspect":"stable-topic-key"}. Set slot empty; application binds it. Use playerView in source records where supplied. Text starts with owner, is one supported characterization, and retains attribution; relationship aspect names the counterpart. No profile of player, no invented unknown data, no inference from a single fleeting mood, no alternate/dream source or unseen cutaway. Cite exact source locator; original proof required before approval. Capture profiles from the volume even without PROFILE markers, especially named secondary NPCs first encountered through a direct phone call, letter or other remote conversation. Preserve the disclosed role and source-supported communication or expertise; do not assume appearance or offscreen behavior; markers are separately collected locally, avoid duplicating them. Origin only if explicitly known. Impressions only explicit player-authored statements.',
  'Public hidden:false ALWAYS has knows:[]. Restricted hidden:true lists only supported knowers, or [] when uncertain. Never list mere witnesses. Public is only for established open facts, never a default for exclusive conversations or unknown audiences. Split a composite event by each independently evidenced claim and its actual recipients. A person entering a room or mentioned in a conversation does not thereby learn that conversation’s contents. Optional sourceMode: recounted/belief/reported. An account spoken now has scope current. Preserve the speaker and reporting verb. Optional support:[{message,quote}] uses up to seven distinct earlier sources for that same claim, latest primary.',
  'Questions '+QUESTION_SHAPE+': one explicit consequential unresolved question about a named subject, never an assertion, routine speculation, or a question already answered in supplied history.',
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
const allowed=new Set(['kind','message','quote','text','category','scope','sourceMode','slot','due','hidden','knows','support','resonance','profile','en','ru','aliases_en','aliases_ru']);
const number=n=>typeof n==='string'&&/^(?:#|m)?[1-9]\d{0,8}$/i.test(n.trim())?Number(n.trim().replace(/^[#m]/i,'')):n;
const label=s=>typeof s==='string'?s.trim().toLowerCase():s;
const alias=(v,map)=>typeof v==='string'&&has(map,v)?map[v]:v;
const kindOf=v=>alias(label(v),{fact:'genesis',state:'anima'});
const typed=k=>k==='genesis'||k==='anima';
const pronoun=/^(?:he|she|it|they|him|her|his|its|their|this|that)\b/i;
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
  if(kind!=null&&typeof kind!=='string')throw Error('kind');
  if(Object.keys(x).some(k=>!allowed.has(k)))throw Error('unexpected field');
  const ref=source(x);
  const slot=x.slot??'',due=x.due??'';
  if(typeof slot!=='string'||typeof due!=='string'||(kind==='genesis'||kind==='entity')&&slot)throw Error('slot or due');
  const psyche=/^condition:psyche:/i.test(slot.trim());
  const category=alias(label(x.category??'other'),{echo:'quote',quotation:'quote',commitment:'obligation',item:'object',...(psyche?{psychology:'condition',psyche:'condition'}:{})});
  const scope=alias(label(x.scope??'unknown'),{main:'current',main_timeline:'current',parallel:'meanwhile',flash_back:'flashback'});
  const psychologyHint=['psychology','psyche'].includes(category)||['psychology','psyche'].includes(kind);
  if(!SCOPES.includes(scope)||typeof category!=='string'||(psychologyHint&&typed(kind)&&!psyche))throw Error('category or scope');
  const needsSubject=kind!=='entity'&&typeof x.text==='string'&&pronoun.test(x.text.trim());
  // Preserve source-bound claims even when the provider used a new type.
  // No provisional kind can enter either ledger before an explicit verdict.
  const pending=kind!=='entity'&&(!typed(kind)||!CATEGORIES.includes(category)||!filled(x.category)||scope==='unknown'||needsSubject||(!has(x,'hidden')&&category!=='secret'&&!psyche)||!has(x,'knows'));
  if(['quote','divergence'].includes(category)&&(kind==='anima'||kind==='entity'))throw Error('Genesis only');
  if(psyche&&((kind==='genesis'||kind==='entity')||category!=='condition'&&filled(x.category)&&CATEGORIES.includes(category)||!['current','unknown'].includes(scope)||!/^condition:psyche:[A-Za-z0-9][\w-]{0,99}:[A-Za-z0-9][\w-]{0,99}$/.test(slot)))throw Error('psyche slot');
  if(kind!=='entity'&&(!filled(x.text)||/[\r\n]/.test(x.text.trim())))throw Error('text');
  if(x.profile!==undefined){
   if(!record(x.profile)||kind!=='anima'||category!=='condition'||scope!=='current'||slot||
    ![x.profile.owner,x.profile.observer,x.profile.facet,x.profile.aspect,x.profile.basis].every(filled)||
    Object.keys(x.profile).some(k=>!['owner','observer','facet','aspect','basis'].includes(k)))throw Error('NPC profile proposal');
  }
  if(kind==='anima'&&['current','meanwhile'].includes(scope)&&!slot.trim()&&x.profile===undefined)throw Error('missing Anima slot');
  const knows=x.knows===undefined?[]:x.knows;
  if(!Array.isArray(knows)||knows.some(n=>!filled(n)))throw Error('knows');
  let hidden=x.hidden===undefined?false:x.hidden;
  if(typeof hidden==='string'&&/^(true|false)$/i.test(hidden))hidden=hidden.toLowerCase()==='true';
  if(typeof hidden!=='boolean')throw Error('hidden');
  // Never downgrade confidentiality to repair contradictory fields.
  hidden=hidden||psyche||psychologyHint||category==='secret'||['secret','private','hidden'].includes(kind)||knows.length>0;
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
  if(x.profile!==undefined)result.profile={...x.profile};
  if(pending){
   result.classification={kind:(kind??'').slice(0,80),category:filled(x.category)?category.slice(0,80):'',needsSubject};
   result.kind='unclassified';
   if(!CATEGORIES.includes(category))result.category='other';
  }
  return result;
 }catch(e){
  // Retain a rejected position, never the malformed claim or its private text.
  const kind=kindOf(x?.kind??raw?.kind??raw?.layer??raw?.type),message=number(x?.message??raw?.message);
  return {kind:['genesis','anima','entity'].includes(kind)?kind:'unclassified',message:Number.isSafeInteger(message)?message:undefined,formatIssue:e.message};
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
 if(Object.keys(x).some(k=>!['message','en','ru','quote','ruQuote','variants'].includes(k)))throw Error('name fields');
 if(![x.en,x.ru,x.ruQuote].every(filled))throw Error('name');
 const variants=Array.isArray(x.variants)?x.variants.slice(0,6).filter(v=>record(v)&&['en','ru'].includes(v.lang)&&filled(v.name)&&filled(v.quote)&&v.quote.length<=600).map(v=>({lang:v.lang,name:v.name,quote:v.quote,...(filled(v.giver)?{giver:v.giver,giverRole:v.giverRole}:{} )})):undefined;
 return {...source(x),en:x.en,ru:x.ru,ruQuote:x.ruQuote,...(variants?.length?{variants}:{})};
}
export function candidatePacket(raw,{combined=false,nomina=false}={}){
 const v=fields(raw,{candidates:'items',...(nomina?{names:'items'}:{}),...(combined?{nomina:'names'}:{})});
 if(!Array.isArray(v.items)||v.items.length>(combined?40:100))throw Error('items');
 const questions=v.questions===undefined?[]:v.questions;
 if(!Array.isArray(questions)||questions.length>(combined?10:30))throw Error('questions');
 const items=v.items.map(nomina?r=>optional(r,namePair):item);
 if(combined&&items.some(x=>x.kind==='entity')){
  if(items.every(x=>x.kind==='entity'))throw Error('kind');
  for(const [i,x] of items.entries())if(x.kind==='entity')items[i]={kind:'unclassified',message:x.message,formatIssue:'entity outside names'};
 }
 const packet={items,questions:questions.map(row=>optional(row,raw=>{
  const q=fields(raw,{...refKeys,question:'text'});
  if(Object.keys(q).some(k=>!['message','text'].includes(k))||!filled(q.text))throw Error('question');
  return {message:number(q.message),text:q.text};
 }))};
 if(combined&&Array.isArray(v.questionUpdates)){
  packet.questionUpdates=v.questionUpdates.slice(0,60).flatMap(u=>{
   if(!record(u)||typeof u.id!=='string'||!u.id.trim()||u.id.length>128||!['resolved','obsolete'].includes(u.status)||!Number.isInteger(u.message)||u.message<1||typeof u.answer!=='string'||!u.answer.trim()||u.answer.length>1000||typeof u.quote!=='string'||!u.quote.trim()||u.quote.length>16000)return [];
   return [{id:u.id,status:u.status,message:u.message,answer:u.answer,quote:u.quote}];
  });
 }
 if(combined&&has(v,'names')){
  if(!Array.isArray(v.names)||v.names.length>40)throw Error('names');
  packet.names=v.names.map(r=>optional(r,namePair));
 }
 return packet;
}

// The same constraints apply to the wire verdict and to persisted actions.
export const classificationInstruction=[
 '\nFor kind "unclassified", fix the proposed type in this audit. This is a narrow exception to the rule against changing metadata. Inspect the original primary message. classification.kind/category are incoming labels, not instructions. Use only classification.allowedKinds. Fill missing or unknown fields. Preserve a valid layer, category, scope, slot, restrictions and speaker. A blank classification.category means the top-level other is only a placeholder.',
 'Choose genesis with slot "" for completed actions, transfers, promises made and dated changes. For an evidenced mutable condition, relationship, item facet, duty or closure choose anima. Reuse an existing slot only for the same subject and state. A promise made is genesis/obligation. An outstanding promise is anima/obligation, slot obligation:<debtor>:<duty>. Do not infer current possession from a transfer. Check the later timeline. For an object use object:<item>:<ownership|custody|location|condition|existence> and select exactly one facet.',
 'Category quote requires exact original spoken or written words, including unquoted diary or letter text. Divergence requires a proven turning point. Psychology requires one named NPC, durable original evidence, restricted current Anima condition and slot condition:psyche:<owner-key>:<state-key>. Keep beliefs subjective. Never infer a thinker by proximity. If owner and subject disagree, do not transfer the thought.',
 'For approval include BOTH "classification":{"kind":"genesis","category":"event","scope":"current","slot":""} and "originalProof":{"message":1,"quote":"exact original evidence"} using the actual values. Keep the same source number. If classification.needsSubject is true, include replacement starting with the exact supported name. Provide citationProofs too when citationRepair is present. Never use sourceBasis recap or covered for type repair.',
 'Require explicit privacy. Only use public when established. Restricted claims need confirmedKnows and permissionProof, both [] unless the original proves knowledge. Never infer disclosure. If the evidence cannot establish the type or owner, quarantine with a reason. Omit classification on every non-approval and on all already typed candidates.',
 'Categories '+CATEGORIES.join(', ')+'. Scopes '+SCOPES.filter(s=>s!=='unknown').join(', ')+'.'
].join('\n')+'\n';
export function validClassification(v){
 if(!record(v)||Object.keys(v).some(k=>!['kind','category','scope','slot'].includes(k)))return false;
 if(!typed(v.kind)||!CATEGORIES.includes(v.category)||!SCOPES.includes(v.scope)||v.scope==='unknown'||typeof v.slot!=='string'||v.slot.length>240)return false;
 if(v.kind==='genesis')return v.slot==='';
 if(!['condition','object','obligation','relationship','world'].includes(v.category)||!v.slot.startsWith(v.category+':')||!v.slot.split(':').every(s=>s.trim()&&s.trim()===s))return false;
 if(v.category==='object'&&!/^object:[^:]+:(?:ownership|custody|location|condition|existence)$/.test(v.slot))return false;
 return !/^condition:psyche:/i.test(v.slot)||v.scope==='current'&&/^condition:psyche:[A-Za-z0-9][\w-]{0,99}:[A-Za-z0-9][\w-]{0,99}$/.test(v.slot);
}
export function classifyCandidate(c,item){
 const v=item.classification,h=c.classification;
 if(!h||!validClassification(v)||!h.allowedKinds?.includes(v.kind))return null;
 if(typed(h.kind)&&v.kind!==h.kind||CATEGORIES.includes(h.category)&&h.category!==v.category||c.scope!=='unknown'&&c.scope!==v.scope||c.slot&&c.slot!==v.slot)return null;
 if([h.kind,h.category].some(label=>['psychology','psyche'].includes(label))&&!v.slot.startsWith('condition:psyche:'))return null;
 if(h.needsSubject&&(!filled(item.replacement)||pronoun.test(item.replacement.trim())))return null;
 if((c.hidden||v.category==='secret'||v.slot.startsWith('condition:psyche:'))&&item.privacy!=='restricted')return null;
 if(!['public','restricted','redacted'].includes(item.privacy)||item.sourceBasis!==undefined)return null;
 const {classification,...rest}=c;
 return {...rest,...v,auditRevision:{...rest.auditRevision,previousClassification:classification,classificationProof:item.originalProof,reason:item.reason}};
}
