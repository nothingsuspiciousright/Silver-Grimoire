import {selectedEvidenceRow} from './source-selection.js';
// The Mirror: provenance gate for psychological evidence promotion.
// No inferred semantics or permission grants. Original evidence is still
// subject to the normal Astral review. A recap annotation remains in Psyche.
import {recapEnvelope} from './recap-envelope.js';
import {readPsycheAnnotations} from './psyche-recap.js';
import {primaryProse} from './audit-source-packet.js';
import {verifiedSpelling} from './nomina.js';
export const isPsycheSlot=f=>typeof f?.slot==='string'&&f.slot.startsWith('condition:psyche:');
// A stored recap or annotation is only a locator. The ordinary semantic
// audit may repair it against the same already cited original, never guess.
export const needsPsycheOriginal=(f,row,quote)=>isPsycheSlot(f)&&f.kind==='anima'&&typeof quote==='string'&&!primaryProse(row).includes(quote);
export function psycheCitation(row,quote,candidate){
 if(!row||row.is_user||typeof quote!=='string'||!quote.trim()||primaryProse(row).includes(quote))return null;
 if(quote===candidate?.quote&&verifiedSpelling(row,candidate))return null;
 const recap=recapEnvelope(row.mes);
 if(!recap)return null;
 const hits=readPsycheAnnotations(row,recap).records.filter(r=>{
  const line=r.quote.trim(),q=quote.trim();
  return line.includes(q)||q.includes(line);
 });
 if(!hits.length)return null;
 return {kinds:[...new Set(hits.map(x=>x.kind))],readerVisibility:[...new Set(hits.map(x=>x.readerVisibility??'unspecified'))],sourceBasis:'recap-annotation'};
}
// A definitively non-durable candidate can leave the active queue only when
// it is already represented by a same-owner, exact source annotation. This
// never promotes that annotation to a fact or grants knowledge.
export function psycheOnlyEligible(f,row){
 if(f?.kind!=='anima'||!isPsycheSlot(f)||f.hidden!==true||f.scope!=='current'||f.category!=='condition'||!psycheCitation(row,f.quote,f))return false;
 const recap=recapEnvelope(row.mes);if(!recap)return false;
 const norm=s=>String(s??'').normalize('NFKC').replace(/[\s\u2800]+/gu,' ').trim().toLowerCase();
 const q=norm(f.quote),owners=(f.knows??[]).map(norm);
 if(owners.length!==1)return false;
 return readPsycheAnnotations(row,recap).records.some(r=>r.hidden===true&&norm(r.owner)===owners[0]&&(norm(r.quote).includes(q)||q.includes(norm(r.quote))));
}
export function mirrorIssue(f,row){
 const original=typeof f.quote==='string'&&f.quote.trim()&&primaryProse(row).includes(f.quote);
 if(psycheCitation(row,f.quote,f))return 'Mirror: psychological recap annotation is attribution, not original evidence; preserve it in Psyche or cite original prose';
 if(!isPsycheSlot(f))return null;
 if(f.kind!=='anima'||f.category!=='condition'||f.scope!=='current'||!f.hidden)return 'Mirror: psychological state requires restricted current-timeline Anima';
 if(!/^condition:psyche:[A-Za-z0-9][A-Za-z0-9_-]{0,99}:[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(f.slot))return 'Mirror: invalid psychological state key';
 if(!original||f.sourceBasis==='recap'||f.sourceMode==='reported'||f.sourceMode==='recounted')return 'Mirror: psychological state requires exact original evidence, not a recap or report';
 return null;
}
// A cumulative tendency uses the existing restricted Anima namespace.
// Unlike an explicitly stated durable decision, a pattern inferred from
// repeated behavior needs distinct original source quotations. This is a
// provenance floor; the reviewer still decides whether events are independent
// and establish the same tendency. Never infer a trait from the count alone.
export const isPsychePattern=f=>/^condition:psyche:[A-Za-z0-9][A-Za-z0-9_-]{0,99}:pattern-[A-Za-z0-9][A-Za-z0-9_-]{0,91}$/u.test(f?.slot??'');
export async function patternProofIssue(f,readSource){
 if(!isPsychePattern(f)||f.historyOnly||f.lifecycle)return null;
 const refs=[{source:f.source,quote:f.quote},...(f.support??[])],ids=new Set(),words=new Set();
 for(const x of refs){
  if(!x.source?.id||ids.has(x.source.id)||typeof x.quote!=='string'||!x.quote.trim())continue;
  const row=await readSource(x.source);
  if(!row||row.is_system||row.is_hidden||row.extra?.type==='narrator'||row.extra?.excludeFromContext===true||row.extra?.exclude_from_context===true||!selectedEvidenceRow(row)||!primaryProse(row).includes(x.quote))continue;
  ids.add(x.source.id);
  words.add(x.quote.normalize('NFKC').replace(/[\s\u2800]+/gu,' ').trim().toLowerCase());
 }
 return ids.size>=2&&words.size>=2?null:'Mirror: cumulative pattern needs at least two distinct original observations from separate source messages';
}
export const MIRROR_AUDIT=' Mirror: candidates marked psycheCitation quote a recap annotation, not independently established prose. For restricted psychological Anima with citationRepair, independently find exact sufficient original evidence in each listed original message and return citationProofs. Only approve if the original establishes the same attributed durable state, with normal permission and state proofs. Never use a recap or annotation as proof. If the original establishes only a transient feeling, a tentative belief or another non-durable observation, and the same owner-specific annotation is already present in Psyche, do NOT leave it in repetitive quarantine: return decision:"reject" with psycheOnlyProof:{message,quote}, citing an exact excerpt of the same original prose which demonstrates the transient/hedged observation. This retains the annotation in Psyche, not a verified fact. If that proof or attribution cannot be established, use quarantine. If an independently supported historical Anima observation is appropriate, use historyOnly with exact stateProof and explicit uncertainty instead of inventing a current trait. For other psycheCitation candidates do not approve the annotation as Genesis, Anima or entity truth. For a supported Anima change use exact original stateProof and the existing replacement mechanism. A belief, impulse, uncertainty or association is not a fact, action, answer or trait. Do not promote reader-visible interiority to public NPC knowledge. Never invent player interiority, a motive, disclosure or resolution. For condition:psyche: keys require restricted current-timeline NPC state with original evidence, original evidence for an established durable state or change, not an inferred diagnosis. For lasting false beliefs and cover stories require restricted owner-specific condition:psyche: states, never objective truth. Keep only durable tendencies, not compulsory reactions or moods. Changes need stateProof plus a relevant ordinary in-story user action or multiple distinct later original behavioral observations. For condition:psyche:<owner-key>:pattern-<specific-tendency>, verify the latest original observation and distinct earlier original supporting observations of the SAME NPC tendency in separate actual episodes. Repeated text, retelling one event, alternate swipes, a dream, a single mood or recap repetition do not establish a pattern. Count is not semantic proof. Preserve a contextual tendency, not an obligation, guaranteed response or irreversible trait; distinguish observable habits from inferred private motives. If only one original occurrence is available, retain the event rather than a cumulative pattern. No approval command is needed. Unrelated user replies or one generated contradiction are insufficient; gradual evidenced development is valid.';
