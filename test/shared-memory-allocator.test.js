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
