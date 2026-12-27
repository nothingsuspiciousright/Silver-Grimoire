import test from 'node:test';import assert from 'node:assert/strict';import {modelHealth,parsePestcoreHealth,parseJewproxyHealth,recordModelHealth} from '../lib/model-health.js';
test('Pestcore authenticated status uses exact same origin and caches separately by key',async()=>{
 let calls=0;const mock=async(url,o)=>{calls++;assert.equal(url.href,'https://pestcore.org/models/health');assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.match(o.headers.Authorization,/^Bearer key/);return Response.json({data:[{id:'neon',provider:'google-ai',healthy:true,last_status_code:503,error_count:1}],window_seconds:300,error_threshold:3})};
 const a={endpoint:'https://pestcore.org/proxy/google-ai/v1',key:'key1'};
 const v=await modelHealth(a,mock);assert.equal(v.rows[0].healthy,true);assert.equal(v.rows[0].lastStatus,503);await modelHealth(a,mock);assert.equal(calls,1);await modelHealth({...a,key:'key2'},mock);assert.equal(calls,2);
 const j=await modelHealth({endpoint:'https://vip.jewproxy.tech',key:'key1'},async()=>new Response('',{status:403}));assert.equal(j.provider,'jewproxy');assert.equal(j.status,'http-error');assert.equal(calls,2);
 const spoof=await modelHealth({endpoint:'https://pestcore.org.evil.test',key:'key1'},mock);assert.equal(spoof.status,'unsupported');assert.equal(calls,2);
});
test('local generation observations stay on exact route and key',async()=>{
 const config={url:new URL('https://vip.jewproxy.tech/proxy/google-ai/v1/chat/completions'),protocol:'openai',model:'neon',key:'secret'};
 recordModelHealth(config,{success:false,httpStatus:422});const v=await modelHealth({endpoint:'https://vip.jewproxy.tech',key:'secret'},async()=>new Response('',{status:403}));assert.equal(v.local[0].base,'https://vip.jewproxy.tech/proxy/google-ai/v1');assert.equal(v.local[0].httpStatus,422);assert.equal((await modelHealth({endpoint:'https://vip.jewproxy.tech',key:'other'},async()=>new Response('',{status:403}))).local.length,0);assert(!JSON.stringify(v).includes('secret'));
 assert.equal(parsePestcoreHealth({data:[{id:'unknown'}]}).rows[0].healthy,null);
});

test('Jewproxy status reads exact model IDs and route, no credentials, force refresh bypasses cache',async()=>{
 const html='<main id="providers"><div class="p"><button data-copy="https://jewproxy.tech/proxy/google-ai">x</button><span class="tag" data-model-id="neon" data-tip="1 ready now for a fresh Standard request">neon</span><span class="tag w" data-model-id="carbon" data-tip="cooldown — recovers in 6min, 2sec">carbon</span><span class="tag dead" data-model-id="dead">dead</span><span class="tag pending" data-model-id="unknown">unknown</span></div></main>';
 const parsed=parseJewproxyHealth(html);assert.deepEqual(parsed.rows.map(r=>r.state),['good','warn','bad','unknown']);assert.equal(parsed.rows[1].cooldownSeconds,362);assert.equal(parsed.rows[0].provider,'google-ai');
 let calls=0;const mock=async(url,o)=>{calls++;assert.equal(url.href,'https://jewproxy.tech/');assert.equal(o.headers.Authorization,undefined);assert.equal(o.redirect,'error');return new Response(html)};
 const b={endpoint:'https://jewproxy.tech/proxy/google-ai/v1',key:'private'};
 assert.equal((await modelHealth(b,mock)).status,'ok');await modelHealth(b,mock);assert.equal(calls,1);await modelHealth({...b,force:true},mock);assert.equal(calls,2);
});

test('malformed large status markup cannot block the server while searching for a closing main tag',()=>{
 const bad='<main id="providers">'.repeat(70000);
 const started=performance.now();
 assert.throws(()=>parseJewproxyHealth(bad),/Provider list absent or incomplete/);
 assert(performance.now()-started<500,'bounded linear scan');
 const truncated='<main id="providers"><div class="p"><button data-copy="https://jewproxy.tech/proxy/google-ai"><span class="tag" data-model-id="neon"></span>';
 assert.throws(()=>parseJewproxyHealth(truncated),/incomplete/);
});

test('model health does not wait indefinitely for a failed response body to cancel',async()=>{
 const r=await Promise.race([modelHealth({endpoint:'https://jewproxy.tech',key:'fixture',force:true},async()=>new Response(new ReadableStream({cancel(){return new Promise(()=>{})}}),{status:503})),new Promise((_,reject)=>setTimeout(()=>reject(Error('health remained locked')),250))]);
 assert.equal(r.status,'http-error');assert.equal(r.httpStatus,503);
});
