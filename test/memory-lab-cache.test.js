// Local wire regression: compare complete requests, never call a paid endpoint.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';
import {providerBody} from '../lib/gateway/index.js';
import {echoWritingArchive} from '../lib/echoes.js';
const ref=(i,mes,extra={})=>({mes,_memoryRef:{id:'r'+i,hash:createHash('sha256').update(mes).digest('hex')},...extra});
const prose=(text,recap='A quiet scene.',notes=[])=>'<ru>'+text+'</ru>\n'+(notes.length?'<!--SC_MEMORY\n'+notes.join('\n')+'\n-->\n':'')+'<en><details closed><summary>recap</summary>'+recap+'</details></en>';
const memory=()=>({...emptyMemory(),mode:'chronicle',budget:24000,recent:3,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},evidenceConfig:{genesis:true,anima:true},psycheEnabled:true,worldPulseEnabled:true});
const preset=defaultPreset();
function assemble(rows,s,draft,extra={}){
 const c=compile({rows,memory:s,preset,persona:{name:'Iris'},settings:{context:100000,output:4096,recapOnly:true,recapDepth:3},draft,...extra});
 assert.equal(c.blocked,false,c.warnings.join('\n'));return c;
}
const config=(protocol,mode)=>({protocol,model:'synthetic',stream:false,params:{},adaptSystem:true,promptPostProcessing:mode,promptNames:{user:'Iris',char:'Narrator'}});
const body=(c,protocol,mode)=>providerBody(config(protocol,mode),c.messages,4096);
function common(a,b){let i=0;while(i<a.length&&i<b.length&&a[i]===b[i])i++;return i}
function fixtures(){
 const s=memory(),q='Even a closed door may hold a little warmth.',writer=ref(0,prose('Iris wrote in her diary.\n[DIARY]\n{diary|5 Jan 2026|'+q+'|Station|Iris}\nIris closed her diary.','Iris wrote a diary entry.'));
 const echo={id:'diary',kind:'genesis',category:'quote',scope:'current',source:writer._memoryRef,quote:q,text:'Iris → private diary: reflection; significance: sees the station as home.',hidden:true,knows:['Iris'],permissionProof:[{name:'Iris',message:2,quote:'Iris wrote in her diary.',source:writer._memoryRef}]};
 echo.echoDocument=echoWritingArchive(echo,writer);assert.ok(echo.echoDocument);
 s.facts=[echo];
 const rows=[ref(-1,'Iris entered the station.',{is_user:true,name:'Iris'}),writer];
 for(let i=1;i<140;i++){const text=i%2?'Iris waited at platform '+i+'.':prose('The train crossed the valley. '+('A different stretch of track passed quietly. '.repeat(20)),'The train passed marker '+i+'. '+('The schedule and carriage details remained recorded in the station log. '.repeat(43)));rows.push(ref(i,text,{is_user:i%2===1,name:i%2===1?'Iris':'Narrator'}))}
 const quote='Ronan speaks softly.',profile={source:'self',owner:'Ronan',observer:'Iris',basis:'observed',facet:'voice',aspect:'volume',text:quote,quote,scope:'current',hidden:false,knows:[]};
 rows.push(ref(140,prose('Iris noticed Ronan. '+quote,'Iris met a traveler.',['PROFILE '+JSON.stringify(profile)]),{extra:{generation_identity:{user:'Iris'}}}));
 return {s,rows};
}
test('cache lab: live Personae and ECHO writing belong after historical messages, never in leading system prefix',()=>{
 const {s,rows}=fixtures(),a=assemble(rows,s,'Iris speaks with Ronan.'),b=assemble(rows,s,'Iris opens and reads Iris diary.');
 assert.ok(a.budget.estimated>65000&&a.budget.estimated<95000,'long context '+a.budget.estimated);
 assert.ok(a.trace.some(t=>t.source==='memory:profile-hints'));
 assert.ok(b.trace.some(t=>t.source==='memory:echo-writing'));
 for(const c of [a,b]){
  const lastHistory=c.trace.findLastIndex(t=>t.source.startsWith('history:'));
  for(const name of ['memory:profile-hints','memory:echo-writing','memory:verified','memory:world-pulse','memory:psyche'])for(const i of c.trace.flatMap((t,i)=>t.source===name?[i]:[]))assert.ok(i>lastHistory,name+' precedes historical messages');
 }
 for(const mode of ['none','merge','semi','strict','single'])for(const protocol of ['openai','gemini','anthropic']){
  // Native Anthropic first turn is deliberately a user for this fixture.
  const aBody=body(a,protocol,mode),bBody=body(b,protocol,mode);
  const toUnits=p=>protocol==='gemini'?[JSON.stringify(p.systemInstruction),...p.contents.map(JSON.stringify)]:protocol==='anthropic'?[JSON.stringify(p.system),...p.messages.map(JSON.stringify)]:p.messages.map(JSON.stringify);
  if(mode==='single'){
   assert.ok(common(toUnits(aBody).join('\n'),toUnits(bBody).join('\n'))>170000,protocol);
  }else{
   const pa=toUnits(aBody),pb=toUnits(bBody);
   assert.ok(common(pa,pb)>120,protocol+' '+mode+' prefix units '+common(pa,pb));
  }
 }
});
test('cache lab: send and regenerate use identical recap boundary for the same user turn',()=>{
 const {s,rows}=fixtures(),draft='Iris speaks with Ronan.';
 const a=assemble(rows,s,draft);
 const b=assemble([...rows,ref(rows.length,draft,{is_user:true,name:'Iris'})],s,'',{generationType:'swipe',replacementPending:true});
 const historical=c=>c.trace.flatMap((t,i)=>t.source.startsWith('history:')&&t.source!=='history:'+rows.length?[c.messages[i]]:[]);
 assert.deepEqual(historical(a),historical(b));
 for(const mode of ['none','merge','semi','strict','single'])for(const protocol of ['openai','gemini','anthropic']){
  const aBody=body(a,protocol,mode),bBody=body(b,protocol,mode);
  // Same user turn, identical prior history even if optional recall changes.
  assert.ok(common(JSON.stringify(aBody),JSON.stringify(bBody))>170000,protocol+' '+mode);
 }
});

test('cache lab: actual server output through local provider stub preserves send/swipe history and dynamic tail',async t=>{
 const {mkdtemp,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
 const {createIdentity}=await import('../lib/identity-store.js'),{createLibrary}=await import('../lib/library-store.js');
 const {createNarrative}=await import('../lib/narrative-store.js'),{createRoleplaySpectrum}=await import('../lib/spectrum-store.js'),{createGeneration}=await import('../lib/generation.js');
 const dir=await mkdtemp(join(tmpdir(),'cache-wire-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const id=createIdentity(dir),n=createNarrative(dir,createLibrary(dir),id),s=createRoleplaySpectrum(dir,n,id);
 await s.saveShared({settings:{context:100000,output:4096,recapOnly:true,recapDepth:3}});
 let v=await n.create({title:'Cache laboratory',text:prose('The train arrives.','A train arrived.')});
 const mutate=async a=>v=await n.mutate(v.id,{revision:v.revision,...a});
 await mutate({op:'memory',action:{type:'settings',mode:'chronicle',recent:3,budget:24000}});
 await mutate({op:'memory',action:{type:'stable-config',enabled:true,living:true,recallBudget:4000,maxRecall:3}});
 for(let i=0;i<12;i++){
  await mutate({op:'append',role:'user',name:'You',text:'Inspect wagon '+i+'.'});
  await mutate({op:'append',role:'assistant',text:prose('The wagon '+i+' is empty.','The wagon '+i+' was inspected.')});
 }
 const results=[],response=prose('The station master arrived.','The station master came to the platform.');
 const generate=createGeneration(n,s,id,async(_url,o)=>{
  const b=JSON.parse(o.body);results.push(b);
  return Response.json({choices:[{message:{content:response},finish_reason:'stop'}]});
 });
 const connection={endpoint:'https://example.invalid/v1',model:'synthetic',keyless:true,key:'',stream:false};
 const run=async (mode,draft)=>v=await generate({story:v.id,revision:v.revision,mode,draft,connection},new AbortController().signal,()=>{});
 await run('send','Look toward the station master.');
 await run('regenerate');
 assert.equal(results.length,2);
 const h=b=>b.messages.filter(m=>m.role!=='system');
 assert.deepEqual(h(results[0]),h(results[1]));
 assert.ok(results[0].messages.findIndex(m=>m.content.includes('Look toward the station master.'))>=0);
 await run('send','Ask about the next train.');
 assert.equal(results.length,3);
 const earlier=results[0].messages,now=results[2].messages;
 const p=common(earlier.map(JSON.stringify),now.map(JSON.stringify));
 assert.ok(p>20,'many old turns remain identical: '+p);
});

test('cache lab: a new turn changes only the final four history positions with depth 4 settings, even as references and memory change',()=>{
 const {s,rows}=fixtures();
 const settings={context:100000,output:4096,recapOnly:true,recapDepth:4,note:{enabled:true,frequency:1,text:'Narrate naturally.',position:'depth',depth:4,role:'system'}};
 const oldUser='Iris speaks with Ronan.',newUser='Iris opens her diary.';
 const older=assemble(rows,s,oldUser,{settings,documentHits:[{id:'rail',title:'Railway data',start:0,content:'A rail timetable.'}]});
 const added=[ref(200,oldUser,{is_user:true,name:'Iris'}),ref(201,prose('Iris smiled. Ronan left.','Ronan left.'))];
 const newer=assemble([...rows,...added],s,newUser,{settings,documentHits:[{id:'diary',title:'Diary data',start:0,content:'A personal diary.'}]});
 const unchangedHistory=rows.length+1-4; // old request includes the pending user turn
 const prefix=common(older.messages.map(JSON.stringify),newer.messages.map(JSON.stringify));
 const olderPrefix=older.trace.slice(0,prefix);
 assert.ok(olderPrefix.filter(x=>x.source.startsWith('history:')).length>=unchangedHistory);
 assert.equal(older.trace.filter(x=>x.source==='document:rail:0').length,1);
 assert.ok(older.trace.findIndex(x=>x.source==='document:rail:0')>older.trace.findLastIndex(x=>x.source.startsWith('history:')));
 assert.ok(newer.trace.findIndex(x=>x.source==='document:diary:0')>newer.trace.findLastIndex(x=>x.source.startsWith('history:')));
 for(const protocol of ['openai','gemini','anthropic']){
  const a=body(older,protocol,'none'),b=body(newer,protocol,'none');
  const ordered=p=>protocol==='gemini'?[JSON.stringify(p.systemInstruction),...p.contents.map(x=>JSON.stringify(x))]:protocol==='anthropic'?[JSON.stringify(p.system),...p.messages.map(x=>JSON.stringify(x))]:p.messages.map(x=>JSON.stringify(x));
  const lines=ordered(a),next=ordered(b),n=common(lines,next),sharedBytes=Buffer.byteLength(lines.slice(0,n).join('\n')),totalBytes=Buffer.byteLength(lines.join('\n'));
  assert.ok(sharedBytes/totalBytes>.90,protocol+' '+sharedBytes+'/'+totalBytes);
  if(process.env.STARLIGHT_CACHE_LAB_REPORT)console.log(JSON.stringify({protocol,priorTokensEstimated:older.budget.estimated,prefixUnits:n,sharedBytes,totalBytes,stablePercent:Math.round(sharedBytes/totalBytes*1000)/10,unchangedHistory:olderPrefix.filter(x=>x.source.startsWith('history:')).length,historyPositions:rows.length+1}));
 }
});

test('cache lab: source-pinned Chronicle volumes remain in the cacheable prefix without moving the selected live hand',()=>{
 const {s,rows}=fixtures();
 s.volumes=[{id:'archive-alpha',title:'Station chapter',from:1,to:20,source:rows.slice(0,20).map(r=>r._memoryRef),text:'# Narrative Chronicle\n\n- [m2] Iris wrote a diary at a station.\n\n- [m20] Iris took the train.'}];
 const a=assemble(rows,s,'Iris speaks with Ronan.'),b=assemble(rows,s,'Iris opens and reads Iris diary.');
 for(const c of [a,b]){
  const archiveIndex=c.trace.findIndex(t=>t.source==='memory:archive-alpha'),first=c.trace.findIndex(t=>t.source.startsWith('history:'));
  assert.ok(archiveIndex>=0&&archiveIndex<first,'source-anchored archive remains before uncompressed history');
  assert.ok(c.trace.findIndex(t=>t.source==='memory:verified')>c.trace.findLastIndex(t=>t.source.startsWith('history:')));
  assert.equal(c.memory.covered,20);
 }
 assert.deepEqual(a.messages[a.trace.findIndex(t=>t.source==='memory:archive-alpha')],b.messages[b.trace.findIndex(t=>t.source==='memory:archive-alpha')]);
});
