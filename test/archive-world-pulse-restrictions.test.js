import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {annotateArchivedSecretDuplicates} from '../lib/cross-layer-recall.js';
import {evidenceRowMap} from '../lib/evidence-sources.js';
import {primaryProse} from '../lib/audit-source-packet.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';
import {providerBody} from '../lib/gateway/index.js';
const claim='Mira Vale delivered the handwritten ginger biscuit recipe to Ilya Frost in a cream envelope.';
const other='Sofia Reed catalogued seven brass instruments.';
const request='Ilya Frost asked Mira Vale for the handwritten recipe for ginger biscuits.';
const second='Ilya Frost asked Mira Vale to bake another batch of ginger biscuits.';
const make=(i,text,ops=[],user=false)=>{const mes=user?text:'<ru>'+text+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details><summary>recap</summary>'+text+'</details></en>';return {mes,is_user:user,_memoryRef:{id:'wp-privacy-'+i,hash:createHash('sha256').update(mes).digest('hex')}}};
const anchor={id:'recipe_request',text:claim,scope:'HIDDEN',known:['Ilya Frost','Mira Vale'],source:1};
const baseRows=[make(0,request),make(1,claim+' '+other),make(2,'The group proceeded.')];
const map=evidenceRowMap(baseRows),timeline={current:[true,true,true]};
const raw=(text=claim,extra={})=>({archiveCard:true,originalExcerpt:true,originalMessage:2,originalOffset:[0,text.length],originalSource:baseRows[1]._memoryRef,sourceRanges:[[2,2]],f:{text},line:'[ARCHIVED EXCERPT · Story · m2 · exact selected original prose; historical narrator context, not current state or disclosure; no new character knowledge]\n'+text+'\n[/ARCHIVED EXCERPT]',...extra});
const chron=(text)=>({archiveCard:true,f:{text},line:'[ARCHIVED CARD · Story · m1–m3 · exact historical narrator context; no new character knowledge]\n'+text+'\n[/ARCHIVED CARD]'});
const annotate=(card,anchors=[anchor],t=timeline,m=map)=>annotateArchivedSecretDuplicates([card],[],m,t,anchors);
test('a provisional journal restriction follows only an exact, selected raw excerpt or an exact independent archive line',()=>{
 const original=raw(),body='# Narrative Chronicle\n- [m2] '+claim+'\n- [m2] '+other,card=chron(body),snapshot=structuredClone([original,card]);
 const a=annotate(original);assert.equal(a.diagnostics.journalLinesAnnotated,1);
 assert.match(a.cards[0].line,/World Pulse restriction at m2 HIDDEN · KNOWS: Ilya Frost, Mira Vale · provisional journal audience, no grant of knowledge/);
 assert.equal(a.cards[0].f.text,claim);assert.strictEqual(a.cards[0].f,original.f);
 const b=annotate(card);assert.equal(b.diagnostics.journalLinesAnnotated,1);assert.match(b.cards[0].line,/World Pulse restriction at m2 HIDDEN/);assert(b.cards[0].line.endsWith('- [m2] '+other+'\n[/ARCHIVED CARD]'));
 assert.deepEqual([original,card],snapshot);
});
test('journal-copy restriction cannot be moved to another source, a partial mixed sentence, or a stale swipe',()=>{
 for(const c of [raw(claim,{originalSource:{...baseRows[1]._memoryRef,hash:'changed'}}),raw(claim,{originalOffset:[1,claim.length+1]}),raw(claim,{sourceRanges:[[1,1]]}),raw(claim+' '+other),chron('# Narrative Chronicle\n- [m1] '+claim),chron('# Narrative Chronicle\n- [m1–m2] '+claim),chron('# Narrative Chronicle\n- [m2] '+claim+' '+other)])assert.strictEqual(annotate(c).cards[0],c);
 const c=raw();assert.strictEqual(annotate(c,[{...anchor,scope:'UNSPECIFIED'}]).cards[0],c);
 assert.strictEqual(annotate(c,[anchor],{current:[true,false,true]}).cards[0],c);
 const stale=evidenceRowMap([baseRows[0],{...baseRows[1],swipes:['Different selected text']},baseRows[2]]);assert.strictEqual(annotate(c,[anchor],timeline,stale).cards[0],c);
 const conflict=annotate(c,[anchor,{...anchor,known:['Sofia Reed']}]);assert.match(conflict.cards[0].line,/KNOWS: NONE CONFIRMED/);assert.doesNotMatch(conflict.cards[0].line,/KNOWS: Sofia Reed/);
 const deferred=annotate(c,[{...anchor,scope:'UNSPECIFIED',audienceDeferred:true,known:['Sofia Reed']}]);assert.match(deferred.cards[0].line,/KNOWS: NONE CONFIRMED/);
});
test('real compiler send and swipe preserve prior duty holders separately from outcome witnesses, never confuse a second task',()=>{
 const rows=Array.from({length:500},(_,i)=>make(i,'Ordinary journey through the countryside; the visitors walked home.'));
 rows[1]=make(1,request,[{op:'ADD',kind:'task',id:'recipe_request',scope:'HIDDEN',known:['Mira Vale','Ilya Frost'],text:request}]);
 rows[3]=make(3,claim,[{op:'DONE',id:'recipe_request',outcome:claim}]);
 rows[7]=make(7,other);
 rows[431]=make(431,second,[{op:'ADD',kind:'task',id:'recipe_batch',scope:'HIDDEN',known:['Mira Vale','Ilya Frost'],text:second}]);
 const volumes=[];
 for(let i=0;i+40<=rows.length-14;i+=40){const part=rows.slice(i,i+40),text='# Narrative Chronicle\n- [m'+(i+1)+'] The visitors walked home.\n- [m'+(i+40)+'] Ordinary journey.';volumes.push({id:'vol-'+i,title:'Book '+i,from:i+1,to:i+40,source:part.map(r=>r._memoryRef),text,approvedAt:'reviewed'})}
 const memory={...emptyMemory(),mode:'chronicle',recent:14,budget:24000,sharedAllocatorEnabled:true,worldPulseEnabled:true,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},evidenceConfig:{genesis:true,anima:true},volumes,entities:['Mira Vale','Ilya Frost','Sofia Reed'].map((en,i)=>({id:'name-'+i,en,ru:en,canonicalByUser:true}))};
 const before=JSON.stringify({rows,memory});
 const query='Sofia Reed asks about the cream envelope and handwritten recipe.';
 for(const swipe of [false,true]){
  const rs=swipe?[...rows,make(rows.length,query,[],true)]:rows;
  const p=compile({rows:rs,memory,preset:defaultPreset(),persona:{name:'Reader'},settings:{context:100000,output:16000,recapOnly:true,recapDepth:4,regex:false},draft:swipe?'':query,generationType:swipe?'swipe':'normal',replacementPending:swipe,storyFormat:true});
  assert.equal(p.blocked,false);assert(p.budget.memoryBudget.delivered<=24000);
  const wire=providerBody({protocol:'openai',model:'fixture',params:{},promptPostProcessing:'none'},p.messages,16000).messages.map(m=>m.content??'').join('\n');
  assert.match(wire,/"id":"recipe_request","kind":"task","status":"done"/);assert.match(wire,/"id":"recipe_batch","kind":"task","status":"active"/);
  const excerpt=wire.match(/\[ARCHIVED EXCERPT[^\n]*\]\n[^]*?\[\/ARCHIVED EXCERPT\]/g)?.find(s=>s.includes(claim));
  assert(excerpt,JSON.stringify(p.memory.evidence.hand));assert.match(excerpt,/World Pulse outcome at m4 HIDDEN · OUTCOME KNOWS: NONE CONFIRMED BY JOURNAL · earlier duty holders: Ilya Frost, Mira Vale/);assert.doesNotMatch(excerpt,/KNOWS: Sofia Reed/);
 }
 assert.equal(JSON.stringify({rows,memory}),before);
});

test('closed invitation does not transfer a private offscreen outcome to the earlier invitees; explicit observation still eligible',async()=>{
 const {projectWorldPulse}=await import('../lib/world-pulse/adapter.mjs');
 const invitation='Avery invited Bea to the workshop after lunch.';
 const result='Bea visited Cora; alone in the workshop Avery put the spare tag in a drawer.';
 const rows=[make(0,invitation,[{op:'ADD',kind:'task',id:'workshop_invitation',scope:'HIDDEN',known:['Avery','Bea'],text:invitation}]),make(1,result,[{op:'DONE',id:'workshop_invitation',outcome:result}]),make(2,'Bea drank tea with Cora.')];
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,worldPulseEnabled:true};
 const before=JSON.stringify(rows),p=projectWorldPulse(rows,memory);
 const outcome=p.archiveOutcomeAnchors[0];assert.equal(outcome.text,result);assert.deepEqual(outcome.known,[]);assert.deepEqual(outcome.requestKnown,['Avery','Bea']);assert.equal(outcome.source,1);
 assert.match(p.base,/"known":\["Avery","Bea"\]/);assert.match(p.base,/"outcomeKnown":\[\]/);assert.match(p.base,/not confirmed recipients of its outcome/);
 const card={archiveCard:true,originalExcerpt:true,originalMessage:2,originalOffset:[0,result.length],originalSource:rows[1]._memoryRef,sourceRanges:[[2,2]],f:{text:result},line:'[ARCHIVED EXCERPT · Story · m2 · exact selected original prose; historical narrator context, not current state or disclosure; no new character knowledge]\n'+result+'\n[/ARCHIVED EXCERPT]'};
 const r=annotateArchivedSecretDuplicates([card],[],evidenceRowMap(rows),{current:[true,true,true]},p.archiveOutcomeAnchors);
 assert.match(r.cards[0].line,/OUTCOME KNOWS: NONE CONFIRMED BY JOURNAL · earlier duty holders: Avery, Bea/);assert.doesNotMatch(r.cards[0].line,/KNOWS: Avery, Bea/);assert(r.cards[0].line.includes(result));
 // A genuinely separate restricted observation of the full outcome uses
 // its own audience, never the invitation's holders or the closure alone.
 const observed={...outcome,outcomeOnly:false,audienceDeferred:false,known:['Avery']};const independent=annotateArchivedSecretDuplicates([card],[],evidenceRowMap(rows),{current:[true,true,true]},[outcome,observed]);assert.match(independent.cards[0].line,/KNOWS: Avery · provisional journal audience/);assert.doesNotMatch(independent.cards[0].line,/KNOWS: Avery, Bea/);
 assert.equal(JSON.stringify(rows),before);
});
