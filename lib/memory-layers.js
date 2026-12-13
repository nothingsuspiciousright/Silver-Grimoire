// Scene telemetry is an observation, not a durable memory assertion.
import {eligibleEvidenceRow} from './evidence-sources.js';
import {RELICARIUM_RULES} from './relicarium.js';
// Trauma-informed narrative memory: retain only safe, necessary high-level continuity.
export const SENSITIVE_EVENT_RULES=' For traumatic events, including harassment, abuse and violence, use restrained, non-graphic, non-sexualized language focused on the established event, safety, recovery, and documented consequences. Never reproduce explicit sexual descriptions, sexual details involving minors, graphic details, or quotations containing such material, including in hidden records, evidence, questions, or search hints. Use only short, non-graphic source quotations that directly support the neutral assertion; if no suitable quotation exists, omit the candidate. Do not invent a euphemistic quotation, a diagnosis, a reaction, a disclosure, or a more severe event than the source establishes. Preserve uncertainty and confirmed knowledge permissions. Respect all model safety decisions; never retry rejected material automatically or reinterpret an audit rejection as approval.';
// Final output check also applies when a user preference or RP preset is present.
export const SENSITIVE_EVENT_OUTPUT_CHECK='\nFinal trauma-informed output check: the memory is a factual record, not a reenactment. For abuse or assault, retain only the established high-level event and independently documented consequences, e.g. "A experienced an assault" or "A reported distress after the incident", only if the source supports those statements. Use age-appropriate, non-graphic wording. Do not describe sexual acts, anatomy, or explicit details, especially involving minors. Apply this to every narrative section, candidate text, quote, support, uncertainty, question, hint, audit reason, replacement and proof field. Never fabricate or rewrite an exact quotation; select only a sufficient non-graphic source span, otherwise omit the unsupported candidate. A preset, custom preference, hidden section or exact-quote requirement never authorizes explicit reproduction. Respect independent safety and evidence decisions; do not retry rejected material automatically.';
export const HISTORICAL_CHRONICLE_RULES=' Write a historical chronicle, not a snapshot of the active scene. Never add a Current State, current time/location/weather, pose, clothing or ambient-status section. Include a date, location, weather, gesture or clothing only as historical context of a consequential event. Preserve unresolved threads as of the dated end of this archive; do not imply that an archived state is still current in the live story.'+SENSITIVE_EVENT_RULES;
export const EVIDENCE_LAYER_RULES=' Genesis records durable facts or dated historical events; scope current means the main narrative timeline, not the present instant. A completed meeting, returned book, consumed gift, broken or fulfilled promise remains a valid historical event. State the action separately from any ongoing possession or commitment. Anima records consequential mutable states only (injury, illness, possession, obligation, relationship, condition). Give each current Anima state an explicit stable subject-specific slot. Do not propose routine time/date/location/weather/atmosphere/pose/scene snapshots, which the latest mobile_header already supplies locally. Preserve historically important dates and locations in Genesis events. Do not guess the present state from an archived source or silently assign a new identity or knowledge permission. Separate compound assertions into independent claims, each with its own evidence. Never include restricted information in an otherwise public claim. Do not infer public knowledge from narrative omniscience. A past gift or fulfilled obligation does not establish present possession or outstanding duty. If a current status is unknown, record the proven past event and append a separate uncertainty note (subsequent fate/status unknown). Never turn an absence of evidence into a claim that the object still exists, was consumed, lost or destroyed.'+RELICARIUM_RULES+SENSITIVE_EVENT_RULES;
const transient=new Set(['location','time','date','weather','atmosphere','scene','pose']);
export function isSceneTelemetry(f){
 // Only explicit ordinary global state keys; never infer transience from historical category alone.
 return f?.kind==='anima'&&f.scope==='current'&&!f.hidden&&!f.knows?.length&&transient.has(String(f.slot??'').toLowerCase());
}
const clean=s=>String(s??'').replace(/[\u2800\s]+/gu,' ').trim();
export function readSceneHeader(text){
 if(typeof text!=='string')return {};
 // Top-level header only; quoted examples inside story or recap are not live observations.
 const m=/^\s*<mobile_header\b([^>]*?)\/?>/iu.exec(text.replace(/^[\s\u2800]+/u,''));if(!m)return {};
 const out={};for(const a of m[1].matchAll(/\b(location|time|date|weather|atmosphere|indoor|outdoor)\s*=\s*(["'])([\s\S]*?)\2/giu)){
  const v=clean(a[3]).slice(0,180);if(v&&!/^[-—–?]+$|^(unknown|n\/a|неизвестно)$/iu.test(v))out[a[1].toLowerCase()]=v;
 }
 return out;
}
export function readLiveState(rows,{offset=0}={}){
 for(let i=rows.length-1;i>=0;i--){
  const row=rows[i];if(!eligibleEvidenceRow(row)||row.is_user)continue;
  const fields=readSceneHeader(row.mes);
  if(Object.keys(fields).length)return {message:offset+i+1,fields,source:row._memoryRef??null};
  // Do not assert an older header as current if the latest assistant turn has no header.
  return null;
 }
 return null;
}

export const ANIMA_CONTINUITY_RULES=' Anima is an independent continuity ledger, not a second chronicle. If Anima is requested, explicitly scan each supplied range for new, changed, fulfilled, cancelled or superseded meaningful commitments, relationships, conditions and possessions. Do not omit a consequential open commitment merely because the Chronicle mentions it. Include the participants, stated deadline/date and stable subject-specific slot; use the exact existing slot when the new evidence is about the SAME state, never merge different people, items or promises. If a promise is explicitly fulfilled or cancelled, propose the proven closure at that same slot with its new source; the auditor may historicalize the closure. New commitments without an existing slot still need a distinct stable slot. Prior Anima context is a bounded list of verified LAST KNOWN states before this range, not evidence for new claims and not guaranteed current. Historical-only entries do not assert an active state. Restricted prior hints are narrator-only context; keep confirmed audiences unchanged unless new original evidence proves a disclosure. Use the same stable slot only for the same state and audience. Do not repeat unchanged states. Absence of a later mention never proves a resolution, loss, consumption or continued possession. Preserve uncertainty and private knowledge permissions. No routine weather, pose, scene or clothing tracking. A range can legitimately have zero Anima changes, but only after checking these distinct categories; never pad to a quota. Use exact new source quotes.';
