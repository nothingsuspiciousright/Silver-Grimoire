import test from 'node:test';import assert from 'node:assert/strict';import {HeightIndex,recentStart,prefixHeights,rowAt,windowFor,scrollSegment,captureAnchor,anchorTop,storyText,parseMessage,readerRow,swipeAxis,swipeDirection,diagnosticCopy} from '../public/reader-core.js';
for(const n of [300,1000,3000,10000])test('bounded window '+n,()=>{const p=prefixHeights(Array.from({length:n},(_,i)=>160+(i%11)*97));for(const i of [0,Math.floor(n/2),n-1]){assert.equal(rowAt(p,p[i]),i);const [a,b]=windowFor(p,p[i],800);assert(a<=i&&i<b&&b-a<=40)}});
test('story and raw',()=>{assert.equal(storyText('<ru>Привет</ru><en>Hello</en>','story'),'Привет');assert.equal(storyText('<ru>x</ru>','raw'),'<ru>x</ru>')});
test('swipes',()=>{assert.equal(parseMessage('{"mes":"b","swipes":["a","b"],"swipe_id":1}',7).swipes.length,2)});

test('cartographer time belongs to selected swipe and imports legacy timings',()=>{
 const m={mes:'a',swipe_id:0,swipes:['a','b','c'],extra:{generation_ms:12345},swipe_info:[{extra:{generation_ms:12345}},{gen_started:1700000000000,gen_finished:1700000024000},null]};
 const raw=JSON.stringify(m);assert.equal(parseMessage(raw,0).generationMs,12345);assert.equal(parseMessage(raw,0,1).generationMs,24000);assert.equal(parseMessage(raw,0,2).generationMs,null);
 assert.equal(parseMessage(JSON.stringify({...m,is_user:true}),0).generationMs,null);
 assert.equal(parseMessage(JSON.stringify({mes:'old',gen_started:'2025-01-01T00:00:00Z',gen_finished:'2025-01-01T00:00:07Z'}),0).generationMs,7000);
 assert.equal(parseMessage(JSON.stringify({mes:'manual'}),0).generationMs,null);
});

for(const n of [0,1,300,1000,3000,10000,20000])test('incremental height index matches dense geometry '+n,()=>{
 const heights=Float64Array.from({length:n},(_,i)=>56+(i*137)%3200),index=new HeightIndex(heights);
 const compare=()=>{
  const dense=prefixHeights(heights);assert.equal(index.length,dense.length);assert.equal(index.at(n),dense[n]);
  for(const i of [0,Math.floor(n/2),Math.max(0,n-1),n])assert.equal(index.at(i),dense[i]);
  for(const y of [-1,0,dense[Math.floor(n/2)]??0,(dense[n]||0)-1,(dense[n]||0)+100,Math.floor((dense[n]||0)*.63)]){
   assert.equal(rowAt(index,y),rowAt(dense,y));assert.deepEqual(windowFor(index,y,800),windowFor(dense,y,800));assert.deepEqual(scrollSegment(index,800,y),scrollSegment(dense,800,y));const a=captureAnchor(dense,y);assert.deepEqual(captureAnchor(index,y),a);assert.equal(anchorTop(index,a),anchorTop(dense,a));
  }
 };
 compare();
 for(let k=0;k<100&&n;k++){const id=(k*7919)%n,next=56+(k*503)%9000;index.add(id,next-heights[id]);heights[id]=next;if(k%10===0)compare()}
 compare();
});

test('touch swipe accepts thumb arcs and deliberate slow gestures but not scrolling',()=>{
 assert.equal(swipeAxis('pending',5,12),'pending');
 assert.equal(swipeAxis('pending',19,13),'horizontal');
 assert.equal(swipeAxis('pending',12,30),'vertical');
 assert.equal(swipeAxis('vertical',100,10),'vertical');
 assert.equal(swipeDirection('horizontal',-42,15,160),1);
 assert.equal(swipeDirection('horizontal',58,35,1100),-1);
 assert.equal(swipeDirection('pending',-52,25,800),1);
 assert.equal(swipeDirection('vertical',-100,5,300),0);
 assert.equal(swipeDirection('horizontal',-26,2,90),0);
 assert.equal(swipeDirection('horizontal',-60,55,250),0);
 assert.equal(swipeDirection('horizontal',-42,3,900),0);
 assert.equal(swipeDirection('horizontal',-90,5,1800),0);
});

test('prompt view audit ID follows selected swipe',()=>{
 const m={mes:'First',swipes:['First','Other'],swipe_id:0,extra:{audit_id:'first'},swipe_info:[{extra:{audit_id:'first'}},{extra:{audit_id:'other'}}]};
 assert.equal(readerRow(JSON.stringify(m),0).auditId,'first');
 assert.equal(readerRow(JSON.stringify(m),0,1).auditId,'other');
 assert.equal(readerRow(JSON.stringify({mes:'Imported'}),0).auditId,null);
});

test('recent history window preserves absolute coordinates and zero means all',()=>{
 const p=new HeightIndex(new Float64Array(100).fill(200));
 assert.equal(recentStart(100,0),0);assert.equal(recentStart(100,30),70);assert.equal(recentStart(5,30),0);
 const s=scrollSegment(p,800,0,0,2000000,p.at(recentStart(100,30)));
 assert.equal(s.origin,14000);assert.equal(s.local,0);assert.equal(s.top,14000);assert.equal(s.maxTop,19200);
 const small=scrollSegment(p,800,0,0,2000000,p.at(99));assert.equal(small.origin,19800);assert.equal(small.maxTop,19800);assert.equal(small.height,800);
});


test('diagnostic copy includes selected preset only and preserves story body',()=>{
 const m={mes:'<ru>First</ru>',swipes:['<ru>First</ru>','Second','Imported'],swipe_id:0,extra:{generation_preset:{name:'v0.3',revision:0}},swipe_info:[{extra:{generation_preset:{name:'v0.3',revision:0}}},{extra:{generation_preset:{name:'v0.4',revision:1}}},null]};
 const raw=JSON.stringify(m);const a=readerRow(raw,0),b=readerRow(raw,0,1),old=readerRow(raw,0,2);assert.equal(a.text,m.mes);assert.equal(diagnosticCopy(a),m.mes+'\n\n[Starlight · Preset: v0.3 · rev 0]');assert.equal(diagnosticCopy(b),'Second\n\n[Starlight · Preset: v0.4 · rev 1]');assert.equal(diagnosticCopy(old),'Imported');
});


test('clipboard persona diagnostics follow the generated swipe, not current identity',()=>{
 const p={name:'v0.8',revision:0};const a={generation_preset:p,generation_identity:{persona:'Alba',facet:'Iris',user:'Iris'}},b={generation_preset:p,generation_identity:{persona:'Alba',facet:null,user:'Alba'}};
 const raw=JSON.stringify({mes:'B',swipes:['A','B'],swipe_id:1,extra:b,swipe_info:[{extra:a},{extra:b}]});
 assert.equal(diagnosticCopy(readerRow(raw,0,0)),'A\n\n[Starlight · Preset: v0.8 · rev 0 · Persona: Alba · Facet: Iris · Compiler user: Iris]');
 assert.equal(diagnosticCopy(readerRow(raw,0)),'B\n\n[Starlight · Preset: v0.8 · rev 0 · Persona: Alba · Facet: Original · Compiler user: Alba]');
});

test('historical usage belongs to the selected swipe, not the latest response',()=>{
 const raw=JSON.stringify({mes:'A',swipes:['A','B','C'],swipe_id:0,extra:{audit_id:'one',usage:{prompt_tokens:123,cached_tokens:0}},swipe_info:[null,{extra:{audit_id:'two',usage:{prompt_tokens:456,cached_tokens:300}}},null]});
 assert.deepEqual(readerRow(raw,0).usage,{prompt_tokens:123,cached_tokens:0});
 assert.deepEqual(readerRow(raw,0,1).usage,{prompt_tokens:456,cached_tokens:300});
 assert.deepEqual(readerRow(raw,0,2).usage,{});
 assert.equal(readerRow(raw,0,2).auditId,null);
});

test('clipboard profile uses only exact variant provenance; legacy or ungenerated rows never inherit it',()=>{
 const preset={name:'Preset',revision:64},a={generation_preset:preset,generation_connection_profile:'Мой\nпрофиль'},b={generation_preset:preset,generation_connection_profile:'Other'},old={generation_preset:preset};
 const raw=JSON.stringify({mes:'B',swipes:['A','B','C'],swipe_id:1,extra:b,swipe_info:[{extra:a},{extra:b},{extra:old}]});
 assert.equal(diagnosticCopy(readerRow(raw,0,0)),'A\n\n[Starlight · Preset: Preset · rev 64 · Connection profile: Мой профиль]');
 assert.equal(diagnosticCopy(readerRow(raw,0)),'B\n\n[Starlight · Preset: Preset · rev 64 · Connection profile: Other]');
 assert.equal(diagnosticCopy(readerRow(raw,0,2)),'C\n\n[Starlight · Preset: Preset · rev 64]');
 assert.equal(diagnosticCopy(readerRow(JSON.stringify({mes:'Old',extra:old}),0)),'Old\n\n[Starlight · Preset: Preset · rev 64]');
 assert.equal(diagnosticCopy(readerRow(JSON.stringify({mes:'User',is_user:true,extra:a}),0)),'User');
});
