import test from 'node:test';
import assert from 'node:assert/strict';
import {secretRoutingIndex,groupDormantSeals,compactAudienceHistory,reviewedRevealHistory} from '../lib/secret-routing.js';
const rec=(id,index,text,knows=['Ada'],extra={})=>{
 const source={id:'r'+index,hash:'h'+index};
 return {id,index,linked:false,line:'GENESIS · HIDDEN · KNOWS: '+knows.join(', ')+' · SEAL '+id+' · m'+(index+1)+' · restricted topic "inventory"; full assertion archived, do not invent its content or infer disclosure.',f:{id,kind:'genesis',hidden:true,scope:'current',category:'secret',source,text,knows,permissionProof:knows.map(name=>({name,source,quote:'Proof'})),...extra}};
};
const rowMap=rs=>new Map(rs.map(r=>[r.f.source.id,{hash:r.f.source.hash,index:r.index}]));
const card=(r,topic='inventory')=>({rec:r,topic,audience:r.f.knows,ref:r.id,number:r.index+1});
const measure=s=>Math.ceil(s.length/3);
test('exact repeated proposition and thematic neighbors expand recall without merging distinct facts',()=>{
 const a=rec('A',0,'Inventory has a seal'),b=rec('B',1,'Inventory has a seal'),c=rec('C',2,'Inventory is incomplete'),rs=[a,b,c];
 const index=secretRoutingIndex(rs,rowMap(rs));index.attach(rs.map(r=>card(r)));
 assert.equal(index.groups.size,2);assert.deepEqual([...index.expand(new Set(['A']))].sort(),['A','B','C']);
 assert.equal(index.diagnostics().relatedTopics,1);
 const before=JSON.stringify(rs.map(r=>r.f)),out=groupDormantSeals(index,new Map(rs.map(r=>[r.id,card(r)])),measure);
 assert.equal(out.groups,1);assert.equal(out.records,2);assert.match(a.line,/A at m1, B at m2/);assert.equal(b.line,'');assert(c.line.includes('SEAL C'));assert.equal(JSON.stringify(rs.map(r=>r.f)),before);
});
test('changing audiences and unknown or linked permissions stay warm and never become shared seals',()=>{
 for(const rs of [[rec('A',0,'Same assertion'),rec('B',1,'Same assertion',['Ada','Bea'])],[rec('A',0,'Same assertion'),rec('B',1,'Same assertion',[])],[rec('A',0,'Same assertion'),{...rec('B',1,'Same assertion'),linked:true}]]){
  const index=secretRoutingIndex(rs,rowMap(rs));const warm=index.expand(new Set());
  assert.deepEqual([...warm].sort(),['A','B']);assert.equal(groupDormantSeals(index,new Map(rs.map(r=>[r.id,card(r)])),measure).groups,0);
 }
});
test('source changes and incomplete seal coverage cannot collapse records',()=>{
 const a=rec('A',0,'Same assertion'),b=rec('B',1,'Same assertion'),rs=[a,b],map=rowMap(rs);
 const index=secretRoutingIndex(rs,map);
 assert.equal(groupDormantSeals(index,new Map([['A',card(a)]]),measure).groups,0);
 map.set('r1',{index:1,hash:'changed'});
 const changed=secretRoutingIndex(rs,map);assert.equal(changed.byId.has('B'),false);
});

test('Eclipse preserves separate dated audiences and exact assertion through a shared historical projection',()=>{
 const text='The letter records the concealed route. '+('The original verified historical description contains further detail. '.repeat(12)).trim();
 const a=rec('A',0,text,['Ada']),b=rec('B',2,text,['Ada','Bea']),rs=[a,b];
 const quotes=['Ada read the letter in private.','Ada explained the concealed route to Bea.'];
 const map=rowMap(rs);
 for(const [i,r] of rs.entries()){
  r.f.quote=text;r.f.permissionProof=r.f.knows.map(name=>({name,source:r.f.source,quote:quotes[i]}));
  r.line='GENESIS · HIDDEN · KNOWS: '+r.f.knows.join(', ')+' · secret · '+text;
  map.get(r.f.source.id).row={mes:'<ru>'+text+' '+quotes[i]+'</ru><en>Recap.</en>'};
 }
 const before=JSON.stringify(rs.map(r=>r.f)),p=compactAudienceHistory(rs,map,measure);
 assert.equal(p.groups,1);assert.equal(p.records,2);assert(p.saved>0);
 assert(a.line.includes(text));assert.match(a.line,/m1 · HIDDEN · KNOWS: Ada · AWARENESS EVIDENCE: Ada by m1/);
 assert.match(a.line,/m3 · HIDDEN · KNOWS: Ada, Bea · AWARENESS EVIDENCE: Ada by m3; Bea by m3/);
 assert.doesNotMatch(a.line,/Bea by m1/);assert.equal(b.line,'');assert.equal(JSON.stringify(rs.map(r=>r.f)),before);
 // Missing or changed original proof must not silently certify a date.
 const bad=rs.map((r,i)=>({...r,line:'GENESIS · HIDDEN · KNOWS: '+r.f.knows.join(', ')+' · secret · '+text}));
 const changed=new Map(map);changed.set('r2',{...map.get('r2'),row:{mes:'<ru>Different original.</ru><en>'+quotes[1]+'</en>'}});
 compactAudienceHistory(bad,changed,measure);
 assert.match(bad[0].line,/m3 · HIDDEN · KNOWS: Ada, Bea\n/);
 assert.doesNotMatch(bad[0].line,/Bea by m3/);
});
test('Eclipse reports only a fingerprint-bound explicit later reveal, never universal awareness',async()=>{
 const {auditFingerprint}=await import('../lib/astral-auditor.js');
 const a=rec('A',0,'The letter records the route'),b=rec('B',2,a.f.text,[],{hidden:false,permissionProof:undefined});
 const rs=[a,b],map=rowMap(rs),link={id:'reveal',kind:'reveals',from:'A',to:'B',evidence:'B',proof:{fromFingerprint:auditFingerprint(a.f),toFingerprint:auditFingerprint(b.f),evidenceFingerprint:auditFingerprint(b.f)}};
 const p=reviewedRevealHistory(rs,[link],map);assert.equal(p.reviewedPublicAssertions,1);assert.match(p.lines[0],/not proof that every character knows/);
 assert.equal(reviewedRevealHistory(rs,[{...link,proof:{}}],map).reviewedPublicAssertions,0);
 assert.equal(reviewedRevealHistory(rs,[],map).reviewedPublicAssertions,0);
 map.set('r2',{index:2,hash:'stale'});assert.equal(reviewedRevealHistory(rs,[link],map).reviewedPublicAssertions,0);
});
