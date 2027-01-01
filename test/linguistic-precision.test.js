import test from 'node:test';
import assert from 'node:assert/strict';
import {recallRank} from '../lib/stable-memory.js';
import {precisionPrepare,precisionRecall,numericKeys,recallWindows} from '../lib/linguistic-precision.js';
import {createLinguisticService} from '../lib/linguistic-service.js';
import {EventEmitter} from 'node:events';
test('original bilingual core works without large pack and preserves exact phrase support',()=>{
 const q='ежемесячное пособие',p=precisionPrepare(q),hit=precisionRecall(p,'The monthly stipend was paid.');
 assert(hit.score>0);assert(hit.hits.some(h=>h.why==='fixed bilingual phrase'));
 const v=[{id:'a',title:'Scene',text:'The monthly stipend was paid.'},{id:'b',title:'Scene',text:'The weekly salary was paid.'}];assert.equal(recallRank(q,v)[0].volume,'a');
});
test('unrelated distant hits do not become a single semantic span',()=>{
 const p=precisionPrepare('финансовая помощь');assert(precisionRecall(p,'financial assistance').score>0);
 assert.equal(precisionRecall(p,'financial '+('unrelated '.repeat(60))+' assistance'),null);
});
test('typed details distinguish money currency and archive references',()=>{
 assert(!numericKeys('[#45]').all.has('number:45'));
 const volumes=[{id:'wrong',title:'Payment',text:'The mechanic paid $38.45 for oil.'},{id:'right',title:'Payment',text:'The mechanic paid $45 for spare parts.'},{id:'eur',title:'Payment',text:'The mechanic paid €45 for oil.'}];
 const hits=recallRank('mechanic paid $45',volumes);assert.equal(hits[0].volume,'right');assert(hits[0].numeric.exact.includes('money:usd:45'));
 assert(hits.find(x=>x.volume==='eur').numeric.competing.includes('money:usd:45'));
});
test('query windows preserve local order and prioritize newest turn',()=>{const w=recallWindows('river bank.\nfinancial bank');assert.equal(w[0].text,'financial bank');assert(w[0].weight>w[1].weight)});
test('language service reuses worker, isolates requests and releases idle resources',async()=>{
 let created=0,terminated=0;
 const svc=createLinguisticService({idleMs:15,timeoutMs:100,workerFactory:()=>{created++;const w=new EventEmitter();w.postMessage=({id,query})=>queueMicrotask(()=>w.emit('message',{id,result:{anchors:[],status:{state:query}}}));w.terminate=async()=>{terminated++;};return w}});
 try{assert.equal((await svc.prepare('one')).status.state,'one');assert.equal((await svc.prepare('two')).status.state,'two');assert.equal(created,1);await new Promise(r=>setTimeout(r,40));assert.equal(terminated,1);await svc.prepare('three');assert.equal(created,2)}finally{svc.close()}
});
test('language service timeout discards worker and returns explicit fallback',async()=>{let terminated=0;const svc=createLinguisticService({timeoutMs:8,workerFactory:()=>{const w=new EventEmitter();w.postMessage=()=>{};w.terminate=async()=>{terminated++};return w}});try{assert.equal((await svc.prepare('q')).status.state,'time budget fallback');assert.equal(terminated,1)}finally{svc.close()}});

test('precision exposes distinct local literal and translated anchors without treating them as two translations',()=>{
 const p=precisionRecall(precisionPrepare('silver перчатка'),'The silver glove lay on the shelf.');
 assert(p);assert.equal(p.hits.length,1);assert.equal(p.matchedAnchors.length,2);
 assert.equal(new Set(p.matchedAnchors.map(x=>x.at)).size,2);
 assert.equal(precisionRecall(precisionPrepare('silver перчатка'),'silver '+('unrelated '.repeat(60))+' glove'),null);
});

test('Polyglot: adjective cases and noun cases preserve independent local anchors',()=>{
 for(const [q,body] of [["шерстяными перчатками","wool gloves"],["деревянных перилах","wooden railings"],["бронзовому кулону","bronze pendant"],["желтыми розами","yellow roses"],["миниатюрных портретах","miniature portraits"]]){const p=precisionRecall(precisionPrepare(q),body);assert(p,q);assert(p.hits.length>=2,q);assert.equal(new Set(p.matchedAnchors.map(x=>x.at)).size,p.matchedAnchors.length);}
 assert.equal(precisionRecall(precisionPrepare('деревянных перилах'),'wooden '+('unrelated '.repeat(60))+' railings'),null);
});

test('explicit stop releases a pending linguistic lookup without waiting for its timeout',async()=>{
 let terminated=0,created=0;
 const svc=createLinguisticService({timeoutMs:3500,workerFactory:()=>{created++;const w=new EventEmitter();w.postMessage=({id})=>{if(created>1)queueMicrotask(()=>w.emit('message',{id,result:{anchors:[],status:{state:'ready'}}}))};w.terminate=async()=>{terminated++};return w}});
 const stop=new AbortController();
 try{const pending=svc.prepare('old',{signal:stop.signal});stop.abort();assert.equal((await pending).status.state,'aborted');assert.equal(terminated,1);assert.equal((await svc.prepare('next')).status.state,'ready');assert.equal(created,2)}finally{svc.close()}
});

test('linguistic worker waits for confirmed teardown after cancellation before spawning another',async()=>{
 let alive=0,peak=0,created=0,release;
 const svc=createLinguisticService({timeoutMs:1000,workerFactory:()=>{
  const number=++created,w=new EventEmitter();alive++;peak=Math.max(peak,alive);
  w.postMessage=({id})=>{if(number>1)queueMicrotask(()=>w.emit('message',{id,result:{anchors:[],status:{state:'ready'}}}))};
  w.terminate=()=>number===1?new Promise(r=>{release=()=>{if(number===1&&alive){alive--;r(1)}release=null}}):Promise.resolve().then(()=>{alive--;return 1});
  return w;
 }});
 try{
  const c=new AbortController(),first=svc.prepare('first',{signal:c.signal});c.abort();assert.equal((await first).status.state,'aborted');
  const next=svc.prepare('next');await new Promise(r=>setTimeout(r,10));assert.equal(created,1);assert.equal(alive,1);
  assert.equal((await svc.prepare('concurrent')).status.state,'busy fallback');
  release();assert.equal((await next).status.state,'ready');assert.equal(created,2);assert.equal(peak,1);
 }finally{release?.();await svc.close()}
});
test('failed linguistic termination cannot spawn a replacement until the old worker actually exits',async()=>{
 let created=0,first;
 const svc=createLinguisticService({timeoutMs:30,workerFactory:()=>{
  const w=new EventEmitter();created++;
  if(created===1){first=w;w.postMessage=()=>{};w.terminate=()=>Promise.reject(Error('termination failed'))}
  else {w.postMessage=({id})=>queueMicrotask(()=>w.emit('message',{id,result:{anchors:[],status:{state:'ready'}}}));w.terminate=async()=>1}
  return w;
 }});
 try{
  const c=new AbortController(),initial=svc.prepare('first',{signal:c.signal});c.abort();await initial;
  assert.equal((await svc.prepare('blocked')).status.state,'worker retirement fallback');assert.equal(created,1);
  const c2=new AbortController(),waiting=svc.prepare('waiting',{signal:c2.signal});c2.abort();assert.equal((await waiting).status.state,'aborted');assert.equal(created,1);
  first.emit('exit',1);assert.equal((await svc.prepare('recovered')).status.state,'ready');assert.equal(created,2);
 }finally{await svc.close()}
});
test('closing service invalidates a request waiting for an old worker without launching it',async()=>{
 let created=0,finish;
 const svc=createLinguisticService({timeoutMs:1000,workerFactory:()=>{
  created++;const w=new EventEmitter();w.postMessage=()=>{};w.terminate=()=>new Promise(r=>{finish=r});return w;
 }});
 const c=new AbortController(),first=svc.prepare('first',{signal:c.signal});c.abort();await first;
 const waiting=svc.prepare('waiting'),close=svc.close();finish(1);
 assert.equal((await waiting).status.state,'closed');assert.equal(await close,true);assert.equal(created,1);
});

test('mobile linguistic process exits before each result is released to the compiler',async()=>{
 const {createProcessLinguisticService}=await import('../lib/linguistic-service.js');
 let live=0,peak=0,created=0,release;
 const svc=createProcessLinguisticService({createClient:opts=>{assert.equal(opts.heapMb,128);assert.match(opts.runtimeEntry.pathname,/linguistic-process\.js$/);created++;live++;peak=Math.max(peak,live);let closed=false;return {
  async request(op,{query}){assert.equal(op,'linguistic');return {result:{anchors:[query],status:{state:'ready'}},shards:null}},
  close(){if(closed)return true;return new Promise(r=>{release=()=>{closed=true;live--;r(true);release=null}})}
 }}});
 const a=svc.prepare('first');await new Promise(r=>setImmediate(r));assert.equal(live,1);assert.equal((await svc.prepare('parallel')).status.state,'busy fallback');release();assert.deepEqual((await a).anchors,['first']);assert.equal(live,0);
 const b=svc.prepare('second');await new Promise(r=>setImmediate(r));assert.equal(live,1);release();assert.deepEqual((await b).anchors,['second']);assert.equal(peak,1);assert.equal(created,2);await svc.close();
});
test('mobile linguistic process never permits compiler admission after an unconfirmed exit',async()=>{
 const {createProcessLinguisticService}=await import('../lib/linguistic-service.js');
 let created=0,canExit=false;
 const svc=createProcessLinguisticService({createClient:()=>{created++;return {request:async()=>({result:{anchors:[],status:{state:'ready'}},shards:null}),close:async()=>canExit}}});
 await assert.rejects(svc.prepare('one'),/has not exited/);await assert.rejects(svc.prepare('two'),/has not exited/);assert.equal(created,1);
 canExit=true;assert.equal((await svc.prepare('three')).status.state,'ready');assert.equal(created,2);await svc.close();
});
test('real mobile dictionary process and thread produce identical Russian anchors',async()=>{
 const {createProcessLinguisticService}=await import('../lib/linguistic-service.js');
 const thread=createLinguisticService({timeoutMs:10000}),child=createProcessLinguisticService({timeoutMs:10000});
 try{for(const q of ['деревянный мост, шерстяные перчатки и старый серебряный компас','Механик отказался от предложения, оставил запечатанное письмо и фотографию старого дома.']){
  const a=await thread.prepare(q),b=await child.prepare(q);
  assert.equal(a.status.state,'ready');assert.equal(b.status.state,'ready');
  assert.deepEqual(a.anchors,b.anchors);assert.deepEqual(a.windows,b.windows);
 }}finally{await Promise.all([thread.close(),child.close()])}
});

test('mobile dictionary preserves warm shard-budget semantics without retaining dictionary objects or query text',async()=>{
 const {createProcessLinguisticService}=await import('../lib/linguistic-service.js');
 const thread=createLinguisticService({timeoutMs:10000}),child=createProcessLinguisticService({timeoutMs:10000});
 const windows=[
  'Утром учитель проверил библиотечную карточку, школьную тетрадь, механический карандаш, деревянный проектор, серебряный браслет, фарфоровую вазу, винтажное платье, морской компас, кожаный чемодан, хрустальный бокал, тяжёлую скатерть.',
  'Вечером сосед помнил старый договор, двоюродную сестру, аптечную мазь, неподписанное письмо, просроченную квитанцию, рецепт шарлотки, глубокую реку, сосновый лес, железную дорогу, прилив, песчаный берег, любимую книгу.',
  'На рассвете бежали из больницы, собирали документы, слушали иностранную музыку, обсуждали старинную фотографию, переплетали дневник, прятали инструменты, чинили часы, выбирали цветы, забирали посылку, осматривали мост, собирали грибы, открывали замок.',
  'Наблюдатели удивились незнакомому человеку, случайному знакомству, неудобному движению, позднему автобусу, неожиданному снегопаду, погасшему фонарю, чужому пакету, забытому ключу, странной привычке, неправильному адресу, испорченному ужину, холодному ветру.'
 ];
 try{
  for(const q of [windows.at(-1),windows.join('\n')]){
   const a=await thread.prepare(q),b=await child.prepare(q);
   assert.deepEqual(b.anchors,a.anchors);assert.deepEqual(b.windows,a.windows);assert.equal(b.status.attemptsThisQuery,a.status.attemptsThisQuery);
  }
  const a=await thread.prepare(windows.join('\n'));assert.equal(a.status.attemptsThisQuery,96);
 }finally{await Promise.all([thread.close(),child.close()])}
});
