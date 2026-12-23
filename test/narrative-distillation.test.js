import test from 'node:test';
import assert from 'node:assert/strict';
import {duplicateArchiveFacts,priorHintCandidates,priorHistoryHints,DISTILLATION_RULES} from '../lib/narrative-distillation.js';
const src={id:'one',hash:'a'},text='A blue lantern was given.';
const fact={id:'f',kind:'genesis',scope:'current',category:'event',text,source:src,quote:text,knows:[]};
const v={id:'v',text:'## Narrative Chronicle\n- '+text+' [1]',source:[src]};
const a=[{v,start:0,end:1}],blocks=[{source:'memory:v',content:'[CHRONICLE · Volume]\n'+v.text+'\n[/CHRONICLE]'}],map=new Map([['one',{index:0,hash:'a',row:{mes:text}}]]);
test('dedup only exact source-numbered public event already delivered in full volume',()=>{
 const variants=[fact,{...fact,id:'hidden',hidden:true},{...fact,id:'other',source:{id:'two',hash:'b'}},{...fact,id:'uncertain',uncertainty:'Its fate is unknown.'},{...fact,id:'linked'},{...fact,id:'different',text:'A blue lantern was given twice.'},{...fact,id:'state',kind:'anima'}];
 assert.deepEqual([...duplicateArchiveFacts(variants,a,blocks,map,new Set(['linked']))],['f']);
 assert.equal(duplicateArchiveFacts([fact],a,[{source:'memory:v',content:'[STABLE MEMORY]'}],map,new Set()).size,0);
 assert.equal(duplicateArchiveFacts([fact],a,blocks,new Map([['one',{index:0,hash:'changed'}]]),new Set()).size,0);
});
test('history hints exclude regenerated range, private facts, and unverified citations',()=>{
 const m={facts:[{...fact,id:'background',category:'condition',text:'A known condition.'},{...fact,id:'hidden',category:'condition',hidden:true},{...fact,id:'new',category:'condition',source:{id:'two',hash:'b'}},{...fact,id:'stale',category:'condition',source:{id:'one',hash:'bad'}}]};
 const candidates=priorHintCandidates(m,1,['one','two']);
 assert.deepEqual(priorHistoryHints(candidates,map),[{message:1,text:'A known condition.'}]);
 assert.equal(priorHintCandidates(m,0,['one','two']).length,0);
 assert.match(DISTILLATION_RULES,/Repeated actions at different times are distinct events/);
});
