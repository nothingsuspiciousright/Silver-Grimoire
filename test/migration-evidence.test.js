import test from 'node:test';
import assert from 'node:assert/strict';
import {legacyFingerprint} from '../lib/migration-memory.js';
import {legacyPrefixStamp,prepareLegacyEvidence,quoteSpan} from '../lib/migration-evidence.js';
const rows=[{is_user:true,mes:'Mell⠀knows the hidden key.'},{mes:'<en><details><summary>recap</summary>Frank / Фрэнк waited.</details></en>'}];
const options={fingerprint:legacyFingerprint};
const op={op:'ADD',id:'secret_key',kind:'knowledge',scope:'HIDDEN',known:['Mell'],text:'Hidden key',evidence:[{ref:0,quote:'Mell knows the hidden key.'}]};
const cp={format:1,at:2,stamp:legacyPrefixStamp(rows,2,legacyFingerprint),branch:'main',ops:[op],refs:[0],reviewed:true};
test('legacy checkpoint yields exact review-only hidden candidate without widening holders',()=>{
 const r=prepareLegacyEvidence({animaCheckpoints:[cp]},rows,options);
 assert.equal(r.items.length,1);assert.equal(r.items[0].hidden,true);assert.deepEqual(r.items[0].knows,['Mell']);assert.equal(r.items[0].quote,rows[0].mes);assert.equal(r.items[0].scope,'unknown');
 assert.equal(prepareLegacyEvidence({animaCheckpoints:[{...cp,stamp:'bad'}]},rows,options).items.length,0);
 assert.equal(prepareLegacyEvidence({animaCheckpoints:[{...cp,branch:'alternate'}]},rows,options).items.length,0);
 assert.equal(prepareLegacyEvidence({animaCheckpoints:[cp,{...cp,ops:[{...op,op:'REVEAL'}]}]},rows,options).items.length,0);
 assert.equal(quoteSpan('same same','same'),null);
});
test('legacy proposed aliases, private nicknames and stale ledger remain deferred',()=>{
 const record={id:'entity-1',active:true,name_en:'Frank',name_ru:'Фрэнк',aliases:[{name:'Frank',origin:'source',refs:[1]},{name:'Фрэнк',origin:'source',refs:[1]}]};
 const registry={version:1,records:[record,{...record,id:'entity-2',aliases:[...record.aliases,{name:'Secret',origin:'manual',details:[{privacy:'private'}]}]}]};
 const r=prepareLegacyEvidence({identityRegistry:registry,volumes:[{start:0,end:0,ledger:[{kind:'HIDDEN',fact:'Mell knows the hidden key.',refs:[0],holders:['Mell']}]}]},rows,options);
 assert.equal(r.items.length,1);assert.equal(r.items[0].kind,'entity');assert.equal(r.deferred.identities,1);assert.equal(r.deferred.ledger,1);
});

test('bilingual identity requires whole names and public confirmed alias sources',()=>{
 const record={id:'a',name_en:'Frank',name_ru:'Фрэнк',aliases:[{name:'Frank',origin:'source',refs:[0]},{name:'Фрэнк',origin:'source',refs:[0]}]};
 const registry=records=>({identityRegistry:{version:1,records}});
 assert.equal(prepareLegacyEvidence(registry([record]),[{is_user:true,mes:'Franklin / Фрэнклин waited.'}],options).items.length,0);
 assert.equal(prepareLegacyEvidence(registry([record]),[{is_user:true,mes:'Frank / Фрэнк waited.'}],options).items.length,1);
 assert.equal(prepareLegacyEvidence(registry([{...record,aliases:[...record.aliases,{name:'Private',origin:'source',privacy:'private'}]}]),[{is_user:true,mes:'Frank / Фрэнк waited.'}],options).items.length,0);
});
