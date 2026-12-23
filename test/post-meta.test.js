import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMessage} from '../public/reader-core.js';
test('post metadata does not invent model, and follows selected swipe',()=>{
 const raw=JSON.stringify({name:'Narrator',mes:'<ru>Привет</ru><en>Recap</en>',send_date:'2026-12-06T22:00:00Z',extra:{model:'recorded-model'},swipes:['<ru>Привет</ru><en>Recap</en>','Other'],swipe_id:0,swipe_info:[{}, {extra:{model:'other-model'},send_date:'2026-12-06T22:01:00Z'}]});
 const a=parseMessage(raw,0),b=parseMessage(raw,0,1);
 assert.equal(a.model,'recorded-model');assert.match(a.tokenLabel,/recap: ≈/);assert.equal(b.model,'other-model');assert.equal(b.date,'2026-12-06T22:01:00Z');assert.doesNotMatch(b.tokenLabel,/recap/);assert.equal(parseMessage('{"mes":"A"}',0).model,'');
});
