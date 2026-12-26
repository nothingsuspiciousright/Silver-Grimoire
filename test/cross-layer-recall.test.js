import test from 'node:test';
import assert from 'node:assert/strict';
import {crossLayerRecall} from '../lib/cross-layer-recall.js';
const text='Ada North read the secret note: the cobalt wax seal identifies the lost observatory ledger; she alone knows the exact marking.';
const claim={id:'cobalt_seal',kind:'knowledge',status:'active',source:1,scope:'HIDDEN',known:['Ada North'],text};
const fact={id:'f',index:1,f:{kind:'genesis',category:'secret',scope:'current',hidden:true,knows:['Ada North'],text}};
const card=(body,extra={})=>({id:'archive-card:volume:0',archiveCard:true,f:{kind:'archive',text:body,hidden:true,knows:[]},line:'[ARCHIVED CARD]\n'+body+'\n[/ARCHIVED CARD]',...extra});
const unrelated='Ada North and Bela South wander past an orchard.';
test('only exact source and audience duplicates of optional old claims can leave the current hand',()=>{
 const guard=crossLayerRecall({deferred:[claim],actualScene:unrelated});assert(guard.shouldDeferFact(fact));
 for(const r of [{...fact,index:2},{...fact,linked:true},{...fact,members:['x']},{...fact,f:{...fact.f,knows:['Bela South']}},{...fact,f:{...fact.f,hidden:false}},{...fact,f:{...fact.f,text:text+' A new qualifier.'}},{...fact,f:{...fact.f,sourceBasis:'recap'}},{...fact,f:{...fact.f,uncertainty:true}},{...fact,f:{...fact.f,due:'2007-03-03'}},{...fact,f:{...fact.f,category:'obligation'}}])assert(!guard.shouldDeferFact(r));
 for(const deferred of [[],[{...claim,audienceWarning:'Unknown'}],[{...claim,scope:'KNOWN'}],[{...claim,kind:'health'}],[{...claim,slot:'condition:ada'}]])assert(!crossLayerRecall({deferred,actualScene:unrelated}).shouldDeferFact(fact));
 const duty='Ada North must return a silver key by Tuesday, and Bela knows.';
 assert(!crossLayerRecall({deferred:[{...claim,text:duty}],actualScene:unrelated}).shouldDeferFact({...fact,f:{...fact.f,text:duty}}));
 assert(!crossLayerRecall({deferred:[claim],actualScene:''}).shouldDeferFact(fact));
});
test('archive projection omits only exact standalone source-cited copies and preserves the rest verbatim',()=>{
 const due='- [m3] Ada North must return the borrowed silver key.';
 const a=card('# Narrative Chronicle\n- [m2] '+text.slice(0,100)+'\n'+due+'\n- [m5] Another different past scene.');
 const b=card('# Narrative Chronicle\n### Friday, March 2, 2007\n* **E1 (Note)**: '+text+' [m2]\n* **E2 (Return)**: Ada North must return the key. [m3–m4]',{id:'b'});
 const different=card('# Narrative Chronicle\n- [m8] '+text+'\n'+due,{id:'c'});
 const mixed=card('# Narrative Chronicle\n- [m2] '+text+'\nA continuation without a citation cannot be split.',{id:'d'});
 const section=card('# Hidden Knowledge\n- [m2] '+text,{id:'e'});
 const ranged=card('# Narrative Chronicle\n- [m2–m4] '+text,{id:'f'});
 const inputs=[a,b,different,mixed,section,ranged],snap=JSON.stringify(inputs),r=crossLayerRecall({deferred:[claim],actualScene:unrelated,archiveCards:inputs});
 assert.equal(r.diagnostics.archiveLinesDeferred,2);assert.equal(r.diagnostics.archiveCardsChanged,2);
 assert(!r.cards[0].line.includes('cobalt wax seal'));assert(r.cards[0].line.includes(due));assert(r.cards[0].f.text.includes('Another different past scene.'));
 assert(!r.cards[1].line.includes('cobalt wax seal'));assert(r.cards[1].line.includes('* **E2 (Return)**: Ada North must return the key. [m3–m4]'));
 assert.deepEqual(r.cards.slice(2),inputs.slice(2));assert.equal(JSON.stringify(inputs),snap);
 const returned=crossLayerRecall({deferred:[],actualScene:'Ada North studies the wax seal.',archiveCards:inputs});assert.deepEqual(returned.cards,inputs);
});

test('a separately reviewed original quotation with two actual scene topics stays independently eligible',()=>{
 const quote='Ада Норт всмотрелась в гравировку на латунном навигационном приборе.';
 const f={...fact,f:{...fact.f,quote}};
 assert(!crossLayerRecall({deferred:[claim],actualScene:'Ада Норт подняла латунный навигационный прибор и снова изучила гравировку.',people:['Ada North','Ада Норт']}).shouldDeferFact(f));
 assert(crossLayerRecall({deferred:[claim],actualScene:'Ада Норт прогулялась по саду.',people:['Ada North','Ада Норт']}).shouldDeferFact(f));
});
