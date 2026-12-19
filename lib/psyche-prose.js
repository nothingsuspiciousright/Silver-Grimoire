// Recovery is limited to explicit English recap cues. Do not resolve pronouns
// from nearby dialogue, guess owners from the cast or grant knowledge.
const name=String.raw`\p{Lu}[\p{L}\p{M}’'-]{0,39}(?: +\p{Lu}[\p{L}\p{M}’'-]{0,39}){0,2}`;
const actor=new RegExp('^('+name+') +(.+)$','u');
const excluded=/\b(?:I|He|She|They|It|You|We|Someone|Nobody|Unknown|The|A|An|Owner|User|Player|Narrator|NPC|And|Or|Both|Everyone|None)\b/i;
const validOwner=s=>s.length<=120&&!excluded.test(s)&&!/[’']s$/i.test(s);
const privateTo=/^Private +to +([^,:]{1,120})[,:] +(.+)$/i;
const labelled=/^(HIDDEN|INTERIOR) *\( *(?:known +only +to|private +to) +([^()]{1,120}) *\) *: *(.+)$/i;
const named=new RegExp('^'+name+'$','u');
const mental=/^(?:felt|feared|hoped|wanted|wished|resolved|decided|intended|planned|vowed|regretted|dreaded|wondered|remembered|recalled|realized|recogniz(?:ed|es)|believed|suspected|thought|doubted|assumed|was (?:convinced|afraid|relieved|worried))\b +/i;
const clause=/^(?:wondering|hoping|deciding|resolving|fearing|regretting|recalling|remembering|relieved|worried|touched|furious|exasperated|bemused|suspecting|believing)\b +/i;
const action=/^(?:asked|replied|remarked|said|told|agreed|nodded|pointed out|restrained|answered|added|whispered|admitted|smiled|turned|left|refused|sighed|paused|walked|cut in)\b/i;
const cue=/(?:^|[.!?] +)((?:Private +to |Privately\b|Internally\b|(?:HIDDEN|INTERIOR) *\())/gi;
const kindOf=s=>/^(?:believed|suspected|assumed|was convinced|believing|suspecting)\b/i.test(s)?'belief':'private';

function attribution(sentence){
 const label=labelled.exec(sentence),direct=privateTo.exec(sentence);
 if(label||direct){
  const owner=(label?.[2]??direct[1]).trim(),text=label?.[3]??direct[2];
  if(!named.test(owner)||!validOwner(owner))return;
  const thought=text.replace(/^(?:he|she|they) +/i,'');
  const subject=actor.exec(text);
  // "known only to" names an audience. Require an independent owner
  // in the clause before treating it as someone's psychological episode.
  let predicate=thought;
  if(subject&&subject[1]===owner)predicate=subject[2];
  else if(label){
   const at=text.indexOf(', '+owner+' ');
   if(at<=0||!/^\p{Lu}\p{Ll}+ing +/u.test(text)||/[.!?;]/.test(text.slice(0,at)))return;
   predicate=text.slice(at+owner.length+3);
  }
  if(!mental.test(predicate))return;
  return {owner,text,kind:kindOf(predicate),label:label?.[1].toUpperCase(),audience:owner};
 }
 const body=sentence.replace(/^(?:Privately|Internally),? +/i,'');
 const subject=actor.exec(body);
 if(subject&&validOwner(subject[1])&&mental.test(subject[2]))
  return {owner:subject[1],text:body,kind:kindOf(subject[2])};
 // In "Privately wondering why, Ada asked ...", only the leading clause
 // describes an inner experience. Do not absorb the subsequent conversation.
 const comma=body.indexOf(', ');
 if(comma<=0||!clause.test(body))return;
 const next=actor.exec(body.slice(comma+2));
 if(!next||!validOwner(next[1])||!action.test(next[2]))return;
 const text=body.slice(0,comma);
 return {owner:next[1],text,kind:kindOf(text),length:sentence.length-next[2].length-1};
}

export function proseObservations(raw,recoveredStarts=null){
 const matches=[];
 if(raw.length>32768)return matches;
 const line=raw.replace(/\u2800/g,' ');
 if(!/(?:private(?:ly| +to)|internally|hidden|interior)/i.test(line)||/^\s*(?:[>{\[#]|ECHO\b|[-*] |<)/i.test(line))return matches;
 // One UTF-16 unit per blank. Mask quoted examples without moving spans.
 const scan=line.replace(/"[^"]*"|“[^”]*”|«[^»]*»|\x60[^\x60]*\x60/g,m=>'_'.repeat(m.length)).trimStart();
 for(const m of scan.matchAll(cue)){
  if(matches.length>=12)break;
  const start=line.length-scan.length+m.index+m[0].length-m[1].length;
  const sentence=/^[^.!?;]{1,900}(?:[.!?;](?= +|$)|$)/.exec(line.slice(start,start+903))?.[0];
  const parsed=sentence&&!/[<>{}\[\]"\x60“”«»]/u.test(sentence)&&attribution(sentence);
  if(!parsed){if(!recoveredStarts?.has(start))matches.push(null);continue}
  const quote=raw.slice(start,start+(parsed.length??sentence.length));
  matches.push({...parsed,quote});
 }
 return matches;
}

// Schema 7. The preceding parser is also used to verify immutable schema 6
// volumes. New variants return exact spans and never change that replay.
const markedActor=new RegExp('^('+name+') +(?:privately|inwardly|internally|secretly|silently) +(.+)$','u');
const privateLabel=new RegExp('^(?:Private thought|Inner thought|Private belief|Internal thought) *\\(('+name+')\\) *: *(.+)$','u');
const extraMental=/^(?:guessed|presumed|distrusted|mistrusted|expected|imagined|concluded|worried|questioned|intended|resolved|longed|hesitated|told (?:himself|herself|themselves)|reminded (?:himself|herself|themselves))\b +/i;
const extraClause=/^(?:frustrated|restless|struck|comforted|agreeing|smarting|expecting|suspecting|resolving|choosing)\b +/i;
const belief=/^(?:guessed|presumed|expected|concluded|expecting)\b/i;
const subjectVerb=/^(?:(?:quietly|smoothly|gently|firmly|softly) +)?(?:mentioned|redirected|kept|took|muttered|answered|asked|continued|agreed|declined|replied|promised|admitted|explained|turned|looked|added|told|headed|smiled|nodded)\b/i;
function extraAttribution(sentence){
 // A named subject must directly govern the mental verb. Never follow a
 // dangling pronoun back to a previous clause or select a name from a list.
 const label=privateLabel.exec(sentence);
 const direct=markedActor.exec(sentence);
 const initial=/^(?:Inwardly|Deep down|Secretly|Privately|Internally),? +(.+)$/i.exec(sentence);
 const subject=direct??(initial&&actor.exec(initial[1]));
 if(subject||label){
  const [,owner,body]=subject??label;
  if(!validOwner(owner))return;
  const predicate=label&&body.startsWith(owner+' ')?body.slice(owner.length+1):body;
  if(!mental.test(predicate)&&!extraMental.test(predicate))return;
  const kind=belief.test(predicate)?'belief':kindOf(predicate);
  if(label&&sentence.startsWith('Private belief')&&kind!=='belief')return;
  return {owner,text:owner+' '+predicate,kind};
 }
 // Keep a trailing private clause only when the leading action is a
 // single explicit subject and verb, with no intervening possible speaker.
 const trailing=actor.exec(sentence);
 if(trailing&&validOwner(trailing[1])){
  const m=/^(?:nodded|smiled|paused|sighed|turned|answered|replied|agreed|declined)(?: (?:quietly|calmly|softly))?(?:, | while |—)privately ([^,;—]+)/i.exec(trailing[2]);
  if(m&&(clause.test(m[1])||extraClause.test(m[1]))){
   const text=m[1].trim();
   return {owner:trailing[1],text,kind:belief.test(text)?'belief':kindOf(text),length:sentence.length-trailing[2].length+m[0].length};
  }
 }
 // One fronted mental clause, possibly following a short introductory
 // action. Only the text of the mental clause belongs to this observation.
 const intro=/^(?:(?:\p{Lu}\p{Ll}+ing) [^,;.!?]{1,180} (?:while|and) )?[Pp]rivately +(.+)$/u.exec(sentence);
 if(!intro||!clause.test(intro[1])&&!extraClause.test(intro[1]))return;
 const body=intro[1];
 const comma=body.indexOf(', ');
 if(comma<=0)return;
 const next=actor.exec(body.slice(comma+2));
 if(!next||!validOwner(next[1])||!action.test(next[2])&&!subjectVerb.test(next[2]))return;
 const text=body.slice(0,comma);
 return {owner:next[1],text,kind:belief.test(text)?'belief':kindOf(text),length:sentence.length-next[2].length-1};
}
export function alternateObservations(raw){
 if(raw.length>32768)return [];
 const line=raw.replace(/\u2800/g,' ');
 if(!/\b(?:privately|inwardly|internally|secretly|silently|deep down|private (?:thought|belief)|inner thought|internal thought)\b/i.test(line))return [];
 if(/^\s*(?:[>{\[#]|ECHO\b|[-*] |<)/i.test(line))return [];
 const out=[];
 const scan=line.replace(/"[^"]*"|“[^”]*”|«[^»]*»|\x60[^\x60]*\x60/g,m=>'_'.repeat(m.length));
 for(const match of scan.matchAll(/[^.!?;]+[.!?;]?/g)){
  if(out.length>=12)break;
  const chunk=line.slice(match.index,match.index+match[0].length),s=chunk.trim();
  if(!s||s.length>900||/[<>{}\[\]"\x60“”«»]/u.test(s))continue;
  const at=match.index+chunk.indexOf(s);
  const intro=/^(?:At|After|In|Before|Near|During|From|By|On|Under|Upon|[A-Z][a-z]+ing) [^,;]{1,180}, +(.+)$/.exec(s);
  const body=intro&&markedActor.test(intro[1])&&!/\b(?:and|or)\b/i.test(s.slice(0,-intro[1].length))?intro[1]:s;
  const a=extraAttribution(body);
  if(!a)continue;
  const start=at+s.length-body.length;
  out.push({...a,start,variant:true,quote:raw.slice(start,start+(a.length??body.length))});
 }
 return out;
}

// Explicit variant labels retain visibility, owner and declared audience.
// Unknown metadata, multiple owners or incomplete fields require review.
export function alternateLabel(line){
 if(line.length>1800)return null;
 const match=/^(HIDDEN|INTERIOR) +\[(PRIVATE|BELIEF|RESIDUE) *\| *owner *[:=] *([^|\]]{1,120}) *\| *(?:known|known[ _]by|knows) *[:=] *([^|\]]{1,500})\] *: *(.+)$/i.exec(line);
 if(!match)return null;
 const [,label,kind,who,audience,text]=match,owner=who.trim();
 const names=/^(?:none|nobody)$/i.test(audience.trim())?[]:audience.split(/[,;]/).map(n=>n.trim());
 if(!named.test(owner)||!validOwner(owner)||!text.trim()||names.some(n=>!named.test(n)||!validOwner(n)))return null;
 const subject=actor.exec(text.trim());
 if(subject&&subject[1]!==owner&&(mental.test(subject[2])||extraMental.test(subject[2])))return null;
 return {label:label.toUpperCase(),kind:kind.toLowerCase(),owner,declaredAudience:[...new Set(names)],text:text.trim()};
}

// Schema 8. Check explicit mismatches, without inferring an owner for a
// pronoun or for a sight/scent that is merely the cue of a RESIDUE line.
export function ownerConflict(owner,text){
 if(!validOwner(owner)||/^(?:Later|Then|Meanwhile|Finally|Suddenly|Afterwards|Privately|Internally|Inwardly|Deep Down)\b/i.test(owner))return true;
 const subject=actor.exec(text);
 if(!subject||!validOwner(subject[1])||subject[1]===owner)return false;
 if(!mental.test(subject[2])&&!extraMental.test(subject[2])&&!/^(?:associated|linked|connected|disliked|trusted|resented|envied|missed|loved|hated|knew)\b/i.test(subject[2]))return false;
 // Older recaps may use a supported short name in the sentence.
 if(owner.split(' ').includes(subject[1])||subject[1].split(' ').includes(owner))return false;
 return true;
}
