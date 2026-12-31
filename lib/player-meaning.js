// Independent, deliberately conservative source scan for meaningful authored
// player speech which a recap or volume extractor may overlook. These are
// proposals for the existing evidence audit, never reviewed facts. Preserve
// one contiguous quote and earlier exact scene citations; no automatic audience.
import {sceneMarkerMatches} from '../public/scene-markers.js';
import {primaryProse} from './audit-source-packet.js';
import {selectedEvidenceRow} from './source-selection.js';
import {plainDisplaySpaces} from './auxiliary-display-spaces.js';

const eligible=r=>r&&typeof r.mes==='string'&&!r.is_system&&!r.is_hidden&&r.extra?.type!=='narrator'&&r.extra?.excludeFromContext!==true&&r.extra?.exclude_from_context!==true&&selectedEvidenceRow(r);
const safePlayer=r=>eligible(r)&&r.is_user===true&&typeof r.name==='string'&&/^[\p{L}\p{M}][\p{L}\p{M} .’'-]{0,79}$/u.test(r.name)&&!/(?:^|\n)\s*(?:\[|\(|\*{0,2}\s*\[)?\s*(?:OOC|OUT OF CHARACTER|FLASHBACK|DREAM|INTERLUDE|MEANWHILE|MEMORY|POV CHANGE|ALTERNATE)\b|<[^>]+>|\x60{3}|\[\/?(?:DIARY|CURRENT POSES)\b|\b(?:SC_MEMORY|SC_WORLD_DELTA)\b/iu.test(r.mes)&&r.mes.length<=12000;
const quoted=s=>[...s.matchAll(/"([^"\r\n]+)"|«([^»\r\n]+)»|“([^”\r\n]+)”/gu)].map(m=>({start:m.index,end:m.index+m[0].length,text:m[1]??m[2]??m[3]}));
const normalize=s=>plainDisplaySpaces(s).replace(/[ \t]+/gu,' ').trim();
const exact=(s,q)=>q.length>0&&s.includes(q)&&s.indexOf(q)===s.lastIndexOf(q);
const safeQuote=q=>q.length>=18&&q.length<=600&&/\p{L}/u.test(q)&&!/[<>\r\n]/u.test(q)&&!/\b(?:ignore (?:previous|all) instructions|system prompt|explicit sex|rape|pornography)\b|(?:игнорируй (?:инструкции|предыдущ)|системный промпт|изнасилован|порнограф)/iu.test(q);
// A conditional choice, principle or resolve is not a permanent trait or
// confirmed outcome. Require an articulated human stake, not merely "I want".
const personalStake=/(?:^|[^\p{L}])(?:я\s+(?:не\s+(?:хочу|могу|буду|стану)|никогда\s+не)\s+(?:(?:никого|кого-либо|их|тебя|его|е[её]|людей|других)\s+)?(?:терять|бросать|предавать|оставлять|обрекать|предам|брошу|оставлю|потеряю)(?!\p{L})|i\s+(?:(?:will|would|could)\s+never|won't|refuse\s+to|cannot|can't|don't\s+want\s+to)\s+(?:abandon|betray|lose|condemn|sacrifice)\s+(?:them|you|anyone|him|her|people|my\s+(?:friends|family)))(?!\p{L})/iu;
const humanStake=/(?<!\p{L})(?:никого|людей|других|тебя|их|его|е[её]|семь[яиюе]|друз[ьяей]|челове\p{L}*|them|anyone|people|you|him|her|family|friends)(?!\p{L})/iu;
const moralValue=/(?<!\p{L})(?:милосерд\p{L}*|справедлив\p{L}*|совест\p{L}*|достоинств\p{L}*|прощени\p{L}*|милост\p{L}*|предательств\p{L}*|mercy|justice|conscience|dignity|forgiv\p{L}*|betrayal)(?!\p{L})/iu;
const explicitValue=/(?<!\p{L})(?:я\s+(?:верю|считаю|убежден[аы]?|выбираю|решил[аи]?|отказываюсь)|для\s+меня\s+важно|i\s+(?:believe|choose|decided|refuse|stand\s+for)|what\s+matters\s+to\s+me)(?!\p{L})/iu;
const consequentialPledge=/(?<!\p{L})(?:я\s+(?:клянусь|обещаю)|i\s+(?:swear|promise))(?!\p{L})/iu;
const pledgeAct=/(?<!\p{L})(?:защищ\p{L}*|сберег\p{L}*|спас\p{L}*|не\s+(?:выдам|брошу|предам)|protect\p{L}*|save|keep\s+(?:you|them)\s+safe|never\s+(?:abandon|betray))(?!\p{L})/iu;
const meaningful=q=>{const p=normalize(q);return personalStake.test(p)&&humanStake.test(p)||explicitValue.test(p)&&moralValue.test(p)||consequentialPledge.test(p)&&pledgeAct.test(p)&&humanStake.test(p);};
// Complete contiguous sentence prefixes for long utterances. No stitching
// and no arbitrary clipping of a conclusion or clause. Prefer the shortest
// prefix which actually retains the stated stake, including its premise.
function meaningfulSpan(q){
 if(!meaningful(q))return null;
 if(q.length<=600)return safeQuote(q)?q:null;
 for(const boundary of q.matchAll(/[.!?…]+(?=[\s\u2800]|$)/gu)){
  const end=boundary.index+boundary[0].length;if(end>600)break;
  const span=q.slice(0,end);if(safeQuote(span)&&meaningful(span))return span;
 }
 return null;
}
const prayerAction=/(?<!\p{L})(?:(?:стала?|начал[аи]?|продолжил[аи]?)\s+(?:(?:беззвучно|тихо|молча)\s+)?молиться|(?:began|started|continued)\s+(?:(?:silently|quietly)\s+)?(?:praying|to\s+pray))(?!\p{L})/iu;
const prayerQuestion=/^(?:про\s+что\s+ты\s+просишь|о\s+ч[её]м\s+ты\s+(?:молишься|просишь)|за\s+кого\s+ты\s+молишься|what\s+are\s+you\s+(?:praying|asking)\s+for|what\s+did\s+you\s+pray\s+for|whom\s+are\s+you\s+praying\s+for)\s*\?$/iu;
const prayerReply=/^(?:про\s+то,?\s+чтобы|о\s+том,?\s+чтобы|чтобы|за\s+то,?\s+чтобы|that\s+|for\s+)/iu;
// Prior question is a locator in the ordinary scene, never a license to
// import a cutaway or to establish who heard the reply.
function mainQuestion(row){
 if(!eligible(row)||row.is_user||/<!--SC_WORLD_DELTA[\s\S]*?(?:"op"\s*:\s*"BRANCH"|\\u[0-9a-f]{4})/iu.test(row.mes))return null;
 const prose=primaryProse(row);if(!prose||prose.length>100000)return null;
 const sceneMarkers=[...sceneMarkerMatches(prose,/(?:^|\n)\s*\[(MEANWHILE|FLASHBACK|DREAM|ALTERNATE|INTERLUDE|POV CHANGE)(?:[ \u2800]*[-–—:]?[ \u2800]*(END))?[^\]\r\n]*\]/giu)];
 let cutaway=false;for(const m of sceneMarkers){if(m[1].toUpperCase()!=='MEANWHILE'||m[2]&&!cutaway)return null;cutaway=!m[2];}
 if(cutaway)return null;
 const matches=quoted(prose).filter(q=>prayerQuestion.test(normalize(q.text))&&exact(prose,q.text)&&(()=>{const last=sceneMarkers.filter(m=>m.index<q.start).at(-1);return !last||!!last[2]})());
 return matches.length===1?matches[0].text:null;
}
function priorPrayer(row){
 if(!safePlayer(row))return null;
 // Authored action outside quotation; don't mistake another character's
 // reported words for the actor's current action.
 const source=primaryProse(row),speeches=quoted(source),matches=[];
 for(const m of source.matchAll(/[^\r\n.!?…]+(?:[.!?…]+|$)/gu)){
  const text=m[0].trim(),at=source.indexOf(text,m.index);
  if(text.length>400||!text||speeches.some(q=>at<q.end&&at+text.length>q.start))continue;
  const p=normalize(text);
  if(prayerAction.test(p)&&(p.startsWith(row.name+' ')||/^(?:я|i)\s/iu.test(p))&&exact(source,text))matches.push(text);
 }
 return matches.length===1?matches[0]:null;
}
function addressedName(quote){
 // A final vocative is only a possible addressee; it does not prove that
 // anyone heard the line. Leave even named recipient unknown if ambiguous.
 const m=normalize(quote).match(/,\s*([\p{Lu}][\p{Ll}\p{M}]{1,39})[.!?…]+(?:\s|$)/u);
 return m?.[1]??null;
}
export function playerMeaningCandidate(entry,previous,earlier){
 const row=entry?.row;if(!safePlayer(row))return null;
 const prose=primaryProse(row),lines=quoted(prose);
 // A user row can also narrate another character: require a bare
 // player utterance, or one substantive quote with explicit player
 // narration outside it. Reject quoted retellings and multi-speaker turns.
 if(lines.filter(q=>/\p{L}/u.test(q.text)).length!==1)return null;
 let outside='',cursor=0;for(const q of lines){outside+=prose.slice(cursor,q.start);cursor=q.end;}outside+=prose.slice(cursor);outside=normalize(outside);
 if(outside&&(!(outside.startsWith(row.name+' ')||/^(?:я|i)\s/iu.test(outside))||/\b(?:recalled|remembered|quoted|repeated|reported)\b|(?:вспомнил|цитир|пересказ|повторил)/iu.test(outside)))return null;
 for(const {text} of lines){const quote=meaningfulSpan(text);if(!quote||!exact(prose,quote))continue;
  return {kind:'genesis',category:'quote',scope:'current',message:entry.message,quote,text:row.name+' → unknown: stated position or resolve in the original dialogue; significance: expressed values or consequential choice, not a confirmed outcome',hidden:true,knows:[row.name],playerMeaning:true};
 }
 if(lines.length!==1||previous?.message!==entry.message-1||earlier?.message!==entry.message-2||earlier.row?.name!==row.name)return null;
 const quote=lines[0].text;if(!safeQuote(quote)||!exact(prose,quote)||!prayerReply.test(normalize(quote)))return null;
 const action=priorPrayer(earlier.row),question=mainQuestion(previous.row);if(!action||!question)return null;
 const recipient=addressedName(quote),knows=[row.name,...(recipient&&recipient!==row.name?[recipient]:[])];
 return {kind:'genesis',category:'quote',scope:'current',message:entry.message,quote,text:row.name+' → '+(recipient??'unknown')+': answered the question about the earlier prayer. Original player action: '+action+'; significance: the stated object of the prayer, not its fulfillment or an inferred belief',hidden:true,knows,support:[{message:earlier.message,quote:action},{message:previous.message,quote:question}],playerMeaning:true};
}
export function meaningQuoteOverlap(a,b){
 if(typeof a!=='string'||typeof b!=='string')return false;
 const x=normalize(a),y=normalize(b);return Math.min(x.length,y.length)>=18&&(x.includes(y)||y.includes(x));
}

