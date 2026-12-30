import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveWardrobeContinuity,annotateWardrobeContinuity} from '../lib/archive-wardrobe.js';
import {placeSceneRecall} from '../lib/eternal-memory.js';
const entities=[{id:'a',en:'Ada',ru:'Ада'},{id:'b',en:'Bea',ru:'Беа'},{id:'c',en:'Clara',ru:'Клара'}];
const prior='Bea opened a drawer and ironed her dark-blue blouse [m3].';
const line='[ARCHIVED EXCERPT · History · m3–m3 · exact historical narrator context, not current state or disclosure; original restrictions remain; omitted details unknown]\n'+prior+'\n[/ARCHIVED EXCERPT]';
const card={id:'old',index:2,archiveFragment:true,archiveCard:true,archiveForeground:true,originalExcerpt:true,sourceRanges:[[3,3]],f:{kind:'archive',category:'event',text:prior,hidden:true,knows:[]},line};
const actual={...card,line:'[ARCHIVED EXCERPT · History · m3 · exact selected original prose · historical narrator context, not current state or disclosure]\nБеа держала свою тёмно-синюю рубашку.\n[/ARCHIVED EXCERPT]'};
const speech='Беа закрыла книгу и посмотрела на Аду.\n\n"Мне пора подумать о завтрашнем вечере", — тихо добавила она.';
const row=mes=>({mes:'<ru>'+mes+'</ru><en>They spoke.</en>',_memoryRef:{id:'npc',hash:'abc'}});
const primary='А ты не хочешь себе что-нибудь винтажное? Старые платья такие красивые.';
const sceneText=primary+'\n'+speech;
const measure=s=>Math.ceil(Buffer.byteLength(s,'utf8')/5)+2;
const opts={primary,sceneText,npcCue:speech,rows:[row(speech)],playerName:'Ада',entities,measure,planAllowed:true};
test('already-selected earlier wardrobe article preserves approved label beside verbatim excerpt, no new card or audience',()=>{
 const hint=archiveWardrobeContinuity([card],opts);assert(hint);assert.equal(hint.item,'her dark-blue blouse');assert.equal(hint.actor,'Беа');
 const selected=annotateWardrobeContinuity(actual,hint,measure);assert.equal(selected.id,actual.id);assert.deepEqual(selected.f,actual.f);assert(selected.line.includes('Беа держала свою тёмно-синюю рубашку.'));assert(selected.line.includes('her dark-blue blouse'));assert(selected.line.includes('Present custody unconfirmed'));assert(selected.line.endsWith('[/ARCHIVED EXCERPT]'));
 const p=placeSceneRecall([{role:'system',source:'memory:verified',content:'[VERIFIED MEMORY]\n'+selected.line+'\n[/VERIFIED MEMORY]'}],[selected],{measure,budget:16000});assert.equal(p.diagnostics.selected,1);assert(p.blocks.some(x=>x.source==='memory:scene-recall'&&x.content.includes('her dark-blue blouse')));
 assert.equal(annotateWardrobeContinuity({...actual,id:'other'},hint,measure).wardrobeContinuity,undefined);
});
test('unrelated topics, footwear, different or ambiguous actors, private/obsolete source and routine props abstain',()=>{
 const check=(patch={},cards=[card])=>archiveWardrobeContinuity(cards,{...opts,...patch});
 for(const q of ['Беа, хочешь чаю?','А ты не хочешь себе новые ботинки?','Клара, не хочешь себе винтажную блузку?','Ада, не хочешь себе винтажную блузку?','Беа поправила воротничок.','Беа Ада Клара.'])assert.equal(check({primary:q}),null,q);
 assert.equal(check({planAllowed:false}),null);
 assert.equal(check({current:[true,true,false]}),null);
 assert.equal(check({rows:[{...row(speech),is_hidden:true}]}),null);
 const wrong='Клара открыла шкаф.\n\n"Посмотри на Беа", — сказала она, глядя на Беа.';
 assert.equal(check({rows:[row(wrong)],npcCue:wrong,sceneText:wrong}),null);
 assert.equal(check({npcCue:'unverified passage'}),null);
 for(const text of ['Bea borrowed her dark-blue blouse from Clara.','Bea watched Clara iron her dark-blue blouse.','Bea wore her blouse.','Bea planned to buy her dark-blue blouse.','Ada ironed her dark-blue blouse.','Bea ironed her dark-blue blouse and then returned it.']){
  const c={...card,f:{...card.f,text}};
  assert.equal(check({},[c]),null,text);
 }
});
test('compiler inserts wardrobe wording only inside an already selected approved historical card on send and swipe',async()=>{
 const {compile,defaultPreset}=await import('../lib/spectrum-core.js');
 const {emptyMemory}=await import('../lib/memory-core.js');
 const {createHash}=await import('node:crypto');
 const sha=s=>createHash('sha256').update(s).digest('hex');
 const texts=['<ru>Bea ironed her dark-blue shirt collar and hung the shirt beside the window before the school visit.</ru><en>Bea prepared her blue blouse.</en>',...Array.from({length:7},(_,i)=>'<ru>The visitors read books at table '+i+'.</ru><en>They read books.</en>'),'<ru>Bea opened a book.\n\n"Perhaps we should pick something for tomorrow," — said Bea.</ru><en>Bea spoke.</en>'];
 const rows=texts.map((mes,i)=>({mes,_memoryRef:{id:'r'+i,hash:sha(mes)}}));
 const text='# Narrative Chronicle\n\n- Bea ironed her dark-blue blouse collar and prepared her clothing for the school visit [m1].';
 const volume={id:'v1',title:'History',text,source:rows.slice(0,8).map(r=>r._memoryRef),from:1,to:8,approvedAt:'reviewed'};
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:16000,sharedAllocatorEnabled:true,stableConfig:{living:true},volumes:[volume],entities};
 const query='Bea, do you want something vintage? A blouse with a collar looks elegant.';
 for(const mode of ['send','swipe']){
  const rs=mode==='swipe'?[...rows,{mes:query,is_user:true,_memoryRef:{id:'user',hash:sha(query)}}]:rows;
  const c=compile({rows:rs,memory,preset:defaultPreset(),persona:{name:'Ada'},settings:{context:64000,output:8000},draft:mode==='send'?query:'',generationType:mode,replacementPending:mode==='swipe'});
  assert(!c.blocked,c.warnings.join(';'));const wire=c.messages.map(m=>m.content).join('\n');
  assert.match(wire,/\[WARDROBE CONTINUITY[^\n]*her dark-blue blouse/u);
  assert.match(wire,/\[ARCHIVED EXCERPT/u);assert(c.budget.memoryBudget.delivered<=16000);
  assert.equal((wire.match(/\[WARDROBE CONTINUITY/g)??[]).length,1);
 }
});
