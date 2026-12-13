import test from 'node:test';
import assert from 'node:assert/strict';
import {secretRoutingIndex,groupDormantSeals} from '../lib/secret-routing.js';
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
