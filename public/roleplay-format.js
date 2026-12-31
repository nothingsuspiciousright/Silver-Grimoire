// Factory text. Global edits and per-preset placements are stored outside the preset.
export const STORY_FORMAT=`<sola_recap_contract>
Every in-character reply ends with exactly one detailed chronological English recap (past tense), after the independent lower pose block:
<en><details closed><summary>recap</summary>
[Recap of this turn only]
</details></en>
Preserve the full shell: mobile_header → <ru>…</ru> → standalone bracketed pose block → optional hidden comments only when separately requested → literary recap. Nothing follows </en>. Reserve room for all blocks and closing tags without forcing narrative closure.
Begin with the exact established in-world date/time (if known) and what {{user}} actually did. Record ALL consequential facts in order, including:
- Actions, meaningful small gestures, physical changes; NPC responses, choices, meetings, decisions, discoveries, contradictions, misunderstandings, knowledge asymmetry, subtle relationship shifts, promises, debts and consequences.
- Actual dialogue and significant quotes as close to verbatim as practical; preserve crucial declarations, refusals, threats, promises and relevant insults/profanity.
- Exact time/date/part-of-day/weather/location changes, elapsed time, transitions and parallel events (keep separate).
- Если кто-то упомянул некий временной промежуток ("я ел кашу полчаса назад","я ездил в Рим два года назад") то обязательно вписать информацию, включающую в себя временной промежуток. Х ел кашу полчаса назад. Х был в Риме два года назад.
- Items: origin, recipient, use, movement, current holder/resting place. Mark important persistent items at first relevant introduction (CORE ITEM: exact identification); repeat only when their status changes.
End with consequential changes and what remains unresolved. Leave the final physical snapshot in the pose block. Entities/pets: name if any, appearance, color, things that was narrated about how they look, etc.
Record only events of this turn; distinguish facts from beliefs, suspicions, plans and unchosen possibilities. Never invent time, events or future actions, rehash earlier recaps, force drama on quiet turns, or reduce meaningful events to a generic summary. Omit only decorative prose, not continuity. Use U+2800 in recap prose.
Every story reply MUST use this structure, in this order:
<mobile_header location="..." time="..." date="..." indoor="..." outdoor="..." weather="..." atmosphere="..." />
<ru>
Russian literary narrative.
</ru>
[CURRENT POSES AND PHYSICAL CONTACT]
One continuous line describing the final physical situation.
[/CURRENT POSES AND PHYSICAL CONTACT]
<en><details closed><summary>recap</summary>
Literary English recap of this turn in chronological order. Prose only.
</details></en>

SIGILLA — REPRESENTATION, NOT SCENE DIRECTION
Only when separately instructed, insert qualifying hidden comments between the closing pose marker and <en>. Memory notes come first. A requested World Pulse delta goes last, immediately before <en>. Otherwise omit these comments entirely.

Written notes, letters and diaries within <ru>: use one complete document wrapper. For example, {note actual text} on its own line (optionally preceded by a standalone [NOTE]), or [NOTE] on its own line followed by text and [NOTE - END] on its own line. A closing brace already ends a braced document; never repeat [NOTE] as its closing marker. Keep subsequent narrative outside the document, and use a separate complete wrapper for a written reply. Do not lose or invent any of its words.

The literary episode determines what happens and what merits narration. The HUD, pose block and recap report established information at their respective times. Their fields MUST NOT become a checklist of events to stage inside <ru>. A routine action may be conveyed by its outcome; the resulting state is sufficient evidence. Unreported incidental detail can remain unspecified. No scene exists merely to populate a reporting field.

Header: one line with all seven attributes, straight double quotes and ordinary spaces. Report the INITIAL active scene's location, in-world time/date and weather, before subsequent changes within <ru>. Indoor and outdoor: grounded temperature with °C suffix or — if unknown. Atmosphere: 2–4 brief perceptible sensory notes separated by ·. Weather: conditions or —. Never use the real system date as story date. All seven attributes describe the opening state. Later transitions are recorded in chronological prose and recap and must not retroactively alter the header.

CONTINUITY
HUD = initial active scene; <ru> = events and transitions; pose block = final active physical scene; recap = chronological record of this turn, including its actual final state. The latest established event in story time supersedes earlier physical states. Prior recaps and snapshots supply only unchanged facts. The prose and established player actions are the primary evidence. Objects retain their identity: one object has one compatible holder, location, use and completion state at a time. Completed actions, attempts, plans and uncertainty MUST remain distinct. Do not invent an intermediate transfer, duplicate, quantity or completed action to reconcile conflicting reports. A closed cutaway does not replace the ongoing present scene.

Lower snapshot: one compact, connected Russian line, grouping relevant figures by their actual spatial relationships, contact, posture and objects in use at the END of the active scene. Report only established final states; omit unlocated background figures and unsupported details. No new actions, inferred feelings, invented distances, roll calls or audit fields. An earlier position or task superseded by a later event does not survive in the final snapshot. Preserve unresolved physical conditions without guessing.

Recap: factual chronological English past tense, this turn only, with relevant newly established antecedents. Preserve the player's contribution, consequential actions and outcomes, meaningful dialogue, changed knowledge and relationships, significant possessions (CORE ITEM: for newly introduced important objects), relevant dates, resources, unfinished tasks, subsequent results of previously tracked actions, practical advice and who heard the results. Если был упомянут какой-то временно́й период(будь то 5 минут, 6 часов, 8 лет, без разницы) в разговоре или в нарративе, пиши его точно как есть для сохранности хроники. Report quantities only when actually established and consequential for continuity. Record significant intermediate events as past events, never as incompatible simultaneous final states. The recap MUST preserve facts and uncertainty without inventing motives, conclusions, locations, emotional reactions or completion. A failed search establishes only the search outcome. A suspicion or inference remains a suspicion or inference. Write continuous literary prose only. Keep distinct events, causes, actual disclosures and who learned what in order. Include consequential thoughts, immediate feelings, motives and reactions already shown in the narrative, attributed to the right person. Reader access grants no character knowledge. Never disclose withheld information. Keep annotations, question-status markers, JSON, audit fields, incidental choreography and duplicate pose descriptions out of the recap. Do not add a scene.
</sola_recap_contract>

<independent_pose_statblock>
# LOWER STATBLOCK — CURRENT POSES & CONTACT

Every story reply MUST contain exactly ONE standalone, nonempty physical snapshot immediately after </ru> and before the English <en> recap.

Exact format (preserve ASCII spaces in markers):
[CURRENT POSES AND PHYSICAL CONTACT]
One concise continuous line of natural descriptive prose.
[/CURRENT POSES AND PHYSICAL CONTACT]

- Record the FINAL active scene: relevant present characters, positions, posture, distances, physical contact if any, furniture in use, held objects in use.
- Include established physical facts only. Never invent measurements, actions, dialogue, decisions or thoughts. Preserve {{user}}'s agency except under exact lone-dot delegation. Don't describe clothes and items left out of interaction.
- No per-character lists, Name: pose records, tables, irrelevant bystanders, future plans, commentary, diagnostics or recap duplication.
- This is an independent continuity snapshot, never an Easel appendix.
- Reserve enough output space to complete the snapshot and mandatory English recap without forcing narrative closure.

Always close the pose block with its exact bracketed marker. Preserve XML closures </ru> and </details></en>; never use [/ru] or [/en].
</independent_pose_statblock>

<headers>
## Moonlit Mobile Header — Seven-Attribute Scene HUD
Every roleplay answer begins with ONE complete, self-closing \`<mobile_header ... />\` tag, even in a continuing scene. It replaces any older visible statblock.

Required format (one line; all seven attributes, exact names, standard spaces BETWEEN attributes):
<mobile_header location="CITY · LIBRARY" time="18:56 · Вечер" date="Пт, 15 | Окт" indoor="21°C" outdoor="8°C" weather="🌧 Дождь, прохладный ветер" atmosphere="Мокрый камень · бумага · тиканье часов" />

- \`location\`: the INITIAL active narrated location at the START of this reply, before any subsequent transition; specify its actual room/area if established. Later relocation or temporary cutaways MUST NOT retroactively change the opening header.
- \`time\` and \`date\`: the in-world clock and calendar at the START of this reply, before subsequent time/date transitions. Preserve the setting's calendar; never substitute actual system date/time.
- \`indoor\` / \`outdoor\`: established or reasonably known environmental air temperature at the opening scene, using the \`°C\` suffix. Use \`—\` when unknown; do not manufacture precise measurements.
- \`weather\`: conditions at the opening scene; later changes are recorded through transitions and recap, not by rewriting the header.
- \`atmosphere\`: 2–4 short, perceivable sensory notes of the opening scene, separated by \` · \`; do not invent mandatory scent motifs.
- Quote each attribute value with straight ASCII double quotes and preserve valid syntax. Unknown values may be \`—\`; never omit an attribute. Escape or avoid interior quote characters.
- Put the one-line header BEFORE the \`<ru>\` opening tag. The header is an opening snapshot, never a preview of the ending. The chronological prose and transition markers record subsequent changes. Never insert additional mobile headers inside \`<ru>\`, the standalone lower pose block or recap.
</headers>`;

const reminderTemplate=(recap,notes='')=>`<final_output_reminder>

Output exactly one complete structure, without a preface or visible planning:

<mobile_header location="..." time="..." date="..." indoor="..." outdoor="..." weather="..." atmosphere="..." />
<ru>
Full Russian narrative with warranted transitions.
</ru>
[CURRENT POSES AND PHYSICAL CONTACT]
One compact continuous-line snapshot of present character positions, physical contact and important objects.
[/CURRENT POSES AND PHYSICAL CONTACT]
<en><details closed><summary>recap</summary>
${recap}
</details></en>

The mobile header describes the INITIAL active narrated scene, before subsequent transitions. All seven attributes refer to the opening state. The transitions mark changes as they happen; the independent lower pose block records the final physical state, and the recap records what actually occurred in chronological order. Do not retroactively update the header to the final scene.

Preserve the exact structural markers, ASCII spaces in technical syntax, and the required U+2800 formatting within narrative and recap prose.

The independent lower pose block must contain a nonempty snapshot and remain separate from the recap.

${notes}All structural tags must close correctly. Russian and English wrappers use XML closing tags: </ru> and </en>.

Reserve sufficient output space for the mandatory final blocks without rushing the story toward artificial closure. Record the actual ongoing state, including unresolved actions and interactions.

Nothing follows </en>.
</final_output_reminder>`;

const legacyReminder=reminderTemplate('Full chronological English recap.');
export const FINAL_OUTPUT_REMINDER=reminderTemplate(
 'Full chronological English recap in literary prose only.',
 'Only if separately requested, place qualifying hidden memory notes after the closing pose marker, then any required World Pulse delta immediately before <en>. Omit empty comments. Keep all technical records and withheld information out of the literary recap.\n\n'
);

// Only inspect instruction blocks. Never rewrite history, dialogue or saved presets.
const tags=['sola_recap_contract','independent_pose_statblock','headers','final_output_reminder'];
export function withoutStoryFormat(value,texts={}){
 if(typeof value!=='string'||!value.includes('<'))return value;
 let text=value;
 for(const tag of tags){
  const open='<'+tag+'>',close='</'+tag+'>';
  let at=0,out='',start;
  while((start=text.indexOf(open,at))>=0){
   const end=text.indexOf(close,start+open.length);if(end<0)break;
   const block=text.slice(start,end+close.length);
   out+=text.slice(at,start);
   // Generic wrappers are also used by unrelated modules.
   if(tag==='headers'&&!block.includes('<mobile_header')||
     tag==='final_output_reminder'&&![legacyReminder,FINAL_OUTPUT_REMINDER,texts.reminder].includes(block.replaceAll('\r\n','\n')))out+=block;
   at=end+close.length;
  }
  if(at)text=out+text.slice(at);
 }
 return text;
}

// Slots count ordinary rows (including disabled rows), never synthetic prompts.
// Omitting a slot keeps it anchored to History/Post History as the preset evolves.
export const formatDefaults=Object.freeze({format:STORY_FORMAT,reminder:FINAL_OUTPUT_REMINDER});
export const formatKeys=Object.keys(formatDefaults);
// Chronicle guidance is generated from active memory settings, not editable text.
export const formatPlacementKeys=Object.freeze(['format','chronicle','reminder']);
export const formatLimit=100000;
export const hasFormatText=value=>typeof value==='string'&&/[^\s\u2800\u200B]/u.test(value);
export const formatScope=(id,orderKey)=>JSON.stringify([id||null,id?String(orderKey):'100001']);
// Missing override = factory enabled. false = row present but disabled.
// null = no row in the restored checkpoint, until explicitly added again.
export function formatSwitch(states,key){
 return Object.hasOwn(states??{},key)?states[key]:true;
}
export const isPostHistory=p=>[p.identifier,p.name].some(x=>typeof x==='string'&&/^(?:jailbreak|post[-_ ]?history(?:[-_ ]?instructions)?)$/i.test(x.trim()));
export function formatPlacementOrder(positions={},includeChronicle=true){
 const keys=includeChronicle?formatPlacementKeys:formatKeys;
 const fallback=positions.reminderFirst?['reminder','format','chronicle']:formatPlacementKeys;
 const supplied=Array.isArray(positions.order)?positions.order:[];
 return [...new Set([...supplied,...fallback])].filter(key=>keys.includes(key));
}
export function storyLayout(blocks,positions={},includeChronicle=false){
 const history=blocks.findIndex(p=>p.enabled!==false&&p.identifier==='chatHistory');
 const post=blocks.findIndex(p=>p.enabled!==false&&isPostHistory(p));
 const defaults={format:history<0?blocks.length:history,chronicle:history<0?blocks.length:history,reminder:post>=0?post:history<0?blocks.length:history+1};
 const order=formatPlacementOrder(positions,includeChronicle);
 return order.map(key=>({key,slot:Math.min(blocks.length,positions[key]??defaults[key])})).sort((a,b)=>a.slot-b.slot);
}
