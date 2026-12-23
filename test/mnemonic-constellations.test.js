import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanMnemonic,mnemonicSignals} from '../lib/mnemonic-constellations.js';
import {searchNavigator} from '../lib/semantic-navigator.js';
import {evidenceAction} from '../lib/evidence-core.js';
import {emptyMemory,projectMemory} from '../lib/memory-core.js';
const ref=i=>({id:'r'+i,hash:'h'+i});
const entities=[{id:'ada',en:'Ada',ru:'Ада',aliases_en:[],aliases_ru:[]},{id:'noah',en:'Noah',ru:'Ноа',aliases_en:[],aliases_ru:[]}];
const parent={id:'f',kind:'genesis',category:'relationship',scope:'current',message:1,sourceNumber:1,source:ref(1),text:'Ada offered Noah shelter.',quote:'Ada offered Noah shelter.',hidden:false,knows:[]};
const hint={en:'when words failed he offered shelter',ru:'когда не нашлось слов он предложил укрытие',kind:'indirect',refs:[1]};
const motif={en:'silver pocket watch',ru:'серебряные карманные часы',role:'keepsake',participants:['Ada','Noah'],refs:[1]};
const fingerprint={actor:'Ada',target:'Noah',refs:[1],outward:{en:'she offered shelter quietly',ru:'она тихо предложила укрытие'}};
const reg={exact:n=>({Ada:'ada',Noah:'noah','Ада':'ada','Ноа':'noah'}[n]??null)};
test('metadata stays parent-source bound; invalid hints are explicit and core fact survives',()=>{
 const raw={anticipation:[hint,{...hint,refs:[2]}],fingerprints:[fingerprint,{...fingerprint,actor:'Bram'}],motifs:[motif]};
 const clean=cleanMnemonic(raw,parent);assert.equal(clean.value.anticipation.length,1);assert.equal(clean.value.fingerprints.length,1);assert.equal(clean.value.motifs.length,1);assert(clean.issues.length>=2);
 assert.equal(cleanMnemonic({worldLexicon:[{en:'silver watch',ru:'серебряные часы',refs:[1]}]},parent).value,null);
});
test('hypothetical allusion retrieves reviewed fact without projecting hint as fact',()=>{
 const f={...parent,resonance:{anticipation:[hint]}};
 const n=searchNavigator({facts:[f],entities,query:'when words failed he offered shelter'});assert.equal(n.hits[0].id,'fact:f');assert(n.hits[0].reasons.some(x=>x.includes('mnemonic anticipation')));assert.equal(n.hits[0].text,parent.text);
 const rows=[{mes:parent.quote,_memoryRef:parent.source}];const state={...emptyMemory(),mode:'chronicle',facts:[f],stableConfig:{enabled:true,recallBudget:0,maxRecall:0}};
 const p=projectMemory(state,rows);assert(p.blocks.some(x=>x.content.includes(parent.text)));assert(!p.blocks.some(x=>x.content.includes(hint.en)));
});
test('fingerprints require exact direction and unique confirmed participants',()=>{
 const f={...parent,resonance:{fingerprints:[fingerprint]}};
 const q='Ada → Noah: she offered shelter quietly';
 const n=searchNavigator({facts:[f],entities,query:q});assert.equal(n.hits[0].id,'fact:f');assert(n.hits[0].reasons.some(x=>x.includes('emotional fingerprint')));
 assert.equal(searchNavigator({facts:[f],entities,query:'Noah → Ada: she offered shelter quietly'}).hits.length,0);
 assert.equal(searchNavigator({facts:[f],entities:[...entities,{...entities[0],id:'other'}],query:q}).hits.length,0);
});
test('motif constellations use distinct current sources and confirmed participants only',()=>{
 const a={...parent,text:'Ada showed Noah a silver pocket watch.',quote:'Ada showed Noah a silver pocket watch.',resonance:{motifs:[motif]}};
 const b={...a,id:'b',message:2,sourceNumber:2,source:ref(2),resonance:{motifs:[{...motif,refs:[2]}]}};
 // b has the same motif and can be found directly, but grouping must not use a dream or same source.
 const x=mnemonicSignals([a,b],reg,'silver pocket watch');assert(x.get('f').some(h=>h.family==='motif'));assert(x.get('b').some(h=>h.family==='motif'));assert(x.get('f').some(h=>h.family==='constellation'));assert(x.get('b').some(h=>h.family==='constellation'));
 const dream=mnemonicSignals([a,{...b,scope:'dream'}],reg,'silver pocket watch');assert(!dream.get('f').some(h=>h.family==='constellation'));
 const same=mnemonicSignals([a,{...b,source:a.source}],reg,'silver pocket watch');assert(!same.get('f').some(h=>h.family==='constellation'));
 const unbound=mnemonicSignals([a,{...b,text:parent.text,quote:parent.quote}],reg,'silver pocket watch');assert(!unbound.get('f').some(h=>h.family==='constellation'));
 const different=mnemonicSignals([a,{...b,text:'Ada showed Bram a silver pocket watch.',quote:'Ada showed Bram a silver pocket watch.',resonance:{motifs:[{...motif,participants:['Ada','Bram'],refs:[2]}]}}],{exact:n=>n==='Bram'?'bram':reg.exact(n)},'silver pocket watch');assert(!different.get('f').some(h=>h.family==='constellation'));
 const hidden={...b,hidden:true,knows:['Ada']};assert(!mnemonicSignals([a,hidden],reg,'silver pocket watch',{manual:false}).has('b'));
 const out=mnemonicSignals([{...a,resonance:{motifs:[motif]}}],reg,'silver pocket watch');assert(!out.get('f').some(h=>h.family==='constellation'));
});
test('approved hint edit validates source, leaves fact identity and state unchanged',async()=>{
 const state={...emptyMemory(),facts:[parent]},refs=[parent.source],read=async()=>({mes:parent.quote});
 await evidenceAction(state,{type:'evidence-mnemonic-edit',id:'f',reviewed:true,resonance:{anticipation:[hint]}},refs,read);
 assert.deepEqual(state.facts[0].resonance.anticipation,[hint]);const {resonance,...rest}=state.facts[0];assert.deepEqual(rest,parent);
 await assert.rejects(evidenceAction(state,{type:'evidence-mnemonic-edit',id:'f',reviewed:true,resonance:{anticipation:[{...hint,refs:[2]}]}},refs,read));
 await assert.rejects(evidenceAction(state,{type:'evidence-mnemonic-edit',id:'f',reviewed:true,resonance:null},[{...ref(1),hash:'changed'}],read));
});

test('Symphony ranks optional facts and whole chains with bounded advisory cues only',async()=>{
 const {composerMnemonicScores}=await import('../lib/mnemonic-constellations.js');
 const f={...parent,category:'event',resonance:{anticipation:[hint]}};
 const record={id:f.id,f};
 const q='when words failed he offered shelter';
 const a=composerMnemonicScores([record],[],entities,q);
 assert(a.scores.get('f').score>0);assert(a.scores.get('f').score<=2.75);
 assert.equal(a.scores.get('f').family,'anticipation');
 const group=composerMnemonicScores([record],[{id:'graph:f',members:['f']}],entities,q);
 assert.equal(group.scores.get('graph:f').score,a.scores.get('f').score);assert(!group.scores.has('f'));
 for(const patch of [{hidden:true,knows:['Ada']},{scope:'dream'},{sourceBasis:'recap'},{uncertainty:'unknown'},{historyOnly:true}]){
  assert.equal(composerMnemonicScores([{id:'f',f:{...f,...patch}}],[],entities,q).scores.size,0);
 }
 assert.equal(composerMnemonicScores([record],[],entities,'sapphire compass').scores.size,0);
 assert.equal(composerMnemonicScores([record],[],entities,'shelter').scores.size,0);
});
test('Living Composer uses mnemonic cues without injecting metadata or changing its token budget',()=>{
 const f={...parent,category:'event',text:'Ada offered Noah shelter.',resonance:{anticipation:[{en:'rain on the railway platform',ru:'дождь на железнодорожном перроне',kind:'sensory',refs:[1]}]}};
 const noise={...parent,id:'z',category:'event',message:2,source:ref(2),text:'A marble statue stood in the courtyard.',quote:'A marble statue stood in the courtyard.'};
 const rows=[{mes:f.quote,_memoryRef:f.source},{mes:noise.quote,_memoryRef:noise.source}];
 const s={...emptyMemory(),mode:'chronicle',worldPulseEnabled:false,budget:20000,facts:[f,noise],stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0}};
 const measure=t=>t.length,run=q=>projectMemory(s,rows,'',q,null,measure,null,{adaptiveMandatoryBudget:true});
 const full=run('rain on the railway platform');
 assert(full.evidence.mnemonic.selectedIds.includes('f'));
 const body=full.blocks.map(b=>b.content).join('\n');
 assert(!body.includes('rain on the railway platform'));assert(body.includes(f.text));assert(full.tokens<=s.budget);
 assert.equal(run('unrelated sapphire compass').evidence.mnemonic.matched,0);
});

test('Symphony recalls one-hop motif echoes from protected direct seeds without invented associations',async()=>{
 const {composerMnemonicScores}=await import('../lib/mnemonic-constellations.js');
 const a={...parent,text:'Ada showed Noah a silver pocket watch beside cracked porcelain.',quote:'Ada showed Noah a silver pocket watch beside cracked porcelain.',resonance:{motifs:[motif]}};
 const b={...a,id:'b',message:2,source:ref(2),category:'event',text:'Ada handed Noah a silver pocket watch before departure.',quote:'Ada handed Noah a silver pocket watch before departure.',resonance:{motifs:[{...motif,refs:[2]}]}};
 const query='cracked porcelain';
 const run=(first=a,second=b,registry=entities,q=query)=>composerMnemonicScores([{id:'f',f:first},{id:'b',f:second}],[],registry,q,{targetIds:new Set(['b'])});
 const good=run();assert.deepEqual(good.scores.get('b'),{score:1.15,family:'motif echo'});assert.equal(good.diagnostics.echoes,1);assert(!good.scores.has('f'));
 for(const patch of [{hidden:true,knows:['Ada']},{scope:'dream'},{source:a.source},{quote:'Ada handed Noah an unnamed object.'},{quote:'A silver pocket watch was given.'}]){
  assert.equal(run(a,{...b,...patch}).scores.size,0);
 }
 assert.equal(run({...a,hidden:true,knows:['Ada']}).scores.size,0);
 assert.equal(run(a,b,[...entities,{...entities[0],id:'duplicate'}]).scores.size,0);
 assert.equal(run(a,b,entities,'porcelain').scores.size,0);
 const graph=composerMnemonicScores([{id:'f',f:a},{id:'b',f:b}],[{id:'graph:b',members:['b']}],entities,query,{targetIds:new Set(['graph:b'])});
 assert.equal(graph.scores.get('graph:b').family,'motif echo');assert(!graph.scores.has('b'));
});
test('motif echo flows into the existing Composer budget from a protected fact',async()=>{
 const a={...parent,text:'Ada showed Noah a silver pocket watch beside cracked porcelain.',quote:'Ada showed Noah a silver pocket watch beside cracked porcelain.',resonance:{motifs:[motif]}};
 const b={...a,id:'b',message:2,source:ref(2),category:'event',text:'Ada handed Noah a silver pocket watch before departure.',quote:'Ada handed Noah a silver pocket watch before departure.',resonance:{motifs:[{...motif,refs:[2]}]}};
 const rows=[{mes:a.quote,_memoryRef:a.source},{mes:b.quote,_memoryRef:b.source}];
 const s={...emptyMemory(),mode:'chronicle',worldPulseEnabled:false,budget:20000,facts:[a,b],entities,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0}};
 const p=projectMemory(s,rows,'','cracked porcelain',null,t=>t.length,null,{adaptiveMandatoryBudget:true});
 assert.equal(p.evidence.mnemonic.echoes,1);assert(p.evidence.mnemonic.selectedIds.includes('b'));assert(p.tokens<=s.budget);
});

test('large Symphony and Navigator scans prioritize a late relevant hint instead of a fixed archive prefix',async()=>{
 const {composerMnemonicScores}=await import('../lib/mnemonic-constellations.js');
 const noise=Array.from({length:1300},(_,i)=>({...parent,id:'noise'+i,message:i+2,source:ref(i+2),resonance:{cues:[{en:'quiet marble courtyard',ru:'тихий мраморный двор'}],facets:{objects:[{en:'ordinary wooden bench',ru:'обычная деревянная скамья'}],sensory:[{en:'soft morning light',ru:'мягкий утренний свет'}]}}}));
 const late={...parent,id:'late',resonance:{anticipation:[hint]}},query='when words failed he offered shelter';
 const all=[...noise,late];
 const manual=mnemonicSignals(all,reg,query);
 assert(manual.get('late')?.some(h=>h.family==='anticipation'));assert.equal(manual.partial,true);
 const result=composerMnemonicScores(all.map(f=>({id:f.id,f})),[],entities,query);
 assert(result.scores.get('late')?.score>0);assert.equal(result.diagnostics.partial,true);
 assert.equal(result.scores.size,1);
});
test('query-filtered bridge postings preserve scores and global frequency suppression',async()=>{
 const {buildBridge,bridgeSearch}=await import('../lib/navigator-bridge.js');
 const metadata=new Map(Array.from({length:40},(_,i)=>['n'+i,{cues:[{en:'quiet marble courtyard',ru:'тихий мраморный двор'}]}]));
 metadata.set('match',{cues:[{en:'silver pocket watch',ru:'серебряные карманные часы'}]});
 const opts={mode:'extended',includeExact:true,minCoverage:.5},queries=['silver pocket watch','серебряные карманные часы','quiet marble courtyard'];
 const full=buildBridge(metadata,opts),filtered=buildBridge(metadata,{...opts,queries});
 for(const q of queries)assert.deepEqual(bridgeSearch(filtered,q),bridgeSearch(full,q));
 const rare=buildBridge(metadata,{...opts,queries:[queries[0]]});
 assert(rare.phrases.length<full.phrases.length);assert.deepEqual(bridgeSearch(rare,queries[0]),bridgeSearch(full,queries[0]));
});
