import test from 'node:test';
import assert from 'node:assert/strict';
import {runScripts,activeRegexScripts,characterScripts,characterScriptsAllowed,setCharacterScripts} from '../public/regex-core.js';
import {RegexProvider,regexFromString} from '../public/silly-regex-engine.js';

const base={scriptName:'fixture',findRegex:'/(a)(?<tail>b)/g',replaceString:'$<tail>:$1:{{match}}',placement:[2],trimStrings:[],substituteRegex:0};
const run=(text,rule=base,options={})=>runScripts(text,[rule],{mode:'ordinary',...options});
test('original Silly evaluator handles named, numbered and full-match replacements and trim',()=>{
 assert.equal(run('ab ab').text,'b:a:ab b:a:ab');
 assert.equal(run('ab',{...base,trimStrings:['a']}).text,'b::b');
 const traced=run('ab ab',base,{trace:true}).steps[0];
 assert.equal(traced.count,2);assert.equal(traced.captures[0].named.tail,'b');
});
test('phases, placement, edit and depth remain independent',()=>{
 assert.equal(run('ab',{...base,markdownOnly:true}).text,'ab');
 assert.equal(run('ab',{...base,markdownOnly:true},{mode:'display'}).text,'b:a:ab');
 assert.equal(run('ab',{...base,promptOnly:true},{mode:'prompt'}).text,'b:a:ab');
 assert.equal(run('ab',base,{mode:'prompt'}).text,'ab');
 assert.equal(run('ab',base,{edit:true}).text,'ab');
 assert.equal(run('ab',{...base,minDepth:2},{depth:1}).text,'ab');
 assert.equal(run('ab',base,{placement:1}).text,'ab');
 assert.equal(run('ab',{...base,disabled:true}).text,'ab');
});
test('upstream escaped find macros preserve newline and metacharacter literals',()=>{
 assert.equal(run('a+b\nx',{...base,findRegex:'/{{char}}/g',replaceString:'OK',substituteRegex:2},{env:{char:'a+b\nx'}}).text,'OK');
 assert.equal(run('ab',{...base,replaceString:'{{char}}'},{env:{char:'Alice'}}).text,'Alice');
});
test('invalid patterns do not stop a chain; cache resets global lastIndex',()=>{
 const bad={...base,findRegex:'/[/g'};
 const result=runScripts('ab',[bad,base],{mode:'ordinary',trace:true});
 assert.equal(result.text,'b:a:ab');assert.equal(result.steps[0].status,'invalid');
 const rx=RegexProvider.instance.get('/ab/g');
 rx.lastIndex=2;assert.equal(RegexProvider.instance.get('/ab/g'),rx);assert.equal(rx.lastIndex,0);
 // Exact upstream regexFromString falls back to a literal input when flags are not allowlisted.
 assert.equal(regexFromString('/ab/y').source,'\\/ab\\/y');
});
test('worker-level compatibility guard and replacement growth limits are retained',()=>{
 assert.equal(run('ab',{...base,markdownOnly:true,replaceString:'<script>alert(1)</script>'},{mode:'display'}).text,'ab');
 assert.throws(()=>run('a'.repeat(20),{...base,findRegex:'/a/g',replaceString:'x'.repeat(60000)}),/limit/i);
});

test('scope priority matches SillyTavern and character permission is explicit',()=>{
 const g={...base,id:'global',findRegex:'/x/g',replaceString:'y'};
 const p={...base,id:'preset',findRegex:'/y/g',replaceString:'z'};
 const s={...base,id:'character',findRegex:'/z/g',replaceString:'end'};
 const global={enabled:true,rules:[g]},preset={extensions:{regex_scripts:[p]}},character={payload:{data:{name:'Alice',extensions:{regex_scripts:[s]}}}};
 assert.equal(characterScriptsAllowed(character),false);
 assert.deepEqual(characterScripts(character).map(r=>r.id),['character']);
 assert.equal(runScripts('x',activeRegexScripts(global,preset,character),{mode:'ordinary'}).text,'z');
 assert.equal(runScripts('x',activeRegexScripts(global,preset,{...character,regexAllowed:true}),{mode:'ordinary'}).text,'end');
 assert.deepEqual(activeRegexScripts({...global,enabled:false},preset,{...character,regexAllowed:true}).map(r=>r.id),['preset','character']);
 assert.deepEqual(activeRegexScripts(global,{extensions:{...preset.extensions,starlight_regex_enabled:false}},{...character,regexAllowed:true}).map(r=>r.id),['global','character']);
 const modified=setCharacterScripts(character.payload,[g]);
 assert.equal(modified.data.name,'Alice');
 assert.equal(modified.data.extensions.regex_scripts[0].id,'global');
 assert.equal(character.payload.data.extensions.regex_scripts[0].id,'character');
});
