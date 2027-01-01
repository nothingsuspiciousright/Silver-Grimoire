import {prepareStoryDiagnostic,zipStoryDiagnostic,swipeComparisonChunks} from './lib/story-diagnostic-export.js';
import {importArchive} from './lib/archive-import.js';
import {createAwakeningLifecycle,createAwakeningStatus} from './lib/awakening-models.js';
import {createQuickReplyStore} from './lib/quick-reply-store.js';
import {runScriptPreview} from './lib/stscript-service.js';
import {createScriptDialogs} from './lib/stscript-dialog.js';
import {createStoryScriptService} from './lib/stscript-story-service.js';
import {createBackupManager} from './lib/backup-manager.js';
import {createStarbridge,applyPendingStarbridge,pendingStarbridgeBrowser,ackStarbridgeBrowser,listStarbridgeRollbacks,restoreStarbridgeRollback} from './lib/starbridge.js';
import {createTavernTransfer,cleanTavernTransfers} from './lib/tavern-transfer.js';
import {scanMigration} from './lib/migration-scan.js';
import {migrationFolders} from './lib/migration-folders.js';
import {inspectUpdate,applyUpdate,assertExclusiveLauncher} from './lib/updater.js';
import {runningCommit} from './lib/running-build.js';
import {createLibrarySelection} from './lib/library-selection.js';
import {randomUUID,createHash} from 'node:crypto';
import {createDraftStore} from './lib/draft-store.js';
import {createLuminance} from './lib/luminance-store.js';
import {createMigrationSnapshot,migrationCapacity} from './lib/migration-copy.js';
import {join as joinPath} from 'node:path';
import {createLinguisticInstaller} from './lib/linguistic-installer.js';
import {createCredentials} from './lib/credentials.js';
import {runLiterary} from './scripts/literary-benchmark.mjs';
import {discoverModels,probeExplicitCache,probeSyntheticCache} from './lib/model-catalog.js';
import {modelHealth} from './lib/model-health.js';
import {createObservatory} from './lib/observatory.js';
import {createGeneration} from './lib/generation.js';
import {createStabilityTrace} from './lib/stability-trace.js';
import {termuxWakeLockStatus} from './lib/runtime-guard.js';
import {createGenerationJobs} from './lib/generation-jobs.js';
import {createGenerationReceipts} from './lib/generation-receipts.js';
import {createCorrespondence} from './lib/v-correspondence.js';
import {createRecoveryVault,recoverableInterruption} from './lib/recovery-vault.js';
import {createMemoryAuxiliary} from './lib/memory-auxiliary.js';
import {createSummaryService} from './lib/summary-service.js';
import {createChronicleService,completedChronicleJob} from './lib/chronicle-service.js';
import {createEvidenceService} from './lib/evidence-service.js';
import {createRoleplaySpectrum} from './lib/spectrum-store.js';
import {defaultPreset,chronicleInstructionPreview} from './lib/spectrum-core.js';
import {createIsolatedTokenizer} from './lib/isolated-runtime.js';
import {createDemoSeeder} from './lib/demo-seed.js';
import {createIdentity,pngCard} from './lib/identity-store.js';
import {createNarrative} from './lib/narrative-store.js';
import {createSceneFinder} from './lib/scene-finder.js';
import {Readable} from 'node:stream';
import {createServer} from 'node:http';
import {waitForProvider} from './lib/gateway/provider-wait.js';
import {spawn} from 'node:child_process';
import {browserLaunch} from './lib/browser-launch.js';
import {readFile} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {fileURLToPath} from 'node:url';
import {createLibrary,LibraryError,MAX_BYTES} from './lib/library-store.js';
import {routes,assertPublicAssets} from './lib/public-assets.js';
import {writeGenerationFrame} from './lib/generation-stream-output.js';
import {writeDiagnosticConsole,writeDiagnosticError} from './lib/console-output.js';
import {createRequestActivity,activeOperationMessage} from './lib/request-activity.js';
// Fail before listening, including during an isolated Updater candidate check.
await assertPublicAssets();
const port=Number(process.env.PORT||8787);
const selection=await createLibrarySelection(process.env.STARLIGHT_DATA||fileURLToPath(new URL('./.starlight-data/',import.meta.url)));
const ignoreSelection=process.env.STARLIGHT_LIBRARY_BASE_ONLY==='1';
if(!ignoreSelection)await applyPendingStarbridge(selection.base);
let selected;try{selected=await selection.current({ignore:ignoreSelection})}catch(e){console.error('Active library unavailable. Preserve the data directories; launch once with STARLIGHT_LIBRARY_BASE_ONLY=1 to recover selection.');throw e}
const root=selected.root;
const quickReplies=createQuickReplyStore(root);
const backups=createBackupManager(selection,root);
const drafts=createDraftStore(root),draftScope=createHash('sha256').update(root).digest('hex');
const library=createLibrary(root),identity=createIdentity(root),narrative=createNarrative(root,library,identity);
let archiveBusy=false,archiveProgress=null;
let tavernTransfer=null;
let activeRequests=0,updating=false,checking=false,restarting=false,literaryRunning=false,sceneIndexRequests=0,sceneIndexReady=false;
const sceneFinder=createSceneFinder(narrative,root,{canRun:()=>sceneIndexReady&&sceneIndexRequests===0&&activeRequests===0&&!updating&&!checking&&!archiveBusy&&!restarting}),luminance=createLuminance(root,narrative);
const credentials=createCredentials(selection.base,{legacyRoots:[root]});
// Local model services follow the persisted shared switch, not story revisions.
const awakeningReadiness=createAwakeningStatus();
const awakeningLifecycle=createAwakeningLifecycle({invalidate:()=>awakeningReadiness.invalidate(),log:writeDiagnosticConsole});
let spectrum=null;
function syncAwakening(settings){return awakeningLifecycle.sync(settings?.awakeningEnabled??(process.env.STARLIGHT_AWAKENING==='1'))}
process.once('exit',()=>awakeningLifecycle.forceStop());
for(const [signal,code] of [['SIGINT',130],['SIGTERM',143]])process.once(signal,()=>{
 sceneIndexReady=false;const retirement=awakeningLifecycle.close();
 const deadline=setTimeout(()=>process.exit(code),1500);deadline.unref();
 Promise.allSettled([retirement,sceneFinder.flushBackground?.(),tavernTransfer?.close()]).finally(()=>{clearTimeout(deadline);process.exit(code)});
});
try{await syncAwakening((await narrative.chronicleSettings.get()).settings)}catch{/* optional local services must not prevent startup */}
spectrum=createRoleplaySpectrum(root,narrative,identity);
const scriptDialogs=createScriptDialogs();
const runStoryScript=createStoryScriptService(narrative,identity,spectrum.variableStore,quickReplies,runScriptPreview,spectrum);
let promptCounting=null;
async function stopPromptCount(){
 const job=promptCounting;if(!job)return true;
 job.controller.abort(new Error('Token count interrupted by generation'));
 let exited=await job.done;
 if(exited===false){try{exited=await job.tokenizer.close()}catch{exited=false}}
 if(exited!==false&&promptCounting===job)promptCounting=null;
 return exited!==false;
}
const linguisticInstaller=createLinguisticInstaller({onInstalled:()=>spectrum.resetLinguistics()});
const observatory=createObservatory(root);
function resumeOptionalIndexes(){sceneFinder.resumeBackground?.();}
const generationJobs=createGenerationJobs(),generationReceipts=createGenerationReceipts(selection.base);
const recoveryVault=createRecoveryVault(root,narrative,{reserveRestore:generationJobs.reserveRestore,onWarning:()=>writeDiagnosticError('[Starlight · Recovery Vault] Checkpoint write failed')});
const generate=createGeneration(narrative,spectrum,identity,waitForProvider,observatory,writeDiagnosticConsole,recoveryVault);
const replyToLetter=createCorrespondence(waitForProvider);
const generateMemory=createMemoryAuxiliary(narrative,observatory);
const summaries=createSummaryService(root,narrative,identity,observatory);
const memoryOperationLocks=new Set();
const chronicles=createChronicleService(root,narrative,observatory,fetch,memoryOperationLocks,spectrum);
// A Chronicle subscriber is not the owner of the paid request. Keep only
// per-run cancellation handles here; checkpoints remain in ChronicleService.
const chronicleRuns=new Map(),chronicleCancelled=new Map();
// The owned audit already outlives its initiating response. Keep only the
// latest display events until that exact run exits; no new job, disk write,
// or periodic server work is introduced by an observer reopening a panel.
function retainAuditLive(run,event){
 const live=run.live;if(!live)return;
 if(event.type==='text'&&event.stage==='audit'&&typeof event.text==='string')live.text=event.text.slice(0,200000);
 if(event.type==='metrics'&&event.stage==='audit'){live.metrics=event.metrics;live.metricAt=performance.now()}
 if(event.type==='audit-batch')live.batch={sent:event.sent,pending:event.pending,estimated:event.estimated,inputLimit:event.inputLimit,method:event.method};
}
function auditLiveSnapshot(run){
 const {text='',metrics=null,metricAt,batch=null,requestedModel=null}=run.live??{};
 return {text,requestedModel,batch,metrics:metrics?{...metrics,elapsedMs:metrics.elapsedMs+(!metrics.done&&Number.isFinite(metricAt)?Math.max(0,Math.round(performance.now()-metricAt)):0)}:null};
}
const validChronicleRun=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
function stopChronicleRun(story,runId){
 if(!validChronicleRun(story)||!validChronicleRun(runId))throw new LibraryError('Invalid Chronicle run',400);
 const run=chronicleRuns.get(story);
 if(run?.id===runId){run.controller.abort(new Error('Chronicle stopped'));return {stopping:true}}
 chronicleCancelled.set(story+':'+runId,true);
 while(chronicleCancelled.size>64)chronicleCancelled.delete(chronicleCancelled.keys().next().value);
 return {stopping:false};
}
const extractEvidence=createEvidenceService(narrative,observatory,fetch,memoryOperationLocks,root,spectrum);
const seedDemo=createDemoSeeder(library,identity,narrative);
const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value))};
const project=fileURLToPath(new URL('./',import.meta.url)),instance=randomUUID();
const version=JSON.parse(await readFile(new URL('./package.json',import.meta.url),'utf8')).version,buildCommit=await runningCommit(project);
const supervisorPid=Number(process.env.STARLIGHT_SUPERVISOR_PID),supervisorSession=process.env.STARLIGHT_SUPERVISOR_SESSION;
const supervised=!!supervisorSession&&supervisorPid===process.ppid;
const starbridge=createStarbridge(selection.base,{version});
const requestActivity=createRequestActivity(),stability=createStabilityTrace();
await cleanTavernTransfers(selection.base).catch(()=>{});
tavernTransfer=createTavernTransfer(selection.base,{allowLoopback:process.env.STARLIGHT_TEST_FIXTURES==='1',canReceive:()=>!updating&&!checking&&!restarting,beginActivity:()=>{activeRequests++;const activity=requestActivity.begin('POST','/api/migration/tavern/transfer');return {finish(){activeRequests--;activity.finish()}}}});
function restartUpdatedServer(){
 if(restarting)return;restarting=true;sceneIndexReady=false;let modelsRetired=false;
 const retirement=awakeningLifecycle.close().then(ok=>{modelsRetired=ok!==false});
 function finish(){
  if(!modelsRetired)writeDiagnosticError('✧ Awakening · restart paused until owned local models exit');
  process.exit(modelsRetired?75:1);
 }
 server.close(()=>{Promise.allSettled([retirement,sceneFinder.flushBackground?.(),tavernTransfer?.close()]).finally(finish)});
 setTimeout(finish,8000).unref();
}
const server=createServer(async(req,res)=>{
    const host=req.headers.host;if(!['127.0.0.1:'+port,'localhost:'+port].includes(host)){json(res,403,{error:'Localhost only'});return}
    const url=new URL(req.url,'http://'+host);
    // Opt-in liveness signal is deliberately outside index scheduling, work
    // accounting and maintenance admission. No file, model or library work.
    if(url.pathname==='/api/diagnostics/pulse'){
     if(req.method!=='GET'||req.headers['x-starlight-import']!=='1'){json(res,403,{error:'Local same-origin request required'});return}
     if(req.headers['x-starlight-instance']!==instance){json(res,409,{code:'STALE_LIBRARY_SESSION',error:'Библиотека или сервер изменились. Сохрани черновик отдельно и обнови страницу.'});return}
     stability.pulse();res.writeHead(204,{'Cache-Control':'no-store'});res.end();return;
    }
    // Foreground HTTP work always wins over optional derived index maintenance.
    sceneIndexRequests++;sceneFinder.pauseBackground?.();let sceneIndexFinished=false;
    const finishSceneIndexRequest=()=>{if(sceneIndexFinished)return;sceneIndexFinished=true;sceneIndexRequests--;if(!sceneIndexRequests)resumeOptionalIndexes();};
    res.once('finish',finishSceneIndexRequest);res.once('close',finishSceneIndexRequest);
    // Maintenance requires any pre-admission derived-cache write to settle.
    if(req.method==='POST'&&/^(?:\/api\/(?:backup|starbridge|migration)\/)/.test(url.pathname))await sceneFinder.waitForBackground?.();
    // Browser documents pin their server instance at HTML load. A stale tab
    // must not read or mutate a different library after a supervised restart.
    const browserFetch=req.headers['sec-fetch-dest']==='empty'||['cors','same-origin'].includes(req.headers['sec-fetch-mode']);
    const historyDownload=req.method==='GET'&&/^\/api\/stories\/[a-f0-9]{32}\/history-export$/.test(url.pathname);
    const swipeDownload=req.method==='GET'&&url.pathname==='/api/memory-swipe-comparison'&&url.searchParams.get('format')==='zip';
    const directDownload=historyDownload||swipeDownload;
    const suppliedInstance=req.headers['x-starlight-instance']??(directDownload?url.searchParams.get('instance'):null);
    const restartProbe=req.method==='GET'&&['/api/update/status','/api/migration/libraries','/api/starbridge/download'].includes(url.pathname);
    if(url.pathname.startsWith('/api/')&&!restartProbe&&
       (req.headers['x-starlight-instance']!==undefined||browserFetch||directDownload)&&suppliedInstance!==instance){
      json(res,409,{code:'STALE_LIBRARY_SESSION',error:'Библиотека или сервер изменились. Сохрани черновик отдельно и обнови страницу.'});return;
    }
    if(url.pathname.startsWith('/api/migration/tavern/')){
     try{
      if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      const action=url.pathname.split('/').at(-1);
      if(req.method==='GET'&&action==='status'){json(res,200,tavernTransfer.status());return}
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>4096)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      const b=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(b?.consent!==true)throw new LibraryError('Подтверди действие',403);
      if(updating||restarting||checking)throw new LibraryError('Дождись завершения текущей операции',409);
      if(action==='start'){json(res,200,await tavernTransfer.start(typeof b.address==='string'?b.address.trim():''));return}
      if(action==='cancel'){json(res,200,await tavernTransfer.cancel());return}
      if(action==='commit'){if(activeRequests||requestActivity.summary().blocking.length)throw new LibraryError('Заверши генерацию и сохранение перед импортом',409);json(res,200,await tavernTransfer.commit(b.fingerprint));return}
      throw new LibraryError('Unknown Tavern transfer operation',404);
     }catch(e){if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:400,{error:e instanceof LibraryError?e.message:'Перенос не завершён; текущая библиотека не изменена.'})}return;
    }
    if(url.pathname.startsWith('/api/starbridge/')){
     try{
      const action=url.pathname.split('/').at(-1);
      if(req.method==='GET'&&action==='download'){await starbridge.download(res,url.searchParams.get('ticket'),req.headers.range);return}
      if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      if(req.method==='GET'&&action==='pending'){json(res,200,await pendingStarbridgeBrowser(selection.base));return}
      if(req.method==='GET'&&action==='rollbacks'){json(res,200,await listStarbridgeRollbacks(selection.base));return}
      if(req.method!=='POST'||req.headers.origin!=='http://'+host)throw new LibraryError('Local same-origin request required',403);
      if(action!=='ack'&&(updating||checking||activeRequests))throw new LibraryError('Заверши генерацию и другие операции перед переездом',409);
      if(action==='upload'){
       if(req.headers['content-type']!=='application/octet-stream'||!supervised||ignoreSelection)throw new LibraryError('Запусти Звёздочку через npm start для переезда',409);
       updating=true;try{await assertExclusiveLauncher(project,supervisorSession,supervisorPid);const result=await starbridge.receiveFile(req,req.headers['x-starbridge-key'],req.headers['x-starbridge-ticket']);res.once('finish',restartUpdatedServer);res.once('close',restartUpdatedServer);if(!res.destroyed)json(res,200,result);else restartUpdatedServer()}catch(e){updating=false;throw e}return;
      }
      if(req.headers['content-type']!=='application/json')throw new LibraryError('JSON required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>24*1024**2)throw new LibraryError('Настройки слишком большие',413);chunks.push(chunk)}
      let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(action==='ack'){json(res,200,await ackStarbridgeBrowser(selection.base,b.id));return}
      if(b?.consent!==true)throw new LibraryError('Подтверди переезд',403);
      if(updating||checking||activeRequests)throw new LibraryError('Заверши генерацию и другие операции перед переездом',409);
      if(action==='cancel'){await starbridge.closeOffer();json(res,200,{ok:true});return}
      if(action==='prepare'||action==='prepare-receive'||action==='receive'||action==='rollback'){
       if(action!=='prepare'&&(!supervised||ignoreSelection))throw new LibraryError('Запусти Звёздочку через npm start для переезда',409);
       updating=true;try{
        if(supervised)await assertExclusiveLauncher(project,supervisorSession,supervisorPid);
        if(action==='prepare'){const result=await starbridge.prepare(b.browser,{network:b.network===true,address:typeof b.address==='string'?b.address.trim():''});json(res,200,result);updating=false;return}
        if(action==='prepare-receive'){const result=await starbridge.prepareReceive(b.browser);json(res,200,result);updating=false;return}
        const result=action==='rollback'?await restoreStarbridgeRollback(selection.base,b.id,b.browser):await starbridge.receiveNetwork(b.code,b.ticket);res.once('finish',restartUpdatedServer);res.once('close',restartUpdatedServer);if(!res.destroyed)json(res,200,result);else restartUpdatedServer();
       }catch(e){updating=false;throw e}return;
      }
      throw new LibraryError('Unknown Starbridge operation',404);
     }catch(e){if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:409,{error:e instanceof LibraryError?e.message:'Переезд не завершён. Проверь свободное место, код и сеть; исходные данные сохранены.'});else if(!res.destroyed)res.destroy()}return;
    }
    if(['/api/backup/list','/api/backup/create','/api/backup/verify','/api/backup/restore'].includes(url.pathname)){
     try{
      if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      if(updating||checking)throw new LibraryError('Другая операция выполняется',409);
      if(url.pathname.endsWith('/list')){if(req.method!=='GET')throw new LibraryError('GET required',405);json(res,200,{...await backups.list(),active:selected.id});return}
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>4096)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(b?.consent!==true||b.expected!==selected.id)throw new LibraryError('Обнови страницу и подтверди действие',409);
      if(updating||checking||activeRequests)throw new LibraryError('Заверши генерацию, импорт и сохранение перед резервной копией',409);
      updating=true;
      try{
       if(supervised)await assertExclusiveLauncher(project,supervisorSession,supervisorPid);
       const action=url.pathname.split('/').at(-1);const result=action==='create'?await backups.create():action==='verify'?await backups.verify(b.id):await (async()=>{await narrative.invalidateRecentCache();try{return await backups.restore(b.id)}finally{await narrative.invalidateRecentCache()}})();if(!res.destroyed)json(res,200,result);
      }finally{updating=false}
     }catch(e){if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:409,{error:e instanceof LibraryError?e.message:'Операция не завершена: проверь свободное место, целостность копии и отсутствие параллельных записей. Активная библиотека не заменена.'})}return;
    }
    if(url.pathname==='/api/migration/libraries'||url.pathname==='/api/migration/select'){
     try{
      if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      if(url.pathname.endsWith('/libraries')){if(req.method!=='GET')throw new LibraryError('GET required',405);json(res,200,{...await selection.list(),active:selected.id,instance,supervised:supervised&&!ignoreSelection,restarting});return}
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>4096)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!supervised||ignoreSelection)throw new LibraryError('Start Starlight using npm start or the updated BAT, without recovery override',409);
      if(b?.consent!==true||b.instance!==instance||b.expected!==selected.id)throw new LibraryError('Refresh and confirm library switch',409);
      if(updating||checking||activeRequests)throw new LibraryError('Finish generation, imports or saves and retry',409);
      updating=true;
      try{await assertExclusiveLauncher(project,supervisorSession,supervisorPid);const next=await selection.select(b.target,b.expected);res.once('finish',restartUpdatedServer);res.once('close',restartUpdatedServer);if(!res.destroyed)json(res,200,{active:next.id,instance,restarting:true});else restartUpdatedServer()}catch(e){updating=false;throw e}
     }catch(e){if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError||e.public?e.status:500,{error:e instanceof LibraryError||e.public?e.message:'Library switch unavailable; originals unchanged'})}return;
    }
    if(url.pathname==='/api/update/status'||url.pathname==='/api/update/check'||url.pathname==='/api/update/apply'){
     try{
      if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      if(url.pathname.endsWith('/status')){
       if(req.method!=='GET')throw new LibraryError('GET required',405);
       json(res,200,{instance,version,runningCommit:buildCommit,supervised,updating,operations:requestActivity.summary()});return;
      }
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>4096)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(url.pathname.endsWith('/check')){
       if(updating||checking)throw new LibraryError('Update operation already running',409);
       const controller=new AbortController(),closed=()=>{if(!res.writableEnded)controller.abort()};
       res.once('close',closed);const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(45000)]);
       checking=true;observatory.cancelPrecision();
       try{
        if(res.destroyed)closed();signal.throwIfAborted();
        // This only inspects/fetches Git metadata. Derived library shards
        // live separately and cannot change the checkout; don't wait for
        // an interrupted index write to report whether an update exists.
        const checked=await inspectUpdate(project,{fetchRemote:true,signal});
        signal.throwIfAborted();if(!res.destroyed)json(res,200,{...checked,version,instance,runningCommit:buildCommit,supervised,operations:requestActivity.summary()});
       }finally{res.removeListener('close',closed);checking=false}return;
      }
      observatory.cancelPrecision();await sceneFinder.waitForBackground?.();
      if(updating||checking)throw new LibraryError('Update operation already running',409);
      if(!supervised)throw new LibraryError('Start Starlight using npm start or the updated BAT launcher',409);
      if(b?.consent!==true)throw new LibraryError('Explicit update confirmation required');
      const blocked=requestActivity.summary().blocking;
      if(blocked.length)throw new LibraryError(activeOperationMessage(blocked),409);
      // Lock admission before cancelling exact read-only searches, then let
      // their handlers settle. Passive catalog/static reads are not saves.
      updating=true;
      try{
       if(!await requestActivity.cancelSearches())throw new LibraryError('Останавливаю поиск по историям. Повтори обновление через несколько секунд.',409);
       const value=await applyUpdate(project,{expected:b.expected,target:b.target,session:supervisorSession,pid:supervisorPid});
       const restart=()=>{if(!restarting)restartUpdatedServer()};
       res.once('finish',restart);res.once('close',restart);
       if(!res.destroyed)json(res,200,{...value,instance,restarting:true});else restart();
      }catch(e){updating=false;throw e}
     }catch(e){if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:e.public?e.status:500,{error:e instanceof LibraryError||e.public?e.message:'Update unavailable; no forced reset performed'})}return;
    }
    if(url.pathname==='/api/diagnostics/stability'){
     if(req.method!=='GET'||req.headers['x-starlight-import']!=='1'){json(res,403,{error:'Local same-origin request required'});return}
     json(res,200,{instance,runningCommit:buildCommit,termuxWakeLock:termuxWakeLockStatus(),...stability.report()});return;
    }
    if(updating){json(res,503,{error:'Starlight is updating; retry after restart'});return}
    activeRequests++;
    const activity=requestActivity.begin(req.method,url.pathname,{staticAsset:routes.has(url.pathname)}),flight=stability.begin(url.pathname);
    if(activity.controller){const cancel=()=>{if(!req.complete)req.destroy()};activity.controller.signal.addEventListener('abort',cancel,{once:true})}
    try{
    if(url.pathname==='/api/migration/audit'){
     const controller=new AbortController();let timer;
     try{
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>4096)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      const b=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(b?.consent!==true)throw new LibraryError('Explicit audit consent required');
      res.on('close',()=>controller.abort());timer=setTimeout(()=>controller.abort(),3600000);
      res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.flushHeaders();
      let last=0;const emit=x=>{if(!res.destroyed&&!res.writableEnded)res.write(JSON.stringify(x)+'\n')};
      const value=await selection.audit(b.id,{signal:controller.signal,progress:x=>{if(Date.now()-last>=250||x.done===x.total){last=Date.now();emit(x)}}});emit({phase:'ready',value});if(!res.destroyed)res.end();
     }catch(e){if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:400,{error:'Audit unavailable'});else if(!res.destroyed&&!res.writableEnded)res.end(JSON.stringify({phase:'error',detail:controller.signal.aborted?'Audit cancelled':'Archive integrity check failed'})+'\n')}
     finally{clearTimeout(timer)}return;
    }
    if(url.pathname==='/api/migration/folders'){
     try{
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>8192)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(b?.consent!==true)throw new LibraryError('Explicit folder browsing consent required',403);
      json(res,200,await migrationFolders({path:b.path??'',project}));
     }catch(e){if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Folder unavailable'})}return;
    }
    if(url.pathname==='/api/migration/browser'){
     try{
      if(req.method!=='GET'||req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      let value;try{value=JSON.parse(await readFile(joinPath(root,'migration-browser.json'),'utf8'))}catch(e){if(e.code==='ENOENT')throw new LibraryError('No migrated browser data in this library',404);throw e}
      json(res,200,value);
     }catch(e){json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Migration browser data unavailable'})}return;
    }
    if(url.pathname==='/api/migration/snapshot'){
     const controller=new AbortController();let timer;
     try{
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>8192)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!b||b.consent!==true)throw new LibraryError('Explicit snapshot consent required');
      res.on('close',()=>controller.abort());timer=setTimeout(()=>controller.abort(),3600000);
      res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.flushHeaders();
      const emit=x=>{if(!res.destroyed&&!res.writableEnded)res.write(JSON.stringify(x)+'\n')};
      const value=await createMigrationSnapshot(selection.base,{source:b.source,profileName:b.profileName,fingerprint:b.fingerprint,signal:controller.signal,progress:emit,lazy:b.lazy===true});
      emit({phase:'ready',value});if(!res.destroyed)res.end();
     }catch(e){if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Migration failed'});else if(!res.destroyed&&!res.writableEnded){res.write(JSON.stringify({phase:'error',detail:controller.signal.aborted?'Migration cancelled or timed out':e instanceof LibraryError?e.message:'Migration failed; no snapshot published'})+'\n');res.end()}}
     finally{clearTimeout(timer)}return;
    }
    if(url.pathname==='/api/migration/scan'){
     const controller=new AbortController();let timer;
     try{
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>8192)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!b||b.consent!==true)throw new LibraryError('Explicit scan consent required');
      res.on('close',()=>controller.abort());timer=setTimeout(()=>controller.abort(),b.validate===true?1800000:30000);
      const streaming=b.validate===true&&b.stream===true;
      const emit=x=>{if(!res.destroyed&&!res.writableEnded)res.write(JSON.stringify(x)+'\n')};
      if(streaming){res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.flushHeaders()}
      const v=await scanMigration(b.source,{profileName:b.profileName,signal:controller.signal,validate:b.validate===true,manifestLimits:{progress:streaming?emit:()=>{}}});
      if(v.validation)v.validation.capacity=await migrationCapacity(selection.base,v.validation,{lazy:true});
      if(!res.destroyed){if(streaming){emit({phase:'ready',value:v});res.end()}else json(res,200,v)}
     }catch(e){
      if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Source scan failed or timed out'});
      else if(!res.destroyed&&!res.writableEnded){res.write(JSON.stringify({phase:'error',detail:controller.signal.aborted?'Scan cancelled or timed out':e instanceof LibraryError?e.message:'Source scan failed'})+'\n');res.end()}
     }finally{clearTimeout(timer)}return;
    }
    if(url.pathname==='/api/linguistic-pack'){
     const controller=new AbortController();let timer;
     try{
      if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      if(req.method==='GET'){json(res,200,await linguisticInstaller.status({refresh:url.searchParams.get('refresh')==='1'}));return}
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>8192)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!b||b.consent!==true||!['download','local'].includes(b.mode))throw new LibraryError('Explicit dictionary installation consent required');
      if((await linguisticInstaller.status()).running)throw new LibraryError('Dictionary installation already running',409);
      res.on('close',()=>controller.abort());timer=setTimeout(()=>controller.abort(),900000);
      res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.flushHeaders();
      const emit=x=>{if(!res.destroyed&&!res.writableEnded)res.write(JSON.stringify(x)+'\n')};
      await linguisticInstaller.install({mode:b.mode,source:b.source,signal:controller.signal,progress:emit});
      if(!res.destroyed)res.end();
     }catch(e){if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Dictionary installation unavailable'});else if(!res.destroyed&&!res.writableEnded){res.write(JSON.stringify({phase:'error',detail:controller.signal.aborted?'Download cancelled or timed out':String(e.message).slice(0,240)})+'\n');res.end()}}
     finally{clearTimeout(timer)}return;
    }
    if(url.pathname==='/api/memory-swipe-comparison'){
     try{
      if(req.method!=='GET'||req.headers['x-starlight-import']!=='1'&&!(swipeDownload&&req.headers['sec-fetch-site']==='same-origin'))throw new LibraryError('Local same-origin request required',403);
      const format=url.searchParams.get('format');if(format!==null&&format!=='zip')throw new LibraryError('Invalid comparison export format',400);
      const story=url.searchParams.get('story'),message=url.searchParams.get('message'),rev=url.searchParams.get('revision');
      if(!/^[a-f0-9]{32}$/.test(story??'')||!/^[a-f0-9]{32}$/.test(message??'')||!/^\d+$/.test(rev??'')||!Number.isSafeInteger(Number(rev)))throw new LibraryError('Invalid historical message');
      res.setHeader('Cache-Control','no-store');
      const selection=url.searchParams.get('variants');
      if(selection!==null&&!/^\d{1,9}(?:,\d{1,9}){0,4}$/.test(selection))throw new LibraryError('Choose 1–5 available variants',400);
      const comparison=await narrative.readMemorySwipeComparison(story,message,Number(rev),selection===null?null:selection.split(',').map(Number));
      // Only the historical diagnostic linked to this exact variant. Never
      // substitute the latest payload or another swipe's usage.
      for(const variant of comparison.variants){
       const record=variant.auditId?await observatory.record(variant.auditId).catch(()=>null):null;
       variant.diagnostic=record?Object.fromEntries(['id','model','protocol','mode','status','startedAt','finishedAt','durationMs','httpStatus','finish','promptPostProcessing','preset','transport','payloadBytes','usage','shape','integrity','cacheUsageAudit','proxyCache'].map(k=>[k,record[k]??null])):null;
      }
      if(swipeDownload){
       const stem='starlight-swipe-comparison-'+message+'-r'+Number(rev)+'-'+comparison.variants.length+'-variants';
       res.writeHead(200,{'Content-Type':'application/zip','Cache-Control':'no-store','Content-Disposition':'attachment; filename="'+stem+'.zip"','X-Content-Type-Options':'nosniff'});
       await pipeline(Readable.from(zipStoryDiagnostic(swipeComparisonChunks(comparison),stem+'.json')),res);
      }else json(res,200,comparison);
     }catch(e){if(!res.headersSent&&!res.destroyed)json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Historical comparison unavailable'});else if(!res.destroyed)res.destroy()}return;
    }
    if(url.pathname==='/api/memory-delivery'){
     try{
      if(req.method!=='GET'||req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      const story=url.searchParams.get('story'),message=url.searchParams.get('message'),rev=url.searchParams.get('revision'),variant=url.searchParams.get('variant');
      if(!/^[a-f0-9]{32}$/.test(story??'')||!/^[a-f0-9]{32}$/.test(message??'')||!/^\d+$/.test(rev??'')||!/^\d+$/.test(variant??'')||!Number.isSafeInteger(Number(rev))||!Number.isSafeInteger(Number(variant)))throw new LibraryError('Invalid historical message');
      json(res,200,{delivery:await narrative.readMemoryDelivery(story,message,Number(rev),Number(variant))});
     }catch(e){json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Historical memory unavailable'})}return;
    }
    if(url.pathname==='/api/observatory/raw-response'){
     try{
      if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      const story=url.searchParams.get('story'),op=url.searchParams.get('op')??'status';
      if(!/^[a-f0-9]{32}$/.test(story??''))throw new LibraryError('Invalid story ID',400);
      res.setHeader('Cache-Control','no-store');
      if(req.method==='GET'&&op==='status')json(res,200,observatory.rawResponseStatus(story));
      else if(req.method==='GET'&&op==='download'){const value=observatory.rawResponse(story);if(!value)throw new LibraryError('Raw response unavailable',404);json(res,200,value)}
      else if(req.method==='POST'&&req.headers.origin==='http://'+host&&op==='arm')json(res,200,observatory.armRawResponse(story));
      else if(req.method==='POST'&&req.headers.origin==='http://'+host&&op==='clear')json(res,200,observatory.clearRawResponse(story));
      else throw new LibraryError('Local same-origin request required',403);
     }catch(e){json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Raw response unavailable'})}return;
    }
    if(url.pathname==='/api/observatory/precision'){
     try{
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      const story=url.searchParams.get('story')??'',audit=url.searchParams.get('audit')??'';
      if(!/^[a-f0-9]{32}$/.test(story)||!/^[0-9]{13}-[a-f0-9-]{36}$/.test(audit))throw new LibraryError('Invalid diagnostic request',400);
      req.resume();const controller=new AbortController(),closed=()=>{if(!res.writableEnded)controller.abort()};
      res.once('close',closed);
      try{if(res.destroyed)closed();const result=await observatory.calculatePrecision(story,audit,{signal:controller.signal,canRun:()=>!generationJobs.hasActive()&&!spectrum.compilerBusy()&&!promptCounting&&!archiveBusy&&!updating&&!checking});if(!res.destroyed)json(res,200,result)}
      finally{res.removeListener('close',closed)}
     }catch(e){if(!res.destroyed)json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Prefix calculation unavailable'})}return;
    }
    if(url.pathname==='/api/observatory'||url.pathname==='/api/observatory/payload'||url.pathname==='/api/observatory/record'){
     try{
      if(req.method!=='GET'||req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      const story=url.searchParams.get('story')||'';if(story&&!/^[a-f0-9]{32}$/.test(story))throw new LibraryError('Invalid story ID');
      if(url.pathname.endsWith('/record')){const value=await observatory.record(url.searchParams.get('audit'));if(!value)throw new LibraryError('Historical request unavailable',404);json(res,200,value)}
      else if(url.pathname.endsWith('/payload')){const value=observatory.payload(story);if(!value)throw new LibraryError('Payload unavailable in this session',404);json(res,200,value)}
      else if(url.searchParams.get('search')==='1'){
       const model=url.searchParams.get('model')??'',structure=url.searchParams.get('structure')??'all',offset=url.searchParams.get('offset')??'0';
       if(model.length>200||!['all','incomplete','complete','unknown'].includes(structure)||!/^\d{1,3}$/.test(offset)||Number(offset)>500)throw new LibraryError('Invalid diagnostic filter',400);
       res.setHeader('Cache-Control','no-store');json(res,200,await observatory.search(story,{model,structure,offset:Number(offset)}));
      }else if(url.searchParams.has('swipeAudit')){
       const record=await observatory.record(url.searchParams.get('swipeAudit'));
       if(!record||story&&record.story!==story)throw new LibraryError('Historical request unavailable',404);
       const hit=await narrative.findAuditSwipe(record.story,record.revision,record.savedRevision,record.id).catch(()=>null);
       if(!hit)throw new LibraryError('Exact historical swipe unavailable',404);
       const comparison=await narrative.readMemorySwipeComparison(record.story,hit.message,hit.revision,[hit.variant]);
       comparison.messageNumber=hit.messageNumber;comparison.swipeNumber=hit.swipeNumber;
       comparison.variants[0].diagnostic=Object.fromEntries(['id','model','protocol','mode','status','startedAt','finishedAt','durationMs','httpStatus','finish','promptPostProcessing','preset','transport','payloadBytes','usage','shape','integrity','cacheUsageAudit','proxyCache'].map(k=>[k,record[k]??null]));
       res.setHeader('Cache-Control','no-store');json(res,200,comparison);
      }else{
       const controller=new AbortController(),closed=()=>{if(!res.writableEnded)controller.abort()};
       res.once('close',closed);
       try{if(res.destroyed)closed();const result=await observatory.list(story,{signal:controller.signal});if(!res.destroyed)json(res,200,result)}
       catch(error){if(!controller.signal.aborted)throw error}
       finally{res.removeListener('close',closed)}
      }
     }catch(e){json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Observatory unavailable'})}return;
    }
    if(url.pathname==='/api/credentials'){
     try{
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>32768)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!b||typeof b!=='object'||Array.isArray(b))throw new LibraryError('Invalid request');
      flight.phase('credentials');if(b.op==='set')json(res,200,await credentials.set(b.id,b.endpoint,b.key,b.name))
      else if(b.op==='list')json(res,200,await credentials.list(b.id,b.endpoint))
      else if(b.op==='attach')json(res,200,await credentials.attach(b.id,b.endpoint,b.entryId))
      else if(b.op==='rebind')json(res,200,await credentials.rebind(b.id,b.fromEndpoint,b.endpoint,b.consent))
      else if(b.op==='rename')json(res,200,await credentials.renameKey(b.entryId,b.name))
      else if(b.op==='setup-password')json(res,200,await credentials.setupPassword(b.password))
      else if(b.op==='reveal')json(res,200,await credentials.reveal(b.entryId,b.password))
      else if(b.op==='status')json(res,200,await credentials.status(b.id,b.endpoint));
      else if(b.op==='clear'){await credentials.clear(b.id);json(res,200,{saved:false})}
      else throw new LibraryError('Invalid credential operation');
     }catch(e){if(!res.headersSent)json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Local credential storage error'})}return;
    }
    if(url.pathname==='/api/observatory/literary-benchmark'){
     const controller=new AbortController();let acquired=false;
     try{
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>32768)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(b?.confirmLiterary!==true||!b.connection?.profileId||b.connection.key)throw new LibraryError('Select a saved profile and explicitly confirm paid benchmark',422);
      if(literaryRunning||updating||checking)throw new LibraryError('Another benchmark or maintenance operation is running',409);
      literaryRunning=true;acquired=true;
      const profile=await credentials.resolve({...b.connection,key:''});
      res.on('close',()=>controller.abort());
      res.setTimeout(0);
      res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store, no-transform','X-Content-Type-Options':'nosniff'});res.flushHeaders();
      const emit=v=>{if(!res.destroyed&&!res.writableEnded)res.write(JSON.stringify(v)+'\n')};
      const result=await runLiterary({live:true,profile,output:48000,signal:controller.signal,onProgress:v=>emit({type:'progress',...v})});
      emit({type:'done',dir:result.dir,downloads:result.downloads,attempted:result.report.attempted,status:result.report.status});res.end();
     }catch(e){
      const message=e instanceof LibraryError?e.message:'Literary benchmark stopped; see local literary-reports/report.json. No automatic retry.';
      if(!res.destroyed&&!res.writableEnded){if(!res.headersSent)json(res,e instanceof LibraryError?e.status:502,{error:message});else res.end(JSON.stringify({type:'error',message})+'\n')}
     }finally{if(acquired)literaryRunning=false}return;
    }
    if(url.pathname==='/api/observatory/synthetic-cache-probe'){
     try{
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>32768)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!b||typeof b!=='object'||Array.isArray(b)||b.confirmSyntheticCache!==true)throw new LibraryError('Explicit paid probe confirmation required',422);
      const resolved=await credentials.resolve(b);
      json(res,200,await probeSyntheticCache({...resolved,confirmSyntheticCache:true,syntheticScenario:b.syntheticScenario}));
     }catch(e){if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:502,{error:e instanceof LibraryError?e.message:'Synthetic probe unavailable; no automatic retry'})}return;
    }
    if(url.pathname==='/api/observatory/cache-probe'){
     try{
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>32768)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!b||typeof b!=='object'||Array.isArray(b))throw new LibraryError('Invalid request');
      json(res,200,await probeExplicitCache(await credentials.resolve(b)));
     }catch(e){if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:502,{error:e instanceof LibraryError?e.message:'Cache probe unavailable'})}return;
    }
    if(url.pathname==='/api/awakening/status'){
     if(req.method!=='GET'||req.headers['x-starlight-import']!=='1'){json(res,403,{error:'Local same-origin request required'});return}
     json(res,200,await awakeningReadiness.read({refresh:url.searchParams.get('refresh')==='1'}));return;
    }
    if(url.pathname==='/api/models/health'){
     try{
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>32768)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let b;try{b=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!b||typeof b!=='object'||Array.isArray(b))throw new LibraryError('Invalid request');
      flight.phase('credentials');const resolved=await credentials.resolve(b);flight.phase('health-lookup');json(res,200,await modelHealth(resolved));
     }catch(e){if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:502,{error:e instanceof LibraryError?e.message:'Health unavailable'})}return;
    }
    if(url.pathname==='/api/models/sync'){
     try{
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>32768)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!body||typeof body!=='object'||Array.isArray(body))throw new LibraryError('Invalid request');
      const controller=new AbortController();res.on('close',()=>controller.abort());const timer=setTimeout(()=>controller.abort(),30000);
      try{json(res,200,await discoverModels(await credentials.resolve(body),controller.signal))}finally{clearTimeout(timer)}
     }catch(e){if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:502,{error:e instanceof LibraryError?e.message:'Model catalog unavailable'})}return;
    }
    if(url.pathname==='/api/chronicle/settings'){
     try{
      if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      if(req.method==='GET'){json(res,200,await narrative.chronicleSettings.get());return}
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>128*1024)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!body||typeof body!=='object'||Array.isArray(body))throw new LibraryError('Invalid request');
      const saved=await narrative.chronicleSettings.save(body);await syncAwakening(saved.settings);json(res,200,saved);
     }catch(e){json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Shared Chronicle settings unavailable'})}return;
    }
    if(url.pathname==='/api/summary'||url.pathname==='/api/chronicle'){
     const isChronicle=url.pathname==='/api/chronicle',service=isChronicle?chronicles:summaries;
     const controller=new AbortController();let timer,ownedRun=null;
     try{
      if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      if(req.method==='GET'){const story=url.searchParams.get('story'),value=await service.status(story);const run=isChronicle?chronicleRuns.get(story):null;const evidence=isChronicle?await extractEvidence.status(story):null;json(res,200,isChronicle?{...value,busy:value.busy||!!run,runId:run?.id??null,stopping:run?.controller.signal.aborted??false,evidence:run?.kind==='audit'?{...evidence,busy:true,stage:evidence.stage??'audit',state:evidence.state??'preparing',...(url.searchParams.get('live')==='1'?{live:auditLiveSnapshot(run)}:{})}:evidence}:value);return}
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>1024*1024)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!body||typeof body!=='object'||Array.isArray(body))throw new LibraryError('Invalid request');
      if(isChronicle&&body.op==='stop'){json(res,200,stopChronicleRun(body.story,body.runId));return}
      if((isChronicle?['start','resume']:['start','resume','continue-active','test']).includes(body.op)){
       // Older clients retain their original disconnect semantics.
       if(isChronicle&&body.runId!==undefined){
        if(!validChronicleRun(body.story)||!validChronicleRun(body.runId))throw new LibraryError('Invalid Chronicle run',400);
        if(chronicleRuns.has(body.story)||memoryOperationLocks.has(body.story))throw new LibraryError('Операция памяти уже выполняется',409);
        if(chronicleCancelled.has(body.story+':'+body.runId))throw new LibraryError('Запрос остановлен',409);
        ownedRun={id:body.runId,controller};chronicleRuns.set(body.story,ownedRun);ownedRun.story=body.story;
        res.setTimeout(0);res.on('error',()=>{});
       }else res.on('close',()=>controller.abort());
       timer=setTimeout(()=>controller.abort(new Error('Timeout')),600000);
       const config=await credentials.resolve(body.connection);controller.signal.throwIfAborted();
       if(body.op==='test'){json(res,200,await summaries.testConnection({...body,connection:config},controller.signal));return}
       if(!res.destroyed){res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.flushHeaders()}
       const emit=e=>{if(!res.destroyed&&!res.writableEnded){try{res.write(JSON.stringify(e)+'\n')}catch{/* observer detached */}}};
       const saved=await service.generate({...body,connection:config},controller.signal,emit);
       if(ownedRun&&body.finalize===true&&!controller.signal.aborted&&completedChronicleJob(saved)){
        // Preserve the checkpoint if the story changed or an RP request is
        // in flight. Never overwrite a new revision to force application.
        if(generationJobs.hasActiveStory(body.story))emit({type:'deferred',message:'Том сохранён; применение после завершения RP-запроса.'});
        else {
         let release;
         try{release=generationJobs.reserveRestore(body.story);const committed=await service.mutate({op:'commit',story:body.story,revision:body.revision,jobId:saved.id,autoApply:body.autoApply===true});emit({type:'committed',revision:committed.revision,autoApply:body.autoApply===true})}
         catch(e){emit({type:'deferred',message:'Результат сохранён; применение отложено: '+(e instanceof LibraryError?e.message:'ошибка локального сохранения')})}
         finally{release?.()}
        }
       }
       if(!res.destroyed&&!res.writableEnded)res.end();
      }else {
       if(isChronicle&&chronicleRuns.has(body.story))throw new LibraryError('Операция памяти уже выполняется',409);
       json(res,200,await service.mutate(body));
      }
     }catch(e){const message=e instanceof LibraryError?e.message:controller.signal.aborted?'Memory generation stopped or timed out':'Memory operation failed';if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:500,{error:message});else if(!res.destroyed&&!res.writableEnded){res.write(JSON.stringify({type:'error',message})+'\n');res.end()}}
     finally{clearTimeout(timer);if(ownedRun&&chronicleRuns.get(ownedRun.story)===ownedRun)chronicleRuns.delete(ownedRun.story)}return;
    }
    if(url.pathname==='/api/memory/generate'||url.pathname==='/api/evidence/extract'){
     const controller=new AbortController();let timer,ownedRun=null;
     try{
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>256*1024)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!body||typeof body!=='object'||Array.isArray(body))throw new LibraryError('Invalid request');
      const evidence=url.pathname==='/api/evidence/extract';
      const service=evidence?extractEvidence:generateMemory,localReceipt=evidence&&(body.auditReplay===true||body.auditReplayDiscard===true);
      // Paid audits are owned by their run, not by the browser subscriber.
      // A receipt replay and older clients retain disconnect cancellation.
      if(evidence&&chronicleRuns.has(body.story))throw new LibraryError('Операция памяти уже выполняется',409);
      if(evidence&&body.auditOnly===true&&!localReceipt&&body.runId!==undefined){
       if(!validChronicleRun(body.story)||!validChronicleRun(body.runId))throw new LibraryError('Invalid audit run',400);
       if(memoryOperationLocks.has(body.story))throw new LibraryError('Операция памяти уже выполняется',409);
       if(chronicleCancelled.has(body.story+':'+body.runId))throw new LibraryError('Запрос остановлен',409);
       ownedRun={id:body.runId,story:body.story,kind:'audit',controller,live:{text:'',metrics:null,batch:null,requestedModel:null}};chronicleRuns.set(body.story,ownedRun);
       res.setTimeout(0);res.on('error',()=>{});
      }else res.on('close',()=>controller.abort());
      timer=setTimeout(()=>controller.abort(new Error('Timeout')),evidence?1200000:180000);
      const connection=localReceipt?undefined:await credentials.resolve(body.connection);controller.signal.throwIfAborted();
      if(ownedRun?.live)ownedRun.live.requestedModel=connection?.model??null;
      const streaming=evidence&&body.progress===true;
      if(streaming&&!res.destroyed){res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.flushHeaders()}
      const emit=e=>{if(ownedRun?.live)retainAuditLive(ownedRun,e);if(streaming&&!res.destroyed&&!res.writableEnded){try{res.write(JSON.stringify(e)+'\n')}catch{/* observer detached */}}};
      const result=await service({...body,connection},controller.signal,emit);
      if(!res.destroyed){if(streaming){emit({type:'result',result});res.end()}else json(res,200,result)}
     }catch(e){const message=e instanceof LibraryError?e.message:controller.signal.aborted?'Auxiliary generation stopped or timed out':'Auxiliary generation failed';if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:502,{error:message});else if(!res.destroyed&&!res.writableEnded){res.write(JSON.stringify({type:'error',message})+'\n');res.end()}}
     finally{clearTimeout(timer);if(ownedRun&&chronicleRuns.get(ownedRun.story)===ownedRun)chronicleRuns.delete(ownedRun.story)}return;
    }
    if(url.pathname==='/api/recovery'){
     try{
      if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      if(req.method==='GET'){const id=url.searchParams.get('id');json(res,200,id?await recoveryVault.get(id):await recoveryVault.list(url.searchParams.get('story')));return}
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>12*1024*1024)throw new LibraryError('Recovery request too large',413);chunks.push(chunk)}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!body||!['restore','discard'].includes(body.op))throw new LibraryError('Invalid recovery action');
      json(res,200,body.op==='restore'?await recoveryVault.restore(body.id,body):await recoveryVault.discard(body.id));
     }catch(e){if(e instanceof LibraryError)json(res,e.status,{error:e.message});else{writeDiagnosticError('Recovery Vault failed'+' '+(e.code||e.name));json(res,500,{error:'Recovery Vault: local storage error'})}}return;
    }
    if(url.pathname==='/api/generation-job'||url.pathname==='/api/generation-job/stop'){
     try{
      if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      if(req.method==='GET'&&url.pathname==='/api/generation-job'){
       json(res,200,{job:generationJobs.status(url.searchParams.get('story'),url.searchParams.get('id'))});return;
      }
      if(req.method!=='POST'||url.pathname!=='/api/generation-job/stop'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>1024)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      json(res,200,{job:generationJobs.stop(body?.story,body?.id)});
     }catch(e){if(!res.destroyed)json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Generation status unavailable'})}return;
    }
    if(url.pathname==='/api/generate'||url.pathname==='/api/observatory/preview-swipe'){
     let job=null;
     try{
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>2*1024*1024)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!body||typeof body!=='object'||Array.isArray(body))throw new LibraryError('Invalid request');
      if(url.pathname==='/api/observatory/preview-swipe'){
       if(generationJobs.hasActive())throw new LibraryError('Дождись завершения генерации для локального расчёта.',409);
       observatory.cancelPrecision();
       const controller=new AbortController(),closed=()=>{if(!res.writableEnded)controller.abort(new Error('Swipe preview observer detached'))};
       res.once('close',closed);
       try{if(res.destroyed)closed();const result=await generate.previewSwipe(body,{signal:controller.signal});if(!res.destroyed)json(res,200,result)}
       catch(e){if(!controller.signal.aborted)throw e}finally{res.removeListener('close',closed)}
       return;
      }
      job=generationJobs.start(body);observatory.cancelPrecision();
      const controller=job.controller;
      // Ordinary RP/Assistant generation is connection-bound; disconnect cancels only this job.
      // Install before any async receipt/credential work, and never cancel a
      // committed revision when the browser releases its completed SSE reader.
      if(job.receipt.direct){
       const disconnected=()=>{if(!res.writableEnded&&job.receipt.state==='running'&&job.receipt.savedRevision===undefined)generationJobs.stop(job.receipt.story,job.receipt.id)};
       res.once('close',disconnected);if(res.destroyed)disconnected();
      }
      flight.phase('receipt');await generationReceipts.assertUnused(job.receipt.id);
      flight.phase('token-retirement');if(!await stopPromptCount())throw new LibraryError('Локальный подсчёт токенов ещё завершает работу. Повтори отправку.',409);
      controller.signal.throwIfAborted();
      // Impersonate retains its separately recoverable draft on disconnect.
      res.setTimeout(0);
      const useSse=String(req.headers.accept??'').includes('text/event-stream');
      res.on('error',()=>{});res.socket?.setNoDelay(true);
      if(!res.destroyed){res.writeHead(200,{'Content-Type':useSse?'text/event-stream; charset=utf-8':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no','X-Content-Type-Options':'nosniff'});res.flushHeaders()}
      const emit=event=>{
       if(event.type==='saved')job.receipt.savedRevision=event.revision;
       if(res.destroyed||res.writableEnded)return;
       const data=useSse&&event.type==='delta'?{type:'delta',choices:[{delta:{content:event.text}}]}:event;
       writeGenerationFrame(res,useSse?'data: '+JSON.stringify(data)+'\n\n':JSON.stringify(data)+'\n');
      };
      flight.phase('credentials');const connection=await credentials.resolve(body.connection);
      controller.signal.throwIfAborted();
      if(body.mode==='impersonate')await drafts.assertCurrent(body.story,body.expectedDraft);
      const saved=await generate({...body,connection},controller.signal,emit,{phase:flight.phase,beforeProvider:()=>generationReceipts.markStarted(job.receipt.id),draftProvenance:body.mode==='send'?await drafts.impersonationProvenance(body.story,body.draftAt,body.draft,body.draftImpersonateId):null,commitDraft:body.mode==='impersonate'?async(snap,text,signal,model)=>drafts.replaceIfCurrent(snap.id,body.expectedDraft,text,async()=>{signal.throwIfAborted();if((await narrative.snapshot(snap.id)).revision!==snap.revision)throw new LibraryError('История изменилась; черновик не сохранён',409);signal.throwIfAborted()},model):null});
      if(saved.draftReady)generationJobs.finish(job,'draft-ready');else generationJobs.finish(job,'saved',{savedRevision:saved.revision});if(!res.destroyed&&!res.writableEnded)res.end();
     }catch(e){
      const signal=job?.controller.signal,message=e instanceof LibraryError?e.message:signal?.aborted?'Generation stopped':'Generation failed',recoverable=e?.vaultRecoverable===true||recoverableInterruption(e,signal);
      if(job)generationJobs.finish(job,job.receipt.savedRevision!==undefined?'saved':signal?.aborted?'stopped':'error',{message,recoverable});
      if(!res.destroyed&&!res.writableEnded){if(!res.headersSent)json(res,e instanceof LibraryError?e.status:500,{error:message});else{const frame=JSON.stringify({type:'error',message,recoverable,stopped:signal?.aborted===true});res.write(String(req.headers.accept??'').includes('text/event-stream')?'data: '+frame+'\n\n':frame+'\n');res.end()}}
     }
     return;
    }
    if(url.pathname==='/api/celestial-library'){
     try{
      if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      if(req.method==='GET'){const story=url.searchParams.get('story');await narrative.snapshot(story);json(res,200,await spectrum.documents.list(story));return}
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>800*1024)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!body||typeof body.story!=='string'||!/^[a-f0-9]{32}$/.test(body.story))throw new LibraryError('Invalid story');
      const snap=await narrative.snapshot(body.story);if(snap.trashed||snap.assistant||snap.lazy)throw new LibraryError('Active RP story required',409);
      json(res,200,body.op==='search'?await spectrum.documents.search(body.story,body.query):await spectrum.documents.mutate(body));
     }catch(e){json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Celestial Library unavailable'})}return;
    }
    if(url.pathname==='/api/stscript/respond'){
     try{
      if(req.method!=='POST'||req.headers['x-starlight-import']!=='1'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>128*1024)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!body||!scriptDialogs.respond(body.id,body.value,body.cancelled===true))throw new LibraryError('Dialog expired or invalid answer',409);
      json(res,200,{ok:true});
     }catch(e){json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Dialog unavailable'})}return;
    }
    if(['/api/stscript/preview','/api/stscript/run'].includes(url.pathname)){
     try{
      if(req.method!=='POST'||req.headers['x-starlight-import']!=='1'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>160*1024)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      const run=(options={})=>url.pathname==='/api/stscript/run'?runStoryScript(body,options):runScriptPreview(body,null,options);
      if(body?.stream===true&&!body.automation&&!body.catalog){
       const controller=new AbortController();
       res.on('close',()=>controller.abort());
       res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.flushHeaders();
       const emit=e=>{if(!res.destroyed&&!res.writableEnded)res.write(JSON.stringify(e)+'\n')};
       try{const result=await run({signal:controller.signal,ask:d=>scriptDialogs.open(d,emit,controller.signal)});emit({type:'result',result})}catch(e){emit({type:'error',message:String(e.message??'Script failed').slice(0,300)})}finally{if(!res.destroyed&&!res.writableEnded)res.end()}
       return;
      }
      try{json(res,200,await run())}catch(e){if(e instanceof LibraryError)throw e;throw new LibraryError(e.message,400)}
     }catch(e){json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'STscript unavailable'})}return;
    }
    if(url.pathname==='/api/quick-replies'){
     try{
      if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      if(req.method==='GET'){json(res,200,await quickReplies.get());return}
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>600*1024)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!body||typeof body!=='object'||Array.isArray(body))throw new LibraryError('Invalid body');json(res,200,await quickReplies.save(body));
     }catch(e){json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Quick Replies unavailable'})}return;
    }
    if(url.pathname==='/api/variables/global'){
     try{
      if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      if(req.method==='GET'){json(res,200,await spectrum.variableStore.get());return}
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>256*1024)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!body||typeof body!=='object'||Array.isArray(body))throw new LibraryError('Invalid body');json(res,200,await spectrum.variableStore.save(body));
     }catch(e){json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Variable store unavailable'})}return;
    }
    if(url.pathname==='/api/regex/global'){
     try{
      if(req.method==='GET'){json(res,200,await spectrum.regexStore.get());return}
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>8*1024*1024)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(!body||typeof body!=='object'||Array.isArray(body))throw new LibraryError('Invalid body');
      json(res,200,await spectrum.regexStore.save(body));
     }catch(e){json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Regex store unavailable'})}return;
    }
    if(url.pathname.startsWith('/api/spectrum')){
     try{
      const path=url.pathname.split('/'),id=path[3],valid=/^[a-f0-9]{32}$/.test(id||'');
      if(req.method==='GET'&&url.pathname==='/api/spectrum'){json(res,200,await spectrum.list({trash:url.searchParams.get('trash')==='1'}));return}
      if(req.method==='GET'&&url.pathname==='/api/spectrum/format'){json(res,200,{...await spectrum.readFormat(),minimal:defaultPreset(),chroniclePreview:chronicleInstructionPreview()});return}
      if(req.method==='GET'&&url.pathname==='/api/spectrum/shared'){json(res,200,{settings:await spectrum.shared()});return}
      if(req.method==='GET'&&valid&&path.length===4){json(res,200,await spectrum.get(id));return}
      if(req.method==='POST'&&(url.pathname==='/api/spectrum'||url.pathname==='/api/spectrum/preview'||url.pathname==='/api/spectrum/tokens'||url.pathname==='/api/spectrum/shared'||url.pathname==='/api/spectrum/format'||url.pathname==='/api/spectrum/bulk'||url.pathname==='/api/spectrum/duplicate'||valid&&path.length===4)){
       if(req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
       let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>8*1024*1024)throw new LibraryError('Request too large',413);chunks.push(chunk)}
       let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
       if(!body||typeof body!=='object'||Array.isArray(body))throw new LibraryError('Invalid body');
       if(id==='format'){json(res,200,await spectrum.saveFormat(body));return}
       if(id==='tokens'){
        observatory.cancelPrecision();
        const {model,texts}=body;
        if(!Array.isArray(texts)||texts.length>512||texts.some(t=>typeof t!=='string')||texts.reduce((n,t)=>n+Buffer.byteLength(t),0)>4*1024*1024)throw new LibraryError('Invalid token-count batch',400);
        if(generationJobs.hasActive()){json(res,200,{status:'fallback',reason:'generation-active'});return}
        if(promptCounting||typeof model!=='string'||model.length>200){json(res,200,{status:'fallback'});return}
        const promptTokenizer=createIsolatedTokenizer();
        const controller=new AbortController(),closed=()=>{if(!res.writableEnded)controller.abort(new Error('Token count observer detached'))};
        let resolveDone;const countJob={controller,tokenizer:promptTokenizer,done:new Promise(r=>{resolveDone=r})};promptCounting=countJob;
        res.once('close',closed);
        try{if(res.destroyed)closed();const measured=await promptTokenizer.measure(model,texts.map(content=>({role:'system',content})),[],{signal:controller.signal});if(!res.destroyed)json(res,200,measured.status==='local-text'?{status:'local-text',engine:measured.engine,approximate:measured.approximate,counts:measured.blocks.map(x=>x.tokens)}:{status:'fallback'})}
        catch(e){if(!controller.signal.aborted)throw e;if(!res.destroyed&&!res.writableEnded)json(res,200,{status:'fallback',reason:'generation-active'})}
        finally{res.removeListener('close',closed);let exited;try{exited=await promptTokenizer.close()}catch{exited=false}if(exited!==false&&promptCounting===countJob)promptCounting=null;resolveDone(exited!==false)}
        return;
       }
       if(id==='preview'){
        if(generationJobs.hasActive())throw new LibraryError('Дождись завершения генерации для локального расчёта.',409);
        observatory.cancelPrecision();
        // A discarded inspector/Orbit request must not keep the local
        // compiler occupied while the player starts the next generation.
        const controller=new AbortController(),closed=()=>{if(!res.writableEnded)controller.abort(new Error('Preview observer detached'))};
        res.once('close',closed);
        try{if(res.destroyed)closed();const value=await spectrum.preview(body,{signal:controller.signal});if(!res.destroyed)json(res,200,value)}
        catch(e){if(!controller.signal.aborted)throw e}
        finally{res.removeListener('close',closed)}
        return;
       }
       json(res,200,id==='shared'?{settings:await spectrum.saveShared(body)}:id==='bulk'?await spectrum.bulk(body):id==='duplicate'?await spectrum.duplicate(body):await spectrum.save(body,valid?id:null));return;
      }
      json(res,404,{error:'Not found'});
     }catch(e){if(e instanceof LibraryError)json(res,e.status,{error:e.message});else{writeDiagnosticError('Spectrum failed'+' '+(e.code||e.name));json(res,500,{error:'Local compiler error'})}}return;
    }
    if(url.pathname==='/api/demo/seed'){
      if(process.env.STARLIGHT_TEST_FIXTURES!=='1'){json(res,404,{error:'Not found'});return}
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'){json(res,403,{error:'Local same-origin request required'});return}
      req.resume();try{json(res,200,await seedDemo())}catch(e){writeDiagnosticError('Demo seed failed'+' '+(e.code||e.name));json(res,500,{error:'Не удалось заполнить демонстрацию. Повторный запуск пропустит уже созданные записи.'})}return;
    }
    if(['/api/identity/archive','/api/identity/archive-status','/api/identity/merge'].includes(url.pathname)){
     try{
      if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      if(req.method==='GET'&&url.pathname.endsWith('/archive-status')){json(res,200,{busy:archiveBusy,progress:archiveProgress});return}
      if(req.method!=='POST'||req.headers.origin!=='http://'+host)throw new LibraryError('Local same-origin request required',403);
      if(archiveBusy)throw new LibraryError('Импорт или объединение уже выполняется',409);
      if(url.pathname.endsWith('/archive')){
       if(req.headers['content-type']!=='application/octet-stream')throw new LibraryError('ZIP required',400);
       if(Number(req.headers['content-length'])>8*1024**3)throw new LibraryError('ZIP превышает 8 GiB',413);
       archiveBusy=true;archiveProgress={phase:'upload',bytes:0};const controller=new AbortController();
       res.once('close',()=>controller.abort());res.setTimeout(0);
       try{const result=await importArchive({root,library,identity,narrative,stream:req,signal:controller.signal,progress:p=>{archiveProgress=p}});if(!res.destroyed)json(res,200,result)}
       finally{archiveBusy=false;archiveProgress=null}return;
      }
      if(!url.pathname.endsWith('/merge')||req.headers['content-type']!=='application/json')throw new LibraryError('Invalid request');
      let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>4096)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(body?.consent!==true||activeRequests!==1||archiveBusy)throw new LibraryError('Заверши другие операции и подтверди объединение',409);
      archiveBusy=true;updating=true;
      try{json(res,200,await narrative.mergeCharacter(body.source,body.target))}finally{archiveBusy=false;updating=false}return;
     }catch(e){if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:500,{error:e instanceof LibraryError?e.message:'Импорт не завершён. Уже сохранённые истории останутся в библиотеке; повторный запуск пропустит точные дубли.'})}return;
    }
    if(url.pathname.startsWith('/api/identity')){
     try{
      const p=url.pathname.split('/'),id=p[3],valid=/^[a-f0-9]{32}$/.test(id||'');
      if(req.method==='GET'&&url.pathname==='/api/identity'){
       const withStats=url.searchParams.get('characterStats')==='1';
       const [result,data]=await Promise.all([identity.list({trash:url.searchParams.get('trash')==='1'}),withStats?narrative.list():null]);
       if(withStats){
        const stats=new Map();result.assistantChatCount=data.stories.filter(s=>s.assistant).length;
        for(const story of data.stories){const id=story.identity?.character;if(!id)continue;const s=stats.get(id)??{chatCount:0,lastStoryUpdate:null};s.chatCount++;if(story.updatedAt&&(!s.lastStoryUpdate||story.updatedAt>s.lastStoryUpdate))s.lastStoryUpdate=story.updatedAt;stats.set(id,s)}
        for(const item of result.items)if(item.kind==='character')Object.assign(item,stats.get(item.id)??{chatCount:0,lastStoryUpdate:null});
        result.storyWarnings=data.warnings;
       }
       json(res,200,result);return}
      if(req.method==='GET'&&id==='assistant'&&p.length===4){json(res,200,await identity.assistant());return}
      if(req.method==='GET'&&valid&&p.length===4){json(res,200,await identity.get(id));return}
      if(req.method==='GET'&&p.length===5&&id==='asset'){
       const a=await identity.asset(p[4]);res.writeHead(200,{'Content-Type':a.type,'Content-Length':a.bytes.length,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Cache-Control':'private, max-age=86400'});res.end(a.bytes);return
      }
      if(req.method==='POST'&&(url.pathname==='/api/identity'||url.pathname==='/api/identity/asset'||url.pathname==='/api/identity/png'||url.pathname==='/api/identity/bulk'||url.pathname==='/api/identity/persona-titles'||url.pathname==='/api/identity/assistant'||(valid&&p.length===4))){
       const binary=['asset','png'].includes(id);
       if(req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!==(binary?'application/octet-stream':'application/json'))throw new LibraryError('Local same-origin request required',403);
       let n=0,chunks=[];for await(const chunk of req){n+=chunk.length;if(n>12*1024*1024)throw new LibraryError('Request too large',413);chunks.push(chunk)}
       const buf=Buffer.concat(chunks);
       if(id==='asset'){json(res,201,await identity.upload(buf));return}
       if(id==='png'){const payload=pngCard(buf);const a=await identity.upload(buf);json(res,201,await identity.save({kind:'character',payload,portrait:a.hash}));return}
       let body;try{body=JSON.parse(buf.toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
       if(id==='assistant'){json(res,200,await identity.saveAssistant(body));return}
       if(id==='bulk'){json(res,200,await identity.bulk(body));return}
       if(id==='persona-titles'){json(res,200,await identity.restorePersonaTitles(body));return}
       json(res,valid?200:201,await identity.save(body,valid?id:null));return
      }
      json(res,404,{error:'Not found'});
     }catch(e){if(res.headersSent){res.destroy();return}if(e instanceof LibraryError)json(res,e.status,{error:e.message});else{writeDiagnosticError('Identity operation failed'+' '+(e.code||e.name));json(res,500,{error:'Ошибка локальной записи'})}}return;
    }
    if(url.pathname==='/api/luminance/letters/reply'){
     const controller=new AbortController();res.once('close',()=>controller.abort());
     try{
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>256*1024)throw new LibraryError('Letter request too large',413);chunks.push(chunk)}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      if(body?.consent!==true)throw new LibraryError('Explicit send required',400);
      const config=await credentials.resolve(body.connection);
      const reply=await replyToLetter({...body,connection:config},controller.signal);
      if(!res.destroyed)json(res,200,reply);
     }catch(e){if(!res.destroyed&&!res.headersSent)json(res,e instanceof LibraryError?e.status:502,{error:e instanceof LibraryError?e.message:controller.signal.aborted?'Переписка остановлена':'Не удалось получить письмо от модели'})}return;
    }
    if(url.pathname==='/api/luminance'){
     try{
      if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
      if(req.method==='GET'){const query=Object.fromEntries(url.searchParams);json(res,200,query.locate?await luminance.locate(query.locate):query.marks?{items:await luminance.marks(query.marks)}:await luminance.list(query));return}
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
      let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>65536)throw new LibraryError('Request too large',413);chunks.push(chunk)}
      let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
      json(res,200,await luminance.mutate(body??{}));
     }catch(e){if(e instanceof LibraryError)json(res,e.status,{error:e.message});else{writeDiagnosticError('Luminance failed'+' '+(e.code||e.name));json(res,500,{error:'Ошибка локальной коллекции'})}}return;
    }
    if(url.pathname.startsWith('/api/stories')){
      try{
       const p=url.pathname.split('/'),id=p[3],valid=/^[a-f0-9]{32}$/.test(id||'');
       if(req.method==='GET'&&url.pathname==='/api/stories/recent'){
        const data=await narrative.recentStories();json(res,200,{stories:data.stories.slice(0,3),warnings:data.warnings});return;
       }
       if(req.method==='GET'&&url.pathname==='/api/stories/page'){
        json(res,200,await sceneFinder.page(Object.fromEntries(url.searchParams)));return;
       }
       if(req.method==='POST'&&url.pathname==='/api/stories/search'){
        if(req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
        const controller=activity.controller??new AbortController(),signal=controller.signal;
        const closed=()=>controller.abort();res.once('close',closed);const timer=setTimeout(closed,30000);
        try{
         signal.throwIfAborted();
         let n=0,chunks=[];for await(const chunk of req){signal.throwIfAborted();n+=chunk.length;if(n>8192)throw new LibraryError('Request too large',413);chunks.push(chunk)}
         signal.throwIfAborted();let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
         if(!body||typeof body.query!=='string'||['cursor','character','persona','story','role','field','mode','trash','sort'].some(k=>body[k]!=null&&typeof body[k]!=='string'))throw new LibraryError('Invalid search');
         if(body.mode==='index')await sceneFinder.waitForBackground?.();
         signal.throwIfAborted();const value=await (body.mode==='chats'?sceneFinder.chatSearch(body,signal):sceneFinder.search(body,signal));signal.throwIfAborted();if(!res.destroyed)json(res,200,value);
        }catch(e){if(!signal.aborted)throw e;if(!res.destroyed&&!res.headersSent)json(res,409,{error:'Поиск остановлен.'})}
        finally{clearTimeout(timer);res.removeListener('close',closed)}return;
       }
       if(req.method==='GET'&&url.pathname==='/api/stories'){json(res,200,await narrative.list());return}
       if(req.method==='POST'&&valid&&p.length===5&&p[4]==='materialize'){
        if(req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
        let size=0;for await(const chunk of req){size+=chunk.length;if(size>1024)throw new LibraryError('Request too large',413)}
        json(res,200,await narrative.materialize(id));return;
       }
       if(req.method==='POST'&&valid&&p.length===5&&p[4]==='discard-empty'){
        if(req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
        let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>1024)throw new LibraryError('Request too large',413);chunks.push(chunk)}
        let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
        if(!Number.isSafeInteger(body?.revision)||body.revision<0)throw new LibraryError('Invalid revision');
        const value=await drafts.discardEmpty(id,()=>narrative.discardUnstarted(id,body.revision,async()=>{
         if(generationJobs.hasActiveStory(id)||recoveryVault.hasActiveStory(id))return false;
         const recovery=await recoveryVault.list(id);return !recovery.warnings&&!recovery.entries.length&&!generationJobs.hasActiveStory(id)&&!recoveryVault.hasActiveStory(id);
        }));
        json(res,200,value);return;
       }
       if(req.method==='GET'&&valid&&p.length===4){const value=await narrative.snapshot(id);json(res,200,value);return}
       if(valid&&p.length===5&&p[4]==='draft'){
        if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
        if(req.method==='GET'){json(res,200,{draft:await drafts.read(id)});return}
        if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
        let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>2*1024*1024)throw new LibraryError('Draft too large',413);chunks.push(chunk)}
        let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
        json(res,200,{draft:await drafts.write(id,body,()=>narrative.assertDraftStory(id))});return;
       }
       if(req.method==='GET'&&valid&&p.length===5&&p[4]==='memory'){if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);const rev=url.searchParams.get('revision'),view=url.searchParams.get('view');if(rev!==null&&!/^\d{1,10}$/.test(rev)||view!==null&&view!=='review')throw new LibraryError('Invalid memory view request');const value=await narrative.memory(id,rev===null?undefined:Number(rev),{review:view==='review'});if(view==='review')value.autonomy={blockedExtractionKeys:await extractEvidence.blockedPlans(id,value.evidencePlans??[])};json(res,200,value);return;}
       if(req.method==='GET'&&valid&&p.length===5&&p[4]==='quarantine-sources'){
        if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
        const rev=url.searchParams.get('revision'),candidate=url.searchParams.get('candidate');
        if(!/^\d{1,10}$/.test(rev??'')||!candidate)throw new LibraryError('Revision and candidate required');
        json(res,200,await narrative.originalCitations(id,Number(rev),candidate));return;
       }
       if(req.method==='GET'&&valid&&p.length===5&&p[4]==='memory-page'){
        if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
        const rev=url.searchParams.get('revision'),collection=url.searchParams.get('collection'),offset=url.searchParams.get('offset')??'0',limit=url.searchParams.get('limit')??'64';
        if(!/^\d{1,10}$/.test(rev??'')||!/^\d{1,12}$/.test(offset)||!/^\d{1,2}$/.test(limit))throw new LibraryError('Invalid memory page request');
        json(res,200,await narrative.memoryPage(id,Number(rev),collection,{offset:Number(offset),limit:Number(limit)}));return;
       }
       if(req.method==='GET'&&valid&&p.length===5&&p[4]==='delta'){
        const rev=url.searchParams.get('revision'),arg=url.searchParams.get('base');
        if(!/^\d{1,10}$/.test(rev??'')||!/^\d{1,10}$/.test(arg??''))throw new LibraryError('Revision and base required');
        json(res,200,await narrative.delta(id,Number(arg),Number(rev)));return;
       }
       if(req.method==='GET'&&valid&&p.length===5&&p[4]==='diagnostic-check'){
        if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
        json(res,200,await narrative.inspectArchivedSource(id));return;
       }
       if(req.method==='GET'&&valid&&p.length===5&&p[4]==='history-export'){
        if(req.headers['sec-fetch-site']!=='same-origin'&&req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
        const rev=url.searchParams.get('revision'),format=url.searchParams.get('format'),include=url.searchParams.get('memory');
        if(!/^\d{1,10}$/.test(rev??'')||!['json','zip'].includes(format)||!['0','1'].includes(include))throw new LibraryError('Invalid history export');
        const revision=Number(rev),withMemory=include==='1',source=await prepareStoryDiagnostic(narrative,id,revision,withMemory);
        const stem='starlight-history-'+id+'-r'+revision+(withMemory?'-memory':'');
        res.writeHead(200,{'Content-Type':format==='zip'?'application/zip':'application/json; charset=utf-8','Cache-Control':'no-store','Content-Disposition':'attachment; filename="'+stem+'.'+format+'"','X-Content-Type-Options':'nosniff'});
        await pipeline(Readable.from(format==='zip'?zipStoryDiagnostic(source(),stem+'.json'):source()),res);return;
       }
       if(req.method==='GET'&&valid&&p.length===5&&p[4]==='diagnostic-export'){
        if(req.headers['x-starlight-import']!=='1')throw new LibraryError('Local same-origin request required',403);
        const rev=url.searchParams.get('revision');
        const headers={'Content-Type':'application/octet-stream','Cache-Control':'no-store','Content-Disposition':'attachment; filename="'+id+'.jsonl"','X-Content-Type-Options':'nosniff'};
        if(rev==='archive'){
         const {fd,bytes}=await narrative.openArchivedSource(id);
         try{res.writeHead(200,{...headers,'Content-Length':bytes});await pipeline(fd.createReadStream(),res)}finally{await fd.close()}return;
        }
        if(!/^\d{1,10}$/.test(rev??''))throw new LibraryError('Revision required');
        // Acquire the revision without snapshot() parsing its last row.
        const iter=narrative.exportRows(id,Number(rev));const first=await iter.next();
        async function* rows(){try{if(!first.done)yield first.value;yield* iter}finally{await iter.return()}}
        res.writeHead(200,headers);await pipeline(Readable.from(rows()),res);return;
       }
       if(req.method==='GET'&&valid&&p.length===5&&p[4]==='txt'){
         const rev=url.searchParams.get('revision');if(rev===null||!/^\d{1,10}$/.test(rev))throw new LibraryError('Revision required');
         await narrative.snapshot(id,Number(rev));res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','Content-Disposition':'attachment; filename="'+id+'.txt"','X-Content-Type-Options':'nosniff'});
         await pipeline(Readable.from(narrative.exportText(id,Number(rev))),res);return;
        }
        if(req.method==='GET'&&valid&&p.length===5&&p[4]==='jsonl'){
        const rev=url.searchParams.get('revision');if(rev===null||!/^\d{1,10}$/.test(rev))throw new LibraryError('Revision required');
        await narrative.snapshot(id,Number(rev));res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store','Content-Disposition':'attachment; filename="'+id+'.jsonl"','X-Content-Type-Options':'nosniff'});
        await pipeline(Readable.from(narrative.exportRows(id,Number(rev))),res);return;
       }
       if(req.method==='POST'&&(url.pathname==='/api/stories'||(valid&&p.length===4))){
        if(req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
        let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>MAX_BYTES)throw new LibraryError('Request too large',413);chunks.push(chunk)}
        let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
        if(!body||typeof body!=='object'||Array.isArray(body))throw new LibraryError('Invalid body');
        if(id&&generationJobs.hasActiveStory(id))throw new LibraryError('Генерация ещё выполняется. Дождись ответа или останови её.',409);
        const provenance=id&&body.op==='append'&&body.role==='user'?await drafts.impersonationProvenance(id,body.draftAt,body.text,body.draftImpersonateId):null;
        const value=id?provenance?await narrative.appendImpersonated(id,body,provenance):await narrative.mutate(id,body):await narrative.create(body);
        json(res,id?200:201,value);return;
       }
       json(res,404,{error:'Not found'});
      }catch(e){if(res.headersSent){res.destroy();return}if(e instanceof LibraryError)json(res,e.status,{error:e.message});else{writeDiagnosticError('Narrative operation failed'+' '+(e.code||e.name));json(res,500,{error:'Ошибка рабочей истории'})}}return;
    }
    if(url.pathname.startsWith('/api/library')){
      try{
       if(req.method==='GET'&&url.pathname==='/api/library'){json(res,200,await library.list({query:url.searchParams.get('q')||'',offset:url.searchParams.get('offset'),limit:url.searchParams.get('limit'),filter:url.searchParams.get('filter')||'active',sort:url.searchParams.get('sort')||'recent',collection:url.searchParams.get('collection')||'',exclude:url.searchParams.get('unlinked')==='1'?(await narrative.list()).stories.map(s=>s.source).filter(Boolean):[]}));return}
       if(req.method==='POST'&&url.pathname==='/api/library/import'){
        if(req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/octet-stream')throw new LibraryError('Local same-origin import required',403);
        if(Number(req.headers['content-length'])>MAX_BYTES)throw new LibraryError('File exceeds 64 MiB',413);
        let name;try{name=decodeURIComponent(String(req.headers['x-starlight-filename']||'History.jsonl'))}catch{throw new LibraryError('Invalid filename')}
        const result=await library.importStream(req,name);json(res,result.duplicate?200:201,result);return;
       }
       const parts=url.pathname.split('/');
       if(parts.length===5&&parts[3]?.length===64&&/^[a-f0-9]+$/.test(parts[3])&&['state','verify'].includes(parts[4])&&req.method==='POST'){
        if(req.headers.origin!=='http://'+host||req.headers['x-starlight-import']!=='1'||req.headers['content-type']!=='application/json')throw new LibraryError('Local same-origin request required',403);
        let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>16384)throw new LibraryError('Request too large',413);chunks.push(chunk)}
        let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new LibraryError('Invalid JSON')}
        json(res,200,parts[4]==='verify'?await library.verify(parts[3]):await library.update(parts[3],body));return;
       }
       const match=parts.length===5&&parts[3]?.length===64&&/^[a-f0-9]+$/.test(parts[3])&&parts[4]==='original'?[null,parts[3]]:null;
       if(req.method==='GET'&&match){const {meta,path}=await library.source(match[1]);res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':meta.bytes,'Content-Disposition':'attachment; filename="'+meta.id+'.jsonl"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});await pipeline(createReadStream(path),res);return}
       json(res,404,{error:'Not found'});
      }catch(e){if(res.headersSent){res.destroy();return}if(e instanceof LibraryError)json(res,e.status,{error:e.message});else{writeDiagnosticError('Library operation failed'+' '+(e.code||e.name));json(res,500,{error:'Ошибка локального хранилища'})}}return;
    }
    const pathname=new URL(req.url,'http://localhost').pathname;const route=routes.get(pathname);
    if(req.method!=='GET'||!route){res.writeHead(404);res.end('Not found');return}
    try{let data=await readFile(new URL('./public/'+route[0],import.meta.url));if(pathname==='/')data=Buffer.from(data.toString('utf8').replace('content="STARLIGHT_INSTANCE_PLACEHOLDER"','content="'+instance+'"').replace('content="STARLIGHT_DRAFT_SCOPE_PLACEHOLDER"','content="'+draftScope+'"').replace('content="STARBRIDGE_PENDING_PLACEHOLDER"','content="'+(await pendingStarbridgeBrowser(selection.base)?'1':'0')+'"'));res.writeHead(200,{'Content-Type':route[1]+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; worker-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors "+(pathname==='/'?"'self'":"'none'")+"; frame-src 'self'; base-uri 'none'"});res.end(data)}
    catch{res.writeHead(500);res.end('Read error')}
    }finally{flight.finish();activity.finish();activeRequests--;if(!sceneIndexRequests)resumeOptionalIndexes();}
});
// Large local ZIP uploads may take longer than the default five-minute limit.
server.requestTimeout=3600000;
server.listen(port,'127.0.0.1',()=>{sceneIndexReady=true;resumeOptionalIndexes();const url='http://127.0.0.1:'+port;writeDiagnosticConsole('First Light: '+url);const opener=browserLaunch({platform:process.platform,env:process.env,args:process.argv.slice(2),url});if(opener){try{const child=spawn(opener.command,opener.args,{detached:true,stdio:'ignore'});child.on('error',()=>writeDiagnosticConsole('Open the URL manually: '+url));child.unref()}catch{writeDiagnosticConsole('Open the URL manually: '+url)}}});
