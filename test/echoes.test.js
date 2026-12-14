import test from 'node:test';
import assert from 'node:assert/strict';
import {collectEchoCandidates,validEchoSource,echoText,echoCatalog,ECHO_RECAP_RULES,originalDialogueHints} from '../lib/echoes.js';
import {verifyEvidenceBundle,evidenceRowMap} from '../lib/evidence-sources.js';
const marker=(q,extra={})=>'ECHO '+JSON.stringify({source:'self',quote:q,speaker:'Ada',addressee:'Bea',context:'Winter farewell',significance:'A defining promise',scope:'current',hidden:false,knows:[],...extra});
const row=(mes,id='a',is_user=false)=>({mes,is_user,_memoryRef:{id,hash:'h'+id}});
test('Echoes requires marked exact original text, preserves whitespace and ignores ordinary recap',()=>{
 const q='Я⠀вернусь.';
 const r=row('<ru>'+q+'</ru><en>Ordinary recap.\n'+marker(q)+'\n'+marker('Я вернусь.')+'\n'+marker(q)+'</en>');
 const result=collectEchoCandidates([{message:1,row:r}]);
 assert.equal(result.length,1);assert.equal(result[0].quote,q);
 assert.deepEqual(collectEchoCandidates([{message:1,row:row('<ru>'+q+'</ru><en>Ordinary recap.</en>')}]),[]);
 assert.match(ECHO_RECAP_RULES,/No quota/);
});
test('previous user quotes retain their actual source; recap-only or edited originals fail verification',()=>{
 const q='I remember the snow.';
 const u=row(q,'u',true),a=row('<ru>She nodded.</ru><en>'+marker(q,{source:'previous_user'})+'</en>');
 const [c]=collectEchoCandidates([{message:4,row:u},{message:5,row:a}]);
 assert.equal(c.message,4);assert.equal(c.quote,q);
 const f={...c,id:'echo',source:u._memoryRef};
 assert.ok(verifyEvidenceBundle(f,evidenceRowMap([u,a])));
 assert.equal(verifyEvidenceBundle(f,evidenceRowMap([{...u,mes:'Different words'},a])),null);
 assert.equal(validEchoSource({...c,quote:'She nodded.'},a),true);
 assert.equal(validEchoSource({...c,quote:'Winter farewell'},a),false);
});
test('Echoes projection preserves exact original words and excludes private records from author catalog',()=>{
 const f={kind:'genesis',category:'quote',scope:'current',id:'a',quote:'Stay.',text:'Ada → Bea: Farewell',source:{id:'a',hash:'ha'},hidden:false,knows:[]};
 assert.match(echoText(f),/EXACT WORDS: "Stay\."/);
 assert.equal(echoCatalog([f,{...f,id:'b',hidden:true}],new Map([['a',{index:0}]])).total,1);
 assert.equal(echoText({...f,category:'object'}),f.text);
});

test('recap-mode literary hints are literal dialogue from original, not translated recap or display metadata',()=>{
 const r=row('<mobile_header atmosphere="Not dialogue"/><ru>"Я⠀бы⠀выбрала⠀рябину." — сказала она. «Помни меня.»</ru><en>She said "I would choose the rowan."</en>');
 assert.deepEqual(originalDialogueHints(r),['Я⠀бы⠀выбрала⠀рябину.','Помни меня.']);
 assert.deepEqual(originalDialogueHints(r,{max:1}),['Я⠀бы⠀выбрала⠀рябину.']);
 assert.deepEqual(originalDialogueHints({...r,extra:{excludeFromContext:true}}),[]);
});
test('Braille ECHO delimiter is accepted without relaxing the original quote check',()=>{
 const q='Я⠀вернусь.';
 const r=row('<ru>'+q+'</ru><en>Recap.\n'+marker(q).replace('ECHO ','ECHO⠀')+'</en>');
 assert.equal(collectEchoCandidates([{message:1,row:r}])[0].quote,q);
 const bad=row('<ru>'+q+'</ru><en>'+marker('Я вернусь.').replace('ECHO ','ECHO⠀')+'</en>');
 assert.deepEqual(collectEchoCandidates([{message:1,row:bad}]),[]);
});
