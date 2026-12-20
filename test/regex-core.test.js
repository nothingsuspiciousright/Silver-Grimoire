import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {projectScripts,importedRules,scriptList,setScriptList,effectivePresetId} from '../public/regex-core.js';
import {createRegexStore} from '../lib/regex-store.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
const rule=(findRegex,replaceString,extra={})=>({scriptName:'fixture',findRegex,replaceString,placement:[2],disabled:false,trimStrings:[],...extra});
test('ST JSON single, arrays and settings extraction preserve unknown metadata',()=>{
 const r=rule('/x/g','y',{id:'one',futureField:{hello:true},promptOnly:true});
 assert.deepEqual(importedRules(r),[r]);assert.deepEqual(importedRules([r]),[r]);assert.deepEqual(importedRules({extension_settings:{regex:[r]}}),[r]);assert.deepEqual(importedRules({extensions:{regex_scripts:[r]}}),[r]);assert.deepEqual(importedRules({regex_scripts:[r]}),[r]);assert.throws(()=>importedRules([r,r]),/Duplicate/);
 const p={regex_scripts:[r],extensions:{other:1}};setScriptList(p,[r]);assert.deepEqual(scriptList(p),[r]);assert.equal(p.extensions.other,1);
});
test('capture groups, trim strings, depth, escaped macros, modes and trace',()=>{
 const group=rule('/(?<word>a-b)/g','$0 | $<word> | $1 | {{match}}',{trimStrings:['-'],promptOnly:true});
 const a=projectScripts('a-b',[group],{mode:'prompt',placement:2,depth:4,trace:true});
 assert.equal(a.text,'ab | ab | ab | ab');assert.equal(a.steps[0].count,1);assert.equal(a.steps[0].captures[0].named.word,'a-b');
 assert.equal(projectScripts('a-b',[group],{mode:'display'}).text,'a-b');
 const depth=rule('/a/g','X',{promptOnly:true,minDepth:3,maxDepth:5});assert.equal(projectScripts('a',[depth],{mode:'prompt',depth:2}).text,'a');assert.equal(projectScripts('a',[depth],{mode:'prompt',depth:4}).text,'X');
 const macro=rule('/{{char}}/g','{{user}}',{substituteRegex:2,markdownOnly:true});assert.equal(projectScripts('A.B A0B',[macro],{mode:'display',env:{char:'A.B',user:'Mell'}}).text,'Mell A0B');
 assert.equal(projectScripts('a',[rule('/a/g','b',{runOnEdit:false})],{mode:'ordinary',edit:true}).text,'a');
});
test('global rules run before preset in prompt and display only remains isolated',()=>{
 const preset=defaultPreset();preset.extensions.regex_scripts=[rule('/B/g','C',{promptOnly:true}),rule('/C/g','BAD',{markdownOnly:true})];
 const rows=[{mes:'A'}],g={enabled:true,rules:[rule('/A/g','B',{promptOnly:true})]};
 const p=compile({rows,preset,globalRegex:g});assert.equal(p.messages.at(-1).content,'C');assert.equal(rows[0].mes,'A');
 preset.extensions.starlight_regex_enabled=false;assert.equal(compile({rows,preset,globalRegex:g}).messages.at(-1).content,'B');
 assert.equal(compile({rows,preset,globalRegex:{...g,enabled:false}}).messages.at(-1).content,'A');
});
test('global storage persists complete rules and rejects stale revision',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-regex-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=createRegexStore(root);
 const rules=[rule('/x/g','y',{id:'one',metadata:{x:1}})];const v=await store.save({revision:0,enabled:true,rules});assert.equal(v.revision,1);assert.deepEqual((await createRegexStore(root).get()).rules,rules);
 await assert.rejects(store.save({revision:0,rules:[]}),e=>e.status===409);assert.deepEqual((await store.get()).rules,rules);
});

test('native display guard skips HTML-producing rule only, preserving safe rules and original tags',()=>{const rules=[rule('/<en>([^]*?)<\\/en>/g','<div class="sv3"><details><summary>recap</summary>$1</details></div>',{markdownOnly:true}),rule('/moon/g','star',{markdownOnly:true})];const original='<ru>moon</ru><en>moon recap</en>';const v=projectScripts(original,rules,{mode:'display',trace:true});assert.equal(v.text,'<ru>star</ru><en>star recap</en>');assert.equal(v.guarded.length,1);assert.equal(v.steps[0].reason,'native HTML compatibility guard');assert.equal(projectScripts(original,rules,{mode:'prompt'}).text,original);});

test('preset catalog merges distinct canonical and legacy scripts, preserving order and preventing duplicate execution',()=>{const a={...rule('/a/','b'),id:'a'},b={...rule('/b/','c'),id:'b'},c={...rule('/c/','d'),id:'c'};const p={extensions:{regex_scripts:[a],regex:[c],other:1},regex_scripts:[a,b]};assert.deepEqual(scriptList(p),[a,b,c]);assert.deepEqual(importedRules(p),[a,b,c]);setScriptList(p,[b,c]);assert.deepEqual(scriptList(p),[b,c]);assert.equal(p.extensions.other,1);assert.equal(p.regex_scripts,undefined);assert.equal(p.extensions.regex,undefined);assert.equal(effectivePresetId({spectrum:{preset:'local'}},{preset:'shared'}),'shared');assert.equal(effectivePresetId({spectrum:{preset:'local'}},{preset:null}),null);assert.equal(effectivePresetId({assistant:true},{preset:'shared'}),null)});

test('large regex catalogs import, persist and compile without count limits',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-regex-large-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const make=(prefix)=>Array.from({length:450},(_,i)=>rule('/unused-fixture-'+i+'/g','unused',{id:prefix+i,promptOnly:true}));
 const global=make('global-'),local=make('preset-');
 global.push(rule('/A/g','B',{id:'global-last',promptOnly:true}));
 local.push(rule('/B/g','C',{id:'preset-last',promptOnly:true}));
 assert.equal(importedRules(global).length,451);
 const store=createRegexStore(root);await store.save({revision:0,enabled:true,rules:global});
 assert.deepEqual((await createRegexStore(root).get()).rules,global);
 const preset=defaultPreset();setScriptList(preset,local);
 const compiled=compile({rows:[{mes:'A'}],preset,globalRegex:await store.get()});
 assert.equal(compiled.messages.at(-1).content,'C');
 assert.equal(projectScripts('A',[...global,...local],{mode:'prompt',placement:2,trace:true}).text,'C');
 assert.throws(()=>importedRules([...local,local[0]]),/Duplicate/);
});

test('long valid SillyTavern regex patterns are not rejected by arbitrary length caps',()=>{
 const long=rule('/(?:'+Array.from({length:850},(_,i)=>'unmatched_'+i).join('|')+'|moon)/gi','star',{id:'long-matrix',markdownOnly:true});
 assert.ok(long.findRegex.length>10189);
 assert.deepEqual(importedRules([long]),[long]);
 assert.equal(projectScripts('moon',[long],{mode:'display',placement:2}).text,'star');
 const prompt={...long,markdownOnly:false,promptOnly:true};
 assert.equal(projectScripts('moon',[prompt],{mode:'prompt',placement:2}).text,'star');
 const invalid=projectScripts('moon',[{...long,findRegex:'/[invalid/g'},long],{mode:'display',placement:2,trace:true});assert.equal(invalid.text,'star');assert.equal(invalid.steps[0].status,'invalid');
});

test('ST ordinary scripts persist once, separate from display and prompt phases',()=>{
 const rules=[rule('/x/g','xx'),rule('/xx/g','P',{promptOnly:true,minDepth:3}),rule('/xx/g','D',{markdownOnly:true}),rule('/z/g','Z',{promptOnly:true,markdownOnly:true})];
 const saved=projectScripts('x z',rules,{mode:'ordinary'}).text;
 assert.equal(saved,'xx z');
 assert.equal(projectScripts(saved,rules,{mode:'prompt',depth:2}).text,'xx Z');
 assert.equal(projectScripts(saved,rules,{mode:'prompt',depth:3}).text,'P Z');
 assert.equal(projectScripts(saved,rules,{mode:'display',depth:3}).text,'D Z');
 assert.equal(projectScripts('x',[rule('/x/g','y',{minDepth:9})],{mode:'ordinary'}).text,'y');
});
test('compiler separates stored user draft from prompt-only projection',()=>{
 const preset=defaultPreset();
 preset.extensions.regex_scripts=[rule('/a/g','aa',{placement:[1]}),rule('/aa/g','P',{placement:[1],promptOnly:true}),rule('/old/g','older'),rule('/old/g','OLD',{promptOnly:true,minDepth:1})];
 const result=compile({preset,rows:[{mes:'old'}],draft:'a'});
 assert.equal(result.storedDraft,'aa');assert.equal(result.messages.at(-1).content,'P');assert(result.messages.some(m=>m.content==='OLD'));
});

test('invalid imported regex does not interrupt valid rules in any phase',()=>{
 for(const mode of ['ordinary','display','prompt']){
  const flags=mode==='display'?{markdownOnly:true}:mode==='prompt'?{promptOnly:true}:{};
  const rules=[rule('/moon/g','star',flags),rule('/[invalid/g','bad',flags),rule('/star/g','silver',flags)];
  const result=projectScripts('moon',rules,{mode,trace:true});
  assert.equal(result.text,'silver');assert.deepEqual(result.steps.map(x=>x.status),['applied','invalid','applied']);
 }
});
test('ST literal and raw regex syntax preserve complex escaped markup patterns',()=>{
 const raw=rule('<note>([\\s\\S]*?)</note>','$1',{markdownOnly:true});
 assert.equal(projectScripts('<note>Moon</note>',[raw],{mode:'display'}).text,'Moon');
 assert.equal(projectScripts('Moon',[rule('/moon/gi','star',{markdownOnly:true})],{mode:'display'}).text,'star');
});

test('display progress reports only eligible rules in execution order',()=>{
 const calls=[],rules=[rule('/moon/g','star',{id:'display-one',markdownOnly:true}),rule('/star/g','other',{id:'prompt',promptOnly:true}),rule('/star/g','silver',{id:'display-two',markdownOnly:true})];
 const result=projectScripts('moon',rules,{mode:'display',onRuleStart:r=>calls.push(r.id)});
 assert.equal(result.text,'silver');assert.deepEqual(calls,['display-one','display-two']);
});

test('autosave checks edited syntax without executing rules or rewriting imported scripts',async()=>{
 const {validateScriptEdit}=await import('../public/regex-core.js');
 for(const text of ['/[broken/g','/moon/gg','/moon/z','(', ''])assert.throws(()=>validateScriptEdit(rule(text,'x')));
 for(const text of ['/moon/gi','moon','/(?<word>[^/]+)/gu','/^[a-z]+$/i','/(a+)+$/'])assert.equal(validateScriptEdit(rule(text,'x')).findRegex,text);
 const old=rule('/[broken/g','x');assert.deepEqual(importedRules([old]),[old]);
});
