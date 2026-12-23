import test from 'node:test';
import assert from 'node:assert/strict';
import {runSTscript} from '../lib/vendor/silly-stscript/index.js';
for(const [script,expected] of [['/add 10 20 30','60'],['/mul [2,3,4]','24'],['/sub 10 3 2','5'],['/div 5 0','0'],['/sort [5,3,1]','[1,3,5]'],['/len {"a":1,"b":2}','2'],['/rand from=7 to=7','7'],['/upper hello','HELLO'],['/replace pattern=red replacer=blue red rose','blue rose'],['/substr start=1 end=3 ABCD','BC']])test(script,async()=>assert.equal((await runSTscript(script)).pipe,expected));
