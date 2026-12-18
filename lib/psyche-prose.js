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

export function proseObservations(raw){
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
  if(!parsed){matches.push(null);continue}
  const quote=raw.slice(start,start+(parsed.length??sentence.length));
  matches.push({...parsed,quote});
 }
 return matches;
}
