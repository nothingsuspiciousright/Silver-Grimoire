import test from 'node:test';
import assert from 'node:assert/strict';
import {browserLaunch} from '../lib/browser-launch.js';
test('auto-open on Termux only; preserve Windows explicit open and opt out',()=>{
 const url='http://127.0.0.1:8787';
 const expected={command:'termux-open-url',args:[url]};
 assert.deepEqual(browserLaunch({platform:'android',url}),expected);
 assert.deepEqual(browserLaunch({platform:'linux',env:{PREFIX:'/data/data/com.termux/files/usr'},url}),expected);
 assert.equal(browserLaunch({platform:'linux',url}),null);
 assert.equal(browserLaunch({platform:'android',args:['--no-open'],url}),null);
 assert.equal(browserLaunch({platform:'android',env:{STARLIGHT_NO_OPEN:'1'},url}),null);
 assert.equal(browserLaunch({platform:'win32',url}),null);
 assert.deepEqual(browserLaunch({platform:'win32',args:['--open','--mobile'],url}),{command:'explorer.exe',args:[url+'/mobile']});
});
