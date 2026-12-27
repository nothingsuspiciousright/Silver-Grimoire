import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
import {projectWorldPulse,archiveObligationCompanion} from '../lib/world-pulse/adapter.mjs';
import {projectMemory,emptyMemory} from '../lib/memory-core.js';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
const envelope=(prose,delta=[])=>'<ru>'+prose+'</ru>\n'+(delta.length?'<!--SC_WORLD_DELTA '+JSON.stringify(delta)+'-->\n':'')+'<en><details closed><summary>recap</summary>'+prose+'</details></en>';
function fixture(n=220){
 const rows=[],add=(text,ops=[])=>{const mes=envelope(text,ops),r={mes,_memoryRef:{id:'r'+rows.length,hash:createHash('sha256').update(mes).digest('hex')}};rows.push(r);return r};
 const fact=(id,text,scope='HIDDEN',known=['Ada'])=>({op:'ADD',id,kind:'knowledge',text,scope,known});
 add('Ada privately learned the sapphire lighthouse code.',[fact('sapphire_lighthouse','Ada learned the sapphire lighthouse code from the sealed blue ledger.')]);
 add('Ada gave Bea the original lighthouse code.',[{op:'REVEAL',id:'sapphire_lighthouse',known:['Bea']}]);
 add('Ada must deliver the letter on Monday.',[{op:'ADD',id:'deliver_letter',kind:'task',text:'Ada must deliver the sealed letter on Monday.',scope:'HIDDEN',known:['Ada'],due:{date:'2013-10-14',time:'09:00'}}]);
 for(let i=0;i<n;i++){
  const text='Inspector '+i+' privately learned the inventory entry '+i+' for a distant station. It describes the dated warehouse inventory, its original ledger and the recorded state of the unrelated equipment.';
  add(text,[fact('far_knowledge_'+i,text,i%2?'KNOWN':'HIDDEN',['Inspector '+i])]);
 }
 for(let i=0;i<65;i++){
  const text='Inspector '+i+' corrected the unrelated warehouse inventory entry '+i+' after counting the equipment again.';
  add(text,[{op:'UPDATE',id:'far_knowledge_'+i,text}]);
 }
 const covered=new Set(rows.map(r=>r._memoryRef.id)),oldCount=rows.length;
 add('The player learned that the amber key is missing.',[fact('fresh_amber','The amber key is missing.','KNOWN',['Player'])]);
 for(let i=0;i<12;i++)add('A quiet day passed.');
 const memory={...emptyMemory(),mode:'chronicle',budget:24000,recent:4,worldPulseEnabled:true,evidenceConfig:{genesis:true,anima:true},stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3}};
 for(let i=0;i<oldCount;i+=20){const end=Math.min(i+20,oldCount),chunk=rows.slice(i,end);memory.volumes.push({id:'v'+i,title:'Volume '+i,from:i+1,to:end,approvedAt:'reviewed',source:chunk.map(r=>r._memoryRef),text:'# Narrative Chronicle\n'+chunk.map((r,j)=>'- [m'+(i+j+1)+'] '+(i===0&&j===0?'Ada privately learned the sapphire lighthouse code.':'An inspector reviewed an unrelated station inventory.')).join('\n')});}
 return {rows,add,memory,covered,oldCount};
}
const decode=(text)=>{let fields=[],active=[],history=[],target=active;for(const l of text.split('\n')){
 if(l.startsWith('Historical / other-branch HIDDEN evidence')){target=history;fields=[]}
 if(l.startsWith('WORLD PULSE requests'))break;
 if(l.startsWith('FIELDS '))fields=JSON.parse(l.slice(7));
 else if(l.startsWith('{"id"')||l.startsWith('{"branch"'))target.push(JSON.parse(l));
 else if(l.startsWith('["')&&fields.length)target.push(Object.fromEntries(JSON.parse(l).map((v,i)=>[fields[i],v])));
 }return {active,history}};
test('World Pulse frees shared memory capacity without changing the replay, private audiences or open duties',()=>{
 const {rows,memory,covered}=fixture(),before=JSON.stringify(rows);
 const old=projectWorldPulse(rows,memory,{measure:estimate});
 const next=projectWorldPulse(rows,memory,{measure:estimate,projectionBudget:24000,coveredSources:covered,query:'Ada asks about the sapphire lighthouse code.'});
 const d=next.diagnostics.coldHand;
 assert.ok(d&&d.saved>4000,JSON.stringify(d));
 assert.ok(estimate(next.base)<=13200);
 assert.ok(d.activeDeferred>100&&d.historicalDeferred>20);
 const view=decode(next.base),full=decode(old.base);
 assert.deepEqual(view.active.find(r=>r.id==='deliver_letter'),full.active.find(r=>r.id==='deliver_letter'));
 assert.deepEqual(view.active.find(r=>r.id==='fresh_amber'),full.active.find(r=>r.id==='fresh_amber'));
 assert.deepEqual(view.active.find(r=>r.id==='sapphire_lighthouse').known,['Ada','Bea']);
 assert.deepEqual(next.audienceAnchors,old.audienceAnchors);
 assert.equal(JSON.stringify(rows),before);
 assert.equal(next.diagnostics.active,old.diagnostics.active);
 assert.match(next.base,/Omission is NOT loss, resolution, publicity or disclosure/);
 const quiet=projectWorldPulse(rows,memory,{measure:estimate,projectionBudget:24000,coveredSources:covered,query:'The garden is quiet.'});
 assert(!decode(quiet.base).active.some(r=>r.id==='sapphire_lighthouse'));
 assert(!decode(quiet.base).history.some(r=>r.id==='sapphire_lighthouse'));
 // Old records still accept valid original operations even if absent from a previous projection.
 const mes=envelope('Ada explicitly told Cora the lighthouse code.',[{op:'REVEAL',id:'sapphire_lighthouse',known:['Cora']}]);
 const updated=[...rows,{mes,_memoryRef:{id:'later',hash:'later'}}];
 const after=projectWorldPulse(updated,memory,{measure:estimate,projectionBudget:24000,coveredSources:covered,query:'garden'});
 assert.deepEqual(decode(after.base).active.find(r=>r.id==='sapphire_lighthouse').known,['Ada','Bea','Cora']);
 assert.equal(replayAnima(updated).errors.length,0);
 assert.equal(replayAnima(rows).active.find(r=>r.id==='sapphire_lighthouse').known.length,2);
 assert.equal(projectWorldPulse(rows,memory,{measure:estimate,projectionBudget:24000,coveredSources:new Set(),query:'garden'}).diagnostics.coldHand,null);
});
test('fixed budget compiler admits archive cards and no extra model call on a long World Pulse',()=>{
 const {rows,memory}=fixture(320);
 const p=projectMemory(memory,rows,'','Ada asks about the sapphire lighthouse code.',null,estimate,null,{sceneText:'Ada asks about the sapphire lighthouse code.',adaptiveMandatoryBudget:true});
 assert.ok(!p.blocked,p.notes.join('\n'));
 assert.ok(p.tokens<=24000);
 assert.ok(p.worldPulse.coldHand.saved>4000);
 assert.ok(p.archiveTokens>500||p.evidence.hand?.archiveSelected>0);
 const c=compile({rows,memory,preset:defaultPreset(),persona:{name:'Player'},settings:{context:100000,output:15000,recapOnly:true,recapDepth:4},draft:'Ada asks about the sapphire lighthouse code.'});
 assert.ok(!c.blocked,c.warnings.join('\n'));
 assert.ok(c.budget.layers.worldPulse<15000);
 assert.ok(c.budget.layers.archive>0);
 assert.ok(c.budget.memoryBudget.delivered<=24000);
 assert.equal(c.budget.memoryBudget.configured,24000);
 assert.equal(c.trace.filter(t=>t.source==='memory:world-pulse').length,1);
 const idx=c.trace.findIndex(t=>t.source==='memory:world-pulse');
 assert.ok(idx>c.trace.findLastIndex(t=>t.source.startsWith('history:')));
 if(process.env.STARLIGHT_PULSE_REPORT)console.log(JSON.stringify({worldPulse:c.budget.layers.worldPulse,archive:c.budget.layers.archive,verified:c.budget.layers.verified,delivered:c.budget.memoryBudget.delivered,cold:p.worldPulse.coldHand}));
});

test('cold hand never imports another branch and later restriction or correction takes precedence',()=>{
 const {rows,memory,covered}=fixture(240);
 const append=(list,text,ops)=>{const mes=envelope(text,ops);return [...list,{mes,_memoryRef:{id:'extra'+list.length,hash:createHash('sha256').update(mes).digest('hex')}}]};
 // Incorrectly broad provisional audience is explicitly narrowed. Keep old
 // version historical, never use it to override the corrected active row.
 const restriction='Ada clarified that Bea never learned the full code.';
 let next=append(rows,restriction,[{op:'RESTRICT',id:'sapphire_lighthouse',known:['Ada'],evidence:[{ref:rows.length,quote:restriction,sourceKind:'original'}]}]);
 assert.equal(replayAnima(next).errors.length,0);
 let p=projectWorldPulse(next,memory,{measure:estimate,projectionBudget:24000,coveredSources:new Set([...covered,next.at(-1)._memoryRef.id]),query:'sapphire lighthouse'});
 assert.deepEqual(decode(p.base).active.find(r=>r.id==='sapphire_lighthouse').known,['Ada']);
 assert(decode(p.base).history.filter(r=>r.id==='sapphire_lighthouse').every(r=>r.superseded));
 next=append(next,'Ada corrected the code to a copper lighthouse seal.',[{op:'CORRECT',id:'sapphire_lighthouse',text:'Ada learned the copper lighthouse seal.'}]);
 p=projectWorldPulse(next,memory,{measure:estimate,projectionBudget:24000,coveredSources:new Set(next.map(r=>r._memoryRef.id)),query:'sapphire lighthouse'});
 assert.equal(decode(p.base).active.find(r=>r.id==='sapphire_lighthouse').text,'Ada learned the copper lighthouse seal.');
 // An explicit new timeline is isolated; returning restores exact original state.
 const main=next;
 next=append(next,'A different timeline begins.',[{op:'BRANCH',id:'alternate'}]);
 for(let i=0;i<240;i++)next=append(next,'Alternate archive item '+i+'.',[{op:'ADD',id:'alt_'+i,kind:'knowledge',text:'Observer '+i+' independently recorded an unrelated alternate inventory entry at the eastern station and its accompanying dated ledger.',scope:'HIDDEN',known:['Observer '+i]}]);
 const allCovered=new Set(next.map(r=>r._memoryRef.id));
 p=projectWorldPulse(next,memory,{measure:estimate,projectionBudget:24000,coveredSources:allCovered,query:'Ada sapphire lighthouse'});
 assert(p.diagnostics.coldHand);
 assert(!decode(p.base).active.some(r=>r.id==='sapphire_lighthouse'));
 assert(!decode(p.base).history.some(r=>r.id==='sapphire_lighthouse'));
 assert.equal(replayAnima(next).branches.get('main').rows.get('sapphire_lighthouse').text,'Ada learned the copper lighthouse seal.');
 next=append(next,'The main timeline resumes.',[{op:'BRANCH',id:'main'}]);
 p=projectWorldPulse(next,memory,{measure:estimate,projectionBudget:24000,coveredSources:allCovered,query:'Ada copper lighthouse'});
 assert.deepEqual(decode(p.base).active.find(r=>r.id==='sapphire_lighthouse').known,['Ada']);
 assert(!decode(p.base).active.some(r=>r.id.startsWith('alt_')));
 assert.deepEqual(replayAnima(main).active.find(r=>r.id==='sapphire_lighthouse'),replayAnima(next).active.find(r=>r.id==='sapphire_lighthouse'));
});

test('uncovered or ambiguous current records and genuine ongoing state never disappear to fit a target',()=>{
 const {rows,memory,covered}=fixture(220);
 const add=(r,text,id,kind)=>{const mes=envelope(text,[{op:'ADD',id,kind,text,scope:'HIDDEN',known:['Ada']}]);r.push({mes,_memoryRef:{id:'tail'+r.length,hash:'tail'+r.length}})};
 add(rows,'Ada currently holds the sealed blue key.','current_key','item');
 add(rows,'Ada retains an ongoing sensitivity to the bright light.','current_health','health');
 add(rows,'Ada expressed a preference for quiet conversations.','current_preference','preference');
 add(rows,'Ada discovered an unarchived new clue.','uncovered_knowledge','knowledge');
 const p=projectWorldPulse(rows,memory,{measure:estimate,projectionBudget:1000,coveredSources:covered,query:'garden'});
 const ids=new Set(decode(p.base).active.map(r=>r.id));
 for(const id of ['current_key','current_health','current_preference','uncovered_knowledge','deliver_letter','fresh_amber'])assert(ids.has(id),id);
 assert(p.diagnostics.coldHand.mandatoryOverflow>0);
});

test('mixed 185-record journal matching the observed layer distribution still leaves room for other memory',()=>{
 const {rows,memory}=fixture(90);
 const types=[['state',34],['item',25],['belief',11],['task',8],['preference',5],['relationship',5],['identity',2],['location',2],['health',1]];
 for(const [kind,n] of types)for(let i=0;i<n;i++){
  const text='Character '+i+' established '+kind+' detail '+i+' for the current scene. The original account recorded its specific circumstances and current significance, with a distinct source and confirmed audience.';
  const mes=envelope(text,[{op:'ADD',id:kind+'_mix_'+i,kind,text,scope:'HIDDEN',known:['Character '+i]}]);rows.push({mes,_memoryRef:{id:'mixed'+rows.length,hash:createHash('sha256').update(mes).digest('hex')}});
 }
 const covered=new Set(rows.map(r=>r._memoryRef.id)),full=projectWorldPulse(rows,memory,{measure:estimate});
 const projected=projectWorldPulse(rows,memory,{measure:estimate,projectionBudget:24000,coveredSources:covered,query:'Ada asks about the sapphire lighthouse code.'});
 assert(projected.diagnostics.coldHand,JSON.stringify(full.diagnostics.metabolism));
 const actual=decode(projected.base);
 for(const [kind,n] of types)for(let i=0;i<n;i++)assert(actual.active.some(r=>r.id===kind+'_mix_'+i),'missing '+kind+'_mix_'+i);
 assert(estimate(projected.base)<17000);
 assert(estimate(full.base)-estimate(projected.base)>3500);
 if(process.env.STARLIGHT_PULSE_REPORT)console.log(JSON.stringify({mixedActive:projected.diagnostics.active,full:estimate(full.base),selected:estimate(projected.base),cold:projected.diagnostics.coldHand}));
});

test('rare bilingual primary cue wins over a long generic background during World Pulse pressure',()=>{
 const {rows,memory,covered}=fixture(420);
 const mes=envelope('Ada learned the sapphire compass location.',[{op:'ADD',id:'compass_anchor',kind:'knowledge',text:'The sapphire compass points toward the silent island.',scope:'HIDDEN',known:['Ada']}]);
 rows.push({mes,_memoryRef:{id:'covered_compass',hash:createHash('sha256').update(mes).digest('hex')}});
 covered.add('covered_compass');
 // Put many unrelated cues after the actual user question. These match the
 // larger distractor cluster much more frequently than the rare anchor.
 const query=('Warehouse inventory inspector recorded equipment and station entries. ').repeat(250);
 const projected=projectWorldPulse(rows,memory,{measure:estimate,projectionBudget:24000,coveredSources:covered,query,primary:'Где компас?'});
 assert(projected.diagnostics.coldHand);
 const clue=decode(projected.base).active.find(r=>r.id==='compass_anchor');
 assert(clue,'rare bilingual cue must appear as an operational current row');
 assert.deepEqual(clue.known,['Ada']);
 assert(estimate(projected.base)<=13200);
});

test('Lifecycle Integrity retains the exact later journal outcome beside an older unresolved obligation under pressure',()=>{
 const {rows,memory}=fixture(320);
 const append=(text,ops=[])=>{const mes=envelope(text,ops),r={mes,_memoryRef:{id:'lc'+rows.length,hash:createHash('sha256').update(mes).digest('hex')}};rows.push(r);return r};
 const request='Bea asked Ada for the amber compass instructions.';
 const start=append(request,[{op:'DAY',date:'2012-10-07'},{op:'ADD',id:'bea_amber_compass_instructions_request',kind:'task',text:request,scope:'HIDDEN',known:['Ada','Bea']}]);
 const at=rows.length;
 const outcome='Ada handed the amber compass instructions to Bea.';
 append(outcome,[{op:'DONE',id:'bea_amber_compass_instructions_request',outcome}]);
 append('A new day.',[{op:'DAY',date:'2012-10-08'}]);
 const f={id:'old-obligation',kind:'anima',category:'obligation',scope:'current',slot:'obligation:ada:bea-amber-compass-instructions',source:start._memoryRef,message:at,quote:request,text:request,hidden:true,knows:['Ada'],historyOnly:true,lifecycle:'unknown',uncertainty:'Later state not established'};
 memory.facts=[f];
 const covered=new Set(rows.map(r=>r._memoryRef.id)),options={measure:estimate,projectionBudget:24000,coveredSources:covered,query:'A distant station inventory.'};
 const before=JSON.stringify({rows,memory});
 const p=projectWorldPulse(rows,memory,options);
 assert(p.diagnostics.coldHand);assert.equal(p.diagnostics.lifecycleRecall.retained,1);
 const closed=decode(p.base).history.find(r=>r.id==='bea_amber_compass_instructions_request');
 assert.equal(closed?.status,'done');assert.equal(closed.outcome,outcome);assert.deepEqual(closed.known,['Ada','Bea']);
 assert.equal(memory.facts[0].lifecycle,'unknown');assert.equal(JSON.stringify({rows,memory}),before);
 assert(estimate(p.base)<=13200);
 const mismatched=projectWorldPulse(rows,{...memory,facts:[{...f,slot:'obligation:ada:bea-silver-compass-instructions'}]},options);
 assert.equal(mismatched.diagnostics.lifecycleRecall.retained,0);
 const oldBranch=rows.slice();append('Alternate story.',[{op:'BRANCH',id:'other'}]);
 assert.equal(projectWorldPulse(rows,memory,options).diagnostics.lifecycleRecall.retained,0);
 rows.splice(0,rows.length,...oldBranch);
 append('Bea explicitly asked again.',[{op:'REOPEN',id:'bea_amber_compass_instructions_request',text:'A new request for the instructions.'}]);
 assert.equal(projectWorldPulse(rows,memory,options).diagnostics.lifecycleRecall.retained,0);
});

test('archive request card carries its later journal outcome as one measured unit without changing its factual assertion',async()=>{
 const {archiveObligationCompanion}=await import('../lib/world-pulse/adapter.mjs');
 const card={archiveCard:true,f:{kind:'archive',text:'- Bea asked Ada for the amber compass instructions [m78, m80].'},line:'Historical request [m78, m80].'};
 const closure={id:'bea_amber_compass_instructions_request',source:91,created:81,result:'Ada handed the instructions to Bea.',status:'done',scope:'HIDDEN',known:['Ada']};
 const x=archiveObligationCompanion(card,[closure]);assert.equal(x.f,card.f);assert.match(x.line,/LATER JOURNAL OUTCOME/);assert.match(x.line,/"status":"done"/);assert.match(x.line,/"known":\["Ada"\]/);
 assert.equal(archiveObligationCompanion(card,[{...closure,source:65}]),card);
 assert.equal(archiveObligationCompanion(card,[{...closure,id:'bea_silver_compass_instructions_request'}]),card);
 assert.equal(archiveObligationCompanion(card,[closure,{...closure,id:'bea_amber_compass_instructions_task'}]),card);
 assert.equal(archiveObligationCompanion({...card,f:{...card.f,text:'Bea asked Ada for the amber compass instructions.'}},[closure]).line,card.line);
});

test('a recalled closed recipe request carries the later reported result, not unrelated names or a new duty',()=>{
 const {rows,memory,add}=fixture(320);
 const request='Bea asked Ada for the apple pie recipe.';
 const start=add(request,[{op:'DAY',date:'2012-10-07'},{op:'ADD',id:'bea_pie_recipe_request',kind:'task',text:request,scope:'HIDDEN',known:['Ada','Bea']}]);
 const fact={id:'recipe-obligation',kind:'anima',category:'obligation',scope:'current',slot:'obligation:ada:bea-pie-recipe',source:start._memoryRef,message:rows.length,quote:request,text:request,hidden:true,knows:['Ada'],historyOnly:true,lifecycle:'unknown',uncertainty:'Later state not established'};
 add('Ada handed the written apple pie recipe to Bea.',[{op:'DONE',id:'bea_pie_recipe_request',outcome:'Ada handed the written apple pie recipe to Bea.'}]);
 add('A new day.',[{op:'DAY',date:'2012-10-08'}]);
 const later='Cora told Ada that Bea baked the apple pie from her recipe and shared it with her family.';
 const result=add(later,[{op:'ADD',id:'bea_baked_apple_pie',kind:'knowledge',text:later,scope:'HIDDEN',known:['Cora','Ada']}]);
 add('Ada learned Bea bought a pie dish.',[{op:'ADD',id:'bea_pie_dish',kind:'knowledge',text:'Ada learned Bea bought a pie dish.',scope:'HIDDEN',known:['Ada']}]);
 add('Dora privately heard Bea discussing a pie recipe.',[{op:'ADD',id:'dora_secret_recipe',kind:'knowledge',text:'Dora privately heard Bea discussing a pie recipe.',scope:'HIDDEN',known:['Dora']}]);
 for(let i=0;i<40;i++)add('A quiet day passed.');
 add('It is now noon.',[{op:'CLOCK',time:'12:00'}]);
 memory.facts=[fact];
 const covered=new Set(rows.map(r=>r._memoryRef.id)),options={measure:estimate,projectionBudget:24000,coveredSources:covered,query:'Ada and Cora were quietly sitting in the garden.',sceneText:'Ada and Cora were quietly sitting in the garden.',primary:'Ada smiled.',playerName:'Ada'};
 const before=JSON.stringify({rows,memory}),p=projectWorldPulse(rows,memory,options),view=decode(p.base);
 assert.ok(p.diagnostics.coldHand);assert.equal(p.diagnostics.lifecycleRecall.retained,1);
 assert.equal(p.diagnostics.coldHand.continuityRecalled,1);
 assert.deepEqual(view.active.find(r=>r.id==='bea_baked_apple_pie')?.known,['Cora','Ada']);
 assert.equal(view.active.find(r=>r.id==='bea_baked_apple_pie')?.text,later);
 assert.equal(view.history.find(r=>r.id==='bea_pie_recipe_request')?.status,'done');
 assert(!view.active.some(r=>r.id==='bea_pie_dish'||r.id==='dora_secret_recipe'));
 assert.equal(JSON.stringify({rows,memory}),before);assert(estimate(p.base)<=13200);
 // Without a delivered earlier obligation, no name-only recall is introduced.
 const noClosure=projectWorldPulse(rows,{...memory,facts:[]},options);
 assert.equal(noClosure.diagnostics.coldHand.continuityRecalled,0);
 assert(!decode(noClosure.base).active.some(r=>r.id==='bea_baked_apple_pie'));
 const companion=noClosure.lifecycleCatalog.find(r=>r.id==='bea_pie_recipe_request')?.laterObservation;
 assert.equal(companion?.id,'bea_baked_apple_pie');assert.deepEqual(companion.known,['Cora','Ada']);
 const card={archiveCard:true,f:{kind:'archive',text:'Bea asked Ada for the apple pie recipe [m'+fact.message+'].'},line:'Earlier request.'};
 const cardWithOutcome=archiveObligationCompanion(card,noClosure.lifecycleCatalog);
 assert.equal(cardWithOutcome.f,card.f);assert.match(cardWithOutcome.line,/"id":"bea_baked_apple_pie"/);
 assert.match(cardWithOutcome.line,/"known":\["Cora","Ada"\]/);
 assert.match(cardWithOutcome.line,/"known":\["Ada","Bea"\]/);
 
 // Stale/removed source coverage cannot be resurrected by companion recall.
 const uncovered=projectWorldPulse(rows,memory,{...options,coveredSources:new Set([...covered].filter(id=>id!==result._memoryRef.id))});
 assert.equal(uncovered.diagnostics.coldHand.continuityRecalled,0);
 // An explicit new request reopens the duty; the old closure no longer triggers recall.
 add('Bea asked again.',[{op:'REOPEN',id:'bea_pie_recipe_request',text:'Bea asked for a fresh copy of the recipe.'}]);
 const reopened=projectWorldPulse(rows,memory,options);
 assert.equal(reopened.diagnostics.lifecycleRecall.retained,0);assert.equal(reopened.diagnostics.coldHand.continuityRecalled,0);
});

test('later plans, questions and new requests never displace the observed outcome companion',()=>{
 const {rows,memory,add}=fixture(320);
 const request='Bea asked Ada for the apple pie recipe.';
 const start=add(request,[{op:'DAY',date:'2012-10-07'},{op:'ADD',id:'bea_pie_recipe_request',kind:'task',text:request,scope:'HIDDEN',known:['Ada','Bea']}]);
 const fact={id:'recipe-obligation',kind:'anima',category:'obligation',scope:'current',slot:'obligation:ada:bea-pie-recipe',source:start._memoryRef,message:rows.length,quote:request,text:request,hidden:true,knows:['Ada'],historyOnly:true,lifecycle:'unknown',uncertainty:'Later state not established'};
 add('Ada handed the written apple pie recipe to Bea.',[{op:'DONE',id:'bea_pie_recipe_request',outcome:'Ada handed the written apple pie recipe to Bea.'}]);
 add('A new day.',[{op:'DAY',date:'2012-10-08'}]);
 const later='Cora told Ada that Bea baked the apple pie from her recipe and shared it with her family.';
 add(later,[{op:'ADD',id:'bea_baked_apple_pie',kind:'knowledge',text:later,scope:'HIDDEN',known:['Cora','Ada']}]);
 const laterAlternatives=[
  ['ada_wonders_pie_recipe','Ada wondered whether Bea might send another apple pie recipe next month.'],
  ['bea_plans_pie_recipe','Ada learned that Bea plans to try a different pie recipe tomorrow.'],
  ['bea_second_pie_request','Ada heard that Bea asked for another apple pie recipe.'],
  ['bea_pie_recipe_future','Ada learned Bea will try the apple pie recipe next month.'],
  ['bea_pie_recipe_theory','Ада предполагает, что Bea составит новый pie recipe.']
 ];
 for(const [id,text] of laterAlternatives)add(text,[{op:'ADD',id,kind:'knowledge',text,scope:'HIDDEN',known:['Ada']}]);
 for(let i=0;i<40;i++)add('A quiet day passed.');
 add('It is now noon.',[{op:'CLOCK',time:'12:00'}]);
 memory.facts=[fact];
 const opts=()=>({measure:estimate,projectionBudget:24000,coveredSources:new Set(rows.map(r=>r._memoryRef.id)),query:'Ada and Cora were quietly sitting in the garden.',sceneText:'Ada and Cora were quietly sitting in the garden.',primary:'Ada smiled.',playerName:'Ada'});
 const original=JSON.stringify({rows,memory}),p=projectWorldPulse(rows,memory,opts()),view=decode(p.base);
 assert.equal(p.diagnostics.lifecycleRecall.retained,1);
 assert.equal(p.diagnostics.coldHand.continuityRecalled,1);
 assert.deepEqual(view.active.find(r=>r.id==='bea_baked_apple_pie')?.known,['Cora','Ada']);
 assert(estimate(p.base)<=13200);
 // The ordinary recall lane still has the plans and guesses: no mutation or
 // unearned conclusion about what a character did or whose knowledge it is.
 assert.equal(JSON.stringify({rows,memory}),original);
 assert(laterAlternatives.every(([id])=>replayAnima(rows).active.some(r=>r.id===id)));
 const specific=projectWorldPulse(rows,{...memory,facts:[]},{...opts(),primary:'Ada wonders whether Bea might send another apple pie recipe next month.',query:'Ada wonders whether Bea might send another apple pie recipe next month.'});
 assert(decode(specific.base).active.some(r=>r.id==='ada_wonders_pie_recipe'));
 const without=projectWorldPulse(rows,{...memory,facts:[]},opts());
 const companion=without.lifecycleCatalog.find(r=>r.id==='bea_pie_recipe_request')?.laterObservation;
 assert.equal(companion?.id,'bea_baked_apple_pie');
 const card={archiveCard:true,f:{kind:'archive',text:'Bea asked Ada for the apple pie recipe [m'+fact.message+'].'},line:'Earlier request.'};
 const pulled=archiveObligationCompanion(card,without.lifecycleCatalog);
 assert.match(pulled.line,/"id":"bea_baked_apple_pie"/);
 assert.doesNotMatch(pulled.line,/ada_wonders_pie_recipe|bea_plans_pie_recipe|bea_second_pie_request/);
 assert.match(pulled.line,/"known":\["Cora","Ada"\]/);
 // A genuinely separate later occurrence is allowed. Names and dates are not
 // speculative verbs; the new report keeps its own independent audience.
 const second='Will told Ada that Bea baked the apple pie recipe again on May 2 and gave it to her neighbour.';
 add(second,[{op:'ADD',id:'bea_second_baked_pie',kind:'knowledge',text:second,scope:'HIDDEN',known:['Will','Ada']}]);
 for(let i=0;i<40;i++)add('A quiet day passed.');
 add('It is now noon.',[{op:'CLOCK',time:'12:00'}]);
 const next=projectWorldPulse(rows,{...memory,facts:[]},opts());
 const nextCompanion=next.lifecycleCatalog.find(r=>r.id==='bea_pie_recipe_request')?.laterObservation;
 assert.equal(nextCompanion?.id,'bea_second_baked_pie');assert.deepEqual(nextCompanion.known,['Will','Ada']);
 assert.equal(replayAnima(rows).active.find(r=>r.id==='bea_baked_apple_pie')?.text,later);
});

test('lowering the optional journal ceiling never changes the mandatory states or original audiences',()=>{
 const {rows,memory,covered}=fixture(220),before=JSON.stringify({rows,memory});
 const opts={measure:estimate,projectionBudget:24000,coveredSources:covered,query:'Ada asks about the sapphire lighthouse code and the distant station warehouse inventory ledger.',primary:'Ada asks about the sapphire lighthouse code.'};
 const normal=projectWorldPulse(rows,memory,opts),tight=projectWorldPulse(rows,memory,{...opts,projectionHandTarget:10500});
 assert(normal.diagnostics.coldHand&&tight.diagnostics.coldHand);
 assert.equal(tight.diagnostics.coldHand.target,10500);
 assert(estimate(tight.base)<estimate(normal.base));
 for(const id of ['deliver_letter','fresh_amber','sapphire_lighthouse'])assert.deepEqual(decode(tight.base).active.find(r=>r.id===id),decode(normal.base).active.find(r=>r.id===id));
 assert.deepEqual(tight.audienceAnchors,normal.audienceAnchors);
 assert.equal(JSON.stringify({rows,memory}),before);
});

test('one shared-cap retry rescues an exhausted contextual hand without dropping mandatory facts',()=>{
 const {rows,memory,add}=fixture(160);
 for(let i=0;i<55;i++){
  const text='Keeper '+i+' currently retains a unique sealed artifact. '+('It is an established restricted inventory constraint for that item and original source. '.repeat(7))+i;
  const r=add(text),at=rows.length;
  memory.facts.push({id:'protected-'+i,kind:'anima',category:'object',scope:'current',slot:'object:keeper:'+i,text,quote:text,source:r._memoryRef,message:at,hidden:true,knows:['Keeper '+i]});
 }
 for(let i=0;i<4;i++)add('A quiet day passed.');
 const query='Ada asks about the sapphire lighthouse code and distant station warehouse inventory ledger.';
 const opts={sceneText:query,contextualCues:[{text:query}],playerName:'Ada',deckPressure:true,adaptiveMandatoryBudget:true};
 const before=JSON.stringify({rows,memory});
 const unbalanced=projectMemory(memory,rows,'',query,null,estimate,null,{...opts,worldPulseHandTarget:13200});
 assert.equal(unbalanced.evidence.composer.selected,0);
 const improved=projectMemory(memory,rows,'',query,null,estimate,null,opts);
 assert(!improved.blocked);assert(improved.tokens<=24000);
 assert(improved.evidence.composer.selected>0);
 assert(improved.worldPulse.coldHand.target<unbalanced.worldPulse.coldHand.target);
 const verified=improved.blocks.find(b=>b.source==='memory:verified').content;
 for(const f of memory.facts)assert(verified.includes(f.text));
 assert.equal(JSON.stringify({rows,memory}),before);
});
