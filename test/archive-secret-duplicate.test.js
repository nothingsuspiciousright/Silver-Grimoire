import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {annotateArchivedSecretDuplicates} from '../lib/cross-layer-recall.js';
import {evidenceRowMap} from '../lib/evidence-sources.js';
const secret='Ada North read the secret note: the cobalt wax seal identifies the lost observatory ledger; she alone knows the exact marking.';
const mes=`<ru>${secret}</ru>`;
const source={id:'row_1',hash:createHash('sha256').update(mes).digest('hex')};
const rows=[{mes:'Advance.'},{mes,_memoryRef:source}];
const map=evidenceRowMap(rows),timeline={current:[true,true]};
const fact={id:'f_cobalt',kind:'genesis',scope:'current',category:'secret',hidden:true,knows:['Ada North'],source,text:secret,quote:secret,message:2};
const clipped=secret.slice(0,92);
const card=(body,extra={})=>({archiveCard:true,id:'archive-card:test',index:0,line:'[ARCHIVED CARD · Archive · m1–m8 · exact historical narrator context; not current state or disclosure; preserve original knowledge restrictions; omitted details unknown]\n'+body+'\n[/ARCHIVED CARD]',f:{kind:'archive',category:'event',text:body,hidden:false,knows:[]},...extra});
const call=(cards,facts=[fact],sourceMap=map,tl=timeline)=>annotateArchivedSecretDuplicates(cards,facts,sourceMap,tl);
const head='# Narrative Chronicle\n';
const publicLine='- [m3] Bela South openly showed the old museum compass to her friends.';

test('annotate only the matching complete or clipped source cited line, leaving retrieval data and source untouched',()=>{
 for(const body of [head+'- [m2] '+secret+'\n'+publicLine,head+'- '+clipped+' [m2]\n'+publicLine,head+'* **E1 (Note)**: '+secret+' [m2]\n'+publicLine]){
  const original=card(body),snapshot=structuredClone(original);
  const r=call([original]);assert.equal(r.diagnostics.linesAnnotated,1);
  assert.match(r.cards[0].line,/HIDDEN · KNOWS: Ada North · declared audience at cited event; later disclosure only if independently proven/u);
  assert.equal(r.cards[0].line.split('\n').at(-2),publicLine);
  assert.equal(r.cards[0].f.text,body);assert.deepEqual(original,snapshot);
  assert.equal(r.cards[0].f,original.f);assert.deepEqual(fact.knows,['Ada North']);
 }
});
test('cited excerpt with independent complete item is eligible',()=>{
 const body='- [m2] '+clipped,heading='Original Chronicle';
 const c={archiveCard:true,archiveFragment:true,sourceRanges:[[2,2]],fragmentHeading:heading,f:{text:body},line:'[ARCHIVED EXCERPT · Archive · m2–m2 · exact historical narrator context, not current state or disclosure; original restrictions remain; omitted details unknown]\n'+heading+'\n'+body+'\n[/ARCHIVED EXCERPT]'};
 const r=call([c]);assert.equal(r.diagnostics.linesAnnotated,1);assert.match(r.cards[0].line,/HIDDEN · KNOWS: Ada North/u);assert.equal(r.cards[0].f.text,body);
});
test('mixed prose, range/multiple citations, other source and merely similar text are never relabelled',()=>{
 const variants=[head+'- [m2] '+clipped+'\nA paragraph without citation.',head+'- [m2–m3] '+secret,head+'- [m2, m3] '+secret,head+'- [m3] '+secret,head+'- [m2] '+secret.replace('cobalt','purple'),head+'- [m2] '+clipped+' [m3]',head+'- [m2] Ada North read the secret note:',head+'- [m2] HIDDEN · KNOWS: Ada North · '+clipped];
 for(const body of variants){const c=card(body);assert.equal(call([c]).cards[0],c,body);}
});
test('stale/unsupported, hidden row, mismatched selected swipe and off-branch source are not eligible',()=>{
 const c=card(head+'- [m2] '+clipped);
 for(const f of [{...fact,source:{...source,hash:'stale'}},{...fact,quote:'invented'}, {...fact,hidden:false},{...fact,audienceProjection:'restriction-unconfirmed'}, {...fact,support:[{source,quote:secret}]}, {...fact,scope:'alternate'}])assert.equal(call([c],[f]).cards[0],c);
 for(const row of [{...rows[1],is_hidden:true},{...rows[1],swipes:['not selected']},{...rows[1],is_system:true}])assert.equal(call([c],[fact],evidenceRowMap([rows[0],row])).cards[0],c);
 assert.equal(call([c],[fact],map,{current:[true,false]}).cards[0],c);
});
test('no holder inferred from archived prose or union of contradictory source-time permissions',()=>{
 const c=card(head+'- [m2] '+clipped),other={...fact,id:'competing',knows:['Bela South']};
 for(const facts of [[{...fact,knows:[],unconfirmedKnows:['Ada North'],audienceProjection:'proof-unconfirmed',permissionProof:[]}],[fact,other]]){
  const r=call([c],facts);assert.match(r.cards[0].line,/HIDDEN · KNOWS: NONE CONFIRMED/u);assert.doesNotMatch(r.cards[0].line,/KNOWS: Ada North|Bela South/u);
 }
 assert.equal(call([c],[fact,other]).diagnostics.ambiguous,1);
});

test('later permission proofs cannot be copied back to an earlier archive citation',()=>{
 const c=card(head+'- [m2] '+clipped),lateMes='<ru>Bela South reads the note.</ru>',lateSource={id:'row_2',hash:createHash('sha256').update(lateMes).digest('hex')};
 const lateFact={...fact,knows:['Ada North','Bela South'],permissionProof:[{name:'Ada North',source,quote:secret},{name:'Bela South',source:lateSource,quote:'Bela South reads the note.'}]};
 const lateMap=evidenceRowMap([...rows,{mes:lateMes,_memoryRef:lateSource}]);
 assert.equal(call([c],[lateFact],lateMap,{current:[true,true,true]}).cards[0],c);
 assert.equal(call([c],[{...lateFact,source:lateSource,quote:'Bela South reads the note.',support:[{source,quote:secret}]}],lateMap,{current:[true,true,true]}).cards[0],c);
});

import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';
import {effectiveChronicle} from '../lib/chronicle-settings.js';
import {providerBody} from '../lib/gateway/index.js';
test('compiled and transmitted long history retains explicit source audience on old clipped archive duplicate',()=>{
 const makeRow=(n,mes,is_user=false)=>({mes,is_user,_memoryRef:{id:'r'+n,hash:createHash('sha256').update(mes).digest('hex')}});
 const wrap=(t,ops=[])=>'<ru>'+t+'</ru>'+ (ops.length?'\n<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->':'')+'\n<en><details><summary>recap</summary>'+t+'</details></en>';
 const worldSecret={op:'ADD',id:'cobalt_seal',kind:'knowledge',text:secret,scope:'HIDDEN',known:['Ada North']};
 const rs=[makeRow(0,'Scene starts.',true),makeRow(1,wrap(secret,[worldSecret]))],texts=['Scene starts.',secret];
 const vols=[];
 for(let i=2;i<1500;i++){
  const t=i%2?'At the garden pavilion, the group continued an ordinary quiet conversation by the shelves.':'The next scene continues.';
  rs.push(makeRow(i,i%2?wrap(t):t,i%2===0));texts.push(t);
 }
 for(let n=0;n+80<=rs.length-16;n+=80){const part=rs.slice(n,n+80);vols.push({id:'v'+n,title:'Book '+n,from:n+1,to:n+80,approvedAt:'reviewed',source:part.map(r=>r._memoryRef),text:'# Narrative Chronicle\n'+texts.slice(n,n+80).map((t,j)=>'- [m'+(n+j+1)+'] '+t.slice(0,100)).join('\n')});}
 rs.push(makeRow(rs.length,'The group proceeds.',true),makeRow(rs.length+1,wrap('At the north observatory, Ada North and Bela South entered the archive. Bela held an antique ledger while Ada tilted a piece of cobalt wax toward the lamp. They paused in the quiet of the room.')));
 const stored={...emptyMemory(),mode:'chronicle',budget:24000,recent:2,worldPulseEnabled:true,stableConfig:{enabled:false,living:true,recallBudget:4000,maxRecall:3},evidenceConfig:{genesis:true,anima:true},volumes:vols,facts:[{...fact,source:rs[1]._memoryRef}],entities:['Ada North','Bela South'].map((name,i)=>({id:'actor'+i,en:name,ru:name,canonicalByUser:true}))};
 const memory=effectiveChronicle(stored,null),before=JSON.stringify({rs,memory});
 const c=compile({rows:rs,memory,preset:defaultPreset(),persona:{name:'Ada North'},settings:{context:100000,output:16000,recapOnly:true,recapDepth:4,regex:false},draft:'.',storyFormat:true,seed:'bench',macroRandomSeed:'bench',macroNow:0,generationType:'normal'});
 assert.equal(c.blocked,false);assert.equal(JSON.stringify({rs,memory}),before);
 const wire=providerBody({protocol:'openai',model:'fixture',params:{},promptPostProcessing:'none'},c.messages,16000).messages.map(m=>m.content??'').join('\n');
 const lines=wire.split('\n').filter(l=>l.includes('cobalt wax seal identifies'));
 assert(lines.some(l=>l.includes('[m2]')&&l.includes('HIDDEN · KNOWS: Ada North')),JSON.stringify(lines));
 assert(lines.every(l=>l.includes('HIDDEN')&&l.includes('Ada North')&&!l.includes('Bela South')),JSON.stringify(lines));
});
