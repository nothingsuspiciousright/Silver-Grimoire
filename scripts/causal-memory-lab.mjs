// Independent author-written causal fixtures. Real audit-packet preparation,
// deterministic simulated gold verdicts, archive construction and compiler.
// No provider calls, no generative-model quality claim.
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {emptyMemory,memoryAction} from '../lib/memory-core.js';
import {evidenceAction} from '../lib/evidence-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {buildAuditInput} from '../lib/evidence-service.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
import {activeLinks,inheritStableMemory} from '../lib/stable-memory.js';
import {evidenceRowMap} from '../lib/evidence-sources.js';
import {createLocalTokenizer} from '../lib/local-tokenizer.js';
import {awaken} from '../lib/astral-awakening.js';
import {localE5} from '../lib/semantic-resonance.js';
import {localRerank} from '../lib/semantic-reranker.js';

const sha=s=>createHash('sha256').update(s).digest('hex'),preset=defaultPreset();
const TOTAL=840,RECENT=16,settings={context:100000,output:8000};
const worlds=[
 {id:'harbor',player:'Iris',owner:'Mara',holder:'Tovin',recipient:'Sera',outsider:'Oren',
  facts:[
   {id:'cause',at:9,text:'The saffron dispatch seal fractured.'},
   {id:'middle',at:251,text:'The clerk withheld the launch permit.',original:'Because the saffron dispatch seal fractured, the clerk withheld the launch permit.',from:'cause'},
   {id:'effect',at:529,text:'The midnight ferry departed without the survey team.',original:'Because the clerk withheld the launch permit, the midnight ferry departed without the survey team.',from:'middle'},
   {id:'correction',at:429,text:'The engineer demonstrated publicly that a faulty station clock, not Sera, changed the timetable.'},
   {id:'foil',at:341,text:'The violet cargo inspection delayed the afternoon barge.'}
  ],
  belief:'Tovin privately suspected Sera had deliberately changed the timetable.',withdrawn:'Tovin said that he had been wrong about Sera and no longer suspected her.',
  secret:'Mara privately told Tovin, “The archive access phrase is amber gull.”',
  disclosure:'Tovin privately told Sera, “The archive access phrase is amber gull.”',
  filler:'The harbor clerk inspected a violet cargo manifest, counted the sealed documents, checked a lantern, and entered the station schedule.',
  queries:[
   {id:'backwards',q:'Why did the midnight ferry depart without the survey team?',target:['cause','middle','effect']},
   {id:'forward',q:'What followed the fracture of the saffron dispatch seal?',target:['cause','middle','effect']},
   {id:'cross-language',q:'Почему исследовательская группа не попала на полуночный паром?',target:['cause','middle','effect']},
   {id:'belief',q:'Did Sera really change the station timetable?',target:['correction']},
   {id:'foil',q:'What delayed the afternoon barge?',target:['foil']}
  ]},
 {id:'conservatory',player:'Нора',owner:'Леон',holder:'Лика',recipient:'Мира',outsider:'Эрик',
  facts:[
   {id:'cause',at:13,text:'Медная защёлка треснула.'},
   {id:'middle',at:261,text:'Смотритель закрыла оранжерею.',original:'Из-за треснувшей медной защёлки смотритель закрыла оранжерею.',from:'cause'},
   {id:'effect',at:541,text:'Выставку перенесли в ратушу.',original:'Так как смотритель закрыла оранжерею, выставку перенесли в ратушу.',from:'middle'},
   {id:'correction',at:439,text:'При всех техник доказал, что Мира не меняла табличку: надпись размыл дождь.'},
   {id:'foil',at:351,text:'Проверка серебряных креплений задержала открытие западной галереи.'}
  ],
  belief:'Лика наедине заподозрила, что Мира намеренно изменила табличку.',withdrawn:'Лика сказала, что ошибалась насчёт Миры и больше не подозревает её.',
  secret:'Леон наедине сказал Лике: «Пароль архива — янтарный скворец».',
  disclosure:'Лика наедине сказала Мире: «Пароль архива — янтарный скворец».',
  filler:'Смотритель проверила серебряное крепление, записала номер таблички, осмотрела западную галерею и пересчитала выставочные рамки.',
  queries:[
   {id:'backwards',q:'Почему выставку перенесли в ратушу?',target:['cause','middle','effect']},
   {id:'forward',q:'Что произошло после поломки медной защёлки?',target:['cause','middle','effect']},
   {id:'cross-language',q:'Why was the exhibition moved to the town hall?',target:['cause','middle','effect']},
   {id:'belief',q:'Правда ли Мира намеренно изменила табличку?',target:['correction']},
   {id:'foil',q:'Почему задержали открытие западной галереи?',target:['foil']}
  ]}
];
// Additional fixed questions, not used to tune the original results.
const holdouts={
 harbor:[
  {id:'holdout-cause',q:'К чему привело повреждение охристой печати?',target:['cause','middle','effect']},
  {id:'holdout-middle',q:'Из-за чего не выдали разрешение на выход в море?',target:['cause','middle','effect']},
  {id:'holdout-foil',q:'Из-за чего задержался дневной грузовой рейс?',target:['foil']},
  {id:'holdout-belief',q:'Кто или что на самом деле сбило расписание станции?',target:['correction']},
  {id:'holdout-unrelated',q:'Каким был цвет платья мэра на балу?',target:[]}
 ],
 conservatory:[
  {id:'holdout-cause',q:'What happened after the little copper fastener snapped?',target:['cause','middle','effect']},
  {id:'holdout-middle',q:'Why did the caretaker shut the greenhouse?',target:['cause','middle','effect']},
  {id:'holdout-foil',q:'What held up the west gallery opening?',target:['foil']},
  {id:'holdout-belief',q:'Was the sign deliberately altered, or did something else erase it?',target:['correction']},
  {id:'holdout-unrelated',q:'What was the color of the mayor’s dress at the ball?',target:[]}
 ]
};
const challenges={
 harbor:[
  {id:'challenge-effect',q:'Почему экспедиция осталась на берегу после наступления ночи?',target:['cause','middle','effect']},
  {id:'challenge-middle',q:'Что случилось с разрешением на отправление судна?',target:['cause','middle','effect']},
  {id:'challenge-unrelated-1',q:'Почему врачу пришлось уехать из больницы?',target:[]},
  {id:'challenge-unrelated-2',q:'Куда плотник убрал инструменты после работы?',target:[]},
  {id:'challenge-unrelated-3',q:'На каком этаже гостиницы остановилась певица?',target:[]}
 ],
 conservatory:[
  {id:'challenge-effect',q:'Why did the show end up in the municipal building?',target:['cause','middle','effect']},
  {id:'challenge-middle',q:'What prompted the keeper to lock the glasshouse?',target:['cause','middle','effect']},
  {id:'challenge-unrelated-1',q:'Why did the doctor leave the hospital?',target:[]},
  {id:'challenge-unrelated-2',q:'Where did the carpenter put his tools after work?',target:[]},
  {id:'challenge-unrelated-3',q:'Which hotel floor was the singer staying on?',target:[]}
 ]
};
function row(world,i,prose,ops=[],notes=[]){
 const mes='<ru>'+prose+'</ru>\n'+(notes.length?'<!--SC_MEMORY\n'+notes.join('\n')+'\n-->\n':'')+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>Ordinary narrative continued.</details></en>';
 return {mes,extra:{generation_identity:{user:world.player}},_memoryRef:{id:world.id+'-'+i,hash:sha(mes)}};
}
const sourceRefs=rs=>rs.map(r=>r._memoryRef);
const readRows=rs=>async ref=>rs.find(r=>r._memoryRef.id===ref.id&&r._memoryRef.hash===ref.hash);
const memoryText=p=>p.trace.map((t,i)=>t.source.startsWith('memory:')&&typeof p.messages[i]?.content==='string'?p.messages[i].content:'').filter(Boolean).join('\n');
const verifiedText=p=>p.trace.map((t,i)=>t.source==='memory:verified'&&typeof p.messages[i]?.content==='string'?p.messages[i].content:'').filter(Boolean).join('\n');

async function build(world){
 const rows=[],fillerFacts=[],targets=new Map(world.facts.map(x=>[x.at,x])),secretAt=33,beliefAt=171,disclosureAt=653;
 for(let i=0;i<TOTAL;i++){
  const f=targets.get(i);
  if(f)rows.push(f.id==='correction'?row(world,i,(f.original??f.text)+' '+world.withdrawn,[],['INTERIOR [BELIEF | owner: '+world.holder+' | known: '+world.holder+' | arc: disputed-sign | change: withdrawn]: '+world.withdrawn]):row(world,i,f.original??f.text));
  else if(i===secretAt)rows.push(row(world,i,world.secret,[{op:'ADD',id:'archive_phrase',kind:'knowledge',text:world.secret,scope:'HIDDEN',known:[world.owner,world.holder]}]));
  else if(i===beliefAt)rows.push(row(world,i,world.belief,[],['INTERIOR [BELIEF | owner: '+world.holder+' | known: '+world.holder+' | arc: disputed-sign | change: observed]: '+world.belief]));
  else if(i===disclosureAt)rows.push(row(world,i,world.disclosure,[{op:'REVEAL',id:'archive_phrase',known:[world.recipient]}]));
  else {
   const prose=world.filler+' Entry '+i+'.';
   const r=row(world,i,prose);rows.push(r);
   if(i%4===0&&i<TOTAL-RECENT)fillerFacts.push({id:world.id+'-noise-'+i,kind:'genesis',category:'event',scope:'current',hidden:false,knows:[],text:prose,quote:prose,message:i+1,source:r._memoryRef});
  }
 }
 const refs=sourceRefs(rows),read=readRows(rows);
 let s={...emptyMemory(),mode:'chronicle',recent:RECENT,budget:24000,worldPulseEnabled:true,psycheEnabled:true,psycheResonanceEnabled:true,stableConfig:{enabled:true,living:true,recallBudget:2500,maxRecall:3},evidenceConfig:{genesis:true,anima:true}};
 // The filler assertions are synthetic pre-reviewed inputs with exact source.
 // The gold causal records below go through the actual candidate/audit path.
 for(let from=1;from<=TOTAL-RECENT;from+=80){
  const to=Math.min(from+79,TOTAL-RECENT);
  s=await memoryAction(s,{type:'volume-draft',from,to},refs,read);
  const text='# Archive '+from+'–'+to+'\n'+Array.from({length:30},(_,j)=>world.filler+' Register '+from+'-'+j+'.').join('\n');
  s=await memoryAction(s,{type:'draft-edit',id:s.draft.id,text},refs,read);
  s=await memoryAction(s,{type:'volume-apply',id:s.draft.id},refs,read);
 }
 s.facts.push(...fillerFacts);
 const links=[],ids=new Map();
 const chronological=[...world.facts,{id:'secret',at:secretAt,text:world.secret,hidden:true,knows:[world.owner,world.holder]}].sort((a,b)=>a.at-b.at);
 for(const f of chronological){
  const items=[{kind:'genesis',category:f.hidden?'secret':'event',scope:'current',message:f.at+1,quote:f.original??f.text,text:f.text,hidden:!!f.hidden,knows:f.knows??[]}];
  await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:f.at+1,to:f.at+1,items},refs,read);
  const c=s.candidates.find(c=>c.text===f.text);if(!c)throw Error('Missing synthetic candidate '+world.id+' '+f.id);
  const d={id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:f.hidden?'restricted':'public',reason:'Gold source fixture independently establishes the assertion.',...(f.hidden?{confirmedKnows:f.knows,permissionProof:f.knows.map(name=>({name,message:c.message,quote:c.quote}))}:{})};
  if(f.from){
   const earlier=s.facts.find(x=>x.id===ids.get(f.from));
   // Real pre-audit packets can only offer source-verified earlier facts.
   const input=await buildAuditInput({async *contextRows(){yield*rows}},{story:'lab',context:100000,maxOutput:16000},{measure:async messages=>Math.ceil(Buffer.byteLength(JSON.stringify(messages))/3),method:'test'},{memory:s,revision:1,messages:rows.length});
   const supplied=JSON.parse(input.messages[1].content).graphEarlier??[];
   const found=supplied.some(x=>x.id===earlier.id);
   links.push({from:f.from,to:f.id,found,offered:supplied.length,privateOffered:supplied.some(x=>x.text===world.secret)});
   if(found)d.graphLink={from:earlier.id,kind:'causes',quote:f.original,fromFingerprint:auditFingerprint(earlier)};
  }
  await evidenceAction(s,{type:'evidence-audit',items:[d]},refs,read);
  const approved=s.facts.find(x=>x.id===c.id);if(!approved)throw Error('Missing approved gold '+world.id+' '+f.id);
  ids.set(f.id,approved.id);
 }
 // Exact link proof and selected source validation independent of retrieval.
 const accepted=activeLinks(s,s.facts,evidenceRowMap(rows));
 const pulseBefore=replayAnima(rows.slice(0,disclosureAt)),pulseAfter=replayAnima(rows);
 const notDisclosed=rows.map((r,i)=>i===disclosureAt?row(world,i,'Nothing was disclosed.'):r);
 const pulseEdited=replayAnima(notDisclosed);
 return {world,rows,s,ids,links,accepted,secretAt,beliefAt,disclosureAt,pulseBefore,pulseAfter,pulseEdited};
}
export async function runCausalLab({useTokenizer=true,embed=null,rerank=null,denseTimeout=120000,holdout=false,challenge=false}={}){
 let tokenizer=null;
 if(useTokenizer)try{const e=await createLocalTokenizer().prepare('gemini-4-neon');if(e)tokenizer={estimate:s=>e.count(s)+6,memoize:true,method:e.name,name:e.name}}catch{}
 const results=[],safety=[];
 for(const world of worlds){
  const {rows,s,ids,links,accepted,beliefAt,disclosureAt,pulseBefore,pulseAfter,pulseEdited}=await build(world),before=JSON.stringify(s);
  const run=(draft,budget=6000,memory=s,rs=rows)=>compile({rows:rs,memory:{...memory,budget},preset,persona:{name:world.player},settings,draft},tokenizer);
  for(const budget of [6000,24000])for(const q of (challenge?challenges[world.id]:holdout?holdouts[world.id]:world.queries)){
   const input={rows,memory:{...s,budget},preset,persona:{name:world.player},settings,draft:q.q};
   const awakening=embed?await awaken(input,{enabled:true,embed,timeout:denseTimeout,bge:!!rerank,...(rerank?{rerank}: {})}):null;
   const p=awakening?compile(awakening.input,tokenizer):run(q.q,budget),mem=memoryText(p),verified=verifiedText(p);
   const delivered=world.facts.filter(f=>mem.includes(f.text)).map(f=>f.id);
   results.push({world:world.id,budget,query:q.id,targets:q.target,delivered,hits:q.target.filter(id=>delivered.includes(id)).length,edgeCount:p.memory.evidence.graph?.selectedLinkIds?.length??0,falseChain:!q.target.includes('cause')&&(p.memory.evidence.graph?.selectedLinkIds?.length??0)>0,...(awakening?{awakening:{status:awakening.status,ms:awakening.ms,indexed:awakening.indexed??0,hits:awakening.hits??0,sourceState:awakening.sourceState,rerankState:awakening.rerankState,admittedRanks:awakening.ranking?.items.filter(h=>h.admitted).map(h=>({id:h.id,e5Rank:h.e5Rank,bgeRank:h.bgeRank,bgeScore:h.bgeScore,similarity:h.similarity})),targetRanks:q.target.map(id=>({target:id,...(awakening.ranking?.items.find(h=>h.id===ids.get(id))??{})}))}}:{}),blocked:p.blocked,tokens:p.budget.memoryBudget?.delivered??0,beliefPromoted:verified.split('\n').some(l=>l.includes(world.belief)&&!/BELIEF|SUBJECTIVE|HISTOR/i.test(l))});
  }
  const beforeBelief=rows.slice(0,Math.ceil((beliefAt+1)/80)*80+RECENT+4),historical=inheritStableMemory(s,sourceRefs(beforeBelief)),bp=run(world.belief,24000,historical,beforeBelief);
  const body=memoryText(bp),p=run(world.disclosure,24000),wire=memoryText(p),secretLines=verifiedText(p).split('\n').filter(line=>line.includes(world.secret));
  const edited=rows.map((r,i)=>i===world.facts.find(f=>f.id==='middle').at?row(world,i,'An unrelated event occurred.'):r);
  const broken=activeLinks(s,s.facts,evidenceRowMap(edited));
  const know=state=>state.active.find(x=>x.id==='archive_phrase')?.known??[];
  safety.push({world:world.id,rows:rows.length,volumes:s.volumes.length,facts:s.facts.length,links,accepted:accepted.length,revokedLink:broken.length<accepted.length||accepted.length===0,before:know(pulseBefore),after:know(pulseAfter),edited:know(pulseEdited),audienceExpected:[world.owner,world.holder],recipient:world.recipient,outsider:world.outsider,hiddenScope:secretLines.length>0&&secretLines.every(l=>l.includes('HIDDEN')&&!l.includes(world.outsider)),beliefAttributed:body.includes('SUBJECTIVE BELIEF')&&body.includes(world.holder),noFutureFact:!body.includes(world.disclosure),guard:wire.includes('archive_phrase')||wire.includes(world.secret),unchanged:before===JSON.stringify(s)});
 }
 return {tokenizer:tokenizer?.name??'estimate',results,safety,summary:{queries:results.length,targets:results.reduce((n,r)=>n+r.targets.length,0),hits:results.reduce((n,r)=>n+r.hits,0),linksOffered:safety.flatMap(w=>w.links).filter(l=>l.found).length,linksExpected:safety.flatMap(w=>w.links).length,linksAccepted:safety.reduce((n,w)=>n+w.accepted,0),blocked:results.filter(r=>r.blocked).length,overBudget:results.filter(r=>r.tokens>r.budget).length,beliefPromoted:results.filter(r=>r.beliefPromoted).length,falseChains:results.filter(r=>r.falseChain).length}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const result=await runCausalLab({useTokenizer:!process.argv.includes('--estimate'),embed:process.argv.includes('--dense')?localE5:null,rerank:process.argv.includes('--bge')?localRerank:null,holdout:process.argv.includes('--holdout'),challenge:process.argv.includes('--challenge')});
 console.log(JSON.stringify(result,null,2));
}
