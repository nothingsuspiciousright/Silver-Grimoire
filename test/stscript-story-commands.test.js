import test from 'node:test';
import assert from 'node:assert/strict';
import {rangeForSnapshot,readMessages} from '../lib/vendor/silly-stscript/story-commands.js';
import {scriptTokens} from '../public/stscript-editor.js';
test('bounded ranges preserve original indices and role filters',()=>{
 const snap={count:102,start:100,rows:[{name:'A',text:'hello',role:'user',hidden:false},{name:'B',text:'world',role:'assistant',hidden:false}]};
 assert.equal(readMessages(snap,'100-101',{names:'off'}),'hello\n\nworld');
 assert.equal(readMessages(snap,'100-101',{role:'assistant'}),'B: world');
 assert.throws(()=>readMessages(snap,'99-101'),/outside/);
 assert.throws(()=>rangeForSnapshot('0-500',501),/limit/);
});
test('editor tokens are lossless plain text',()=>{
 const source='/pass <img src=x> {{user}} | /echo';
 const tokens=scriptTokens(source);assert.equal(tokens.map(x=>x.text).join(''),source);assert(tokens.some(x=>x.kind==='macro'));assert(tokens.some(x=>x.kind==='command'));
});
