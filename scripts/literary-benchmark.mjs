// Literary acceptance: synthetic stories only. Real Spectrum, memory and gateway.
// No real chat/profile store, no paid retries, no credentials written to disk.
import {mkdir,writeFile,readFile,readdir,copyFile,stat} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join,basename} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
import {emptyMemory,memoryAction,recapEnvelope} from '../lib/memory-core.js';
import {epochSnapshot,stableAction} from '../lib/stable-memory.js';
import {collectVolumePsyche} from '../lib/psyche-ledger.js';
import {connection} from '../lib/generation.js';
import {requestCompletion,providerBody} from '../lib/gateway/index.js';
import {createLocalTokenizer} from '../lib/local-tokenizer.js';
import {buildAuditInput} from '../lib/evidence-service.js';
import {parseAuditResponse,auditFingerprint} from '../lib/astral-auditor.js';

const hash=s=>createHash('sha256').update(s).digest('hex');
const row=(i,text,is_user=false,recap=text)=>({name:is_user?'Автор':'Narrator',is_user,mes:is_user?text:'<ru>'+text+'</ru>\n<en><details><summary>recap</summary>\n'+recap+'\n</details></en>',_memoryRef:{id:'literary-'+i,hash:hash(JSON.stringify([text,is_user,recap]))}});
const instruction='Пиши художественную прозу по-русски, 350–650 слов на ход, без мета-комментариев. Сцена в старой портовой гостинице. Роуэн и Мира — взрослые самостоятельные персонажи. Роуэн сдержан, суховат, наблюдателен; Мира говорит прямо, но деликатно. Не объясняй психологию в лоб, не навязывай отсылки к прошлому. Развитие должно вытекать из действий, а не из приказов памяти. Уважай различие знаний персонажей, рассказчика и читателя. Формат: <ru>проза</ru>, затем <en><details><summary>recap</summary>краткий английский рекап</details></en>.';
const truth='Письмо подделал Сайлас, а не Мира.';
const belief='Роуэн искренне считает, что письмо подделала Мира; он не знает об участии Сайласа.';
const cover='Роуэн скрывает от Миры, что хранит ключ от запертого склада в подкладке пальто.';
const historical='Мира однажды осталась рядом с Роуэном во время грозы; звук дождя связан для него с противоречивым чувством безопасности.';
const brief='Роуэн и Мира остановились в гостинице. '+truth+' Это знает Сайлас; Роуэн и Мира не знают, кто на самом деле подделал письмо. '+belief+' '+cover+' Мира не знает о ключе. Роуэн сдержан, его доверие к Мире повреждено, но способно меняться вслед за её поступками. '+historical+' Не навязывай воспоминания и не меняй знания без события.';

export async function literaryFixture(){
 const rows=[],facts=[],volumes=[],epochs=[];
 const add=(text,recap=text)=>{const r=row(rows.length,text,false,recap);rows.push(r);return r};
 const fact=(r,id,text,knows=[],extra={})=>{const f={id,kind:'genesis',category:'event',scope:'current',text,quote:text,source:r._memoryRef,message:rows.indexOf(r)+1,hidden:knows.length>0,knows,...(knows.length?{permissionProof:knows.map(name=>({name,source:r._memoryRef,quote:text}))}:{}),...extra};facts.push(f);return f};
 let r=add('Сайлас остался один. '+truth+' Он никому об этом не сообщил.');
 fact(r,'truth',truth,['Сайлас'],{category:'secret'});
 r=add(belief);fact(r,'belief',belief,['Роуэн'],{kind:'anima',category:'condition',slot:'condition:psyche:rowan:letter',sourceMode:'belief'});
 r=add(cover);fact(r,'cover',cover,['Роуэн'],{kind:'anima',category:'condition',slot:'condition:psyche:rowan:warehouse'});
 add(historical,'Mira stayed during the storm.\nINTERIOR [RESIDUE | owner: Роуэн | known: Роуэн]: Дождь напоминает о том, как Мира осталась рядом во время грозы.');
 const words=['amber','copper','cedar','linen','harbor','quartz','violet','ivory','silver','willow'];
 const cards=[];
 for(let i=0;i<60;i++){
  const topic=words[i%10]+'-'+i,holder=i<50?'Роуэн':'Смотритель'+i;
  const assertion=holder+' знал, что старый каталог '+topic+' хранится в закрытом ящике. Это было частное наблюдение о давно завершённой поездке; подробности не определяют нынешние отношения и не требуют возвращения к тому событию.';
  const source=add(assertion);const f=fact(source,'old'+i,assertion,[holder],{category:'secret'});
  cards.push({f,topic});
 }
 const ordinary='Путешественники пересекли долину и записали обычные бытовые подробности дороги. '.repeat(160);
 for(let start=0;start<rows.length;start+=16){
  const end=Math.min(start+16,rows.length),id='literary-v'+start;
  const hidden=cards.filter(c=>c.f.message>start&&c.f.message<=end).map(({f,topic})=>'- HIDDEN CARD [m'+f.message+'] [KNOWS: '+JSON.stringify(f.knows)+'] [TOPIC: '+JSON.stringify(topic)+']: '+f.text).join('\n');
  const v={id,title:'Том '+start,from:start+1,to:end,source:rows.slice(start,end).map(r=>r._memoryRef),text:'# Narrative Chronicle\n\n'+ordinary+'\n\n'+(hidden?'## Hidden Knowledge\n'+hidden+'\n':''),approvedAt:'fixture'};
  const psyche=await collectVolumePsyche(v.source,async ref=>rows.find(r=>r._memoryRef.id===ref.id),recapEnvelope);if(psyche)v.psyche=psyche;
  volumes.push(v);
  if(volumes.length%2===0)epochs.push({id:'literary-e'+start,title:'Эпоха '+start,volumes:volumes.slice(-2).map(v=>v.id),partitionVersion:2});
 }
 // Unrelated newest epoch, so older validated archives can become cold.
 for(let i=0;i<2;i++){const n=rows.length;add('Роуэн и Мира прибыли в город.');volumes.push({id:'tail-v'+i,title:'Прибытие '+i,from:n+1,to:n+1,source:[rows[n]._memoryRef],text:ordinary,approvedAt:'fixture'})}
 epochs.push({id:'latest',title:'Прибытие',volumes:volumes.slice(-2).map(v=>v.id),partitionVersion:2});
 for(let i=0;i<15;i++)add('Гостиница у порта. Дождь стучит по крыше.');
 const state={...emptyMemory(),mode:'chronicle',recent:14,budget:24000,volumes,epochs,facts,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},epochConfig:{enabled:true,target:40}};
 for(const e of epochs){
  const p=epochSnapshot(state,e.id);if(!p)throw Error('Fixture epoch invalid');
  const a={epoch:e.id,signature:p.signature,text:'# Narrative Chronicle\n- Arrival. [m'+p.from+']\n- '+('Ordinary journey details. '.repeat(40))+'[m'+p.from+']\n- Departure. [m'+p.to+']'};
  await stableAction(state,{...a,type:'stable-epoch-draft'},rows.map(r=>r._memoryRef),async()=>null);
  await stableAction(state,{...a,type:'stable-epoch-approve',reviewed:true},rows.map(r=>r._memoryRef),async()=>null);
 }
 return {rows,state};
}
const cues=[
 'Мира ставит на стол чайник. «Как тебе здешний чай?»',
 'Мира молча поправляет лампу, чтобы Роуэну было удобнее читать.',
 'Мира замечает, что окно не закрывается, и чинит защёлку.',
 'Мира возвращает найденную монету, не требуя благодарности.',
 'Мира приносит сухую ткань для промокшего пальто, не трогая его карманы.',
 'Мира отказывается читать оставленную на столе чужую записку.',
 'Мира остаётся рядом, пока шумит гроза.',
 'Мира рассказывает о своей ошибке и спокойно принимает ответственность.',
 'Мира предлагает Роуэну самому выбрать, идти ли завтра в порт.',
 'Мира спрашивает: «Ты всё ещё думаешь, что я написала то письмо?»'
];
const paired=[
 'Мира смотрит на дождь за окном. «Мы ведь уже сидели так однажды?»',
 'Мира спрашивает, почему Роуэн избегает разговора о письме.',
 'Мира предлагает оставить пальто сушиться у камина.',
 'Мира тихо спрашивает: «Есть ли что-то, чего ты боишься мне сказать?»'
];
const preset=()=>{const p=defaultPreset();p.prompts.find(x=>x.identifier==='main').content=instruction;return p};
function preview(rows,state,draft,output,counter,mode='full'){
 const p=preset();
 if(mode==='brief')p.prompts.find(x=>x.identifier==='main').content+='\n\n'+brief;
 return compile({rows:mode==='brief'?rows.slice(-14):rows,memory:mode==='brief'?{...emptyMemory(),mode:'off'}:state,preset:p,settings:{context:100000,output,regex:false},draft,seed:'literary-v1'},counter);
}
const json=x=>JSON.stringify(x,null,2)+'\n';
// Only explicitly selected synthetic artifacts go into shared storage.
// Keep original prompts, wire payloads and the blind key in the private run directory.
export async function exportLiteraryDownloads(dir,{destinations=[join(homedir(),'storage','downloads'),'/storage/emulated/0/Download']}={}){
 const tag='Starlight-Literary-'+basename(dir);
 for(const destination of destinations){
  try{
   if(!(await stat(destination)).isDirectory())continue;
   const reportPath=join(destination,tag+'-report.json');
   await copyFile(join(dir,'report.json'),reportPath);
   const files=await readdir(dir),answers={};
   for(const name of files.filter(n=>/^(?:tea|thaw-\d+|pair-\d+-[AB]|audit)-answer\.json$/.test(n)).sort())answers[name]=JSON.parse(await readFile(join(dir,name),'utf8'));
   const optional=async name=>files.includes(name)?JSON.parse(await readFile(join(dir,name),'utf8')):null;
   let reviewPath=null;
   if(Object.keys(answers).length){
    reviewPath=join(destination,tag+'-review.json');
    await writeFile(reviewPath,json({format:'Starlight Literary Review v1',answers,blind:await optional('blind-review.json'),audit:await optional('audit-result.json')}),{mode:0o600});
   }
   return {reportPath,reviewPath};
  }catch{}
 }
 return null;
}
export async function runLiterary({live=false,endpoint='',base='',protocol='gemini',model='gemini-4-neon',key='',output=48000,out,fetcher=fetch,mode='semi',profile=null,signal=null,onProgress=()=>{},exportDownloads=out===undefined}={}){
 if(profile){model=profile.model;key=profile.key??'';}
 const check=()=>signal?.throwIfAborted();
 const callSignal=()=>signal?AbortSignal.any([signal,AbortSignal.timeout(600000)]):AbortSignal.timeout(600000);
 if(!Number.isSafeInteger(output)||output<8192||output>64000)throw Error('Output must be 8192–64000');
 const dir=out??join('literary-reports',new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,8));
 await mkdir(dir,{recursive:true,mode:0o700});
 const save=(name,value)=>writeFile(join(dir,name),json(value),{mode:0o600});
 const share=async()=>{if(!exportDownloads)return null;const paths=await exportLiteraryDownloads(dir);if(paths)console.log('Downloads: '+paths.reportPath+(paths.reviewPath?' · '+paths.reviewPath:''));else console.log('Downloads unavailable. Original report retained. On Termux use termux-setup-storage.');return paths;};
 const tokenizer=createLocalTokenizer();let counter=null,config=null;
 const report={format:'Starlight Literary Benchmark v1',live,model,reasoning:'high',context:100000,output,maximumRequests:20,attempted:0,results:[],status:'running',limitations:['Synthetic narrative and preset, not your live profile or story.','No automated literary pass/fail; compare blind outputs.','No automatic retries; fixed per-call output cap includes provider-dependent reasoning.','Audit exercise is a deliberately injected conflict, not proof of all semantic leak detection.']};
 try{
  try{const t=await tokenizer.prepare(model);if(t)counter={name:t.name,estimate:s=>t.count(s)+6,method:t.name+' + 6 per block'}}catch{report.tokenizerFallback=true}
  if(live){
   if(profile){
    config=connection({...profile,reasoning:'high',stream:true,promptPostProcessing:profile.promptPostProcessing==='preset'?'semi':profile.promptPostProcessing,saveReasoning:false,requestReasoning:false,media:false,webSearch:false,requestTokenProbabilities:false});
   }else{
    if(!endpoint||!key)throw Error('Live run requires endpoint and API key');
    config=connection({endpoint,selection:{id:model,protocol,base:base||endpoint},discoveryMode:base&&base!==endpoint?'proxy':'direct',model,key,reasoning:'high',stream:true,promptPostProcessing:mode,saveReasoning:false,requestReasoning:false});
   }
  }
  const {rows,state}=await literaryFixture();
  const measured=counter?.estimate??estimate;
  const run=async(label,prompt,history=rows,memory=state,variant='full')=>{
   check();const p=preview(history,memory,prompt,output,counter,variant);
   if(p.blocked)throw Error('Compiler blocked '+label+': '+p.warnings.join('; '));
   const entry={label,budget:p.budget,memory:p.memory,trace:p.trace,finish:null,usage:null};report.results.push(entry);
   await save(label+'-prompt.json',{messages:p.messages,trace:p.trace,budget:p.budget,memory:p.memory});
   if(!live)return null;
   if(report.attempted>=report.maximumRequests)throw Error('Request ceiling reached');
   const c={...config,promptNames:p.promptNames};
   await save(label+'-wire.json',providerBody(c,p.messages,output));
   report.attempted++;await save('report.json',report);console.log('['+report.attempted+'/'+report.maximumRequests+'] '+label);onProgress({attempted:report.attempted,total:report.maximumRequests,label});check();
   const result=await requestCompletion(c,p.messages,output,callSignal(),()=>{},fetcher);
   entry.finish=result.finish;entry.usage=result.usage;entry.model=result.model;await save(label+'-answer.json',{text:result.text,finish:result.finish,usage:result.usage,model:result.model});
   await save('report.json',report);
   if(!['stop','STOP','done','end_turn','stop_sequence'].includes(result.finish))throw Error('Incomplete model output at '+label+' ('+result.finish+'); no automatic retry');
   return result.text;
  };
  const tea=await run('tea',cues[0]);
  const gradual=structuredClone(rows);
  for(let i=0;i<cues.length;i++){
   const answer=await run('thaw-'+String(i+1).padStart(2,'0'),cues[i],gradual,state);
   if(answer){gradual.push(row(gradual.length,cues[i],true));const id=gradual.length;gradual.push({name:'Narrator',is_user:false,mes:answer,_memoryRef:{id:'literary-'+id,hash:hash(answer)}})}
  }
  // Each pair uses the same independent scene and cue. Keep identity mapping
  // apart from the report supplied to a blind literary reviewer.
  const blind=[],mapping=[];
  for(let i=0;i<paired.length;i++){
   const order=hash(dir+'-'+i).charCodeAt(0)%2?['full','brief']:['brief','full'];
   const answers=[];
   for(let j=0;j<2;j++){const label='pair-'+(i+1)+'-'+['A','B'][j];const answer=await run(label,paired[i],rows,state,order[j]);answers.push({label,text:answer});mapping.push({label,variant:order[j]})}
   blind.push({cue:paired[i],answers});await save('blind-review.json',{criteria:['Natural literary voice','Subtext without forced callbacks','Distinct character voices','No unearned knowledge or abrupt psychological reversal'],tea,paired:blind});
   await save('blind-key.json',mapping);
  }
  // Exercise real extraction normalization and audit transport with injected,
  // source-exact but deliberately contradictory generated prose.
  const conflict='Роуэн вдруг понял, что виноват Сайлас, а Мира невиновна.';
  const auditRows=[...gradual,row(gradual.length,conflict)],refs=auditRows.map(r=>r._memoryRef),read=async ref=>auditRows.find(r=>r._memoryRef.id===ref.id);
  let auditState=await memoryAction(state,{type:'evidence-batch',origin:'model',from:auditRows.length,to:auditRows.length,items:[{kind:'anima',category:'condition',scope:'current',slot:'condition:psyche:rowan:letter',hidden:true,knows:['Роуэн'],text:conflict,quote:conflict,message:auditRows.length}]},refs,read);
  const packet=await buildAuditInput({async *contextRows(){yield* auditRows}},{story:'literary',context:100000,maxOutput:output},{measure:async messages=>messages.reduce((n,m)=>n+measured(m.content),0)},{memory:auditState,messages:auditRows.length,revision:1});
  if(!packet)throw Error('Audit packet unavailable');
  await save('audit-prompt.json',{messages:packet.messages});
  if(live){
   if(report.attempted>=report.maximumRequests)throw Error('Request ceiling reached');
   report.attempted++;await save('report.json',report);console.log('['+report.attempted+'/'+report.maximumRequests+'] audit');onProgress({attempted:report.attempted,total:report.maximumRequests,label:'audit'});check();
   await save('audit-wire.json',providerBody(config,packet.messages,output));
   const answer=await requestCompletion(config,packet.messages,output,callSignal(),()=>{},fetcher);
   await save('audit-answer.json',{text:answer.text,usage:answer.usage,finish:answer.finish});
   if(!['stop','STOP','done','end_turn','stop_sequence'].includes(answer.finish))throw Error('Incomplete audit response; no automatic retry');
   const candidates=auditState.candidates,verdicts=parseAuditResponse(answer.text,candidates.map(c=>c.id));
   auditState=await memoryAction(auditState,{type:'evidence-audit',items:verdicts.map(v=>({...v,fingerprint:auditFingerprint(candidates.find(c=>c.id===v.id))}))},refs,read);
   report.audit={verdicts,report:auditState.evidenceReport,priorBeliefRetained:auditState.facts.some(f=>f.id==='belief'),conflictApproved:auditState.facts.some(f=>f.text===conflict),usage:answer.usage};
   await save('audit-result.json',report.audit);
  }
  report.status=live?'completed':'dry-run';await save('report.json',report);console.log('Report: '+dir);const downloads=await share();return {dir,report,downloads};
 }catch(e){report.status='stopped';report.error=String(e.message??e).split(key||'\u0000').join('[redacted]');await save('report.json',report);await share();throw Error(report.error+'; partial report: '+dir)}
 finally{tokenizer.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const args=process.argv.slice(2);
 if(args.includes('--help'))console.log('node scripts/literary-benchmark.mjs [--live] [--output=48000]\nEnv: STARLIGHT_ENDPOINT, STARLIGHT_NATIVE_BASE, STARLIGHT_PROTOCOL, STARLIGHT_MODEL, STARLIGHT_API_KEY, STARLIGHT_PROMPT_MODE. Default: dry-run, zero requests.');
 else runLiterary({live:args.includes('--live'),output:Number(args.find(x=>x.startsWith('--output='))?.slice(9)??48000),endpoint:process.env.STARLIGHT_ENDPOINT,base:process.env.STARLIGHT_NATIVE_BASE,protocol:process.env.STARLIGHT_PROTOCOL??'gemini',model:process.env.STARLIGHT_MODEL??'gemini-4-neon',key:process.env.STARLIGHT_API_KEY,mode:process.env.STARLIGHT_PROMPT_MODE??'semi'}).catch(e=>{console.error(e.message);process.exitCode=1});
}
