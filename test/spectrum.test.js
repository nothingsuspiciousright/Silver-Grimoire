import test from 'node:test';
import assert from 'node:assert/strict';
import {compile,defaultPreset,presetBlocks,normalizePresetMarkerRoles,normalizeSettings,promptRegex,macro} from '../lib/spectrum-core.js';
import {createSpectrum,compilerRow} from '../lib/spectrum-store.js';
import {emptyMemory,inspectNavigator} from '../lib/memory-core.js';
import {eligibleOrigin} from '../public/narrative-magic-core.js';
import {compileAssistant} from '../lib/spectrum-core.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createLibrary} from '../lib/library-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {makeBackup,restoreBackup} from '../lib/library-backup.js';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const rows=[{mes:'<ru>Earlier scene</ru><en>Earlier recap</en>'},{is_user:true,mes:'The moon rises'},{mes:'Current answer'}];
const p=(identifier,content,options={})=>({identifier,name:identifier,role:'system',content,...options});
test('ST order, roles, depth and markers, facet, lore and stable macros',()=>{
 const preset={prompts:[p('a','{{char}} / {{user}} {{pick::A::B}}'),p('personaDescription','',{marker:true}),p('chatHistory','',{marker:true}),p('late','Depth',{role:'user',injection_position:1,injection_depth:1}),p('worldInfoBefore','',{marker:true}),p('off','NEVER')],prompt_order:[{character_id:'undefined',order:[{identifier:'off',enabled:true}]},{character_id:100001,order:['a','personaDescription','worldInfoBefore','chatHistory','late','off'].map(identifier=>({identifier,enabled:identifier!=='off'}))}]};
 const input={preset,rows,seed:'fixed',character:{payload:{data:{name:'Elias'}}},persona:{name:'Mira',description:'Original',facets:[{id:'facet',name:'Adult',description:'Active description'}]},facet:'facet',books:[{id:'book',payload:{entries:{0:{key:['moon'],content:'Moon lore',position:0},1:{key:['unmatched'],content:'Never'}}}}],settings:{note:{enabled:true,text:'Note',depth:0,role:'assistant'}}};
 const a=compile(input);assert.deepEqual(a,compile(input));assert.equal(a.blocked,false);assert.equal(a.messages[1].content,'Active description');assert.match(a.messages[0].content,/^Elias \/ Adult [AB]$/);assert.equal(a.messages[2].content,'Moon lore');
 assert.deepEqual(a.messages.slice(-3).map(x=>x.content),['Depth','Current answer','Note']);assert.equal(a.messages.at(-3).role,'user');assert.equal(a.lore[1].active,false);assert(!a.messages.some(x=>x.content==='NEVER'));
});
test('ST random choice returns a listed value; only portable mode is seeded deterministically',()=>{
 const input={preset:{prompts:[p('a','{{random::A::B}}'),p('chatHistory','',{marker:true})]},rows,seed:'fixed'};
 const output=Array.from({length:16},()=>compile(input));
 assert(output.every(x=>!x.blocked&&x.warnings.length===0&&/^[AB]$/.test(x.messages[0].content)));
 // The vendored upstream random intentionally rerolls; pick (above) is the
 // correct stable macro. The portable implementation retains its seeded behavior.
 if(output[0].macroEngine==='spectrum-portable')assert(output.every(x=>x.messages[0].content===output[0].messages[0].content));
});
test('legacy SillyTavern markers without roles compile identically without rewriting the input',()=>{
 const ids=['worldInfoBefore','worldInfoAfter','charPersonality','scenario','dialogueExamples','chatHistory','personaDescription'];
 const canonical=defaultPreset(),legacy=structuredClone(canonical);
 for(const prompt of legacy.prompts)if(ids.includes(prompt.identifier))delete prompt.role;
 const original=structuredClone(legacy);
 const input={rows,seed:'legacy-markers',character:{payload:{data:{name:'Elias',personality:'Curious',scenario:'A garden',mes_example:'An example'}}},persona:{name:'Mira',description:'A traveler'}};
 const actual=compile({...input,preset:legacy}),expected=compile({...input,preset:canonical});
 assert.equal(actual.blocked,false);assert.deepEqual(actual,expected);
 assert.deepEqual(legacy,original);assert.deepEqual(normalizePresetMarkerRoles(legacy),canonical);
 const invalid=structuredClone(legacy);invalid.prompts.find(p=>p.identifier==='scenario').role='invalid';
 assert(compile({...input,preset:invalid}).warnings.includes('Invalid prompt role: scenario'));
 const ordinary=structuredClone(legacy);ordinary.prompts.unshift({identifier:'custom',content:'Ordinary prompt'});
 assert(compile({...input,preset:ordinary}).warnings.includes('Invalid prompt role: custom'));
 const unknown=structuredClone(legacy);unknown.prompts.unshift({identifier:'unknown-marker',marker:true});
 assert(compile({...input,preset:unknown}).warnings.includes('Unknown prompt marker: unknown-marker'));
 const explicit=structuredClone(legacy);explicit.prompts.find(p=>p.identifier==='scenario').role='user';
 assert.equal(normalizePresetMarkerRoles(explicit).prompts.find(p=>p.identifier==='scenario').role,'user');
});
test('depth-specific prompt regex, display isolation, missing recap and allocation',()=>{
 const preset=defaultPreset();preset.extensions.regex_scripts=[{findRegex:'/Earlier/g',replaceString:'Old',placement:[2],minDepth:2,promptOnly:true},{findRegex:'/Current/g',replaceString:'BAD',placement:[2],markdownOnly:true}];
 const a=compile({preset,rows,settings:{recapOnly:true,recapDepth:2}});
 assert(a.messages.some(x=>x.content==='<en>Old recap</en>'));assert(a.messages.some(x=>x.content==='Current answer'));assert.equal(rows[0].mes,'<ru>Earlier scene</ru><en>Earlier recap</en>');
 const b=compile({rows:[{mes:'x'.repeat(10000)},{is_user:true,mes:'newest'}],settings:{context:2048,output:512}});assert.equal(b.budget.dropped,1);assert.equal(b.messages.at(-1).content,'newest');
 const c=compile({rows,settings:{context:2048,output:2048}});assert.equal(c.blocked,true);
 assert.equal(compile({rows:[{mes:'No recap'},{mes:'Current'}],settings:{recapOnly:true,recapDepth:1}}).messages.some(x=>x.content==='No recap'),true);
});
test('unsupported macros and missing markers are visible; no side effects',()=>{
 const preset={prompts:[p('x','{{setvar::x::y}} {{unknown}}')]};const a=compile({preset,rows});assert.equal(a.blocked,true);assert(a.warnings.some(w=>w.includes('Unsupported macro')));assert(!a.messages.some(m=>m.content.includes('setvar')));assert(a.warnings.some(w=>w.includes('History marker')));
 assert.throws(()=>presetBlocks({prompts:[p('a',''),p('a','')]}));
});
test('server preview pins story and record revisions, backups include presets',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-spectrum-'));t.after(()=>rm(root,{recursive:true,force:true}));const data=join(root,'data'),identity=createIdentity(data),n=createNarrative(data,createLibrary(data),identity),s=createSpectrum(data,n,identity);
 const a=await s.save({name:'Test',preset:defaultPreset()});let story=await n.create({title:'Story',text:'Original'});story=await n.mutate(story.id,{revision:0,op:'spectrum',settings:{preset:a.id,context:48000}});
 const result=await s.preview({story:story.id,revision:story.revision,draft:'Draft'});assert.equal(result.providerSent,false);assert.equal(result.versions.preset.id,a.id);assert.equal(result.messages.at(-1).content,'Draft');assert.equal((await n.snapshot(story.id)).revision,story.revision);
 await assert.rejects(s.preview({story:story.id,revision:0}),e=>e.status===409);
 const other=await n.create({title:'Other story',text:'Original 2'});await s.saveShared({settings:{preset:a.id,context:64000,output:7000,scenario:'Do not copy this scenario'}});const shared=await s.preview({story:other.id,revision:other.revision,draft:'Shared'});assert.equal(shared.versions.preset.id,a.id);assert.equal(shared.settings.output,7000);assert.equal(shared.settings.scenario,'');assert.equal((await n.snapshot(other.id)).revision,other.revision);assert.equal((await s.shared()).context,64000);
 const original=await n.snapshot(story.id);story=await n.mutate(story.id,{revision:story.revision,op:'spectrum',settings:{...original.spectrum,scenario:'Local scene',note:{enabled:true,text:'Local note',depth:0,role:'system',frequency:1}}});const local=await s.preview({story:story.id,revision:story.revision,draft:'Draft'});assert.equal(local.settings.context,64000);assert.equal(local.settings.scenario,'Local scene');assert.equal(local.settings.note.text,'Local note');assert.equal((await s.preview({story:other.id,revision:other.revision,draft:'Shared'})).settings.note.text,'');
 const backup=join(root,'backup'),restored=join(root,'restored');await makeBackup(data,backup);await restoreBackup(backup,restored);const id2=createIdentity(restored),n2=createNarrative(restored,createLibrary(restored),id2),s2=createSpectrum(restored,n2,id2);assert.equal((await s2.get(a.id)).name,'Test');assert.equal((await s2.shared()).output,7000);assert.equal((await n2.snapshot(story.id)).spectrum.preset,a.id);
});

test('Sola macro dialect: block variables, trim, active persona and summary',()=>{
 const preset={prompts:[p('first','Before\n{{setvar::voice}}Warm {{user}}.{{/setvar}}{{trim}}\nAfter'),p('second','{{getvar::voice}}\n{{persona}}\n{{Summary}}'),p('chatHistory','',{marker:true})]};
 const input={preset,rows,persona:{name:'Mira',description:'Original',facets:[{id:'a',description:'Active Facet'}]},facet:'a',settings:{summary:'Saved memory'}};
 const a=compile(input);assert.equal(a.blocked,false);assert.equal(a.messages[0].content,'BeforeAfter');assert.equal(a.messages[1].content,'Warm Mira.\nActive Facet\nSaved memory');assert.deepEqual(a,compile(input));
 const b=compile({...input,settings:{}});assert.equal(b.blocked,false);assert.equal(b.messages[1].content,'Warm Mira.\nActive Facet\n');
 const c=compile({preset:{prompts:[p('v','{{getvar::voice}}'),p('chatHistory','',{marker:true})]},rows});assert.equal(c.blocked,false);assert.deepEqual(c.warnings,[]);
});
test('inline setvar and nested values are request-local; malformed blocks warn',()=>{
 const preset={prompts:[p('a','{{setvar::x::Hello {{user}}}}'),p('b','{{getvar::x}}'),p('chatHistory','',{marker:true})]};
 const a=compile({preset,rows,persona:{name:'Mira'}});assert.equal(a.blocked,false);assert.equal(a.messages[0].content,'Hello Mira');
 const b=compile({preset:{prompts:[p('a','{{setvar::x}}No closer'),p('chatHistory','',{marker:true})]},rows});assert.equal(b.blocked,true);assert(b.warnings.some(x=>x===(b.macroEngine==='silly-original'?'Macro runtime warning: setvar':'Malformed setvar macro')));
});

test('recap savings are signed and allocated separately from whole history',()=>{const preset=defaultPreset();const rows=[{mes:'<ru>'+('Old narrative '.repeat(1600))+'</ru><en>Old recap '+('memory '.repeat(900))+'</en>'},{is_user:true,mes:'New question'},{mes:'<ru>'+('Recent narrative '.repeat(50))+'</ru><en>Recent recap</en>'},{is_user:true,mes:'Newest'}];const a=compile({preset,rows,settings:{recapOnly:true,recapDepth:0,context:2048,output:512}});assert(a.savings.whole.recap>a.savings.allocated.recap);assert(a.savings.whole.recap>0);assert(a.budget.dropped>0);assert.equal(a.savings.allocated.original-a.savings.allocated.final,a.savings.allocated.recap+a.savings.allocated.regex);});

test('Facet name is the active user macro; Original retains parent persona name',()=>{const input={preset:{prompts:[p('name','{{user}}'),p('personaDescription','',{marker:true}),p('chatHistory','',{marker:true})]},rows,persona:{name:'Mell',description:'Original description',facets:[{id:'g',name:'Gretel',description:'Facet description'}]}};const a=compile({...input,facet:'g'}),b=compile(input);assert.equal(a.messages[0].content,'Gretel');assert.equal(a.messages[1].content,'Facet description');assert.equal(b.messages[0].content,'Mell');assert.equal(b.messages[1].content,'Original description');});

test('preset revision cache does not keep obsolete rules or mutated caller data',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-preset-cache-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),s=createSpectrum(root,createNarrative(root,createLibrary(root),identity),identity);
 const original=await s.save({name:'Cached preset',preset:defaultPreset()});
 const one=await s.get(original.id);one.preset.prompts.length=0;
 const two=await s.get(original.id);assert(two.preset.prompts.length>0);assert(s.revisionCacheStats().hits>0);
 const updated=await s.save({name:'Updated preset',preset:two.preset,revision:two.revision},original.id);
 assert.equal((await s.get(original.id)).revision,updated.revision);assert.equal((await s.get(original.id)).name,'Updated preset');
});

test('compiler row projection preserves RP, memory, lore names and assistant semantics while dropping unused variants',()=>{
 const ref=i=>({id:'row'+i,hash:'hash'+i});
 const source=[
  {mes:'<ru>Found a silver key.</ru><en>Key found.</en>',name:'Ada',is_user:false,_memoryRef:ref(0),swipes:['Discarded alternative '+('x'.repeat(500000))],swipe_info:[{extra:{reasoning:'unused '+('y'.repeat(500000))}}]},
  {mes:'Not in context',is_user:true,extra:{excludeFromContext:true},_memoryRef:ref(1)},
  {mes:'Also excluded',extra:{exclude_from_context:true},_memoryRef:ref(2)},
  {mes:'System note',is_system:true,_memoryRef:ref(3)},
  {mes:'Hidden opening flag',is_hidden:true,_memoryRef:ref(4)},
  {mes:'Current scene',name:'Noah',is_user:true,_memoryRef:ref(5)}
 ];
 const projected=source.map(compilerRow);
 assert.equal(projected[0].mes,source[0].mes);assert.deepEqual(projected[0]._memoryRef,source[0]._memoryRef);assert(!Object.hasOwn(projected[0],'swipes'));assert(!Object.hasOwn(projected[0],'swipe_info'));assert(Buffer.byteLength(JSON.stringify(projected))<2000);
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:16000,facts:[{id:'key',kind:'genesis',hidden:true,knows:['Ada'],scope:'current',text:'Narrator key record',quote:'Found a silver key.',source:ref(0)}],volumes:[{id:'v1',title:'First',source:[ref(0)],from:1,to:1,text:'Ada found a key.'}]};
 const input={memory,preset:defaultPreset(),settings:{context:48000,output:4096,loreNames:true,recapOnly:true,recapDepth:0},draft:'Next'};
 assert.deepEqual(compile({...input,rows:projected}),compile({...input,rows:source}));
 assert.deepEqual(inspectNavigator(memory,projected,'silver key'),inspectNavigator(memory,source,'silver key'));
 for(const mode of ['opening','send','regenerate','continue']){assert.equal(eligibleOrigin(projected,mode),eligibleOrigin(source,mode));assert.equal(eligibleOrigin([projected[4]],mode),eligibleOrigin([source[4]],mode))}
 const assistant=[...source,{mes:'Welcome only',extra:{assistant_welcome:true}}];assert.deepEqual(compileAssistant(assistant.map(compilerRow),'Draft',input.settings),compileAssistant(assistant,'Draft',input.settings));
});

test('ST comment and conditional macros preserve selected content and lazy branches',()=>{
 const preset={prompts:[p('a','{{// fixture {{unknown}}}}{{setvar::flag::yes}}{{if {{persona}}}}Persona: {{persona}}{{else}}{{unknown}}{{/if}}'),p('b','{{if {{description}}}}unexpected{{else}}{{if .flag}}Selected{{else}}wrong{{/if}}{{/if}}'),p('c','{{ // }}{{setvar::flag::no}}{{unknown}}{{ /// }}{{if !personality}}No personality{{/if}}'),p('d','{{if {{getvar::flag}}}}Still selected{{/if}}'),p('chatHistory','',{marker:true})]};
 const result=compile({preset,rows,persona:{name:'Mira',description:'Cartographer'}});
 assert.equal(result.blocked,false);assert.deepEqual(result.warnings,[]);
 assert.deepEqual(result.messages.slice(0,4).map(m=>m.content),['Persona: Cartographer','Selected','No personality','Still selected']);
});
test('ST condition truthiness and nested branch selection do not evaluate inactive writes',()=>{
 const preset={prompts:[p('a','{{setvar::v::original}}{{if off}}{{setvar::v::changed}}{{else}}{{if 0}}wrong{{else}}right{{/if}}{{/if}}'),p('b','{{getvar::v}}'),p('chatHistory','',{marker:true})]};
 const result=compile({preset,rows});assert.equal(result.blocked,false);assert.deepEqual(result.messages.slice(0,2).map(m=>m.content),['right','original']);
 const bad=compile({preset:{prompts:[p('a','{{if true}}unclosed'),p('chatHistory','',{marker:true})]},rows});assert.equal(bad.blocked,true);assert(bad.warnings.some(w=>bad.macroEngine==='silly-original'?w==='Macro runtime warning: if':w.includes('Malformed conditional')));
});

test('optional Sola modules may be disabled and dialogue-example macros resolve from the character',()=>{
 const preset={prompts:[p('optional','{{setvar::sola_opt_staccato::Optional text}}',{enabled:false}),p('assembly','Before{{getvar::sola_opt_staccato}}After'),p('examples','{{mesExamples}}'),p('raw','{{mesExamplesRaw}}'),p('chatHistory','',{marker:true})]};
 const input={preset,rows,character:{payload:{data:{name:'Star',mes_example:'<START>\nStar: Good evening.'}}}};
 const result=compile(input);assert.equal(result.blocked,false);assert.deepEqual(result.warnings,[]);assert.deepEqual(result.messages.slice(0,3).map(m=>m.content),['BeforeAfter','<START>\nStar: Good evening.','<START>\nStar: Good evening.']);
 const empty=compile({...input,character:null});assert.equal(empty.blocked,false);assert.equal(empty.messages[0].content,'BeforeAfter');
});

test('Macros 2 syntax: nested names, scoped arguments, shorthand and lazy fallback',()=>{
 const warnings=new Set(),vars=new Map(),env={user:'Mira',char:'Star'},persistent={chat:new Map(),global:new Map([['setting','night']]),allowWrite:false};
 const run=s=>macro(s,env,warnings,'fixture',vars,0,persistent);
 assert.equal(run('{{ setvar greeting }}\n  Hello {{user}}!\n{{ /setvar }}{{getvar greeting}}'),'Hello Mira!');
 assert.equal(run('{{#setvar code}}\n  x\n{{/setvar}}{{getvar::code}}'),'\n  x\n');
 assert.equal(run('{{setvar::{{char}}_mood::calm}}{{getvar::{{char}}_mood}}'),'calm');
 assert.equal(run('{{.score = 2}}{{.score++}} {{.score += 4}}{{.score >= 7}}'),'3 true');
 assert.equal(run('{{.missing ?? Guest}}|{{$setting}}|{{.score || {{unknown}}}}'),'Guest|night|7');
 assert.equal(run('{{if .score > 5}}yes{{else}}{{unknown}}{{/if}}'),'yes');
 assert.equal(run('{{ reverse }}\n  Moon\n{{ /reverse }}{{space::2}}{{newline:1}}'),'nooM  \n');
 assert.equal(run('\\{\\{literal\\}\\} <USER>'),'{{literal}} Mira');
 assert.equal(run('{{setvar::gone::yes}}{{deletevar gone}}{{hasvar gone}}|{{.gone ?? absent}}'),'false|absent');
 assert.equal(warnings.size,0);
 assert.equal(run('{{$setting = day}}'),'{{$setting = day}}');assert.equal(persistent.global.get('setting'),'night');assert.ok([...warnings].some(w=>w.includes('transaction')));
});

test('deleting absent local macro variables does not consume the variable budget',()=>{
 const vars=new Map(),warnings=new Set(),persistent={chat:new Map([['saved','blue']]),global:new Map(),allowWrite:false};
 const run=s=>macro(s,{},warnings,'fixture',vars,0,persistent);
 assert.equal(run(Array.from({length:300},(_,i)=>'{{deletevar::unused_'+i+'}}').join('')),'');
 assert.equal(vars.size,0);
 assert.equal(run('{{setvar::color::blue}}{{deletevar::color}}{{hasvar::color}}|{{deletevar::saved}}{{hasvar::saved}}|{{setvar::label::book}}{{getvar::label}}'),'false|false|book');
 assert.equal(vars.size,2);assert.equal(persistent.chat.get('saved'),'blue');assert.equal(warnings.size,0);
 for(let i=0;i<254;i++)vars.set('slot_'+i,'x');
 assert.equal(vars.size,256);
 run('{{deletevar::slot_0}}{{setvar::replacement::green}}');assert.equal(vars.get('replacement'),'green');assert.equal(vars.size,256);
 assert.equal(warnings.size,0);
});
test('nested macro evaluation cannot exceed local variable capacity',()=>{
 const vars=new Map(Array.from({length:255},(_,i)=>['slot_'+i,'x'])),warnings=new Set();
 const input='{{setvar::outer::{{setvar::inner::blue}}green}}';
 assert.equal(macro(input,{},warnings,'fixture',vars),input);
 assert.equal(vars.size,256);assert.equal(vars.get('inner'),'blue');assert.equal(vars.has('outer'),false);
 assert.deepEqual([...warnings],['Invalid variable name or limit: outer']);
});
test('neutral macro evaluation is repeatable and local overrides do not mutate chat variables',()=>{
 const run=()=>{
  const warnings=new Set(),vars=new Map(),persistent={chat:new Map([['color','blue']]),global:new Map(),allowWrite:false};
  const result=macro('{{getvar::color}}|{{setvar::color::green}}{{getvar::color}}|{{random::red::yellow}}|{{if false}}{{setvar::color::pink}}{{/if}}{{getvar::color}}',{},warnings,'fixture',vars,0,persistent);
  assert.equal(persistent.chat.get('color'),'blue');assert.equal(warnings.size,0);
  assert.match(result,/^blue\|green\|(red|yellow)\|green$/);
  return result;
 };
 assert.equal(run(),run());
});

test('scoped comments cannot terminate surrounding neutral macro blocks',()=>{
 const warnings=new Set(),run=s=>macro(s,{},warnings,'fixture');
 assert.equal(run('{{if true}}A{{ // }}{{else}}{{/if}}{{unknown}}{{ /// }}B{{/if}}'),'AB');
 assert.equal(run('{{setvar::label}}A{{ // }}{{/setvar}}{{unknown}}{{ /// }}B{{/setvar}}{{getvar::label}}'),'AB');
 assert.equal(run('{{upper}}a{{ // }}{{/upper}}{{unknown}}{{ /// }}b{{/upper}}'),'AB');
 assert.equal(run('{{if false}}{{ // }}{{/if}}{{unknown}}{{ /// }}bad{{else}}good{{/if}}'),'good');
 assert.equal(warnings.size,0);
});

test('prompt regex gets context macros before history and draft projection',()=>{
 const preset=defaultPreset();
 preset.extensions.regex_scripts=[
  {findRegex:'/CATALOG/g',replaceString:'{{model}} / {{charversion}} / {{lastmessageid}}',placement:[1,2],promptOnly:true},
  {findRegex:'/{{charversion}}/g',replaceString:'edition',substituteRegex:2,placement:[2],promptOnly:true}
 ];
 const rows=[{mes:'CATALOG'},{is_user:true,mes:'CATALOG'}];
 const result=compile({preset,rows,draft:'CATALOG',tokenizerModel:'fixture-model',character:{payload:{data:{name:'Librarian',character_version:'v2'}}}});
 assert.equal(result.blocked,false);
 assert.deepEqual(result.messages.filter(m=>m.role!=='system').map(m=>m.content),['fixture-model / edition / 1','fixture-model / v2 / 1','fixture-model / v2 / 1']);
 assert.deepEqual(rows,[{mes:'CATALOG'},{is_user:true,mes:'CATALOG'}]);
});

test('ST author notes and historical speaker names survive JSONL import and local edits', async t => {
 const {Readable}=await import('node:stream');
 const {importedAuthorNote}=await import('../lib/spectrum-core.js');
 const root=await mkdtemp(join(tmpdir(),'starlight-note-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const lib=createLibrary(root), id=createIdentity(root), n=createNarrative(root,lib,id), s=createSpectrum(root,n,id);
 const header={chat_metadata:{note_prompt:'Genre',note_depth:4,note_position:1,note_role:1,note_interval:1}};
 const row={is_user:true,name:'Earlier speaker',mes:'Hi. ',force_avatar:'other.png'};
 const chat=[header,row].map(x=>JSON.stringify(x)).join('\n')+'\n';
 const source=await lib.importStream(Readable.from([Buffer.from(chat)]),'sample.jsonl');
 const story=await n.create({source:source.entry.id,title:'Imported'});
 const r=await s.preview({story:story.id,revision:story.revision});
 assert.deepEqual(r.messages.slice(-2),[{role:'user',content:'Genre'},{role:'user',content:'Earlier speaker: Hi. '}]);
 const changed=await n.mutate(story.id,{revision:story.revision,op:'spectrum',settings:{note:{text:'',enabled:false}}});
 assert.equal((await n.snapshot(changed.id)).spectrum.note.text,'');
 const off=await s.preview({story:changed.id,revision:changed.revision});
 assert.ok(!off.messages.some(m=>m.content==='Genre'));
 const defaults={default:'base',defaultPosition:2,defaultDepth:3,defaultInterval:2,defaultRole:1,chara:[{name:'Card',useChara:true,position:2,prompt:'card'}]};
 const note=importedAuthorNote({},defaults,'Card');
 assert.deepEqual(note,{text:'base\ncard',enabled:true,frequency:2,position:'before-main',depth:3,role:'user'});
 const preset={prompts:[p('first','First'),p('main','',{marker:true}),p('chatHistory','',{marker:true})]};
 const run=(rows,draft)=>compile({preset,rows,draft,settings:{note}}).messages;
 assert.ok(!run([],'one').some(m=>m.content===note.text));
 assert.deepEqual(run([{is_user:true,mes:'one'}],'two').map(m=>m.content),['First','base\ncard','one','two']);
});

 test('preset bulk trash protects active preset, retains references and survives backup',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-preset-trash-'));t.after(()=>rm(root,{recursive:true,force:true}));const data=join(root,'data'),identity=createIdentity(data),n=createNarrative(data,createLibrary(data),identity),s=createSpectrum(data,n,identity);
 const a=await s.save({name:'Active',preset:defaultPreset()}),b=await s.save({name:'Old B',preset:defaultPreset()}),c=await s.save({name:'Old C',preset:defaultPreset()});
 await s.saveShared({settings:{preset:a.id}});await assert.rejects(s.bulk({op:'trash',ids:[a.id,b.id]}),e=>e.status===409);assert.equal((await s.list()).items.length,3);
 assert.equal((await s.bulk({op:'trash',ids:[b.id,c.id]})).count,2);assert.deepEqual((await s.list()).items.map(x=>x.id),[a.id]);assert.deepEqual((await s.list({trash:true})).items.map(x=>x.id),[b.id,c.id]);assert.equal((await s.get(b.id)).name,'Old B');
 await assert.rejects(s.saveShared({settings:{preset:b.id}}),e=>e.status===409);await assert.rejects(s.save({name:'Changed',revision:b.revision,preset:defaultPreset()},b.id),e=>e.status===409);
 const dest=join(root,'backup'),restored=join(root,'restored');await makeBackup(data,dest);await restoreBackup(dest,restored);const i2=createIdentity(restored),s2=createSpectrum(restored,createNarrative(restored,createLibrary(restored),i2),i2);assert.deepEqual((await s2.list({trash:true})).items.map(x=>x.id),[b.id,c.id]);
 await s2.bulk({op:'restore',ids:[b.id,c.id]});assert.equal((await s2.list()).items.length,3);assert.equal((await s2.list({trash:true})).items.length,0);assert.equal((await s2.get(b.id)).revision,b.revision);
 });

test('roll macro supports space, colon, double-colon, numeric shorthand, modifiers and nested arguments',()=>{
 const warnings=new Set(),run=s=>macro(s,{},warnings,'dice-fixture');
 assert.equal(run('{{roll 1d1}}|{{roll: 1d1}}|{{roll::1d1}}|{{roll::1}}|{{roll::3d1+4}}|{{roll::2d1-4}}'),'1|1|1|1|7|-2');
 const n=Number(run('{{roll::{{roll::1d1}}}}'));
 assert.equal(n,1);
 const result=run('{{roll::3d6+4}}');assert(Number(result)>=7&&Number(result)<=22);assert.equal(run('{{roll::3d6+4}}'),result);
 assert.equal(run('{{roll::bad}}|{{roll::1001d6}}|{{roll::1d0}}'),'||');
 assert.equal(warnings.size,0);
});

test('portable Macros 2.0 aliases, inline if, scoped trim and indexed local variables',()=>{
 const warnings=new Set(),vars=new Map(),env={description:'A gardener',charfirstmessage:'Hello',macroGreetings:['Welcome'],macroNow:Date.UTC(2026,0,2,12)};
 const run=s=>macro(s,env,warnings,'portable',vars);
 assert.equal(run('{{charDescription}}|{{greeting::1}}|{{comment::ignore}}'),'A gardener|Welcome|');
 assert.equal(run('{{if::true::Yes{{else}}No}}|{{if::false::Bad{{else}}Good}}'),'Yes|Good');
 assert.equal(run('{{if true}}A{{if::false::B}}C{{/if}}'),'AC');
 assert.equal(run('{{trim}}  Flowers  {{/trim}}'),'Flowers');
 assert.equal(run('{{setvarindex::flowers::0::Rose}}{{setvarkey::flowers::1::Lily}}{{getvarindex::flowers::0}}|{{getvarkey::flowers::1}}'),'Rose|Lily');
 assert.equal(run('{{setvarkey::map::gate::Blue}}{{getvarkey::map::gate}}|{{varexists::map}}{{flushvar::map}}|{{hasvar::map}}'),'Blue|true|false');
 assert.equal(run('{{hasExtension::fictional-extension}}|{{instructUserPrefix}}'),'false|');
 assert.equal(run('{{time::UTC+2}}'),'2:00 PM');
 assert.equal(warnings.size,0);
});
test('indexed access cannot modify prototypes or write globals from preset expansion',()=>{
 const warnings=new Set(),vars=new Map(),persistent={chat:new Map(),global:new Map([['map','{"gate":"Blue"}']]),allowWrite:false};
 assert.equal(macro('{{getglobalvarindex::map::gate}}',{},warnings,'fixture',vars,0,persistent),'Blue');
 macro('{{setvarkey::x::__proto__::bad}}{{setglobalvarkey::map::gate::Red}}',{},warnings,'fixture',vars,0,persistent);
 assert.equal(persistent.global.get('map'),'{"gate":"Blue"}');assert.equal(vars.has('x'),false);assert(warnings.size>=2);
});

test('portable runtime macros and explicit context templates are resolved from snapshot values',()=>{
 const preset={sysprompt:{enabled:true,content:'Map instructions.'},context:{example_separator:'---',chat_start:'Start.'},prompts:[{identifier:'x',role:'system',content:'{{isMobile}}|{{firstDisplayedMessageId}}|{{firstIncludedMessageId}}|{{systemPrompt}}|{{defaultSystemPrompt}}|{{exampleSeparator}}|{{chatStart}}'},{identifier:'chatHistory',role:'system',marker:true}]};
 const r=compile({preset,rows:[{mes:'Garden.'}],macroRuntime:{isMobile:true,firstDisplayed:0,firstIncluded:0}});
 assert.equal(r.blocked,false,r.warnings.join(';'));assert.equal(r.messages[0].content,'true|0|0|Map instructions.|Map instructions.|---|Start.');assert.equal(r.firstIncludedMessageId,0);
});
test('pick remains stable across request seeds and legacy comma escape is honored',()=>{
 const input={rows:[{mes:'Map.'}],macroPickSeed:'chat-a',preset:{prompts:[{identifier:'x',role:'system',content:'{{pick::red::green::blue}}|{{random::one\\,two}}'},{identifier:'chatHistory',role:'system',marker:true}]}};
 const r=compile({...input,seed:'1',macroRandomSeed:'r1'}),s=compile({...input,seed:'2',macroRandomSeed:'r2'});
 assert.equal(r.blocked,false,r.warnings.join(';'));assert.equal(r.messages[0].content,s.messages[0].content);assert.match(r.messages[0].content,/^(red|green|blue)\|one,two$/);
});

test('shared Author Note overrides legacy chat notes, survives restart and unrelated settings writes',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-shared-note-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const id=createIdentity(root),n=createNarrative(root,createLibrary(root),id),s=createSpectrum(root,n,id);
 let a=await n.create({title:'First',text:'First scene'}),b=await n.create({title:'Second',text:'Second scene'});
 a=await n.mutate(a.id,{revision:a.revision,op:'spectrum',settings:{scenario:'First only',note:{text:'Legacy private note',enabled:true}}});
 await s.saveShared({settings:{context:48000}});
 assert.equal(Object.hasOwn(await s.shared(),'note'),false);
 assert.equal((await s.preview({story:a.id,revision:a.revision})).settings.note.text,'Legacy private note');
 const note={text:'Shared narrative instruction',enabled:true,depth:0,role:'system',frequency:1,position:'depth'};
 await s.saveShared({settings:{context:48000,note}});
 for(const story of [a,b]){
  const result=await s.preview({story:story.id,revision:story.revision});
  assert.deepEqual(result.settings.note,note);assert(result.messages.some(m=>m.content===note.text));assert(!result.messages.some(m=>m.content==='Legacy private note'));
 }
 assert.equal((await n.snapshot(a.id)).spectrum.note.text,'Legacy private note');
 assert.equal((await s.preview({story:a.id,revision:a.revision})).settings.scenario,'First only');
 assert.equal((await s.preview({story:b.id,revision:b.revision})).settings.scenario,'');
 await s.saveShared({settings:{context:52000}});
 const restarted=createSpectrum(root,n,id);assert.deepEqual((await restarted.shared()).note,note);
 await restarted.saveShared({settings:{context:52000,note:{...note,enabled:false}}});
 for(const story of [a,b]){
  const result=await restarted.preview({story:story.id,revision:story.revision});
  assert.equal(result.settings.note.enabled,false);assert.equal(result.settings.note.text,note.text);assert(!result.messages.some(m=>m.content===note.text||m.content==='Legacy private note'));
 }
 await restarted.saveShared({settings:{note:{...note,text:'',enabled:false}}});
 assert.equal((await restarted.preview({story:a.id,revision:a.revision})).settings.note.text,'');
 assert.equal((await n.snapshot(a.id)).revision,a.revision);
 assert.equal((await n.snapshot(b.id)).revision,b.revision);
});

test('switch preset commits independently of the editor and applies on the very next swipe',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-pick-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity),s=createSpectrum(root,n,identity);
 const build=label=>({prompts:[p('voice',label),p('chatHistory','',{marker:true})],prompt_order:[{character_id:42,order:[{identifier:'voice',enabled:true},{identifier:'chatHistory',enabled:true}]}]});
 const a=await s.save({name:'A',preset:build('FIRST VOICE')}),b=await s.save({name:'B',preset:build('SECOND VOICE')});
 let story=await n.create({title:'Switch',text:'Previous reply'});
 story=await n.mutate(story.id,{op:'spectrum',revision:story.revision,settings:{preset:a.id}});
 const swipe=()=>s.preview({story:story.id,revision:story.revision,generationMode:'regenerate',swipe:true,protocol:'openai'});
 await s.saveShared({settings:{preset:a.id,context:64000,note:{text:'Keep me',enabled:true},recapDepth:14}});
 assert.equal((await swipe()).versions.preset.id,a.id);
 const shared=await s.saveShared({selectPreset:b.id,settings:{preset:a.id,context:48000}});
 assert.equal(shared.orderKey,'42');assert.equal(shared.context,64000);assert.equal(shared.note.text,'Keep me');assert.equal(shared.recapDepth,14);
 assert.equal((await createSpectrum(root,n,identity).shared()).preset,b.id);
 const next=await swipe();assert.equal(next.versions.preset.id,b.id);
 assert(next.messages.some(x=>x.content.includes('SECOND VOICE')));assert(!next.messages.some(x=>x.content.includes('FIRST VOICE')));
 await assert.rejects(s.saveShared({selectPreset:'bad id'}));assert.equal((await s.shared()).preset,b.id);
 await s.saveShared({selectPreset:null});assert.equal((await swipe()).versions.preset,null);
});

test('checkpoint restore of shared preset settings is guarded, removes absent notes and never edits stories',async t=>{
 const root=await mkdtemp(join(tmpdir(),'checkpoint-spectrum-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity),s=createSpectrum(root,n,identity),a=await n.create({title:'Keep',text:'Original'}),before=await n.snapshot(a.id);
 const original=await s.saveShared({settings:{context:64000,output:4000}});
 const later=await s.saveShared({settings:{context:32000,output:2000,note:{text:'Later note',enabled:true}}});
 await assert.rejects(s.saveShared({checkpointRestore:true,expected:original,settings:null}),e=>e.status===409);
 assert.deepEqual(await s.saveShared({checkpointRestore:true,expected:later,settings:original}),original);
 assert.equal(Object.hasOwn(await s.shared(),'note'),false);
 assert.equal(await s.saveShared({checkpointRestore:true,expected:original,settings:null}),null);
 assert.equal(await s.shared(),null);assert.deepEqual(await n.snapshot(a.id),before);
});

test('preset duplication copies independent full settings and native format scopes without selecting or overwriting',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-copy-preset-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),s=createSpectrum(root,createNarrative(root,createLibrary(root),identity),identity);
 const preset={...defaultPreset(),temperature:.81,extensions:{regex_scripts:[{id:'rx',scriptName:'Parallel',findRegex:'moon',replaceString:'star',disabled:false,placement:[2],promptOnly:true}],starlight_regex_enabled:false,starlight_generation_options:{stream:false,temperature:.81},arbitrary:{x:['a','b']}}};
 const source=await s.save({name:'Experiment',preset}),other=await s.save({name:'Other',preset});
 const sourceScope=JSON.stringify([source.id,'100001']),secondScope=JSON.stringify([source.id,'1234']),otherScope=JSON.stringify([other.id,'100001']);
 await s.saveShared({settings:{preset:source.id,context:70000}});
 const shared=await s.shared();const saved=await s.saveFormat({revision:0,texts:{format:'Shared format'},positions:{[sourceScope]:{format:1},[secondScope]:{reminder:2,reminderFirst:true},[otherScope]:{format:2}},states:{[sourceScope]:{format:null},[secondScope]:{reminder:false}}});
 await assert.rejects(s.duplicate({id:source.id,revision:99,formatRevision:saved.revision}),e=>e.status===409);
 await assert.rejects(s.duplicate({id:source.id,revision:0,formatRevision:0}),e=>e.status===409);
 const first=await s.duplicate({id:source.id,revision:0,formatRevision:saved.revision});
 const firstScope=JSON.stringify([first.id,'100001']),firstSecondScope=JSON.stringify([first.id,'1234']);
 assert.notEqual(first.id,source.id);assert.equal(first.name,'Experiment — копия');assert.equal(first.revision,0);
 assert.deepEqual((await s.get(first.id)).preset,source.preset);assert.deepEqual(await s.shared(),shared);assert.deepEqual(await s.get(source.id),source);
 assert.deepEqual(first.format.positions[firstScope],{format:1});assert.deepEqual(first.format.positions[firstSecondScope],{reminder:2,reminderFirst:true});assert.deepEqual(first.format.states[firstScope],{format:null});assert.deepEqual(first.format.states[firstSecondScope],{reminder:false});assert.deepEqual(first.format.texts,{format:'Shared format'});assert.deepEqual(first.format.positions[otherScope],{format:2});
 const second=await s.duplicate({id:source.id,revision:0,formatRevision:first.format.revision});assert.equal(second.name,'Experiment — копия 2');assert.notEqual(second.id,first.id);
 const copy=await s.get(first.id);copy.preset.extensions.arbitrary.x.push('edited');copy.preset.extensions.regex_scripts[0].replaceString='different';await s.save({name:copy.name,revision:copy.revision,preset:copy.preset},copy.id);
 assert.deepEqual(await s.get(source.id),source);assert.deepEqual((await s.get(second.id)).preset,source.preset);
 const format=await s.readFormat();await s.saveFormat({...format,positions:{...format.positions,[firstScope]:{format:3}},states:{...format.states,[firstScope]:{format:false}}});
 assert.deepEqual((await s.readFormat()).positions[sourceScope],{format:1});assert.deepEqual((await s.readFormat()).states[sourceScope],{format:null});
 await s.bulk({op:'trash',ids:[other.id]});await assert.rejects(s.duplicate({id:other.id,revision:other.revision,formatRevision:(await s.readFormat()).revision}),e=>e.status===409);
});
