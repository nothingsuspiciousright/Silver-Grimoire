import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {archiveHandProjection} from '../lib/stable-memory.js';
import {emptyMemory} from '../lib/memory-core.js';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
import {providerBody} from '../lib/gateway/index.js';
const entities=[{id:'a',en:'Nadia Lake',ru:'Надя Лейк',canonicalByUser:true},{id:'b',en:'Ilya Frost',ru:'Илья Фрост',canonicalByUser:true},{id:'c',en:'Mira Vale',ru:'Мира Вейл',canonicalByUser:true}];
const target='- [m3–m4] Nadia Lake examined the brass compass on the railway platform. The cracked needle no longer pointed north; Ilya Frost catalogued the compass in a notebook.';
const hidden='- HIDDEN [m5] [KNOWS: ["Nadia Lake"]]: Nadia alone knows the secret code behind the cupboard.';
const other='- [m6–m7] Mira Vale examined her leather bag in the garden near the railway station.';
const text=['# Narrative Chronicle','- [m1–m2] The visitors walked through the countryside and returned home.',target,other,'- [m8] The group returned to the railway station.','# Hidden Knowledge',hidden].join('\n');
const refs=Array.from({length:8},(_,i)=>({id:'leading-'+i,hash:'r'+i}));
const v={id:'lead',title:'History',text,source:refs,from:1,to:8,approvedAt:'reviewed'};
const make=(body=text,primary='Наде Лейк показали латунный компас с трещиной.',sceneText='Надя Лейк и Илья Фрост в мастерской.')=>archiveHandProjection({stableConfig:{living:true}},[{v:{...v,text:body},start:0,end:8}],new Map(),estimate,{primary,sceneText,entities}).cards;
const extract=cards=>cards.filter(c=>c.leadingArchiveFragment);
test('a leading single or short-range citation supplies its exact independent complete bullet, not a guessed sentence range',()=>{
 const cards=make(),fragments=extract(cards);assert.equal(fragments.length,1);const c=fragments[0];
 assert.equal(c.f.text,target);assert.deepEqual(c.sourceRanges,[[3,4]]);assert(c.line.includes(target));assert(!c.line.includes(hidden));assert(!c.line.includes(other));assert.equal(c.f.hidden,true);assert.deepEqual(c.f.knows,[]);
 const parent=cards.find(x=>x.id===c.parentCard);assert(parent.f.text.includes(target));assert(!c.originalExcerpt);
 const single=target.replace('[m3–m4]','[m3]');assert.equal(extract(make(text.replace(target,single)))[0].f.text,single);
 const braille=target.replaceAll(' ','\u2800');assert.equal(extract(make(text.replace(target,braille)))[0].f.text,braille);
 assert.equal(v.text,text);
});
test('leading historical excerpts never split protected, broad, ambiguous, dependent, future or one-topic passages',()=>{
 for(const bad of [
  target.replace('[m3–m4]','[m2–m7]'),
  target.replace('[m3–m4]','[m3–m12]'),
  target.replace('[m3–m4]','[m3, m4]'),
  target.replace('needle no longer pointed north','needle no longer pointed north [m4]'),
  target.replace('Nadia Lake examined','She examined'),
  target.replace('Nadia Lake examined','Nadia Lake privately examined'),
  target.replace('Nadia Lake examined','Nadia Lake planned to examine'),
  target.replace('Nadia Lake examined','Nadia Lake would examine'),
  target+'\nA continuation without a source coordinate.'
 ])assert.equal(extract(make(text.replace(target,bad))).length,0,bad);
 for(const q of ['Надя Лейк.','Надя Лейк пьёт чай.','Надя Лейк посмотрела на компас.','Мира Вейл рассмотрела латунный компас с трещиной.'])assert.equal(extract(make(text,q,'Мира Вейл в мастерской.')).length,0,q);
 const moved=text.replace(target,'').replace(hidden,hidden+'\n'+target);assert.equal(extract(make(moved)).length,0);
});
test('compiler delivers the exact leading source instead of its expensive parent, including send and swipe; stale source fails closed',()=>{
 const row=(i,t,user=false)=>{const mes=t;return {mes,is_user:user,_memoryRef:{id:'lead-real-'+i,hash:createHash('sha256').update(mes).digest('hex')}}};
 const rows=Array.from({length:500},(_,i)=>row(i,'<ru>Visitors walked through the countryside and returned home.</ru><en>Ordinary journey.</en>'));
 rows[2]=row(2,'<ru>Nadia Lake examined the brass compass on the railway platform.</ru><en>Nadia examined the compass.</en>');
 rows[3]=row(3,'<ru>The cracked needle no longer pointed north; Ilya Frost catalogued the compass in a notebook.</ru><en>The compass was catalogued.</en>');
 const volumes=[];
 for(let i=0;i+40<=rows.length-14;i+=40){const first=i===0;const archive=first?['# Narrative Chronicle',target,...Array.from({length:45},(_,j)=>'- [m'+(j%35+5)+'] The visitors discussed the ordinary countryside and visited a small village in the distance. '+('They passed an old market and looked at the wooden furniture. '.repeat(5))), '# Hidden Knowledge',hidden].join('\n'):'# Narrative Chronicle\n- [m'+(i+1)+'] The visitors walked home.\n- [m'+(i+40)+'] Ordinary journey.';volumes.push({id:'volume-'+i,title:'Book '+i,from:i+1,to:i+40,source:rows.slice(i,i+40).map(r=>r._memoryRef),text:archive,approvedAt:'reviewed'});}
 const memory={...emptyMemory(),mode:'chronicle',recent:14,budget:24000,worldPulseEnabled:false,sharedAllocatorEnabled:true,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},volumes,entities};
 const before=JSON.stringify({rows,memory}),query='Наде Лейк показали латунный компас с трещиной.',run=(rs,draft,swipe=false)=>compile({rows:rs,memory,preset:defaultPreset(),persona:{name:'Reader'},settings:{context:100000,output:16000,recapOnly:true,recapDepth:4,regex:false},draft,generationType:swipe?'swipe':'normal',replacementPending:swipe,storyFormat:true});
 const wire=p=>providerBody({protocol:'openai',model:'fixture',params:{},promptPostProcessing:'none'},p.messages,16000).messages.map(m=>m.content??'').join('\n');
 for(const [rs,draft,swipe] of [[rows,query,false],[[...rows,row(rows.length,query,true)],'',true]]){
  const p=run(rs,draft,swipe),content=wire(p);assert.equal(p.blocked,false);assert(p.budget.memoryBudget.delivered<=24000);
  assert(content.includes(target));assert(!content.includes('They passed an old market and looked at the wooden furniture.'));
  assert.equal(p.memory.evidence.hand.archiveSelected,1);assert.equal(p.memory.evidence.hand.fragmentSelected,1);
 }
 const stale=rows.slice();stale[3]={...stale[3],_memoryRef:{...stale[3]._memoryRef,hash:'changed'}};assert(!wire(run(stale,query)).includes(target));
 assert.equal(JSON.stringify({rows,memory}),before);
});
