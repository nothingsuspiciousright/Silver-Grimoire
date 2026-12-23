import test from 'node:test';
import assert from 'node:assert/strict';
import {consoleColors,prismJson,createConsoleTrace} from '../lib/console-trace.js';
const strip=s=>s.replace(/\x1b\[[0-9;]*m/g,'');
test('Prism colors only interactive terminals and honors opt-out',()=>{
 assert.equal(consoleColors({}, {isTTY:true}),true);
 for(const env of [{NO_COLOR:''},{TERM:'dumb'},{FORCE_COLOR:'0'}])assert.equal(consoleColors(env,{isTTY:true}),false);
 assert.equal(consoleColors({}, {isTTY:false}),false);
});
test('Prism JSON preserves exact serialized data, including escaped quotes and large strings',()=>{
 const json=JSON.stringify({key:'"quoted" \\ path',n:-1.2e-8,ok:true,none:null,arr:[false,2],long:'Длинный текст. '.repeat(100000)},null,2);
 const colored=prismJson(json);
 assert.equal(strip(colored),json);
 for(const code of [110,151,222,183])assert(colored.includes('\x1b[38;5;'+code+'m'));
 assert.deepEqual(JSON.parse(strip(colored)),JSON.parse(json));
});
test('Trace coloring is applied only after existing secret and terminal-control redaction',()=>{
 const colored=[],plain=[];
 const a=createConsoleTrace({enabled:true,key:'PRIVATE_SECRET',colors:true,write:s=>colored.push(s)});
 const b=createConsoleTrace({enabled:true,key:'PRIVATE_SECRET',colors:false,write:s=>plain.push(s)});
 const body=JSON.stringify({authorization:'PRIVATE_SECRET',messages:[{role:'user',content:'PRIVATE_SECRET \x1b[31m hello'}],data:'PRIVATE_IMAGE'});
 a.request(body);b.request(body);
 const normalize=s=>strip(s).replace(/\[Starlight · [a-f0-9]+ · /,'[Starlight · ID · ');
 assert.equal(normalize(colored[0]),normalize(plain[0]));
 assert(!colored[0].includes('PRIVATE_SECRET'));assert(!colored[0].includes('PRIVATE_IMAGE'));assert(!colored[0].includes('\x1b[31m'));
 assert(!plain[0].includes('\x1b'));
 a.log('HTTP',{status:200});a.log('HTTP',{status:503});assert(colored[1].includes('\x1b[38;5;114mHTTP'));assert(colored[2].includes('\x1b[38;5;174mHTTP'));
 assert.equal(createConsoleTrace({enabled:false,write:()=>assert.fail()}),null);
});
