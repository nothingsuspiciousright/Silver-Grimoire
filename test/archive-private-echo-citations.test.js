import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {annotateArchivedSecretDuplicates} from '../lib/cross-layer-recall.js';
import {evidenceRowMap} from '../lib/evidence-sources.js';
const mes='<ru>Ada closed the door and wrote her private letter: <letter>Keep the old oak books safe until my return.</letter> In the courtyard Bela rang the bell.</ru>';
const source={id:'echo-row',hash:createHash('sha256').update(mes).digest('hex')};
const rows=[{mes:'Advance.'},{mes,_memoryRef:source},{mes:'Ciro opened the gate.'}],map=evidenceRowMap(rows),timeline={current:[true,true,true]};
const f={id:'echo',kind:'genesis',scope:'current',category:'quote',hidden:true,knows:['Ada North'],source,text:'Ada North → unknown: private letter; significance: asks the recipient to preserve the old books.',quote:'Keep the old oak books safe until my return.',message:2};
const body='## Narrative Chronicle\n- [m1–m2] Ada wrote that the books ought to be kept safe; Bela rang the courtyard bell.\n- [m3] Ciro opened the gate.';
const card=(text=body,extra={})=>({archiveCard:true,line:'[ARCHIVED CARD · Archive · m1–m12 · exact historical narrator context; not current state or disclosure; preserve original knowledge restrictions; omitted details unknown]\n'+text+'\n[/ARCHIVED CARD]',f:{text},...extra});
const call=(c,facts=[f],m=map,t=timeline)=>annotateArchivedSecretDuplicates([c],facts,m,t);
test('restricted private ECHO is scoped to its words/paraphrase inside a short range citation, not unrelated events',()=>{
 const c=card(),snapshot=structuredClone(c);
 const r=call(c);assert.equal(r.diagnostics.quoteLinesAnnotated,1);
 const lines=r.cards[0].line.split('\n');assert.match(lines[2],/Restricted ECHO at m2 HIDDEN · KNOWS: Ada North/);
 assert.match(lines[2],/quoted\/paraphrased words only; other events have separate permissions/);
 assert(!lines[2].includes('KNOWS: Bela'));assert.equal(lines[3],'- [m3] Ciro opened the gate.');
 assert.equal(r.cards[0].f.text,body);assert.deepEqual(c,snapshot);assert.strictEqual(r.cards[0].f,c.f);
});
test('private ECHO note does not claim public quotes, uncertain source, wrong or unbounded citations, new holders, or other branches',()=>{
 const c=card();
 for(const x of [{...f,hidden:false,knows:[]},{...f,quote:'Fabricated words'},{...f,source:{...source,hash:'changed'}},{...f,scope:'alternate'},{...f,audienceProjection:'restriction-unconfirmed'}])assert.strictEqual(call(c,[x]).cards[0],c);
 const off=call(c,[f],map,{current:[true,false,true]});assert.strictEqual(off.cards[0],c);
 for(const text of ['## Narrative Chronicle\n- [m3] Different event.','## Narrative Chronicle\n- [m1–m12] Entire archive summary.','## Narrative Chronicle\n- [m1, m2] Ambiguous citation.','## Narrative Chronicle\n- [m1–m2] HIDDEN · KNOWS: Ada North · note.']){const c=card(text);assert.strictEqual(call(c).cards[0],c);}
 const outside=card(body,{sourceRanges:[[1,1],[3,3]]});assert.strictEqual(call(outside).cards[0],outside);
});
test('conflicting private ECHO holders never become a merged audience; stale proof or selected swipe do not label',()=>{
 const c=card(),r=call(c,[f,{...f,id:'echo-two',knows:['Bela South']}]);
 assert.match(r.cards[0].line,/m2 HIDDEN · KNOWS: NONE CONFIRMED/);assert.doesNotMatch(r.cards[0].line,/KNOWS: Ada North|KNOWS: Bela South/);
 const stale=evidenceRowMap([rows[0],{...rows[1],swipes:['Different selected text']},rows[2]]);
 assert.strictEqual(call(c,[f],stale).cards[0],c);
});

import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';
import {providerBody} from '../lib/gateway/index.js';
test('real compiler preserves private writing content when a later holder knows the address but not the words',()=>{
 const make=(i,text,ops=[],is_user=false)=>{const mes=(is_user?text:'<ru>'+text+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details><summary>recap</summary>'+text+'</details></en>');return {mes,is_user,_memoryRef:{id:'private-writing-'+i,hash:createHash('sha256').update(mes).digest('hex')}}};
 const letter='Ada North wrote her private letter in the locked room: <letter>Keep the old oak books safe until my return.</letter> In the courtyard Bela South rang the bell.';
 const rs=Array.from({length:1500},(_,i)=>make(i,'An attendant catalogued exhibit '+i+' at the local museum.'));
 rs[0]=make(0,'The day began.',[],true);
 rs[1]=make(1,letter);
 rs[2]=make(2,'Ciro Lane accepted a folded, unread addressed envelope from Ada North.',[{op:'ADD',kind:'knowledge',id:'address-only',text:'Ciro Lane knows Ada North sent the envelope to Bela South, but has not read its contents.',scope:'HIDDEN',known:['Ciro Lane','Ada North']}]);
 const volumes=[];
 for(let i=0;i+80<=rs.length-14;i+=80){
  const part=rs.slice(i,i+80),lines=part.map((r,j)=>'- [m'+(i+j+1)+'] An attendant catalogued exhibit '+(i+j)+'.');
  if(i===0){lines.splice(0,3,'- [m1–m2] Ada North wrote in her private letter that the old oak books ought to be kept safe until her return; Bela South rang the courtyard bell.','- [m3] Ciro received the folded unread envelope addressed to Bela.');}
  volumes.push({id:'vol-'+i,title:'Book '+i,from:i+1,to:i+80,source:part.map(r=>r._memoryRef),text:'# Narrative Chronicle\n'+lines.join('\n'),approvedAt:'reviewed'});
 }
 rs.push(make(rs.length,'The group proceeds.',[],true),make(rs.length+1,'Ada North and Ciro Lane entered the library archive. Ada examined the old oak books and remembered her private letter to Bela South.'));
 const fact={...f,source:rs[1]._memoryRef};
 const state={...emptyMemory(),mode:'chronicle',recent:14,budget:24000,sharedAllocatorEnabled:true,worldPulseEnabled:true,stableConfig:{enabled:false,living:true,recallBudget:4000,maxRecall:3},evidenceConfig:{genesis:true,anima:true},volumes,facts:[fact],entities:['Ada North','Bela South','Ciro Lane'].map((name,i)=>({id:'npc-'+i,en:name,ru:name,canonicalByUser:true}))};
 const before=JSON.stringify({rs,state});
 const c=compile({rows:rs,memory:state,preset:defaultPreset(),persona:{name:'Reader'},settings:{context:100000,output:16000,recapOnly:true,recapDepth:4,regex:false},draft:'.',storyFormat:true});
 assert.equal(c.blocked,false);assert.equal(JSON.stringify({rs,state}),before);
 const wire=providerBody({protocol:'openai',model:'fixture',params:{},promptPostProcessing:'none'},c.messages,16000).messages.map(m=>m.content??'').join('\n');
 const line=wire.split('\n').find(l=>l.includes('old oak books ought to be kept safe'));assert(line,JSON.stringify({archive:c.budget.memoryHand,privacy:c.memory.evidence?.archiveSecretDuplicates,match:wire.split('\n').filter(l=>l.includes('old oak books')).map(l=>l.slice(0,350))}));
 assert.match(line,/Restricted ECHO at m2 HIDDEN · KNOWS: Ada North/);
 assert.doesNotMatch(line,/KNOWS: (?:Bela|Ciro)/);
});
