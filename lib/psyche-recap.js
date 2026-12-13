// Psyche I: explicit narrator annotations, not independently verified facts.
// Read only the active, source-checked assistant row and its recognized recap.
// The raw line is retained for evidence; normalize U+2800 only for parsing.
export const PSYCHE_RECAP_RULES='\nPsyche annotations are attributed narrator declarations from the English recap, not original-prose evidence. Preserve their owner, uncertainty, time/scope, declared audience, and exact source number. PRIVATE feeling/impulse/intent is not an action or a permanent trait. BELIEF is the owner’s subjective proposition, never an objective assertion. UNRESOLVED remains unknown; RESIDUE is an owner-specific association, not a compulsory response. UPDATE must be supported by the actual later event; do not infer disclosure or resolution. If an annotation conflicts with original prose or has ambiguous scope, retain attribution and uncertainty rather than inventing a reconciliation. Never treat a recap declaration as proof that another NPC learned it. In original-only mode psycheAnnotations are recap excerpts, not original quotes. Preserve consequential hidden annotations in clearly restricted sections; do not invent additional psychology.';
export function readPsycheAnnotations(row,recap){
 const records=[],warnings=[];
 if(!row||row.is_user||row.is_system||row.extra?.excludeFromContext===true||row.extra?.exclude_from_context===true||typeof row.mes!=='string'||!recap?.wrapper||typeof recap.text!=='string'||!row.mes.trimEnd().endsWith(recap.wrapper))return {records,warnings};
 let fence=null;
 for(const [i,raw] of recap.text.split(/\r?\n/).entries()){
  const line=raw.replace(/\u2800/g,' ').trim();
  const marker=/^(\x60{3,}|~{3,})/.exec(line);
  if(marker){if(!fence)fence=marker[1][0];else if(fence===marker[1][0])fence=null;continue}
  if(fence||! /^(?:HIDDEN\s*\[(?:PRIVATE|BELIEF|RESIDUE)\b|(?:UNRESOLVED|RESIDUE|UPDATE)\b)/.test(line))continue;
  const owned=/^(HIDDEN\s+)?\[(PRIVATE|BELIEF|RESIDUE)\s*\|\s*owner:\s*([^\]|]+)\s*\|\s*known:\s*([^\]|]+)\]\s*:\s*(.+)$/.exec(line);
  const publicResidue=/^RESIDUE\s*\[\s*owner:\s*([^\]|]+)\s*\|\s*known:\s*([^\]|]+)\]\s*:\s*(.+)$/.exec(line);
  const unresolved=/^UNRESOLVED\s*\[\s*subject:\s*([^\]]+)\]\s*:\s*(.+)$/.exec(line);
  const update=/^UPDATE(?:\s*\[\s*subject:\s*([^\]]+)\])?\s*:\s*(.+)$/.exec(line);
  const base={quote:raw,sourceBasis:'recap',line:i+1};
  const addOwned=(kind,hidden,owner,audience,text)=>{
   owner=owner.trim();audience=audience.trim();text=text.trim();
   const knows=/^(?:none|nobody)$/i.test(audience)?[]:[...new Set(audience.split(/[,;]/).map(s=>s.trim()).filter(Boolean))];
   if(!owner||!audience||!text||(!knows.length&&!/^(?:none|nobody)$/i.test(audience))){warnings.push({line:i+1,code:'invalid-owner-or-audience'});return}
   records.push({...base,kind,hidden,owner,declaredAudience:knows,text});
  };
  if(publicResidue){addOwned('residue',false,publicResidue[1],publicResidue[2],publicResidue[3]);continue}
  if(owned&&owned[1]){addOwned(owned[2].toLowerCase(),true,owned[3],owned[4],owned[5]);continue}
  if(unresolved&&unresolved[1].trim()&&unresolved[2].trim()){records.push({...base,kind:'unresolved',subject:unresolved[1].trim(),text:unresolved[2].trim()});continue}
  if(update&&update[2].trim()){records.push({...base,kind:'update',subject:update[1]?.trim()??null,text:update[2].trim()});continue}
  warnings.push({line:i+1,code:'malformed-psyche-annotation'});
 }
 return {records,warnings};
}
