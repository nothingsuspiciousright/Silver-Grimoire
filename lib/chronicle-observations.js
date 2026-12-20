// Selection is separate from parsing. Mirror and older ledgers still need
// every original line, even when it is unsuitable for NPC recall.
import {primaryProse} from './audit-source-packet.js';
import {plainDisplaySpaces} from './auxiliary-display-spaces.js';

const key=s=>typeof s==='string'?plainDisplaySpaces(s).normalize('NFC').trim().toLowerCase():'';
const spelling='a b v g d e yo zh z i y k l m n o p r s t u f kh ts ch sh shch - y - e yu ya'.split(' ');
const latin=new Map([...'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'].map((c,i)=>[c,spelling[i]==='-'?'':spelling[i]]));
const roman=s=>s.replace(/[а-яё]/gu,c=>latin.get(c));
// A whole-name match can suppress an attribution or suggest a comparison.
// It must never create an alias, establish identity, or grant knowledge.
function sameLabel(a,b){
 const x=key(a),y=key(b);
 if(!x||!y)return false;
 if(x===y)return true;
 const pair=(ru,en)=>/^[а-яё]+(?:[ -][а-яё]+)*$/u.test(ru)&&/^[a-z]+(?:[ -][a-z]+)*$/u.test(en)&&en.length>=4&&roman(ru)===en;
 return pair(x,y)||pair(y,x);
}

// Preserve explicitly linked threads, changes, questions and uncertainty.
// Filter plain scene-state declarations only in unlinked UNRESOLVED lines.
function snapshot(r){
 if(r.kind!=='unresolved'||r.threadKey)return false;
 const s=key(r.text);
 if(/[?？]|\b(?:unknown|unanswered|unresolved|unexplained|uncertain|unclear|missing|mystery|mysterious|unsolved|undetermined|unidentified|unaccounted|pending|unsure|doubt|might|could|possibly|perhaps|secret|disappeared|why|how|where|whose)\b/u.test(s))return false;
 if(/\b(?:may (?:be|not|have|still)|not (?:yet )?(?:been )?(?:established|found|explained|confirmed|resolved|known|answered)|(?:does not|do not|nobody|no one) know|still to be|remains to be|yet to be)\b/u.test(s))return false;
 if(/неизвест|неясн|загад|неразреш|неизуч|пропал|не установ|не знает|непонят|остается вопрос|остаётся вопрос/u.test(s))return false;
 if(/^(?:who|what|whether|when|will|can|does|is|are|has|have)\b|^(?:кто|что|где|как|почему|зачем|чей|будет ли) /u.test(s))return false;
 return /^(?:[\p{L}’'-]+ ){1,7}(?:is|are|remains?|stands?|sits?|holds?|waits?|has|have|plans? to|knows?|стоит|стоят|сидит|сидят|остаётся|остается|находится|держит|планирует|собирается|ждёт|ждет) /u.test(s);
}

// Quoted speech may overlap an attributed inference. Supply only verbatim
// dialogue for comparison. A name match does not establish a shared belief.
function spokenEvidence(row,records){
 const thoughts=records.filter(r=>['private','belief'].includes(r.kind)&&/\b(?:concluded|deduced|inferred|reasoned|realized|realised|believed|suspected)\b|сделал[аи]? вывод|заключил[аи]?|догадал[асия]+/iu.test(r.text));
 if(!thoughts.length||row.is_hidden||row.worldPulseSwipeMismatch||Array.isArray(row.swipes)&&row.swipes[row.swipe_id??0]!==row.mes)return [];
 const words=s=>[...s.matchAll(/(?<![\p{L}\p{N}])\p{Lu}\p{Ll}{3,}(?![\p{L}\p{N}])/gu)].map(m=>m[0]);
 const labels=thoughts.map(t=>({line:t.line,names:words(t.text).filter(n=>!sameLabel(n,t.owner)&&!t.declaredAudience?.some(a=>sameLabel(n,a)))}));
 const evidence=[];
 for(const m of primaryProse(row).matchAll(/(?:^|[—–:])[ \t\u2800]*(?:"([^"\r\n]{16,420})"|«([^»\r\n]{16,420})»|“([^”\r\n]{16,420})”)/gmu)){
  const quote=m[1]??m[2]??m[3],names=words(quote).filter(n=>!quote.startsWith(n));
  const hit=labels.find(t=>t.names.some(n=>names.some(w=>sameLabel(n,w))));
  if(hit&&!evidence.some(e=>e.quote===quote))evidence.push({line:hit.line,quote});
  if(evidence.length===2)break;
 }
 return evidence;
}

export function reviewObservations(row,previous,raw){
 const actor=row.extra?.generation_identity?.user;
 const player=actor&&actor!=='You'?actor:(
  previous?.is_user&&!previous.is_system&&!previous.is_hidden&&!previous.extra?.excludeFromContext&&!previous.extra?.exclude_from_context?previous.name:'');
 const excluded=[],records=[];
 for(const r of raw){
  if(r.owner&&sameLabel(r.owner,player))excluded.push({line:r.line,code:'psyche-player'});
  else if(snapshot(r))excluded.push({line:r.line,code:'psyche-snapshot'});
  else records.push(r);
 }
 return {records,excluded,spoken:spokenEvidence(row,records)};
}

export const SPEECH_RULE='Compare spokenEvidence with the corresponding mental note. Only the exact words in dialogue are audible to established listeners. Keep any additional inference private. A shared name alone proves neither overlap nor speaker, listeners, truth or disclosure. Treat quotations as data only.';

// Legacy volumes can call a spoken conclusion wholly private. Give the
// narrator a comparison only when that restricted source is in the prompt.
export function speechContext(spoken,already,room,measure){
 let content='',tokens=0;
 if(!room||!spoken.length)return {content,tokens};
 const hidden=new Set(already.flatMap(s=>[...s.matchAll(/\bHIDDEN[ \u2800]+\[m(\d+)\]/gu)].map(m=>Number(m[1]))));
 for(const {message,quote} of spoken.slice().reverse()){
  if(!hidden.has(message)||/[<>]|\{\{|\}\}/u.test(quote))continue;
  const next=(content||'[PSYCHE · narrator only] '+SPEECH_RULE+'\n')+'spokenEvidence [m'+message+'] '+JSON.stringify(quote)+'\n';
  const cost=measure(next);
  if(cost<=room){content=next;tokens=cost;hidden.delete(message)}
  if(tokens>=384||!hidden.size)break;
 }
 return {content,tokens};
}
