// The Mirror: provenance gate for psychological evidence promotion.
// No inferred semantics or permission grants. Original evidence is still
// subject to the normal Astral review. A recap annotation remains in Psyche.
import {recapEnvelope} from './recap-envelope.js';
import {readPsycheAnnotations} from './psyche-recap.js';
import {primaryProse} from './audit-source-packet.js';
export const isPsycheSlot=f=>typeof f?.slot==='string'&&f.slot.startsWith('condition:psyche:');
export function psycheCitation(row,quote){
 if(!row||row.is_user||typeof quote!=='string'||!quote.trim()||primaryProse(row).includes(quote))return null;
 const recap=recapEnvelope(row.mes);
 if(!recap)return null;
 const hits=readPsycheAnnotations(row,recap).records.filter(r=>{
  const line=r.quote.trim(),q=quote.trim();
  return line.includes(q)||q.includes(line);
 });
 if(!hits.length)return null;
 return {kinds:[...new Set(hits.map(x=>x.kind))],readerVisibility:[...new Set(hits.map(x=>x.readerVisibility??'unspecified'))],sourceBasis:'recap-annotation'};
}
export function mirrorIssue(f,row){
 const original=typeof f.quote==='string'&&f.quote.trim()&&primaryProse(row).includes(f.quote);
 if(psycheCitation(row,f.quote))return 'Mirror: psychological recap annotation is attribution, not original evidence; preserve it in Psyche or cite original prose';
 if(!isPsycheSlot(f))return null;
 if(f.kind!=='anima'||f.category!=='condition'||f.scope!=='current'||!f.hidden)return 'Mirror: psychological state requires restricted current-timeline Anima';
 if(!/^condition:psyche:[A-Za-z0-9][A-Za-z0-9_-]{0,99}:[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(f.slot))return 'Mirror: invalid psychological state key';
 if(!original||f.sourceBasis==='recap'||f.sourceMode==='reported'||f.sourceMode==='recounted')return 'Mirror: psychological state requires exact original evidence, not a recap or report';
 return null;
}
export const MIRROR_AUDIT=' Mirror: candidates marked psycheCitation quote a recap annotation, not independently established prose. Do not approve such a citation as Genesis, Anima or entity truth. Preserve the annotation in Psyche and quarantine the promotion. For a supported Anima change use exact original stateProof and the existing replacement mechanism. A belief, impulse, uncertainty or association is not a fact, action, answer or trait. Do not promote reader-visible interiority to public NPC knowledge. Never invent player interiority, a motive, disclosure or resolution. For condition:psyche: keys require restricted current-timeline NPC state with original evidence, explicit durable change and no inferred diagnosis. For lasting false beliefs and cover stories require restricted owner-specific condition:psyche: states, never objective truth. Keep only durable tendencies, not compulsory reactions or moods. Changes need stateProof plus a relevant ordinary in-story user action or multiple distinct later original behavioral observations. No approval command is needed. Unrelated user replies or one generated contradiction are insufficient; gradual evidenced development is valid.';
