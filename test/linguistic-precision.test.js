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
