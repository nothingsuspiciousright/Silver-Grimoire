import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequestActivity,activeOperationMessage} from '../lib/request-activity.js';
test('updater distinguishes passive UI reads and exact search from actual writes',async()=>{
 let ts=0;const a=createRequestActivity({now:()=>ts});
 const page=a.begin('GET','/',{staticAsset:true}),asset=a.begin('GET','/api/identity/asset/'+'a'.repeat(64)),catalog=a.begin('GET','/api/identity'),recent=a.begin('GET','/api/stories/recent');
 const search=a.begin('POST','/api/stories/search'),save=a.begin('POST','/api/stories/'+'a'.repeat(32)+'/draft'),gen=a.begin('POST','/api/generate'),audit=a.begin('POST','/api/evidence/extract'),unknown=a.begin('GET','/api/future-mutation'),exporting=a.begin('GET','/api/stories/'+'b'.repeat(32)+'/jsonl');
 ts=12000;const s=a.summary();assert.equal(s.passive,4);assert.equal(s.searches,1);
 assert.deepEqual(s.blocking.map(x=>x.label),['Автосохранение черновика','Генерация ответа','Аудит памяти','Служебная операция','Экспорт истории']);
 assert.match(activeOperationMessage(s.blocking),/Генерация ответа \(12 с\)/);
 assert.doesNotMatch(JSON.stringify(s),/a{32}|b{32}|\/api\//);
 assert.equal(search.controller.signal.aborted,false);assert.equal(gen.controller,null);
 for(const job of [save,gen,audit,unknown,exporting])job.finish();
 search.controller.signal.addEventListener('abort',()=>setImmediate(()=>search.finish()),{once:true});
 assert.equal(await a.cancelSearches(),true);
 assert.equal(search.controller.signal.aborted,true);
 assert.deepEqual(a.summary(),{blocking:[],searches:0,passive:4});
 for(const job of [page,asset,catalog,recent]){job.finish();job.finish()}
 assert.deepEqual(a.summary(),{blocking:[],searches:0,passive:0});
});
test('cancel waits for the actual search handler and returns a bounded refusal if it cannot settle',async()=>{
 const a=createRequestActivity(),search=a.begin('POST','/api/stories/search');
 assert.equal(await a.cancelSearches(10),false);assert.equal(search.controller.signal.aborted,true);assert.equal(a.summary().searches,1);
 search.finish();assert.equal(await a.cancelSearches(10),true);
});
test('POSTs on passive GET paths and unknown paths fail closed',()=>{
 const a=createRequestActivity(),p=a.begin('POST','/api/identity'),w=a.begin('POST','/api/stories'),unknown=a.begin('POST','/api/anything');
 assert.equal(a.summary().blocking.length,3);assert.equal(a.summary().passive,0);
 p.finish();w.finish();unknown.finish();
});
