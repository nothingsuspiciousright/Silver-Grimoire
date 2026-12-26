import test from 'node:test';
import assert from 'node:assert/strict';
import {creativeContinuityMatches,creativeStyleParts,creativeStyleProof,CREATIVE_NARRATIVE_RULE} from '../lib/creative-continuity.js';
import {evidenceRowMap} from '../lib/evidence-sources.js';
import {profileSlot} from '../lib/npc-profiles.js';
import {candidateRules} from '../lib/candidate-contract.js';
import {emptyMemory,projectMemory} from '../lib/memory-core.js';
const row=(mes,id,is_user=false)=>({mes,is_user,_memoryRef:{id,hash:'h-'+id}});
const q='Things that make an evening beautiful: a pear ripening on a shelf; the light under the door.';
const prose='Ada opened her notebook.\n[DIARY]\n{diary|2 March|'+q+'|Home|Ada}\nAda closed the notebook.';
const source=row('<ru>'+prose+'</ru><en>She wrote a list-style entry.</en>','a');
const echo={id:'e',kind:'genesis',category:'quote',scope:'current',slot:'',text:'Ada → unknown: a diary entry in a list form',quote:q,hidden:true,knows:['Ada'],source:source._memoryRef};
const original=row('Ada explained that she always keeps her diary in short thematic lists.','b',true);
const style={id:'s',kind:'anima',category:'condition',scope:'current',slot:'condition:creative-style:Ada:diary',text:'Ada keeps her diary in short thematic lists.',quote:original.mes,hidden:true,knows:['Ada'],source:original._memoryRef};
const next=row('<ru>'+prose.replace(q,'Small joys: spring moss, a blue cup.')+'</ru>','c');
const sample={...echo,id:'n',quote:'Small joys: spring moss, a blue cup.',source:next._memoryRef};
const entities=[{id:'ada',en:'Ada',ru:'Ада',canonicalByUser:true,verifiedShortAliases:[]}];
const history=[source,original,next,row('Ада пишет новую запись в блокноте.','tail',true)];
const map=evidenceRowMap(history),cue=history.at(-1).mes;
const match=(facts,c=cue,options={})=>creativeContinuityMatches(facts,map,entities,c,{playerName:'Ада',recentFrom:3,...options});
test('one verified earlier diary is an example, never a permanent habit; latest established form and same-medium sample pair',()=>{
 assert.match(match([echo]).get('e'),/prior same-author work/);
 assert.deepEqual([...match([echo,style,sample]).keys()],['s','n']);
 assert.deepEqual([...match([echo,style]).keys()],['s']); // old form may be superseded
 assert.equal(match([echo], 'Ада читает дневник.').size,0);
 assert.equal(match([echo], 'Ада пишет письмо.').size,0);
 assert.equal(match([echo], 'Беа пишет дневник.').size,0);
 assert.equal(match([echo], 'Ада гуляет с дневником.').size,0);
 assert.equal(match([echo],'Я пишу новую запись в дневнике.',{firstPerson:true}).has('e'),true);
 assert.equal(match([echo],'Я пишу новую запись в дневнике.').size,0);
 assert.equal(match([echo],cue,{playerName:'Беа'}).has('e'),true); // named narrator context, not permission
 for(const extra of [{sourceBasis:'recap'},{scope:'dream'},{historyOnly:true},{knows:['Bea']},{unconfirmedKnows:['Ada']},{source:{id:'a',hash:'wrong'}}])assert.equal(match([{...echo,...extra}]).size,0);
 assert.equal(match([echo],cue,{recentFrom:0}).size,0);
 assert.equal(match([echo],cue,{timeline:{changes:new Map([[0,'other']]),current:[false,true,true,true]}}).size,0);
});
test('Personae retains NPC viewpoint, ordinary Anima retains player style and its exact original proof',async()=>{
 assert.deepEqual(creativeStyleParts(style),{owner:'Ada',medium:'diary'});
 assert.deepEqual(creativeStyleParts({...style,slot:profileSlot('Ada','Bea','habit','creative-diary')}),{owner:'ada',medium:'diary'});
 assert.equal(creativeStyleParts({...style,text:'Bea writes in lists.'}),null);
 assert.equal(await creativeStyleProof(style,ref=>map.get(ref.id).row),true);
 assert.equal(await creativeStyleProof({...style,quote:'She wrote a list-style entry.',source:source._memoryRef},ref=>map.get(ref.id).row),false);
 assert.match(candidateRules('both'),/Creative habits require explicit or independently recurring original evidence, not one work/);
 assert.match(CREATIVE_NARRATIVE_RULE,/not a fixed|not repeated wording/);
});
test('composer labels old private example in its existing measured ECHO, not a duplicate or new fact',()=>{
 const state={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,worldPulseEnabled:false,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts:[echo,style,sample],entities};
 const before=JSON.stringify(state),measure=s=>s.length;
 const run=c=>projectMemory(state,history,'',c,null,measure,null,{contextualCues:[c],sceneText:c,playerName:'Ада',narrativeDoctrine:false});
 const result=run(cue),text=result.blocks.map(b=>b.content).join('\n');
 assert.equal(result.blocked,false,result.notes.join('; '));
 assert.equal(result.evidence.creativeContinuity.matched,2);
 assert.match(text,/HIDDEN · KNOWS: Ada[^\n]*CREATIVE VOICE/);
 assert.match(text,/HIDDEN · KNOWS: Ada[^\n]*CREATIVE EXAMPLE/);
 assert.equal(text.split('EXACT WORDS: "Small joys: spring moss, a blue cup."').length-1,1);
 assert.equal(result.tokens,result.blocks.reduce((n,b)=>n+measure(b.content),0));
 assert(result.tokens<=state.budget);
 assert.equal(run('Ада завтракает.').evidence.creativeContinuity.matched,0);
 assert.equal(JSON.stringify(state),before);
});

test('ordinary creative habit follows existing audit and supersession; no extra API or unproved recaps',async()=>{
 const {memoryAction}=await import('../lib/memory-core.js'),{auditFingerprint}=await import('../lib/astral-auditor.js'),{buildAuditInput}=await import('../lib/evidence-service.js');
 const initial=row('Ada always writes her diary in lists.','one',true);
 const changed=row('Ada decided to use short letters to her future self in her diary from now on.','two',true);
 const recapOnly=row('<ru>Ada wrote one entry.</ru><en>Ada always writes in lists.</en>','three');
 const rs=[initial,changed,recapOnly],refs=rs.map(r=>r._memoryRef),read=async r=>rs.find(x=>x._memoryRef.id===r.id);
 let s={...emptyMemory(),mode:'chronicle',recent:0};
 const propose=(n,text,quote,slot=style.slot)=>({kind:'anima',category:'condition',scope:'current',message:n,slot,text,quote,hidden:false,knows:[]});
 const add=async item=>s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:item.message,to:item.message,items:[item]},refs,read);
 const review=async extra=>{const c=s.candidates[0];s=await memoryAction(s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Exact original checked',...extra}]},refs,read);};
 await add(propose(1,style.text,initial.mes));
 const packet=await buildAuditInput({async *contextRows(){yield* rs}},{story:'s',context:32000,maxOutput:1000},{method:'fixture',measure:async messages=>messages.reduce((n,m)=>n+m.content.length,0)},{revision:1,messages:3,memory:s});
 assert.match(packet.messages[0].content,/Creative style: approve a durable habit only if explicitly established or demonstrated by distinct original occasions/);
 await review();assert.equal(s.facts.length,1,JSON.stringify(s.evidenceReport));
 await add(propose(2,'Ada uses letters to her future self in her diary.',changed.mes));
 await review();assert.equal(s.facts.length,1);assert.match(s.evidenceQuarantine.at(-1).audit.reason,/Creative voice change/);
 await add(propose(3,'Ada always writes in lists.','Ada always writes in lists.'));
 await review();assert.equal(s.facts.length,1);
});

test('verified bilingual style keys compare without rewriting source or audience',async()=>{
 const {canonicalCreativeSlot}=await import('../lib/creative-continuity.js');
 assert.equal(canonicalCreativeSlot('condition:creative-style:Ада:diary',entities),canonicalCreativeSlot(style.slot,entities));
 const ambiguous=[...entities,{id:'other',en:'Ada',ru:'Другая'}];
 assert.notEqual(canonicalCreativeSlot('condition:creative-style:Ада:diary',ambiguous),canonicalCreativeSlot(style.slot,ambiguous));
});

test('actual RP compiler passes the established form and original sample with unchanged private audiences',async()=>{
 const {compile,defaultPreset}=await import('../lib/spectrum-core.js');
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,worldPulseEnabled:false,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts:[echo,style,sample],entities};
 const input={rows:[...history.slice(0,-1),...Array.from({length:48},(_,i)=>row('Ada rested by the window.','filler-'+i))],memory,preset:defaultPreset(),persona:{name:'Ада'},settings:{context:100000,output:5000,recapOnly:true,recapDepth:1},draft:cue};
 const compiled=compile(input),wire=compiled.messages.map(x=>x.content).join('\n');
 assert.match(wire,/CREATIVE VOICE/);assert.match(wire,/CREATIVE EXAMPLE/);
 assert.match(wire,/Preserve established expressive habits/);
 assert.match(wire,/HIDDEN · KNOWS: Ada[^\n]*CREATIVE EXAMPLE/);
 assert.equal(compiled.memory.evidence.creativeContinuity.matched,2);
 assert(!compiled.blocked,compiled.warnings.join("; "));assert(compiled.budget.memoryBudget.delivered<=memory.budget);
});
