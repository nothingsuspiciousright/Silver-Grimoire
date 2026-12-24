import test from 'node:test';
import assert from 'node:assert/strict';
import {linkPalimpsest} from '../lib/palimpsest.js';
import {psycheHistory,selectPsyche} from '../lib/psyche-history.js';
import {readPsycheAnnotations} from '../lib/psyche-recap.js';
import {recapEnvelope} from '../lib/memory-core.js';
import {collectVolumePsyche,verifiedVolumePsyche,psycheSource} from '../lib/psyche-ledger.js';
const text='INTERIOR [RESIDUE | owner: Ada | known: Ada | item: blue-letter]: The letter recalled winter.';
const row={mes:'<ru>Ada found a letter.</ru><en>'+text+'</en>',_memoryRef:{id:'r',hash:'h'}};
const fact={kind:'anima',category:'object',scope:'current',slot:'object:blue-letter:location',quote:'The letter was in the desk.',source:{id:'f',hash:'hf'},hidden:true,knows:['Bea']};
const rowMap=new Map([['f',{hash:'hf',index:0}]]);
const objectRow={mes:'<ru>Bea checked the desk alone. The letter was in the desk.</ru><en>Bea checked the desk.</en>',_memoryRef:fact.source};
const sourceMap=new Map([['f',{hash:'hf',row:objectRow}]]);
const segments=[0,0,0];
const verified=(history,facts=[fact],options={})=>linkPalimpsest(history,facts,rowMap,{sourceMap,segments,...options});
const episode=(id,owner,itemKey,message=3)=>({id,kind:'residue',owner,itemKey,message,line:1,status:'attributed',text:'The letter recalled winter.',quote:'annotation '+id,hidden:true,declaredAudience:[owner],confirmedKnows:[]});
test('explicit RESIDUE item references parse in v3 only; v2 volume warnings remain valid',async()=>{
 const r=readPsycheAnnotations(row,recapEnvelope(row.mes));assert.equal(r.records[0].itemKey,'blue-letter');assert.equal(r.records[0].readerVisibility,'revealed');
 const old=psycheSource(row,row._memoryRef,recapEnvelope,{schema:2});
 assert.equal(old.records.length,0);assert.equal(old.warnings.length,1);
 const v={id:'v',source:[row._memoryRef],psyche:{schema:2,...old}};
 assert.deepEqual(verifiedVolumePsyche([{v,start:0,end:1}],[row],recapEnvelope).invalidVolumes,[]);
 const fresh=await collectVolumePsyche(v.source,async()=>row,recapEnvelope);assert.equal(fresh.schema,5);assert.equal(fresh.records[0].itemKey,'blue-letter');
 const checked=verifiedVolumePsyche([{v:{...v,psyche:fresh},start:0,end:1}],[row],recapEnvelope);assert.equal(checked.records[0].itemKey,'blue-letter');
 const publicRow={mes:'<ru>story</ru><en>RESIDUE [owner: Ada | known: Ada | item: blue-letter]: The letter recalled winter.</en>'};
 assert.equal(readPsycheAnnotations(publicRow,recapEnvelope(publicRow.mes)).records[0].itemKey,'blue-letter');
});
test('Palimpsest anchors only explicit exact keys with earlier verified object evidence',()=>{
 const h=psycheHistory([episode('a','Ada','blue-letter'),episode('b','Bea','blue-letter'),episode('c','Ada','Blue-letter'),episode('d','Ada','missing'),episode('e','Ada',undefined)]);
 const p=verified(h);
 // Only the recorded holder can anchor a private object; the association's
 // declared audience is never independent evidence of access.
 assert.deepEqual(p.palimpsest,{declared:4,anchored:1,deferred:3});
 assert.deepEqual(p.episodes.filter(x=>x.itemLink?.status==='declared-reference').map(x=>x.owner),['Bea']);
 assert.equal(p.episodes.find(x=>x.id==='a').itemLink.status,'unresolved');
 const shared=verified(h,[{...fact,knows:['Ada','Bea']}],{sourceMap:new Map([['f',{hash:'hf',row:{...objectRow,mes:'<ru>Ada and Bea checked the desk together. The letter was in the desk.</ru>'}}]])});
 assert.deepEqual(shared.palimpsest,{declared:4,anchored:2,deferred:2});
 assert.ok(p.episodes.every(x=>x.confirmedKnows.length===0));assert.equal(h.episodes[0].itemLink,undefined);
 assert.equal(linkPalimpsest(h,[fact],new Map(),{sourceMap,segments}).palimpsest.anchored,0);
 assert.equal(verified(h,[fact],{blockedSlots:['object:blue-letter:condition']}).palimpsest.anchored,0);
 assert.equal(linkPalimpsest(h,[fact],new Map([['f',{hash:'hf',index:8}]]),{sourceMap}).palimpsest.anchored,0);
 assert.equal(verified(h,[{...fact,sourceMode:'belief'}]).palimpsest.anchored,0);
 assert.equal(verified(h,[{...fact,quote:'Bea checked the desk.'}]).palimpsest.anchored,0); // recap text alone cannot authenticate object evidence
 assert.equal(verified(h,[fact],{segments:[0,1,1]}).palimpsest.anchored,0);
});
test('historical item associations never transfer knowledge or force recall from an item alone',()=>{
 const h=psycheHistory([episode('a','Ada','blue-letter')]);
 const historical={...fact,historyOnly:true,lifecycle:'unknown'};
 // The already reviewed object fact grants access to its stated holders
 // only; the independent Psyche association never promotes knowledge.
 const inaccessible=verified(h,[historical]);
 const measure=s=>Math.ceil(s.length/3);
 const recalled=selectPsyche(inaccessible,'Ada found the letter',{measure,budget:1000});
 assert.deepEqual(recalled.selected,['a']);
 assert.doesNotMatch(recalled.content,/objectAssociation|Bea|desk/);
 const sharedRow={...objectRow,mes:'<ru>Ada and Bea checked the desk together. The letter was in the desk.</ru><en>Both checked the desk.</en>'};
 const p=verified(h,[{...historical,knows:['Ada','Bea']}],{sourceMap:new Map([['f',{hash:'hf',row:sharedRow}]])});
 assert.equal(selectPsyche(p,'letter winter',{measure,budget:1000}).selected.length,0);
 const result=selectPsyche(p,'Ada found the letter',{measure,budget:1000});
 assert.deepEqual(result.selected,['a']);assert.match(result.content,/"objectAssociation":\{"status":"declared-reference"/);
 assert.match(result.content,/"confirmedKnows":\[\]/);assert.doesNotMatch(result.content,/Bea|desk/);
 assert.equal(selectPsyche(p,'Ada letter',{measure,budget:1}).selected.length,0);
});
