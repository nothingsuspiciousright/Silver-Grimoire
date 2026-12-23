import test from 'node:test';
import assert from 'node:assert/strict';
import {swipeProvenance} from '../lib/narrative-store.js';

test('swipe provenance never inherits absent generation metadata from a previous variant',()=>{
 const old=Object.freeze({model:'old',reasoning:'old note',usage:{total_tokens:15},generation_ms:100,recovered_partial:true,tag:'keep'});
 const incoming=Object.freeze({model:'new',generation_ms:80});
 assert.deepEqual(swipeProvenance(old,incoming),{tag:'keep',model:'new',generation_ms:80});
 assert.equal(old.model,'old');
 assert.equal(old.recovered_partial,true);
});

test('manual variant clears generation metadata while retaining shared message attributes',()=>{
 assert.deepEqual(swipeProvenance({model:'fixture',reasoning:'note',audit_id:'fixture',generation_identity:{user:'Mira'},generation_preset:{name:'fixture'},recovered_partial:true,tag:'keep'},null),{tag:'keep'});
});

test('selected references are validated independently of earlier variant references',()=>{
 assert.deepEqual(swipeProvenance({references:[{url:'https://old.example/'}],tag:'keep'},{references:[{url:'https://new.example/',title:'New'},{url:'javascript:alert(1)'}]}),{tag:'keep',references:[{url:'https://new.example/',title:'New'}]});
});

test('imported SillyTavern variant fields are cleared and restored independently',()=>{
 const legacy={api:'legacy',time_to_first_token:123,reasoning_duration:null,reasoning_signature:null,model:'old',tag:'keep'};
 const next=swipeProvenance(legacy,{model:'new'});
 assert.deepEqual(next,{model:'new',tag:'keep'});
 assert.deepEqual(swipeProvenance(next,legacy),legacy);
 assert.deepEqual(swipeProvenance(legacy,null),{tag:'keep'});
});
