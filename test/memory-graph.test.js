import test from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {memoryGraph,planGraphRecall,focusedChainAdmission} from '../lib/memory-graph.js';
import {emptyMemory,projectMemory,memoryAction} from '../lib/memory-core.js';
import {evidenceRowMap} from '../lib/evidence-sources.js';
const record=(id,index,extra={})=>({id,index,line:'RECORD '+id+' · '+id,f:{id,kind:'genesis',category:'event',scope:'current',hidden:false,knows:[],text:id,...extra}});
const link=(id,from,to,evidence=to,kind='causes')=>({id,from,to,evidence,kind});
test('graph preserves exact knowledge sets and never propagates permissions over reviewed links',()=>{
 const rows=[record('a',0,{hidden:true,knows:['Anne']}),record('b',1,{hidden:true,knows:['Ominis']}),record('c',2,{hidden:true}),record('d',3),record('e',4)];
 const before=structuredClone(rows);
 const g=memoryGraph(rows,[link('reveal','a','b','b','reveals'),link('related','b','c','d','related'),link('bad','d','missing')]);
 assert.deepEqual([...g.holders.get('Anne')],['a']);assert.deepEqual([...g.holders.get('Ominis')],['b']);assert.deepEqual([...g.unknown],['c']);
 assert.equal(g.edges.length,2);assert(g.edges.every(e=>e.hidden));
 assert.equal(planGraphRecall(g).groups.length,0);assert.deepEqual(rows,before);
});
test('graph bundles evidence, rejects oversized and protected connected components',()=>{
 const rows=['a','b','c','d','e'].map((x,i)=>record(x,i));
 const links=[link('ab','a','b','c'),link('de','d','e')];
 const p=planGraphRecall(memoryGraph(rows,links));
 assert.deepEqual(p.groups.map(g=>g.members),[['a','b','c'],['d','e']]);
 assert.match(p.groups[0].line,/a → b · evidence c/);
 assert.equal(planGraphRecall(memoryGraph(rows,links),{maxNodes:2}).groups.length,1);
 assert.equal(planGraphRecall(memoryGraph(rows,links),{protectedIds:new Set(['c'])}).groups.length,1);
 const mixed=rows.map(r=>r.id==='c'?record('c',2,{scope:'dream'}):r);
 assert.equal(planGraphRecall(memoryGraph(mixed,links)).groups.length,1);
 const pinned=rows.map(r=>r.id==='c'?record('c',2,{category:'obligation'}):r);
 assert.equal(planGraphRecall(memoryGraph(pinned,links)).groups.length,1);
});
test('Living Composer recalls whole reviewed event chains inside one budget',async()=>{
 const prose=['Sapphire compass triggered the incident. '+('ancient device '.repeat(12)),'The western bridge collapsed. The compass incident caused it. '+('stone arch '.repeat(12)),'Garden rose was planted. '+('garden rose '.repeat(12)),'The gardener received a medal for planting the rose. '+('medal award '.repeat(12)),'Anne alone discovered the secret passage and heard a sound there.','Anne reported hearing a sound.','The town gate opened.','The day ended.'];
 const rows=prose.map((mes,i)=>({mes,_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const fact=(i,extra={})=>({id:'f'+i,kind:'genesis',category:'event',scope:'current',text:prose[i],quote:prose[i],source:rows[i]._memoryRef,message:i+1,hidden:false,knows:[],...extra});
 const facts=[fact(0),fact(1),fact(2),fact(3),fact(4,{category:'secret',hidden:true,knows:['Anne']}),fact(5)];
 const refs=rows.map(r=>r._memoryRef),read=async r=>rows.find(row=>row._memoryRef.id===r.id);
 let s={...emptyMemory(),mode:'chronicle',recent:1,budget:20000,worldPulseEnabled:false,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts};
 for(const relation of [link('one','f0','f1'),link('two','f2','f3'),link('private','f4','f5','f4','related')])s=await memoryAction(s,{type:'stable-link',...relation},refs,read);
 const run=(q,state=s,linguistic=null)=>projectMemory(state,rows,'',q,linguistic,t=>t.length,null,{adaptiveMandatoryBudget:true});
 const full=run(''),chains=full.blocks.flatMap(b=>[...b.content.matchAll(/\[REVIEWED EVENT CHAIN[^\n]*\][\s\S]*?\[\/REVIEWED EVENT CHAIN\]/g)].map(m=>m[0].length));
 assert.equal(chains.length,2);
 const focused=run('sapphire compass');assert.deepEqual(focused.evidence.graph.selectedFactIds,['f0','f1']);assert.equal(focused.evidence.graph.deferredGroups,1);
 s.budget=full.tokens-Math.min(...chains)+1;
 const before=structuredClone(s),a=run('sapphire compass'),b=run('garden rose');
 const tight=run('sapphire compass',{...s,budget:100});
 assert.equal(tight.evidence.graph.selectedGroups,0);
 assert.match(tight.blocks.map(b=>b.content).join('\n'),/HIDDEN · KNOWS: Anne/);
 for(const p of [a,b]){
  const body=p.blocks.map(x=>x.content).join('\n');
  assert.equal(p.evidence.graph.eligibleGroups,2);assert.equal(p.evidence.graph.pinnedComponents,1);
  assert.match(body,/HIDDEN · KNOWS: Anne/);assert.match(body,/REVIEWED LINK related · f4 → f5 · evidence f4 · HIDDEN/);
  assert.equal(s.facts.find(f=>f.id==='f5').hidden,false,'relation must not propagate private knowledge to its public endpoint');
  assert.equal(p.evidence.graph.selectedGroups,1);assert(p.tokens<=s.budget);
 }
 assert.deepEqual(a.evidence.graph.selectedFactIds,['f0','f1']);
 assert.deepEqual(b.evidence.graph.selectedFactIds,['f2','f3']);
 assert.match(a.blocks.map(x=>x.content).join('\n'),/The western bridge collapsed/);
 assert.doesNotMatch(a.blocks.map(x=>x.content).join('\n'),/Garden rose was planted/);
 // Simulated semantic hit, not a model-quality claim. The canonical
 // member digest must survive graph grouping, and stale digests must not.
 const query='Почему рухнула западная переправа?';
 const hit={id:'f1',digest:createHash('sha256').update(prose[1]).digest('hex'),score:9,rank:1,similarity:.91,foreground:true};
 const semantic=run(query,s,{dense:{query,hits:[hit]}});
 assert.deepEqual(semantic.evidence.graph.selectedFactIds,['f0','f1']);
 const stale=run(query,s,{dense:{query,hits:[{...hit,digest:'stale'}]}});
 assert.equal(stale.evidence.graph.selectedGroups,0);
 assert.deepEqual(s,before);
});

test('reviewed manual graph links bind all three assertions and support edits require renewed review',async()=>{
 const {activeLinks,inheritStableMemory}=await import('../lib/stable-memory.js');
 const refs=Array.from({length:5},(_,i)=>({id:'r'+i,hash:'h'+i}));
 const prose=['The lantern was broken; it was the cause of the fire.','The lantern was broken.','The fire began.','Because the lantern was broken, the fire began.','The flames died out.'];
 const rows=prose.map((mes,i)=>({mes,_memoryRef:refs[i]}));
 const rowMap=evidenceRowMap(rows),read=async r=>rows.find(row=>row._memoryRef.id===r.id);
 const fact=(id,i)=>({id,kind:'genesis',category:'event',scope:'current',hidden:false,knows:[],text:prose[i],quote:prose[i],source:refs[i],message:i+1});
 let s={...emptyMemory(),mode:'chronicle',facts:[fact('a',1),fact('b',2),fact('proof',3)]};
 const action={type:'stable-link',kind:'causes',from:'a',to:'b',evidence:'proof'};
 s=await memoryAction(s,action,refs,read);
 assert.equal(activeLinks(s,s.facts,rowMap).length,1);
 assert(s.memoryLinks[0].proof.evidenceFingerprint);
 assert.equal(activeLinks(s,s.facts).length,0);
 assert.equal(activeLinks(s,s.facts,evidenceRowMap([...rows].reverse())).length,0,'reversed positions cannot establish directional proof');
 await assert.rejects(memoryAction(s,action,refs,read),/Duplicate link/);
 const stale=structuredClone(s);stale.facts[2].text='The lantern break caused the fire.';
 assert.equal(activeLinks(stale,stale.facts,rowMap).length,0);
 assert.equal(inheritStableMemory(stale,refs).memoryLinks.length,0);
 const renewed=await memoryAction(stale,action,refs,read);
 assert.equal(renewed.memoryLinks.length,1);assert.equal(activeLinks(renewed,renewed.facts,rowMap).length,1);
 const legacy={id:'legacy',kind:'related',from:'a',to:'b',evidence:'proof'};
 s.memoryLinks.push(legacy);
 const edited=await memoryAction(s,{type:'evidence-support-edit',id:'proof',reviewed:true,support:[{message:1,quote:prose[0]}]},refs,read);
 assert.equal(edited.facts.length,3);assert.equal(edited.memoryLinks.length,0);
 const repaired=await memoryAction(edited,action,refs,read);
 assert.equal(activeLinks(repaired,repaired.facts,rowMap).length,1);
});

test('cyclic and densely overlapping graph visits nodes once without recursive overflow',()=>{
 const count=30000,rows=Array.from({length:count},(_,i)=>record('r'+i,i));
 const links=rows.map((r,i)=>link('e'+i,r.id,rows[(i+1)%count].id,rows[(i+2)%count].id,'related'));
 const graph=memoryGraph(rows,links),plan=planGraphRecall(graph);
 assert.equal(plan.diagnostics.nodes,count);assert.equal(plan.diagnostics.edges,count);
 assert.equal(plan.diagnostics.oversizedComponents,1);assert.equal(plan.groups.length,0);
 const pinned=planGraphRecall(graph,{protectedIds:new Set(['r0'])});
 assert.equal(pinned.diagnostics.pinnedComponents,1);assert.equal(pinned.groups.length,0);
 const small=memoryGraph(rows.slice(0,3),[link('ab','r0','r1','r2','related'),link('bc','r1','r2','r0','related'),link('ca','r2','r0','r1','related')]);
 const p=planGraphRecall(small);assert.equal(p.groups.length,1);assert.equal(p.groupedIds.size,3);assert.equal(p.groupedLinks.size,3);
});


test('single explicit question requires an independently relevant optional chain anchor',()=>{
 const facts=[record('a',0,{text:'The sapphire compass broke.'}),record('b',1,{text:'The western bridge collapsed.'}),record('c',2,{text:'The painted garden gate jammed.'}),record('d',3,{text:'The gardener repaired a flowerpot.'}),record('direct',4,{text:'The library opened at noon.'})];
 const groups=planGraphRecall(memoryGraph(facts,[link('ab','a','b'),link('cd','c','d')])).groups;
 const query='Why did the crossing fall?';
 const hit=(id,score,view='cross',foreground=true)=>({id,digest:createHash('sha256').update(facts.find(x=>x.id===id).f.text).digest('hex'),score:8,rank:1,similarity:.79,view,foreground,...(view==='cross'?{crossScore:score}:{})});
 const select=(primary,hits)=>focusedChainAdmission(groups,facts,{query,primary,linguistic:{dense:{query,hits}}});
 assert.deepEqual([...select(query,[hit('b',-2),hit('c',-9,'fact')])],['graph:a']);
 assert.deepEqual([...select(query,[hit('direct',-1),hit('c',-9,'fact')])],[]);
 assert.deepEqual([...select(query,[hit('b',-2,'cross',false)])],[]);
 assert.deepEqual([...select(query,[{...hit('b',-2),digest:'stale'}])],[]);
 assert.equal(select('They entered the garden.',[hit('b',-2)]),null);
 assert.equal(select('Why did the bridge fall? Who arrived?', [hit('b',-2)]),null);
 assert.equal(select('Why did the bridge fall and who arrived?', [hit('b',-2)]),null);
 assert.deepEqual([...select('Почему рухнула переправа?',[hit('b',-2)])],['graph:a']);
});
