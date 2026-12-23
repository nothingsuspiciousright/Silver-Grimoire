// Deterministic, paid-API-free archival stress benchmark.
// Usage: node scripts/release-stress-lab.mjs [1000 3000 10000]
import {createHash} from 'node:crypto';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
import {profileSlot} from '../lib/npc-profiles.js';
const dense=process.argv.includes('--dense');
const strict=process.argv.includes('--strict');
const args=process.argv.slice(2).filter(x=>!['--dense','--strict'].includes(x));
const sizes=args.length?args.map(Number):[1000,3000,10000];
const people=['Ada North','Bea Lake','Cora Vale','Rowan Finch','Mira Stone','Iris Reed','Noah West','Jules Ash'];
const uniqueThemes=[
 ['sapphire compass','сапфировый компас','The sapphire compass points toward the silent island.'],
 ['amber key','янтарный ключ','The amber key opens the glass cabinet.'],
 ['silver portrait','серебряный портрет','The silver portrait hides a signature.'],
];
const ref=(i,mes,extra={})=>({mes,_memoryRef:{id:'row'+i,hash:createHash('sha256').update(mes).digest('hex')},...extra});
const env=(prose,recap,notes,ops)=>'<ru>'+prose+'</ru>\n'+(notes.length?'<!--SC_MEMORY\n'+notes.join('\n')+'\n-->\n':'')+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>'+recap+'</details></en>';
function build(n){
 const s={...emptyMemory(),mode:'chronicle',budget:24000,recent:8,stableConfig:{enabled:true,living:true,awakening:true,recallBudget:4000,maxRecall:4},evidenceConfig:{genesis:true,anima:true},worldPulseEnabled:true,psycheEnabled:true,psycheMotifsEnabled:true,psycheResonanceEnabled:true,epochConfig:{enabled:true,target:40},chronicleConfig:{recapsPerVolume:64,reservePercent:5}};
 s.entities=people.map((en,i)=>({id:'p'+i,en,ru:['Ада Норт','Беа Лейк','Кора Вейл','Роуэн Финч','Мира Стоун','Айрис Рид','Ноа Уэст','Джулс Эш'][i],aliases_en:[],aliases_ru:[],canonicalByUser:true}));
 const rows=[],historical=[],targets=[],targetAt=new Map([Math.floor(n*.03)|1,Math.floor(n*.48)|1,Math.floor(n*.82)|1].map((v,i)=>[v,i]));
 const publicFact=(id,r,text,extra={})=>({id,kind:'genesis',category:'event',scope:'current',text,quote:text,source:r._memoryRef,hidden:false,knows:[],...extra});
 for(let i=0;i<n;i++){
  if(i%2===0){rows.push(ref(i,'Player continues the journey.',{is_user:true,name:'Player'}));continue}
  const j=(i-1)/2,p=people[j%people.length];let prose=p+' passed the station and continued the journey. '+('A quiet stretch of road led to another landmark. '.repeat(10)),recap=p+' continued the journey.',notes=[],ops=[],facts=[];
  if(j===0){
   const text='Ada North must return the original glass lantern on Monday morning.';
   prose+=' '+text;recap+=' '+text;ops.push({op:'ADD',id:'open_lantern_duty',kind:'task',text,scope:'HIDDEN',known:['Ada North'],due:{date:'2030-05-06',time:'09:00'}});
   ops.push({op:'DAY',date:'2030-05-04'});
  }
  if(j>0&&j%(dense?4:37)===0){
   const text=p+' learned inventory record '+j+' from the distant railway warehouse; the entry describes the condition of the equipment and its catalogue reference.';
   prose+=' '+text;recap+=' A warehouse entry was recorded.';ops.push({op:'ADD',id:'warehouse_'+j,kind:'knowledge',text,scope:j%2?'HIDDEN':'KNOWN',known:[p]});
   facts.push({id:'warehousefact'+j,text,hidden:true,knows:[p],category:'secret'});
  }
  if(j>0&&j%10===0){
   const text='A public station notice announced the route marker '+j+' and its departure platform.';
   prose+=' '+text;recap+=' '+text;facts.push({id:'public_'+j,text});
  }
  if(j%80===3){
   const text=p+' spoke quietly and clearly to Player.';
   prose+=' '+text;recap+=' '+text;notes.push('PROFILE '+JSON.stringify({source:'self',owner:p,observer:'Player',basis:'observed',facet:'voice',aspect:'volume',text,quote:text,hidden:false,knows:[],scope:'current'}));
   facts.push({id:'profile_'+j,text,kind:'anima',category:'condition',slot:profileSlot(p,'Player','voice','volume'),profileBasis:'observed',profileOwner:p});
  }
  if(j%115===5){
   const text='We are not lost; we are merely collecting detours.';
   prose+=' '+p+' remarked: "'+text+'"';
   recap+=' A joke about detours was shared.';
   notes.push('ECHO '+JSON.stringify({source:'self',quote:text,speaker:p,addressee:'Player',context:'Travel conversation',significance:'Shared playful metaphor.',scope:'current',hidden:false,knows:[]}));
   facts.push({id:'echo_'+j,text:p+' → Player: a joke about detours.',quote:text,category:'quote'});
  }
  if(j%93===7){const thought=p+' associated the rain with the first station.';prose+=' '+thought;notes.push('INTERIOR [RESIDUE | owner: '+p+' | known: '+p+']: '+thought)}
  if(targetAt.has(i)){
   const k=targetAt.get(i),[theme,ru,assertion]=uniqueThemes[k];const owner=people[k],other=people[k+3],text=owner+' privately told '+other+': "'+assertion+'"';
   prose+=' '+text;recap+=' '+owner+' held a private conversation.';
   ops.push({op:'ADD',id:'anchor_'+k,kind:'knowledge',text:assertion,scope:'HIDDEN',known:[owner,other]});
   facts.push({id:'target_'+k,text:assertion,quote:text,hidden:true,knows:[owner,other],category:'secret'});
   targets.push({k,theme,ru,assertion,owner,other,index:i});
  }
  const r=ref(i,env(prose,recap,notes,ops),{extra:{generation_identity:{user:'Player'}}});rows.push(r);
  for(const f of facts){let {id,text,...extra}=f;s.facts.push(publicFact(id,r,text,extra))}
  historical.push({i,recap,privateFacts:facts.filter(f=>f.hidden)});
 }
 const cover=n-16;
 for(let start=0;start<cover;start+=128){
  const end=Math.min(start+128,cover),chunk=rows.slice(start,end),events=historical.filter(r=>r.i>=start&&r.i<end);
  const publicLines=events.map(r=>'- [m'+(r.i+1)+'] '+r.recap);
  const secretLines=events.flatMap(r=>r.privateFacts.map(f=>'- HIDDEN [m'+(r.i+1)+'] [KNOWS: '+JSON.stringify(f.knows)+']: '+f.text));
  const v={id:'vol'+start,title:'Journey '+start,from:start+1,to:end,approvedAt:'reviewed',source:chunk.map(r=>r._memoryRef),text:'# Narrative Chronicle\n'+publicLines.join('\n')+(secretLines.length?'\n# Hidden Knowledge\n'+secretLines.join('\n'):'')};
  s.volumes.push(v);
  for(const f of s.facts)if(chunk.some(r=>r._memoryRef.id===f.source.id))f.volumeId=v.id;
 }
 // Simulate a substantial fixed preset without borrowing a real user's prompt.
 const preset=defaultPreset();preset.prompts[0].content+='\n'+('Maintain neutral narrative continuity and respect source-bound chronology. '.repeat(550));
 return {rows,s,preset,targets};
}
function decodePulse(text){
 let fields=[],out=[];for(const l of (text??'').split('\n')){if(l.startsWith('Historical / other-branch HIDDEN evidence')||l.startsWith('WORLD PULSE requests'))break;
 if(l.startsWith('FIELDS '))fields=JSON.parse(l.slice(7));else if(l.startsWith('{"id"'))out.push(JSON.parse(l));else if(l.startsWith('["')&&fields.length)out.push(Object.fromEntries(JSON.parse(l).map((v,i)=>[fields[i],v])))}return out;
}
const ms=n=>Math.round(n*10)/10;
for(const n of sizes){
 const start=performance.now(),{rows,s,preset,targets}=build(n),setup=ms(performance.now()-start),before=createHash('sha256').update(JSON.stringify({rows,s})).digest('hex');
 const truth=replayAnima(rows);const results=[];
 for(const t of targets){
  for(const mode of ['exact','bilingual']){
   const draft=mode==='exact'?'What do we know about the '+t.theme+'?':'Что произошло с предметом: '+t.ru+'?';
   const at=performance.now();let c;
   try{c=compile({rows,memory:s,preset,persona:{name:'Player'},settings:{context:100000,output:15000,recapOnly:true,recapDepth:4},draft})}
   catch(e){results.push({target:t.k,mode,error:e.message,ms:ms(performance.now()-at)});continue}
   const system=c.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n'),wp=c.trace.findIndex(x=>x.source==='memory:world-pulse'),pulse=decodePulse(c.messages[wp]?.content),r=pulse.find(r=>r.id==='anchor_'+t.k);
   const [wantA,wantB]=[t.owner,t.other],correctAudience=r?JSON.stringify(r.known)===JSON.stringify([wantA,wantB]):null;
   results.push({target:t.k,mode,ms:ms(performance.now()-at),blocked:c.blocked,delivered:c.budget.memoryBudget?.delivered??null,estimated:c.budget.estimated,available:c.budget.available,layers:c.budget.layers,archiveCards:c.budget.memoryHand??null,exactRecall:system.includes(t.assertion),pulseRecall:!!r,correctAudience,duty:pulse.some(r=>r.id==='open_lantern_duty'&&r.status==='active'),cold:c.memory?.worldPulse?.coldHand??null,warning:c.blocked?c.warnings.slice(-3):[]});
  }
 }
 const after=createHash('sha256').update(JSON.stringify({rows,s})).digest('hex');
 console.log(JSON.stringify({density:dense?'dense':'moderate',messages:n,volumes:s.volumes.length,facts:s.facts.length,active:truth.active.length,journalErrors:truth.errors.length,setupMs:setup,rssMiB:Math.round(process.memoryUsage().rss/1048576),unchanged:before===after,results}));
 if(strict&&(before!==after||truth.errors.length||results.some(r=>r.error||r.blocked||!r.pulseRecall||!r.correctAudience||!r.duty||r.delivered>24000)))process.exitCode=1;
}
