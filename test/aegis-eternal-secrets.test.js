import test from 'node:test';
import assert from 'node:assert/strict';
import {homeostaticRecords} from '../lib/eternal-memory.js';
const source={id:'r1',hash:'hash1'};
const f={id:'one',kind:'genesis',category:'event',scope:'current',hidden:true,knows:['Ada'],text:'The seal was hidden.',quote:'Exact primary source.',source,message:1,permissionProof:[{name:'Ada',source,quote:'Ada saw the seal.'}],auditPolicy:5};
const rec=(id,extra={},linked=false)=>({id,index:0,linked,line:'HIDDEN: The seal was hidden.',f:{...f,id,...extra}});
test('Aegis II removes only identical private projections, retaining every stored source',()=>{
 const input=[rec('one'),rec('two',{createdAt:'later',volumeId:'v2'}),rec('other-audience',{knows:['Bea']}),rec('other-proof',{permissionProof:[{name:'Ada',source,quote:'A different proof.'}]}),rec('other-source',{source:{id:'r2',hash:'hash2'},message:2}),rec('linked',{},true),rec('unknown',{uncertainty:'Uncertain'}),rec('different-state',{kind:'anima',slot:'object:seal:location'}),rec('different-audit',{audit:{status:'quarantine'}})];
 const snapshot=structuredClone(input),result=homeostaticRecords(input);
 assert.deepEqual(result.privateDuplicates,['two']);
 assert.deepEqual(result.duplicates,['two']);
 assert.equal(result.records.length,input.length-1);
 assert.deepEqual(input,snapshot);
});
test('Aegis II never deduplicates distinct unknown-permission evidence or source-less assertions',()=>{
 const a=rec('a',{knows:[],permissionProof:[],sourceBasis:'recap'}),b=rec('b',{knows:[],permissionProof:[],sourceBasis:'recap',source:{id:'r3',hash:'h3'}});
 const c=rec('c',{source:undefined}),d=rec('d',{source:undefined});
 const q=homeostaticRecords([a,b,c,d]);
 assert.equal(q.records.length,4);assert.deepEqual(q.privateDuplicates,[]);
});
