import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveHandProjection} from '../lib/stable-memory.js';
import {episodeConstellations} from '../lib/episode-constellations.js';
import {balanceLivingMemory} from '../lib/eternal-memory.js';
const text=[
 '# Narrative Chronicle',
 '### Sunday, September 7, 1890',
 '* **E1 (Breakfast)**: Anne ate porridge. [m1–m2]',
 '* **E2 (Arithmancy Gallery)**: Anne, Sebastian and Ominis discussed the Thursday flying inspection, crosswind and broom selection. [m3–m5]',
 '* **E3 (Trophy Room)**: Anne, Sebastian and Ominis found Nero Alwater’s Gryffindor Beater shield and Bludger plaque. [m5–m8]',
 '* **E4 (Dinner)**: Anne drank tea. [m9–m10]'
].join('\n');
const source=Array.from({length:10},(_,i)=>({id:'m'+(i+1),hash:'h'+(i+1)}));
const cards=archiveHandProjection({stableConfig:{living:true}},[{v:{id:'v',title:'History',text,source},start:0,end:10}],new Map(),s=>s.length).cards;
const fact={id:'brother',index:6,f:{kind:'genesis',scope:'current',category:'world',hidden:false,knows:[],text:'Anne Alwater’s brother Nero Alwater played as a Gryffindor Beater and earned a Bludger plaque.'}};
test('a future scheduled scene retrieves a related exact episode and its source-bound fact',()=>{
 const child=cards.filter(c=>c.episodeCard);assert.equal(child.length,2);
 const first=child.find(c=>c.f.text.includes('Arithmancy Gallery')),second=child.find(c=>c.f.text.includes('Trophy Room'));
 assert(first&&second);assert.deepEqual(second.sourceRanges,[[5,8]]);
 const c=episodeConstellations(cards,[fact],{cues:['Thursday flying inspection, crosswind, broom selection']});
 assert(c.episodes.has(first.id));assert(c.episodes.has(second.id));assert(c.facts.get('brother')?.score>=3.5);
 assert(c.links.some(x=>x.from===first.id&&x.to===second.id));
 assert(c.links.some(x=>x.from===second.id&&x.to==='brother'));
 assert.equal(episodeConstellations(cards,[fact],{cues:['The unrelated sapphire necklace']}).facts.size,0);
 assert.equal(episodeConstellations(cards,[{...fact,index:9}],{cues:['Thursday flying inspection, crosswind, broom selection']}).facts.size,0);
 assert.equal(episodeConstellations(cards,[{...fact,f:{...fact.f,hidden:true}}],{cues:['Thursday flying inspection, crosswind, broom selection']}).facts.size,0);
});
test('archive episode and its whole parent are mutually exclusive inside the same budget',()=>{
 const child=cards.find(c=>c.episodeCard),parent=cards.find(c=>c.id===child.parentCard);
 const options={protectedLines:['base'],optionalRecords:[{...child,score:12},{...parent,score:11}],render:(base,selected)=>[...base,...selected.map(r=>r.line)].join('\n'),measure:s=>s.length,target:10000};
 const result=balanceLivingMemory(options);
 assert.deepEqual(result.diagnostics.selectedIds,[child.id]);assert(result.diagnostics.selectedTokens<=options.target);
 const reversed=balanceLivingMemory({...options,optionalRecords:[{...child,score:11},{...parent,score:12}]});
 assert.deepEqual(reversed.diagnostics.selectedIds,[parent.id]);
});
