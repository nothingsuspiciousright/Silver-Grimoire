import test from 'node:test';
import assert from 'node:assert/strict';
import {allocateShared} from '../lib/shared-memory-allocator.js';
const render=(base,items)=>ids=>base+[...ids].map(id=>items.find(x=>x.id===id)?.text??'').join('');
const offer=(layer,base,items,maxRecords)=>({layer,items,render:render(base,items),maxRecords});
const item=(id,tier,score,size,extra={})=>({id,tier,score,text:id.padEnd(size,'x'),...extra});
const measure=s=>s.length;
test('all layers compete in the measured common budget, direct historical plans are not starved by early reservations',()=>{
 const a=item('archive-plan',3,12,233),w=item('state',4,100,120,{required:true}),p=item('psy-scene',3,4,160);
 const items=[offer('verified','V'.repeat(9500),[a,item('verified-old',1,1000,700)]),offer('wp','W'.repeat(10800),[w,...Array.from({length:30},(_,i)=>item('wp-'+i,1,1000-i,180))]),offer('psy','',[p,...Array.from({length:30},(_,i)=>item('psy-'+i,1,1000-i,150))])];
 const r=allocateShared({offers:items,budget:24000,measure,fixed:100});
 assert(!r.blocked);assert(r.selected.includes(a.id));assert(r.selected.includes(p.id));assert(r.selected.includes(w.id));assert(r.tokens<=24000);
});
test('closure, source and rights are one indivisible dependency package and whole/fragment conflict',()=>{
 const before=item('promise-HIDDEN',3,10,250,{requires:['done-HIDDEN'],excludes:['whole']});
 const done=item('done-HIDDEN',4,10,150,{required:true});
 const whole=item('whole',2,1000,200,{excludes:[before.id]});
 const absent=item('unselected-branch',3,10000,100,{eligible:false});
 const stale=item('stale',3,10000,40,{requires:['missing-proof']});
 const irrelevant=item('irrelevant',0,10000,10);
 const layers=[offer('archive','base',[before,whole,absent,stale,irrelevant]),offer('state','rules',[done])];
 const r=allocateShared({offers:layers,budget:500,measure});
 assert(r.selected.includes(before.id)&&r.selected.includes(done.id));assert(!r.selected.includes(whole.id));assert(!r.selected.includes(absent.id));assert(!r.selected.includes(stale.id));assert(!r.selected.includes(irrelevant.id));assert(r.tokens<=500);
 const small=allocateShared({offers:layers,budget:200,measure});
 assert(small.selected.includes(done.id));assert(!small.selected.includes(before.id));assert(small.tokens<=200);
});
test('protected overflow blocks instead of dropping hard state, and no empty quota forces irrelevant recall',()=>{
 const rule=item('rule',4,9,900,{required:true});
 const r=allocateShared({offers:[offer('state','base',[rule])],budget:700,measure});
 assert(r.blocked);assert(r.selected.includes(rule.id));
 const q=allocateShared({offers:[offer('state','base',[item('no',1,99,100,{eligible:false})])],budget:700,measure});
 assert.equal(q.tokens,4);assert.deepEqual(q.selected,[]);
});
test('isolated mandatory current facts survive large candidate pressure, even when another layer offers thousands',()=>{
 const mandatory=item('current',4,1,400,{required:true}),hint=item('archive-callback',3,5,220),hidden=item('private-recall',3,3,220,{requires:['scope']});
 const scope=item('scope',4,1,50,{required:true});
 const many=Array.from({length:5000},(_,i)=>item('old'+i,1,5000-i,120));
 const r=allocateShared({offers:[offer('state','base',[mandatory,scope,...many]),offer('archive','',[hint]),offer('psy','',[hidden])],budget:1500,measure});
 assert(r.selected.includes(mandatory.id)&&r.selected.includes(scope.id));assert(r.selected.includes(hint.id)&&r.selected.includes(hidden.id));assert(r.tokens<=1500);
});
import {assess} from '../lib/shared-memory-relevance.js';
test('common scene evidence beats incomparable per-layer scores; weak broad blocks do not fill a quiet scene',()=>{
 const entities=[{id:'alice',en:'Alice',ru:'Алиса'},{id:'bee',en:'Beatrice',ru:'Беатриса'}];
 const plan={id:'verified:archive-card:member:book:plan:1',text:'Alice and Beatrice agreed to reserve a brass compass for the railway exhibition.',score:12,tier:3,validatedFragment:true};
 const broad={id:'verified:archive-card:pin:book:1',text:('Alice and Beatrice discussed the brass compass, railway exhibition and weather. ').repeat(70),score:1000,tier:2};
 const weak={id:'wp:noise',text:'Alice and Beatrice once travelled abroad.',score:9999,tier:2};
 const offers=[offer('verified','',[plan,broad]),offer('wp','',[weak])];
 const current=assess(offers,{primary:'Alice and Beatrice discuss the brass compass.',scene:'Alice and Beatrice discuss the railway exhibition.',entities,discontinuity:false});
 const p=current[0].items.find(c=>c.id===plan.id),b=current[0].items.find(c=>c.id===broad.id);
 assert.equal(p.tier,3);assert(b.tier<=2);assert(!current[1].items[0].eligible);
 const quiet=assess([offer('verified','',[{...broad,text:'Alice and Beatrice drank tea. '+broad.text}]),offer('wp','',[weak])],{primary:'Alice and Beatrice drink tea.',scene:'Alice and Beatrice drink tea.',entities,discontinuity:true});
 assert(quiet.every(o=>o.items.every(c=>!c.eligible)));
});
test('validated local semantic evidence may compete without literal recall, but stale carry cannot override a scene shift',()=>{
 const entities=[{id:'alice',en:'Alice',ru:'Алиса'}];
 const x={id:'verified:fact',text:'Alice handed a brass compass to Beatrice long ago.',score:8,tier:2,semanticForeground:true};
 const a=assess([offer('verified','',[x])],{primary:'Alice thinks of navigation.',scene:'Alice thinks of navigation.',entities,discontinuity:false});
 assert(a[0].items[0].eligible&&a[0].items[0].tier>=2);
 const b=assess([offer('verified','',[x])],{primary:'Alice drinks tea.',scene:'Alice drinks tea.',entities,discontinuity:true});
 assert(!b[0].items[0].eligible);
});

test('same-tier compact relevant fact wins over a large chapter regardless of identifiers or offer order',()=>{
 for(const reverse of [false,true])for(const reverseOffers of [false,true]){
  const broad=item(reverse?'Z-broad':'A-broad',2,100,1300);
  const exact=item(reverse?'A-exact':'Z-exact',2,100,80);
  const offers=[offer('archive','',[broad]),offer('verified','',[exact])];
  if(reverseOffers)offers.reverse();
  const r=allocateShared({offers,budget:1400,fixed:70,measure});
  assert.deepEqual(r.selected,[exact.id]);
  assert.equal(r.tokens,150);
 }
});

test('a relevant compact fact survives thirteen same-tier broad cards without a layer quota',()=>{
 const chapters=Array.from({length:13},(_,i)=>item('chapter-'+i,2,100-i,1500));
 const exact=item('precise-record',2,86,180);
 const noise=item('name-only',2,999,20,{eligible:false});
 const r=allocateShared({offers:[offer('verified','',[...chapters,exact,noise])],budget:24000,fixed:4350,measure,estimateText:measure});
 assert(r.selected.includes(exact.id));assert(!r.selected.includes(noise.id));
 assert(r.tokens<=24000);assert(r.selected.filter(id=>id.startsWith('chapter-')).length>0);
});

test('cost ranking includes closure and only charges already-selected dependencies once',()=>{
 const proof=item('proof',0,1,1230);
 const anchor=item('A-short-anchor',2,100,80,{requires:[proof.id]});
 const fact=item('Z-independent',2,100,100);
 const offers=[offer('archive','',[anchor,proof]),offer('verified','',[fact])];
 const r=allocateShared({offers,budget:1400,fixed:70,measure});
 assert.deepEqual(r.selected,[fact.id]);
 assert(!r.selected.includes(proof.id));
 const required={...proof,required:true};
 const r2=allocateShared({offers:[offer('archive','',[anchor,required]),offer('verified','',[fact])],budget:1400,measure});
 assert(r2.selected.includes(proof.id));assert(r2.selected.includes(anchor.id));
 assert(!r2.selected.includes(fact.id));assert.equal(r2.tokens,1310);
});

test('actual render cost can overrule a misleading small-body estimate and shared headers stay charged',()=>{
 // The raw anchor itself is tiny but its layer adds a scope header only
 // when it appears. A real render trial must account for that package.
 const broad=item('A-tiny-body',2,100,8),exact=item('Z-exact',2,100,80);
 const r=allocateShared({
  offers:[{layer:'archive',items:[broad],render:ids=>ids.has(broad.id)?'x'.repeat(1292)+broad.text:''},offer('verified','',[exact])],
  budget:1400,fixed:70,measure,estimateText:measure
 });
 assert.deepEqual(r.selected,[exact.id]);assert.equal(r.tokens,150);
 assert(r.exactTrials<=4);
});

test('a cheap low-tier record cannot jump ahead of a stronger evidence package',()=>{
 const strong=item('strong',3,1,1200),weak=item('weak',1,10000,50);
 const r=allocateShared({offers:[offer('verified','',[strong]),offer('archive','',[weak])],budget:1270,fixed:70,measure});
 assert.deepEqual(r.selected,[strong.id]);assert.equal(r.tokens,1270);
});

test('a layer-specific cap is distinct from exhausted global budget',()=>{
 const x=item('too-much',2,1,120),y=item('exact',2,1,50);
 const a={...offer('archive','',[x]),maxTokens:100};
 const r=allocateShared({offers:[a,offer('verified','',[y])],budget:1000,measure});
 assert(r.selected.includes(y.id));assert(!r.selected.includes(x.id));
 assert.equal(r.log.find(x=>x.id==='too-much').reason,'layer-cap');
});

test('bounded exact lookahead cannot overrun the trial cap',()=>{
 const lots=Array.from({length:900},(_,i)=>item('fact-'+i,2,900-i,8));
 const r=allocateShared({offers:[offer('verified','',lots)],budget:10000,measure});
 assert(r.exactTrials<=512);assert(r.tokens<=10000);assert(r.log.some(x=>x.reason==='trial-limit'));
});

test('independently ranked semantic foreground retains confidence within its evidence tier',()=>{
 const chapters=Array.from({length:20},(_,i)=>item('chapter-'+i,2,100-i,900));
 const facts=Array.from({length:70},(_,i)=>item('verified-'+i,2,70-i,100));
 const exact=item('exact-meaning',2,0,110,{semanticRank:1});
 const r=allocateShared({offers:[offer('mixed','',[...chapters,...facts,exact])],budget:10000,fixed:4000,measure});
 assert(r.selected.includes(exact.id));assert(r.tokens<=10000);
});

test('only independently validated semantic foreground supplies a confidence rank in the current scene',()=>{
 const entities=[{id:'alice',en:'Alice',ru:'Алиса'}];
 const x={id:'verified:fact',text:'Alice handed a brass compass to Beatrice long ago.',score:8,tier:2,semanticForeground:true,semanticRank:1};
 const y={...x,id:'verified:unproven',semanticForeground:false};
 const current=assess([offer('verified','',[x,y])],{primary:'Alice thinks of navigation.',scene:'Alice thinks of navigation.',entities,discontinuity:false})[0].items;
 assert.equal(current[0].semanticRank,1);assert.equal(current[1].semanticRank,null);
 const shifted=assess([offer('verified','',[x,y])],{primary:'Alice drinks tea.',scene:'Alice drinks tea.',entities,discontinuity:true})[0].items;
 assert(shifted.every(c=>c.semanticRank===null));assert(shifted.every(c=>!c.eligible));
});

test('bounded verified seed has low priority, never admits an archive or overrides a discontinuity',()=>{
 const fact={id:'verified:fact',text:'Ada handed Bea a brass compass.',score:0,tier:1,reviewedSeed:true};
 const raw={...fact,id:'wp:fact'};
 const query={primary:'Tea is ready.',scene:'Tea is ready.',entities:[],discontinuity:false};
 const p=assess([offer('verified','',[fact]),offer('world-pulse','',[raw])],query);assert.equal(p[0].items[0].tier,1);assert.equal(p[0].items[0].eligible,true);assert.equal(p[1].items[0].eligible,false);
 const shifted=assess([offer('verified','',[fact])],{...query,discontinuity:true});assert.equal(shifted[0].items[0].eligible,false);
 assert.equal(assess([offer('verified','',[{...fact,eligible:false}])],query)[0].items[0].eligible,false);
});

test('a fulfilled exact receipt defers only redundant broad archive offers for a direct status question',()=>{
 const entities=[{id:'a',en:'Alice',ru:'Алиса'},{id:'b',en:'Beatrice',ru:'Беатриса'}];
 const closure={id:'closed',kind:'anima',category:'obligation',scope:'current',historyOnly:true,lifecycle:'fulfilled',slot:'obligation:original',source:{id:'m20',hash:'h20'},quote:'Beatrice took the brass railway compass from Alice.',text:'Alice fulfilled delivering the brass railway compass for Beatrice.',hidden:true,knows:['Beatrice','Alice']};
 const broad={id:'verified:archive-card:pin:book:100',text:'Beatrice and Alice considered the brass railway compass. '+('Unrelated historic details from old events. ').repeat(40),score:10,tier:2,wideArchive:true};
 const compact={id:'verified:archive-card:member:book:fragment:23',validatedFragment:true,text:'Beatrice took the brass railway compass from Alice [m20].',score:12,tier:3};
 const other={...broad,id:'verified:archive-card:pin:other:1',text:broad.text+'Beatrice still needs a replacement needle.'};
 const q='Beatrice, did you receive the brass railway compass?';
 const check=(primary,closed=[closure],candidate=broad,discontinuity=false,otherObligations=[])=>assess([offer('verified','',[candidate,compact])],{primary,scene:'Beatrice and Alice talk about railway instruments.',entities,closed,discontinuity,otherObligations})[0].items;
 const result=check(q);
 assert.equal(result[0].eligible,false);assert.equal(result[0].answeredArchiveDeferred,true);
 assert.equal(result[1].eligible,true);
 // No second occurrence may be inferred or a different question treated
 // as answered. A known sender is not necessarily the recipient.
 for(const [primary,closed] of [
  ['Beatrice, did you receive the second brass railway compass?', [closure]],
  ['Beatrice, did you receive the brass railway compass and the needle?', [closure]],
  ['Beatrice, why did you receive the brass railway compass?', [closure]],
  ['Alice, did you receive the brass railway compass?', [closure]],
  [q,[{...closure,knows:['Alice']}]],
  [q,[{...closure,source:{id:'m20'}}]],
  [q,[{...closure,lifecycle:'cancelled'}]],
  [q,[closure,{...closure,id:'another',source:{id:'m30',hash:'h30'}}]],
  [q,[]]
 ])assert.notEqual(check(primary,closed)[0].answeredArchiveDeferred,true,primary+JSON.stringify(closed));
 assert.notEqual(check(q,[closure],{...broad,dependencyOnly:true})[0].answeredArchiveDeferred,true);
 assert.notEqual(check(q,[closure],{...broad,compactEpochSeed:true})[0].answeredArchiveDeferred,true);
 assert.notEqual(check(q,[closure],broad,true)[0].answeredArchiveDeferred,true);
 assert.notEqual(check(q,[closure],broad,false,[{...closure,id:'reopened',historyOnly:false,lifecycle:undefined,text:'Beatrice awaits the brass railway compass again.'}])[0].answeredArchiveDeferred,true);
 assert.notEqual(check(q,[closure],broad,false,[{...closure,id:'pending',slot:'obligation:another',historyOnly:false,lifecycle:undefined,text:'Beatrice awaits a brass railway compass from a different shop.'}])[0].answeredArchiveDeferred,true);
 assert.equal(check(q,[closure],broad,false,[{...closure,id:'pending-other',slot:'obligation:another',historyOnly:false,lifecycle:undefined,text:'Beatrice awaits a leather notebook.'}])[0].answeredArchiveDeferred,true);
 assert.notEqual(check('Beatrice, did you receive the brass railway compass needle?',[closure],other)[0].answeredArchiveDeferred,true);
});
