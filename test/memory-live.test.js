import test from 'node:test';
import assert from 'node:assert/strict';
import {splitLiveVolume} from '../public/memory-live.js';
test('live stream separates actual archive and progressive candidate appendix',()=>{
 assert.deepEqual(splitLiveVolume('First paragraph.'),{chronicle:'First paragraph.',candidates:null});
 assert.deepEqual(splitLiveVolume('First paragraph.\n<<<STARLIGHT_EVIDENCE_JSON>>>\n{"items":['),{chronicle:'First paragraph.',candidates:'{"items":['});
 assert.deepEqual(splitLiveVolume('Text\n<<<STARLIGHT_EVIDENCE_JSON>>>\n{"items":[]}\n<<<END_STARLIGHT_EVIDENCE_JSON>>>'),{chronicle:'Text',candidates:'{"items":[]}\n'});
});

import {memoryOperationStatus,memoryProgressText} from '../public/memory-live.js';
test('active memory operations override stale ready text until final save',()=>{
 const stored='Память готова.';const operation={text:memoryProgressText('audit','receiving',0)};
 assert.match(memoryOperationStatus({stored,busy:true,operation}).text,/В процессе.*ожидание первого символа/);assert.doesNotMatch(memoryOperationStatus({stored,busy:true,operation}).text,/готова/);
 assert.match(memoryOperationStatus({stored,busy:true,operation:{...operation,stopping:true}}).text,/Остановка/);
 assert.equal(memoryOperationStatus({stored,remote:{busy:true,text:'Аудит'}}).state,'running');
 assert.equal(memoryOperationStatus({stored,busy:true}).state,'running');
 assert.equal(memoryOperationStatus({stored,busy:false}).text,stored);
 assert.match(memoryOperationStatus({stored:'Осталось проверить 3 записи.',outcome:{state:'error',text:'Ошибка'}}).text,/Ошибка.*Осталось проверить/);
});

import {auditShortcutState} from '../public/memory-live.js';
test('quick audit button preserves count and becomes available again after each batch or error',()=>{
 assert.deepEqual(auditShortcutState(26),{label:'✧ Проверить память · осталось 26',disabled:false,running:false});
 assert.equal(auditShortcutState(26,{busy:true}).disabled,true);
 assert.equal(auditShortcutState(26,{busy:true}).running,true);
 assert.equal(auditShortcutState(12).disabled,false);
 assert.match(auditShortcutState(12).label,/12/);
 assert.equal(auditShortcutState(12,{blocked:true}).disabled,true);
 assert.deepEqual(auditShortcutState(0,{completed:true}),{label:'✓ Автоматическая проверка завершена',disabled:true,running:false});
});

import {memoryMetricsText} from '../public/memory-live.js';
test('live memory metrics distinguish provider-reported zero from unavailable counts and show request duration and limit',()=>{
 assert.equal(memoryMetricsText({maxOutput:16000,usage:{completion_tokens:1420,reasoning_tokens:0},elapsedMs:12340}),'Ответ '+(1420).toLocaleString('ru-RU')+' · '+(12.3).toLocaleString('ru-RU',{minimumFractionDigits:1,maximumFractionDigits:1})+' с · Лимит '+(16000).toLocaleString('ru-RU')+' · Рассуждения 0');
 assert.match(memoryMetricsText({maxOutput:16000,usage:null,elapsedMs:0}),/^Ответ — .*Рассуждения —$/);
 assert.equal(memoryMetricsText(null),'Ответ — · — · Лимит — · Рассуждения —');
 assert.match(memoryMetricsText({usage:{completion_tokens:8},maxOutput:16000,elapsedMs:500},1500),/Ответ 8 · 1,5 с/);
});

test('terminal Evidence result survives a subsequent transport failure; incomplete streams are not success',async()=>{
 const {readEvidenceResult}=await import('../public/memory-live.js'),enc=new TextEncoder(),events=[];
 let reads=0,cancelled=false,released=false;
 const reader={async read(){if(++reads>1)throw Error('socket lost');return {value:enc.encode('{"type":"progress"}\n{"type":"result","result":{"revision":2,"auditStatus":"deferred"}}\n'),done:false}},async cancel(){cancelled=true},releaseLock(){released=true}};
 assert.deepEqual(await readEvidenceResult(reader,e=>events.push(e.type)),{revision:2,auditStatus:'deferred'});
 assert.deepEqual(events,['progress']);assert.equal(reads,1);assert(cancelled&&released);
 const incomplete={async read(){return {done:true}},async cancel(){},releaseLock(){}};
 await assert.rejects(readEvidenceResult(incomplete),/без подтверждения/);
});
test('lost response recovery reads saved revision without replay and rejects a concurrent story switch',async()=>{
 const {recoverMemorySnapshot}=await import('../public/memory-live.js');
 const old={id:'s',revision:1},next={id:'s',revision:2};let current=old,reads=0,refreshes=0;
 const read=async()=>{reads++;return {data:{revision:2},jobState:{revision:2}}};
 const refresh=async expected=>{assert.equal(expected,old);refreshes++;current=next;return next};
 const result=await recoverMemorySnapshot(old,{read,refresh,current:()=>current});
 assert.equal(result.story,next);assert.equal(reads,2);assert.equal(refreshes,1);
 current={id:'other',revision:1};
 await assert.rejects(recoverMemorySnapshot(old,{read,refresh,current:()=>current}),/История изменилась/);assert.equal(refreshes,1);
 current=old;
 await assert.rejects(recoverMemorySnapshot(old,{read:async()=>({data:{revision:3}}),refresh,current:()=>current}),/обнови состояние/);
});

test('memory review pages are lazy, bounded, append-only and never duplicate or skip records',async()=>{
 const {mountMemoryPages}=await import('../public/memory-live.js');
 const doc={createElement:tag=>({tag,children:[],append(...xs){this.children.push(...xs)},setAttribute(){}})};
 const listeners=new Set(),host={ownerDocument:doc,open:false,children:[],append(...xs){this.children.push(...xs)},addEventListener(type,fn){listeners.add(fn)},removeEventListener(type,fn){listeners.delete(fn)}};
 const toggle=()=>{for(const fn of [...listeners])fn()};
 const records=Array.from({length:101},(_,id)=>({id})),rendered=[];
 mountMemoryPages(host,records,(r,page)=>{const editor={id:r.id,value:''};page.append(editor);rendered.push(editor)});
 const [body,status,more]=host.children;
 assert.equal(rendered.length,0);assert.equal(status.textContent,'Показано 0 из 101');
 host.open=true;toggle();assert.equal(rendered.length,40);assert.equal(more.hidden,false);
 rendered[0].value='unsaved';host.open=false;toggle();host.open=true;toggle();assert.equal(rendered.length,40);
 more.onclick();assert.equal(rendered.length,80);assert.equal(body.children[0].value,'unsaved');
 more.onclick();assert.equal(rendered.length,101);assert.equal(more.hidden,true);more.onclick();
 assert.deepEqual(rendered.map(x=>x.id),records.map(x=>x.id));assert.equal(status.textContent,'Показано 101 из 101');
});

test('paid attempt guard never evicts earlier failed ranges when a large backlog advances',async()=>{
 const {claimAutomaticAttempt,automaticAttemptSeen,nextAutomaticEvidence}=await import('../public/memory-live.js');
 const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
 for(let i=0;i<100;i++)assert.equal(claimAutomaticAttempt(storage,'story','extract:'+i),true);
 assert.equal(automaticAttemptSeen(storage,'story','extract:0'),true);
 assert.equal(claimAutomaticAttempt(storage,'story','extract:0'),false);
 assert.equal(nextAutomaticEvidence([{id:'old',attemptKey:'extract:0'},{id:'new',attemptKey:'extract:100'}],storage,'story',new Set()).id,'new');
 assert.equal(claimAutomaticAttempt(storage,'other','extract:0'),true);
 const full={getItem:storage.getItem,setItem(){throw Error('QuotaExceededError')}};
 assert.equal(claimAutomaticAttempt(full,'story','extract:100'),false);
 assert.equal(automaticAttemptSeen(storage,'story','extract:0'),true);
});

test('remote review pages reject stale revisions, mismatched counts and nonadvancing cursors',async()=>{
 const {validateMemoryPage}=await import('../public/memory-live.js'),scope={story:'s',revision:4,collection:'evidenceAuditLog',count:3,offset:0};
 const page={...scope,records:[{id:'a'},{id:'b'}],next:2};
 assert.equal(validateMemoryPage(page,scope),page);
 for(const bad of [{...page,revision:5},{...page,count:4},{...page,next:0},{...page,records:[],next:0},{...page,story:'other'}])assert.throws(()=>validateMemoryPage(bad,scope),/Некорректная/);
 const last={...scope,offset:2,records:[{id:'c'}],next:null};assert.equal(validateMemoryPage(last,{...scope,offset:2}),last);
});

import {backgroundChronicleAllowed} from '../public/memory-live.js';
test('nonmodal Chronicle requires explicit saved API consent and automatic preparation',()=>{
 assert.equal(backgroundChronicleAllowed(null),false);
 assert.equal(backgroundChronicleAllowed({autoPrepare:true}),false);
 assert.equal(backgroundChronicleAllowed({autoPrepare:true,askBeforeGeneration:true}),false);
 assert.equal(backgroundChronicleAllowed({autoPrepare:false,askBeforeGeneration:false}),false);
 assert.equal(backgroundChronicleAllowed({autoPrepare:true,askBeforeGeneration:false,autoGenerate:false}),false);
 assert.equal(backgroundChronicleAllowed({autoPrepare:true,askBeforeGeneration:false,autoGenerate:true}),true);
});

test('remote page rendering is atomic on partial failure and safe to retry',async()=>{
 const {mountRemoteMemoryPages}=await import('../public/memory-live.js');
 const node=tag=>({tag,children:[],append(...xs){for(const x of xs)if(x.tag==='fragment')this.children.push(...x.children);else this.children.push(x)},setAttribute(){}});
 const doc={createElement:node,createDocumentFragment:()=>node('fragment')};
 const host={...node('details'),ownerDocument:doc,open:false,addEventListener(){},removeEventListener(){}};
 const scope={story:'s',revision:4,collection:'evidenceAuditLog',count:3};let fail=true;const offsets=[];
 mountRemoteMemoryPages(host,scope,async offset=>{offsets.push(offset);return {...scope,offset,records:[{id:'a'},{id:'b'},{id:'c'}],next:null}},(r,root)=>{if(fail&&r.id==='b')throw Error('render failed');root.append(r)});
 const [body,status,more]=host.children;
 await more.onclick();assert.equal(body.children.length,0);assert.match(status.textContent,/render failed/);
 fail=false;await more.onclick();assert.deepEqual(body.children.map(r=>r.id),['a','b','c']);assert.equal(status.textContent,'Показано 3 из 3');assert.deepEqual(offsets,[0,0]);assert.equal(more.hidden,true);
});

import {memoryCheckpointAction} from '../public/memory-live.js';
test('interrupted epoch has a manual retry even without a single output symbol',()=>{
 const job={kind:'epoch',status:'interrupted',text:''};
 assert.deepEqual(memoryCheckpointAction(job),{control:'resume',label:'✦ Повторить генерацию эпохи'});
 assert.deepEqual(memoryCheckpointAction({...job,text:'Partial output'}),{control:'resume',label:'✦ Продолжить сжатие эпохи'});
 assert.equal(memoryCheckpointAction({...job,text:'Complete',status:'ready',finish:'STOP'}).control,'commit');
 assert.equal(memoryCheckpointAction({...job,text:'Incomplete',status:'ready',finish:'MAX_TOKENS'}).control,'resume');
 assert.equal(memoryCheckpointAction(job,{busy:true}),null);assert.equal(memoryCheckpointAction(job,{blocked:true}),null);assert.equal(memoryCheckpointAction({...job,orphan:true}),null);
 assert.equal(memoryCheckpointAction({...job,kind:'chronicle'}).label,'✦ Повторить генерацию тома');
});

import {sortQuarantineNewest} from '../public/memory-live.js';
test('quarantine is sorted by newest story message before pagination without mutating storage',()=>{
 const records=[{id:'old',message:2,createdAt:'2026-12-14'},{id:'new',message:216,createdAt:'2026-12-12'},{id:'unknown'},{id:'tie',message:216,createdAt:'2026-12-13'},...Array.from({length:50},(_,i)=>({id:'m'+i,message:i+3}))];
 const sorted=sortQuarantineNewest(records);
 assert.deepEqual(sorted.slice(0,3).map(x=>x.id),['tie','new','m49']);
 assert.deepEqual(sorted.slice(-2).map(x=>x.id),['old','unknown']);
 assert.equal(records[0].id,'old');assert.equal(sorted.length,records.length);
});

import {recoveryShortcutState} from '../public/memory-live.js';
test('recovery shortcut explicitly resumes the remaining archive pass and disables while busy',()=>{
 assert.deepEqual(recoveryShortcutState(51),{label:'✦ Продолжить проверку · 51',disabled:false,running:false});
 assert.deepEqual(recoveryShortcutState(56,{resume:false}),{label:'✦ Проверить карантин · 56',disabled:false,running:false});
 assert.equal(recoveryShortcutState(51,{busy:true}).disabled,true);
 assert.equal(recoveryShortcutState(51,{blocked:true}).disabled,true);
 assert.equal(recoveryShortcutState(0).disabled,true);
});

test('last extraction output is not presented as an active or pending audit',async()=>{
 const {memoryStreamPresentation}=await import('../public/memory-live.js');
 const done=memoryStreamPresentation({selected:'candidates',lastStage:'candidates',phase:'Извлечение завершено с замечаниями'});
 assert.match(done.summary,/Последний запрос.*Извлечение кандидатов/);
 assert.match(done.metricsPrefix,/Извлечение кандидатов/);
 assert.match(done.foot,/Запрос не выполняется/);
 const old=memoryStreamPresentation({active:'audit',selected:'candidates',lastStage:'audit',phase:'Аудит · ожидание'});
 assert.match(old.summary,/Живой поток.*Аудит/);
 assert.match(old.status,/Архив ответа.*не текущий этап/);
 assert.match(old.metricsPrefix,/Извлечение кандидатов/);
 const audit=memoryStreamPresentation({active:'audit',selected:'audit',phase:'Аудит · ожидание'});
 assert.match(audit.status,/Аудит · ожидание/);
 assert.match(audit.metricsPrefix,/Аудит/);
 const bundled=memoryStreamPresentation({active:'candidates',selected:'candidates',metricStage:'chronicle'});
 assert.match(bundled.metricsPrefix,/Сжатие тома/);
});

import {memoryExtractionPlans,extractionGroup,claimAutomaticAttempt} from '../public/memory-live.js';
test('Paid retries stay in the drawer and never mask a later unprocessed volume',()=>{
 const kv=new Map(),storage={getItem:k=>kv.get(k),setItem:(k,v)=>kv.set(k,v)};
 const retry={volume:'first',kind:'both',from:1,to:59,signature:'a',manualOnly:true};
 const fresh={volume:'second',kind:'both',from:60,to:79,signature:'b'};
 const queue=data=>memoryExtractionPlans(data,storage,'story');
 assert.equal(queue({evidenceAutoPlan:retry}).next,undefined);
 const mixed=queue({evidencePlans:[retry,fresh],evidenceAutoPlan:retry});
 assert.equal(mixed.next.volume,'second');assert.equal(mixed.plans.length,2);
 assert.equal(extractionGroup(mixed.plans,mixed.next).count,20);
 const key='extract:both:b';
 assert.equal(queue({evidencePlans:[fresh],autonomy:{blockedExtractionKeys:[key]}}).next,undefined);
 assert.ok(claimAutomaticAttempt(storage,'story',key));
 assert.equal(queue({evidencePlans:[fresh]}).next,undefined);
 assert.equal(fresh.manualOnly,undefined);
 assert.equal(memoryExtractionPlans({evidencePlans:[fresh]},storage,'other').next.signature,'b');
});
test('Fresh extraction cannot silently include an attempted range in the same volume',()=>{
 const v={volume:'v',kind:'both',from:1,to:2,signature:'a'};
 const rest={...v,from:5,to:12,signature:'b'};
 const group=last=>{
  const {plans,next}=memoryExtractionPlans({evidencePlans:[v,last]},{getItem:()=>null},'s');
  return extractionGroup(plans,next);
 };
 assert.equal(group(rest).count,10);
 assert.equal(group(rest).batchRecovery,true);
 const separate=group({...rest,manualOnly:true});
 assert.equal(separate.batchRecovery,false);assert.equal(separate.count,2);
 assert.deepEqual(separate.ranges.map(p=>p.signature),['a']);
});

test('live model label follows the selected stage, combined appendix and last actual request',async()=>{
 const {memoryModelText,createMemoryLive}=await import('../public/memory-live.js');
 assert.equal(memoryModelText({requestedModel:'gemini-neon'}),'Модель: gemini-neon');
 assert.equal(memoryModelText({requestedModel:'gemini-neon',providerModel:'gemini-carbon',done:true}),'Модель: gemini-neon · API сообщил: gemini-carbon');
 assert.match(memoryModelText({requestedModel:'gemini-neon',done:true}),/API не указал модель/);
 assert.equal(memoryModelText({legacyModel:'old-model'}),'Модель сохранённого запроса: old-model');
 const doc={createElement(tag){return {tag,children:[],style:{},hidden:false,isConnected:true,scrollHeight:0,scrollTop:0,clientHeight:100,append(...x){this.children.push(...x)},setAttribute(){}}}};
 const prior=globalThis.document;globalThis.document=doc;
 let live;
 try{
  live=createMemoryLive();const metrics=live.root.children[1],tabs=live.root.children[3].children;
  live.begin('chronicle','',true,'volume-model');assert.match(metrics.textContent,/Модель: volume-model/);
  live.text('chronicle','Narrative\n<<<STARLIGHT_EVIDENCE_JSON>>>\n{"items":[]}');
  assert.match(metrics.textContent,/Модель: volume-model/);
  live.metric('chronicle',{requestedModel:'volume-model',providerModel:'volume-reported',done:true});
  assert.match(metrics.textContent,/API сообщил: volume-reported/);
  live.begin('candidates','',false,'extract-model');assert.doesNotMatch(metrics.textContent,/volume-reported/);
  live.metric('candidates',{requestedModel:'extract-model',providerModel:'extract-reported',done:true});
  live.begin('audit','',false,'audit-model');assert.match(metrics.textContent,/Модель: audit-model/);assert.doesNotMatch(metrics.textContent,/extract-reported/);
  live.metric('audit',{requestedModel:'audit-model',providerModel:'audit-reported',done:true});
  tabs[2].onclick();assert.match(metrics.textContent,/Модель: extract-model · API сообщил: extract-reported/);assert.match(metrics.textContent,/Сейчас: Аудит · Модель: audit-model/);
  live.finish('Saved');assert.match(metrics.textContent,/Модель: audit-model · API сообщил: audit-reported/);
  assert.equal(live.root.open,false);
 }finally{live?.dispose();if(prior===undefined)delete globalThis.document;else globalThis.document=prior;}
});

 test('Chronicle live metrics distinguish an approximate input budget from API-reported output',()=>{
 const metric={inputEstimated:54912,inputLimit:73872,tokenizerMethod:'Approximate UTF-8 bytes / 3 + 6 per block; 10% reserve + 128',maxOutput:16000,elapsedMs:0};
 const text=memoryMetricsText(metric);assert.match(text,/Ответ —/);assert(text.includes('Вход ≈ '+(54912).toLocaleString('ru-RU')+' / '+(73872).toLocaleString('ru-RU')));assert.match(text,/Approximate UTF-8 bytes \/ 3/);
 });

test('reopened audit displays preparing before first symbol, streaming snapshot and actual end without a second run',async()=>{
 const {createMemoryLive}=await import('../public/memory-live.js');
 const prior=globalThis.document;globalThis.document={createElement(tag){return {tag,children:[],style:{},hidden:false,isConnected:true,scrollHeight:0,scrollTop:0,clientHeight:100,append(...x){this.children.push(...x)},setAttribute(){}}}};
 const live=createMemoryLive();try{
  const [summary,metrics,label,,output]=live.root.children;
  const snap=(runId,state,body={})=>({runId,evidence:{busy:true,stage:'audit',state,characters:body.text?.length??0,live:body}});
  live.syncRemoteAudit(snap('first','preparing',{requestedModel:'helium'}));
  assert.equal(live.root.hidden,false);assert.equal(live.root.open,true);assert.match(summary.textContent,/Живой поток · Аудит/);assert.match(label.textContent,/подготовка источников/);assert.match(metrics.textContent,/Модель: helium/);
  live.root.open=false;
  live.syncRemoteAudit(snap('first','waiting',{requestedModel:'helium',batch:{sent:2,pending:3,estimated:100,inputLimit:500,method:'fixture'}}));
  assert.equal(live.root.open,false);assert.match(label.textContent,/2 из 3 кандидатов/);
  live.syncRemoteAudit(snap('first','receiving',{text:'partial verdict',metrics:{requestedModel:'helium',providerModel:'other',elapsedMs:1200,maxOutput:8192,done:false}}));
  assert.equal(output.textContent,'partial verdict');assert.match(metrics.textContent,/API сообщил: other/);
  live.syncRemoteAudit({...snap('first','saving',{text:'partial verdict'}),stopping:true});assert.match(label.textContent,/остановка/);
  live.syncRemoteAudit({runId:null,evidence:{busy:false}});assert.match(summary.textContent,/Последний запрос · Аудит/);assert.match(label.textContent,/последний видимый фрагмент/);
  live.syncRemoteAudit(snap('second','preparing',{requestedModel:'new-model'}));assert.equal(live.root.open,true);assert.doesNotMatch(output.textContent,/partial verdict/);assert.match(metrics.textContent,/Модель: new-model/);assert.doesNotMatch(metrics.textContent,/other/);
 }finally{live.dispose();globalThis.document=prior}
});

 test('recovery queue count does not hide records already returned to quarantine',()=>{
 assert.equal(recoveryShortcutState(4,{quarantined:8}).label,'✦ Продолжить проверку · 4 · в карантине 8');
 assert.equal(recoveryShortcutState(8,{resume:false,quarantined:8}).label,'✦ Проверить карантин · 8');
 });
