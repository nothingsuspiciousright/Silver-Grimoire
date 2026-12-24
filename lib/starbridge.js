// Starbridge: authenticated, streaming full-instance snapshots. No plaintext package or
// general-purpose LAN API is exposed. Only a short-lived encrypted archive is shared.
import {createHash,randomBytes,randomUUID,createCipheriv,createDecipheriv,timingSafeEqual} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {mkdir,lstat,readdir,realpath,readFile,writeFile,open,rename,rm,stat,copyFile} from 'node:fs/promises';
import {join,dirname,relative} from 'node:path';
import {createServer,get} from 'node:http';
import {networkInterfaces} from 'node:os';
import {createSocket} from 'node:dgram';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createGzip,createGunzip} from 'node:zlib';
import {createLibrarySelection} from './library-selection.js';
import {LibraryError} from './library-store.js';
const MAGIC=Buffer.from('STARBR01'), LIMIT=48*1024**3, META=24*1024**2, HEAD=64*1024, ROOTS=['data','data.migrations','data.backups'];
const token=()=>randomBytes(32).toString('base64url'), ID=/^[a-f0-9]{32}$/, KEY=/^[A-Za-z0-9_-]{43}$/;
const fail=(message,status=400)=>{throw new LibraryError(message,status)};
const hash=s=>createHash('sha256').update(s).digest('hex');
const exists=async p=>{try{return await lstat(p)}catch(e){if(e.code==='ENOENT')return null;throw e}};
const paths=base=>[base,base+'.migrations',base+'.backups'];
const vault=base=>base+'.starbridge';
const id=()=>randomUUID().replaceAll('-','');
function keyBytes(k){if(typeof k!=='string'||!KEY.test(k))fail('Неверный код Starbridge');const b=Buffer.from(k,'base64url');if(b.length!==32||b.toString('base64url')!==k)fail('Неверный код Starbridge');return b}
function safe(path){return typeof path==='string'&&path.length<=4096&&ROOTS.includes(path.split('/')[0])&&path.split('/').every(x=>x.length&&x!=='.'&&x!=='..'&&!/[\\:\x00-\x1f]/.test(x)&&!/[. ]$/.test(x)&&!(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x)))}
async function checkedDir(path){const s=await exists(path);if(!s?.isDirectory()||s.isSymbolicLink()||relative(path,await realpath(path)))fail('Каталог переноса недоступен или перенаправлен',409)}
async function privateDir(path){await mkdir(path,{recursive:true,mode:0o700});await checkedDir(path)}
async function atomic(path,value){const tmp=path+'.'+id()+'.tmp';try{const h=await open(tmp,'wx',0o600);try{await h.writeFile(JSON.stringify(value));await h.sync()}finally{await h.close()}await rename(tmp,path)}finally{await rm(tmp,{force:true})}}
function browserData(v){
 if(!v||typeof v!=='object'||!Array.isArray(v.local)||v.local.length>10000||v.local.some(x=>!Array.isArray(x)||x.length!==2||typeof x[0]!=='string'||!/^starlight[-_]/.test(x[0])||x[0].length>1024||typeof x[1]!=='string')||new Set(v.local.map(x=>x[0])).size!==v.local.length)fail('Некорректные настройки браузера');
 if(!Array.isArray(v.checkpoints)||v.checkpoints.length>10000||v.checkpoints.some(x=>!Array.isArray(x)||x.length!==2||typeof x[0]!=='string'||!/^[a-f0-9]{64}:(?:[a-f0-9]{32}|global)$/.test(x[0])))fail('Некорректные контрольные точки');
 if(v.story!==null&&v.story!==undefined&&!ID.test(v.story))fail('Некорректный ID истории');
 if(Buffer.byteLength(JSON.stringify(v))>META/2)fail('Настройки браузера слишком большие',413);
 return {local:v.local,checkpoints:v.checkpoints,story:v.story??null};
}
async function inventory(base){
 const result=[],scopes={};let total=0;
 async function walk(path,name){
  if(!safe(name))fail('Непереносимое имя файла в библиотеке',409);
  const s=await lstat(path);if(s.isSymbolicLink()||relative(path,await realpath(path)))fail('Ссылки в данных не поддерживаются',409);
  if(s.isDirectory()){
   result.push({path,name,dir:true,mtime:s.mtimeMs});
   if(name==='data'||/^data\.migrations\/(?:[a-f0-9]{64}(?:-lazy)?|restore-[a-f0-9]{32})$/.test(name))scopes[hash(path)]=name;
   for(const f of (await readdir(path)).sort()){
    // Incomplete uploads and temporary atomic-write files are never committed data.
    if((f.endsWith('.tmp')&&!name.includes('/migration-sources'))||(f==='incoming'&&/^data(?:\.migrations\/[a-f0-9-]+)?$/.test(name)))continue;
    await walk(join(path,f),name+'/'+f);
   }
  }else if(s.isFile()){
   total+=s.size;if(total>LIMIT)fail('Библиотека превышает 48 GiB',413);
   result.push({path,name,size:s.size,mtime:s.mtimeMs});
  }else fail('Неподдерживаемый файл в библиотеке');
  if(result.length>1000000)fail('Слишком много файлов',413);
 }
 for(const [i,p] of paths(base).entries())if(await exists(p))await walk(p,ROOTS[i]);
 return {result,scopes,total};
}
function frame(value){const bytes=Buffer.from(JSON.stringify(value));const n=Buffer.alloc(4);n.writeUInt32BE(bytes.length);return [n,bytes]}
export async function packStarbridge(base,archive,key,browser,{version='unknown'}={}){
 const master=keyBytes(key),iv=randomBytes(12),prefix=Buffer.concat([MAGIC,iv]),cipher=createCipheriv('aes-256-gcm',master,iv);cipher.setAAD(prefix);master.fill(0);
 const snapshot=await inventory(base),meta={schema:1,version,browser:browserData(browser),scopes:snapshot.scopes};if(Buffer.byteLength(JSON.stringify(meta))>META)fail('Метаданные слишком большие',413);
 async function* records(){yield* frame(meta);for(const f of snapshot.result){yield* frame(f.dir?{name:f.name,dir:true}:{name:f.name,size:f.size});if(!f.dir){let n=0;for await(const chunk of createReadStream(f.path)){n+=chunk.length;if(n>f.size)fail('Данные изменились во время снимка',409);yield chunk}if(n!==f.size)fail('Данные изменились во время снимка',409)}}yield* frame({end:true})}
 try{
  await writeFile(archive,prefix,{flag:'wx',mode:0o600});
  await pipeline(Readable.from(records()),createGzip({level:3}),cipher,createWriteStream(archive,{flags:'a'}));
  const h=await open(archive,'a');try{await h.write(cipher.getAuthTag());await h.sync()}finally{await h.close()}
  const after=await inventory(base);if(JSON.stringify(snapshot.result)!==JSON.stringify(after.result))fail('Данные изменились во время снимка; повтори перенос',409);
  return {bytes:(await stat(archive)).size,files:snapshot.result.filter(x=>!x.dir).length};
 }catch(e){await rm(archive,{force:true});throw e}
}
// Bounded streaming parser; never allocate an entire story or archive in memory.
class Reader{
 constructor(stream){this.it=stream[Symbol.asyncIterator]();this.buf=Buffer.alloc(0)}
 async next(){while(!this.buf.length){const v=await this.it.next();if(v.done)return false;this.buf=v.value}return true}
 async *take(n){while(n){if(!await this.next())fail('Архив оборван');const k=Math.min(n,this.buf.length),b=this.buf.subarray(0,k);this.buf=this.buf.subarray(k);n-=k;yield b}}
 async read(n){const chunks=[];for await(const b of this.take(n))chunks.push(b);return Buffer.concat(chunks)}
 async frame(max){const n=(await this.read(4)).readUInt32BE();if(!n||n>max)fail('Некорректный заголовок архива');try{return JSON.parse((await this.read(n)).toString('utf8'))}catch{fail('Некорректный заголовок архива')}}
}
function remapBrowser(meta,base){
 const mapping=new Map();for(const [old,name] of Object.entries(meta.scopes??{})){
  if(!/^[a-f0-9]{64}$/.test(old)||!(/^data$|^data\.migrations\/(?:[a-f0-9]{64}(?:-lazy)?|restore-[a-f0-9]{32})$/.test(name)))fail('Некорректная область библиотеки');
  mapping.set(old,hash(name==='data'?base:join(base+'.migrations',name.split('/')[1])));
 }
 const mapKey=k=>k.split(':').map(p=>mapping.get(p)??p).join(':');const v=browserData(meta.browser);
 const remapSnapshot=value=>value&&typeof value==='object'&&mapping.has(value.scope)?{...value,scope:mapping.get(value.scope)}:value;
 function remapRecord(value){
  if(!value||typeof value!=='object')return value;
  const record=remapSnapshot(value);
  if(!record.saved&&!record.previous&&!Array.isArray(record.older))return record;
  return {...record,saved:remapSnapshot(record.saved),previous:remapSnapshot(record.previous),
   ...(Array.isArray(record.older)?{older:record.older.map(remapSnapshot)}:{})};
 }
 return {...v,local:v.local.map(([k,val])=>[mapKey(k),val]),checkpoints:v.checkpoints.map(([k,val])=>[mapKey(k),remapRecord(val)])};
}
export async function unpackStarbridge(archive,key,stage,base,{version='unknown'}={}){
 const master=keyBytes(key),s=await stat(archive);if(s.size<40||s.size>LIMIT)fail('Некорректный размер архива',413);const h=await open(archive,'r'),prefix=Buffer.alloc(20),tag=Buffer.alloc(16);
 try{await h.read(prefix,0,20,0);await h.read(tag,0,16,s.size-16)}finally{await h.close()}
 if(!prefix.subarray(0,8).equals(MAGIC))fail('Это не архив Starbridge');
 const decrypt=createDecipheriv('aes-256-gcm',master,prefix.subarray(8));master.fill(0);decrypt.setAAD(prefix);decrypt.setAuthTag(tag);
 await mkdir(stage,{mode:0o700});let stream,pipe;
 try{
  const gunzip=createGunzip();stream=gunzip;pipe=pipeline(createReadStream(archive,{start:20,end:s.size-17}),decrypt,gunzip);pipe.catch(()=>{});
  const r=new Reader(stream),meta=await r.frame(META);if(meta.schema!==1||meta.version!==version)fail('Версии Звёздочки различаются. Обнови обе до одной версии',409);
  const browser=remapBrowser(meta,base),seen=new Set();let total=0,files=0;
  for(;;){const f=await r.frame(HEAD);if(f.end===true)break;if(!safe(f.name)||seen.has(f.name.toLowerCase())||seen.size>=1000000)fail('Недопустимый путь или повтор файла');seen.add(f.name.toLowerCase());const target=join(stage,...f.name.split('/'));
   if(f.dir===true){await mkdir(target,{recursive:true,mode:0o700});continue}
   if(!Number.isSafeInteger(f.size)||f.size<0||(total+=f.size)>LIMIT)fail('Слишком большой снимок',413);
   if(ROOTS.includes(f.name))fail('Недопустимый корневой файл');await mkdir(dirname(target),{recursive:true,mode:0o700});const dest=await open(target,'wx',0o600);try{for await(const b of r.take(f.size))await dest.writeFile(b);await dest.sync()}finally{await dest.close()}files++;
  }
  if(await r.next())fail('Лишние данные в архиве');await pipe; // GCM authentication MUST finish before activation.
  for(const name of ROOTS)await mkdir(join(stage,name),{recursive:true,mode:0o700});
  const selection=await createLibrarySelection(join(stage,'data'));await selection.current();const list=await selection.list();if(list.warnings)fail('Архив содержит недоступные библиотеки',409);
  return {browser,files};
 }catch(e){stream?.destroy();await pipe?.catch(()=>{});await rm(stage,{recursive:true,force:true});if(e instanceof LibraryError)throw e;fail('Не удалось проверить архив: неверный код, повреждённые данные или недостаточно места',409)}
}
// The receiver stages a verified snapshot. Only the next supervised server boot
// may replace data directories. An interrupted boot resumes the same journal.
export async function scheduleStarbridge(base,stageId,browser,targetBrowser){
 const dir=vault(base);await privateDir(dir);if(!ID.test(stageId))fail('Некорректный перенос');const journal=join(dir,'transaction.json');if(await exists(journal))fail('Переезд уже ожидает перезапуска',409);if(await exists(join(dir,'browser-pending.json')))fail('Сначала заверши восстановление настроек браузера: обнови страницу',409);
 const stage=join(dir,'stage-'+stageId);await checkedDir(stage);for(const name of ROOTS)await checkedDir(join(stage,name));
 const backup=join(dir,'rollback-'+stageId);await mkdir(backup,{mode:0o700});await atomic(join(backup,'browser.json'),browserData(targetBrowser));
 await atomic(join(stage,'browser.json'),browserData(browser));
 const had=[];for(const p of paths(base)){const st=await exists(p);if(st)await checkedDir(p);had.push(!!st)}
 await atomic(journal,{schema:1,id:stageId,had});return {rollback:stageId};
}
export async function applyPendingStarbridge(base){
 const dir=vault(base),journal=join(dir,'transaction.json');if(!await exists(journal))return false;await checkedDir(dir);const j=JSON.parse(await readFile(journal,'utf8'));if(j.schema!==1||!ID.test(j.id)||!Array.isArray(j.had)||j.had.length!==3||j.had.some(x=>typeof x!=='boolean'))fail('Некорректный журнал Starbridge',409);
 const stage=join(dir,'stage-'+j.id),backup=join(dir,'rollback-'+j.id),targets=paths(base);await checkedDir(stage);await checkedDir(backup);
 try{for(const [i,name] of ROOTS.entries()){
   const next=join(stage,name),old=join(backup,name),dst=targets[i];
   const staged=!!await exists(next),previous=!!await exists(old),present=!!await exists(dst);
   // A missing staged directory is evidence of a completed rename only
   // when the old directory, if it existed, is already in the rollback.
   // Never activate a mixed instance after a missing/corrupt stage.
   if(staged){
    await checkedDir(next);
    if(previous)await checkedDir(old);
    if((!present&&previous!==j.had[i])||(previous&&!j.had[i]))fail('Неполный журнал Starbridge',409);
    if(present){if(!j.had[i]||previous)fail('Конфликт журнала Starbridge',409);await checkedDir(dst);await rename(dst,old)}
    await rename(next,dst);
   }else{
    if(!present||previous!==j.had[i])fail('Неполный журнал Starbridge',409);
    await checkedDir(dst);if(previous)await checkedDir(old);
   }
  }
  const selection=await createLibrarySelection(base);await selection.current();
  await atomic(join(dir,'browser-pending.json'),{id:j.id,...browserData(JSON.parse(await readFile(join(stage,'browser.json'),'utf8')))});
  await atomic(join(backup,'rollback-ready.json'),{schema:1,id:j.id});await rm(journal);await rm(stage,{recursive:true,force:true}).catch(()=>{});return true;
 }catch(e){
  // Restore every old directory, including the credential vault, if activation fails.
  for(const [i,name] of ROOTS.entries()){
   const next=join(stage,name),old=join(backup,name),dst=targets[i];
   const saved=!!await exists(old),staged=!!await exists(next),present=!!await exists(dst);
   // Untouched originals must never be mistaken for installed new data.
   if(saved){
    await checkedDir(old);
    if(present){await checkedDir(dst);if(staged)fail('Конфликт отката Starbridge; исходные папки сохранены',409);await rename(dst,next)}
    await rename(old,dst);
   }else if(!j.had[i]&&!staged&&present){await checkedDir(dst);await rename(dst,next)}
   else if(j.had[i]&&!present)fail('Не найдена исходная папка отката Starbridge',409);
  }
  await rm(join(backup,'rollback-ready.json'),{force:true});const pending=await pendingStarbridgeBrowser(base);if(pending?.id===j.id)await rm(join(dir,'browser-pending.json'),{force:true});await rm(journal);throw e;
 }
}
export async function listStarbridgeRollbacks(base){
 const dir=vault(base);if(!await exists(dir))return [];await checkedDir(dir);const entries=[];
 for(const name of (await readdir(dir)).filter(n=>/^rollback-[a-f0-9]{32}$/.test(n))){const path=join(dir,name),st=await lstat(path);if(st.isDirectory()&&!st.isSymbolicLink()&&await exists(join(path,'browser.json'))&&await exists(join(path,'rollback-ready.json')))entries.push({id:name.slice(9),createdAt:st.mtime.toISOString()})}
 return entries.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
export async function restoreStarbridgeRollback(base,rollback,currentBrowser){
 if(!ID.test(rollback))fail('Некорректная копия');const dir=vault(base),source=join(dir,'rollback-'+rollback);await checkedDir(dir);await checkedDir(source);const marker=JSON.parse(await readFile(join(source,'rollback-ready.json'),'utf8'));if(marker.schema!==1||marker.id!==rollback)fail('Копия ещё не готова',409);const oldBrowser=browserData(JSON.parse(await readFile(join(source,'browser.json'),'utf8'))),snapshot=await inventory(join(source,'data')),stageId=id(),stage=join(dir,'stage-'+stageId);
 await mkdir(stage,{mode:0o700});try{for(const f of snapshot.result){const dest=join(stage,...f.name.split('/'));if(f.dir)await mkdir(dest,{recursive:true,mode:0o700});else{await mkdir(dirname(dest),{recursive:true,mode:0o700});await copyFile(f.path,dest)}}for(const name of ROOTS)await mkdir(join(stage,name),{recursive:true,mode:0o700});const selection=await createLibrarySelection(join(stage,'data'));await selection.current();return {...await scheduleStarbridge(base,stageId,oldBrowser,currentBrowser),restarting:true}}catch(e){await rm(stage,{recursive:true,force:true});throw e}
}
export async function pendingStarbridgeBrowser(base){const p=join(vault(base),'browser-pending.json');if(!await exists(p))return null;return JSON.parse(await readFile(p,'utf8'))}
export async function ackStarbridgeBrowser(base,expected){const p=join(vault(base),'browser-pending.json'),v=await pendingStarbridgeBrowser(base);if(v?.id===expected)await rm(p);return {ok:true}}
function privateIPv4(ip){if(typeof ip!=='string'||! /^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(ip))return false;const n=ip.split('.').map(Number);return n.every(x=>x<=255)&&(+n[0]===10||n[0]===192&&n[1]===168||n[0]===172&&n[1]>=16&&n[1]<=31||n[0]===169&&n[1]===254||n[0]===100&&n[1]>=64&&n[1]<=127)}
function compareToken(a,b){return typeof a==='string'&&KEY.test(a)&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b))}
function parseCode(code,allowed=privateIPv4){if(typeof code!=='string'||code.length>2048||!code.startsWith('SB1.'))fail('Некорректный код переезда');let p;try{p=JSON.parse(Buffer.from(code.slice(4),'base64url').toString('utf8'))}catch{fail('Некорректный код переезда')}
 if(!allowed(p.ip)||!Number.isInteger(p.port)||p.port<1024||p.port>65535||!KEY.test(p.ticket))fail('Разрешён только адрес локальной сети');keyBytes(p.key);return p}
export async function receiveStarbridgeFile(input,path){let n=0;async function* limited(){for await(const b of input){n+=b.length;if(n>LIMIT)fail('Архив превышает 48 GiB',413);yield b}}try{await pipeline(Readable.from(limited()),createWriteStream(path,{flags:'wx',mode:0o600}));return n}catch(e){await rm(path,{force:true});throw e}}
export function createStarbridge(base,{version='unknown',interfaces=networkInterfaces,allowLoopback=false}={}){
 const allowed=ip=>privateIPv4(ip)||(allowLoopback&&ip==='127.0.0.1');
 const dir=vault(base);let offer=null,lan=null,timer=null,receiving=null;
 async function closeOffer(){clearTimeout(timer);if(lan){lan.closeAllConnections();lan.close();lan=null}if(offer){await rm(offer.path,{force:true});offer=null}}
 async function prepare(browser,{network=false,address=''}={}){
  await closeOffer();await privateDir(dir);const ticket=token(),key=token(),path=join(dir,'offer-'+id()+'.starlight');const data=await packStarbridge(base,path,key,browser,{version});offer={path,ticket,key,...data};let codes=[];
  try{if(network){let ips=[];try{ips=Object.values(interfaces()).flat().filter(x=>x.family==='IPv4'&&(!x.internal||allowLoopback)&&allowed(x.address)).map(x=>x.address)}catch{}
   // Some Android versions restrict enumeration. UDP connect selects a route without sending any packet.
   if(!ips.length){const ip=await new Promise(resolve=>{const socket=createSocket('udp4');let done=false;const finish=value=>{if(done)return;done=true;clearTimeout(timeout);try{socket.close()}catch{}resolve(value)};const timeout=setTimeout(()=>finish(null),1500);socket.once('error',()=>finish(null));try{socket.connect(9,'192.168.1.1',()=>finish(socket.address().address))}catch{finish(null)}});if(allowed(ip))ips.push(ip)}
   if(address){if(!allowed(address))fail('Введи локальный IPv4-адрес Wi-Fi');ips.unshift(address)}ips=[...new Set(ips)];if(!ips.length)fail('Wi-Fi адрес не найден. Укажи адрес телефона в дополнительных настройках',409);
   lan=createServer(async(req,res)=>{if(req.method!=='GET'||req.url!=='/starbridge'||!compareToken(req.headers['x-starbridge-ticket'],ticket)){res.writeHead(404);res.end();return}try{await serve(res,offer,req.headers.range)}catch{res.destroy()}});
   await new Promise((resolve,reject)=>{lan.once('error',reject);lan.listen(0,'0.0.0.0',resolve)});const port=lan.address().port;codes=ips.map(ip=>({ip,code:'SB1.'+Buffer.from(JSON.stringify({ip,port,ticket,key})).toString('base64url')}));
  }timer=setTimeout(()=>void closeOffer(),30*60*1000);timer.unref();return {ticket,key,codes,...data,expiresIn:1800}}
  catch(e){await closeOffer();throw e}
 }
 async function serve(res,item,range){const size=item.bytes;let from=0;if(range){const m=/^bytes=(\d+)-$/.exec(range);if(!m||!Number.isSafeInteger(Number(m[1]))||Number(m[1])>=size){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return}from=Number(m[1])}res.writeHead(from?206:200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="Starlight.starlight"','Content-Length':size-from,'Accept-Ranges':'bytes','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(from?{'Content-Range':`bytes ${from}-${size-1}/${size}`}:{})});await pipeline(createReadStream(item.path,{start:from}),res)}
 async function download(res,ticket,range){if(!offer||!compareToken(ticket,offer.ticket))fail('Снимок истёк',404);await serve(res,offer,range)}
 async function prepareReceive(browser){await privateDir(dir);receiving={ticket:token(),browser:browserData(browser)};return {ticket:receiving.ticket}}
 function receiver(ticket){if(!receiving||!compareToken(ticket,receiving.ticket))fail('Подтверди приём заново',403);return receiving}
 async function activate(archive,key,ticket){const target=receiver(ticket),stageId=id(),stage=join(dir,'stage-'+stageId);const data=await unpackStarbridge(archive,key,stage,base,{version});try{await scheduleStarbridge(base,stageId,data.browser,target.browser);receiving=null;return {files:data.files,rollback:stageId,restarting:true}}catch(e){await rm(stage,{recursive:true,force:true});throw e}}
 async function receiveFile(stream,key,ticket){receiver(ticket);keyBytes(key);const p=join(dir,'upload-'+id()+'.starlight');try{await receiveStarbridgeFile(stream,p);return await activate(p,key,ticket)}finally{await rm(p,{force:true})}}
 async function receiveNetwork(code,ticket){receiver(ticket);const p=parseCode(code,allowed),path=join(dir,'receive-'+hash(p.ticket)+'.part');let offset=(await exists(path))?.size??0;if(offset>LIMIT)fail('Некорректный частичный файл');
  try{const response=await new Promise((resolve,reject)=>{const req=get({host:p.ip,port:p.port,path:'/starbridge',headers:{'X-Starbridge-Ticket':p.ticket,...(offset?{Range:'bytes='+offset+'-'}:{})},timeout:30000},resolve);req.on('timeout',()=>req.destroy(Error('timeout')));req.on('error',reject)});
   if(response.statusCode===416&&offset){response.resume();await rm(path,{force:true});return receiveNetwork(code,ticket)}
   if(response.statusCode!==(offset?206:200)){response.resume();fail('Источник не отвечает или код истёк',409)}
   const len=Number(response.headers['content-length']),range=response.headers['content-range'];if(!Number.isSafeInteger(len)||len<1||offset+len>LIMIT||offset&&range!==`bytes ${offset}-${offset+len-1}/${offset+len}`){response.destroy();fail('Некорректный размер передачи',409)}
   let n=0;async function* chunks(){for await(const b of response){n+=b.length;if(n>len)fail('Некорректный размер передачи');yield b}}await pipeline(Readable.from(chunks()),createWriteStream(path,{flags:offset?'a':'wx',mode:0o600}));if(n!==len)fail('Передача прервана; повтори с тем же кодом',409);
  }catch(e){if(e instanceof LibraryError)throw e;fail('Передача прервана; повтори с тем же кодом',409)}
  try{return await activate(path,p.key,ticket)}finally{await rm(path,{force:true})}
 }
 return {prepare,download,closeOffer,prepareReceive,receiveFile,receiveNetwork};
}
