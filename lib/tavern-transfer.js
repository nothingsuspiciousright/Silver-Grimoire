// A temporary, single-use LAN receiver for a selected SillyTavern profile.
// This is not Starbridge (full Starlight restore). Nothing activates a library.
import {createServer} from 'node:http';
import {networkInterfaces} from 'node:os';
import {createSocket} from 'node:dgram';
import {randomBytes,createDecipheriv,createHmac,timingSafeEqual,createHash,hkdfSync} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {mkdtemp,mkdir,open,rm,stat,statfs,realpath,readdir,lstat} from 'node:fs/promises';
import {dirname,join,extname} from 'node:path';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {openZip} from './zip-reader.js';
import {scanMigration} from './migration-scan.js';
import {createMigrationSnapshot,migrationCapacity} from './migration-copy.js';
import {LibraryError} from './library-store.js';
import {MAX_VALIDATION_BYTES} from './migration-manifest.js';

const MAGIC=Buffer.from('TAVERN01'), LIMIT=MAX_VALIDATION_BYTES, MAX_WIRE=LIMIT+64*1024**2, TTL=30*60*1000;
const token=()=>randomBytes(32).toString('base64url');
const derive=(key,ticket,purpose)=>Buffer.from(hkdfSync('sha256',Buffer.from(key,'base64url'),Buffer.from(ticket,'base64url'),Buffer.from('TAVERN01 '+purpose),32));
const fail=(message,status=409)=>{throw new LibraryError(message,status)};
const safeEqual=(a,b)=>{if(typeof a!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)};
function privateIP(ip){if(typeof ip!=='string'||! /^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(ip))return false;const n=ip.split('.').map(Number);return n.every(v=>v<=255)&&(n[0]===10||n[0]===192&&n[1]===168||n[0]===172&&n[1]>=16&&n[1]<=31||n[0]===169&&n[1]===254||n[0]===100&&n[1]>=64&&n[1]<=127)}
const familyRules=[['chats',['.jsonl'],true],['characters',['.png','.json'],false],['User Avatars',['.png','.jpg','.jpeg','.webp','.gif','.bmp','.avif'],false],['user/images',['.png','.jpg','.jpeg','.webp','.gif','.bmp','.avif'],true],['user/files',null,true],['backgrounds',['.png','.jpg','.jpeg','.webp','.gif','.bmp','.avif'],true],...['worlds','OpenAI Settings','sysprompt','instruct','context','reasoning'].map(x=>[x,['.json'],false]),['Starlight Memory',['.json'],true],['group chats',['.jsonl'],true]];
// Reject OS aliases, reserved names, traversal, secrets and files outside the
// existing local migration inventory. Never unpack executables as installers.
export function tavernTransferPath(name){
 if(typeof name!=='string'||name.length>2048)return false;
 const p=name.split('/');if(p.length>34||p.some(x=>!x||x==='.'||x==='..'||/[\\:\x00-\x1f\x7f<>"|?*]/.test(x)||/[. ]$/.test(x)||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x)||/^secrets\.json$/i.test(x)))return false;
 if(name==='settings.json')return true;
 return familyRules.some(([folder,extensions,recurse])=>name.startsWith(folder+'/')&&(recurse||p.length===folder.split('/').length+1)&&(!extensions||extensions.includes(extname(name).toLowerCase())));
}
async function space(path,bytes){try{const s=await statfs(path,{bigint:true});if(s.bavail*s.bsize<BigInt(bytes))fail('Недостаточно места для временного переноса',413)}catch(e){if(e instanceof LibraryError)throw e}}
async function decryptArchive(wire,zip,key,ticket,signal){
 const size=(await stat(wire)).size;if(size<40||size>MAX_WIRE)fail('Некорректный размер передачи',413);
 const prefix=Buffer.alloc(20),tag=Buffer.alloc(16),h=await open(wire,'r');try{const a=await h.read(prefix,0,20,0),b=await h.read(tag,0,16,size-16);if(a.bytesRead!==20||b.bytesRead!==16||!prefix.subarray(0,8).equals(MAGIC))fail('Неизвестный формат переноса')}finally{await h.close()}
 const cipher=createDecipheriv('aes-256-gcm',derive(key,ticket,'encryption'),prefix.subarray(8));cipher.setAAD(prefix);cipher.setAuthTag(tag);
 try{await pipeline(createReadStream(wire,{start:20,end:size-17}),cipher,createWriteStream(zip,{flags:'wx',mode:0o600}),{signal})}catch{signal.throwIfAborted();fail('Не удалось проверить шифрование или записать архив')}
}
async function extractArchive(zipPath,source,signal,progress){
 const zip=await openZip(zipPath);try{
  const names=new Set();let bytes=0;
  for(const entry of zip.entries){const folded=entry.name.normalize('NFC').toLowerCase();if(!tavernTransferPath(entry.name)||names.has(folded)||!Number.isSafeInteger(entry.bytes)||entry.bytes<0||(bytes+=entry.bytes)>LIMIT)fail('Недопустимый путь, повтор или превышен лимит архива',413);names.add(folded)}
  if(!names.size)fail('Архив не содержит данных');await space(dirname(source),bytes+128*1024**2);
  await mkdir(source,{mode:0o700});let done=0;
  for(const entry of zip.entries){signal.throwIfAborted();const dest=join(source,...entry.name.split('/'));await mkdir(dirname(dest),{recursive:true,mode:0o700});await pipeline(Readable.from(zip.stream(entry,LIMIT)),createWriteStream(dest,{flags:'wx',mode:0o600}),{signal});progress(++done,zip.entries.length)}
  // scanMigration recognises a profile with settings or both core directories.
  // Selected-file transfers can omit these categories; empty markers contain no data.
  await mkdir(join(source,'chats'),{recursive:true,mode:0o700});await mkdir(join(source,'characters'),{recursive:true,mode:0o700});
 }finally{await zip.close()}
}
function proof(key,ticket){return createHmac('sha256',derive(key,ticket,'authentication')).update('TAVERN01:'+ticket).digest('base64url')}
function response(res,status,value){if(res.destroyed||res.headersSent)return;res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Connection':'close'});res.end(JSON.stringify(value))}
async function defaultIP(allowed,interfaces){let ips=[];try{ips=Object.values(interfaces()).flat().filter(x=>x.family==='IPv4'&&allowed(x.address)).map(x=>x.address)}catch{}
 if(ips.length)return ips[0];return new Promise(resolve=>{const s=createSocket('udp4');let done=false;const finish=ip=>{if(done)return;done=true;clearTimeout(timer);try{s.close()}catch{}resolve(allowed(ip)?ip:null)};const timer=setTimeout(()=>finish(null),1500);s.once('error',()=>finish(null));try{s.connect(9,'192.168.1.1',()=>finish(s.address().address))}catch{finish(null)}})}
const namespace=base=>'.tavern-transfer-'+createHash('sha256').update(base).digest('hex').slice(0,16)+'-';
export async function cleanTavernTransfers(base){const parent=await realpath(dirname(base)),prefix=namespace(base);for(const n of await readdir(parent)){if(!n.startsWith(prefix))continue;const m=/^(\d+)-[A-Za-z0-9]{6}$/.exec(n.slice(prefix.length));if(!m)continue;const pid=Number(m[1]);if(!Number.isSafeInteger(pid)||pid<=0)continue;try{process.kill(pid,0);continue}catch(e){if(e.code!=='ESRCH')continue}const p=join(parent,n),st=await lstat(p).catch(()=>null);if(st?.isDirectory()&&!st.isSymbolicLink()&&await realpath(p)===p)await rm(p,{recursive:true,force:true})}}
export function createTavernTransfer(base,{interfaces=networkInterfaces,allowLoopback=false,ttl=TTL,beginActivity=()=>({finish(){}}),canReceive=()=>true}={}){
 const allowed=ip=>privateIP(ip)||(allowLoopback&&ip==='127.0.0.1');let session=null,starting=false;
 function status(){if(!session)return {state:'idle'};const {state,expiresAt,bytes,total,progress,scan,result,error}=session;return {state,expiresAt,bytes,total,progress,scan,result,error}}
 function stopListener(s,force=false){if(!s.listener)return;s.listener.close(()=>{});if(force)s.listener.closeAllConnections();s.listener=null}
 function clear(s){if(s.cleanup)return s.cleanup;s.state='cancelling';s.controller.abort();stopListener(s,true);clearTimeout(s.timer);s.cleanup=(async()=>{await s.work?.catch(()=>{});await rm(s.dir,{recursive:true,force:true});if(session===s)session=null})();return s.cleanup}
 async function cancel(){if(starting)fail('Подключение ещё создаётся');if(!session)return status();if(session.state==='importing')fail('Дождись завершения импорта');await clear(session);return status()}
 async function expire(s){if(session!==s||s.state==='importing')return;await clear(s).catch(()=>{})}
 function setExpiry(s,ms){clearTimeout(s.timer);s.expiresAt=Date.now()+ms;s.timer=setTimeout(()=>void expire(s),ms);s.timer.unref()}
 async function start(address=''){
  if(starting||session)fail('Закрой предыдущий перенос перед новым');starting=true;let s;
  try{const ip=address||await defaultIP(allowed,interfaces);if(!allowed(ip))fail('Укажи локальный IPv4 Wi-Fi');const parent=await realpath(dirname(base));const dir=await mkdtemp(join(parent,namespace(base)+process.pid+'-'));s={dir,state:'waiting',ticket:token(),key:token(),controller:new AbortController(),expiresAt:Date.now()+ttl,bytes:0,total:null};session=s;
   const listener=createServer({requestTimeout:60*60*1000,headersTimeout:30000},(req,res)=>{
    if(!canReceive()||session!==s||s.state!=='waiting'||Date.now()>=s.expiresAt||req.method!=='POST'||req.url!=='/tavern-transfer'||req.headers['content-type']!=='application/octet-stream'||!safeEqual(req.headers['x-tavern-ticket'],s.ticket)||!safeEqual(req.headers['x-tavern-proof'],proof(s.key,s.ticket))){response(res,404,{error:'Недоступно'});req.resume();return}
    const len=req.headers['content-length']===undefined?null:Number(req.headers['content-length']);if(len!==null&&(!Number.isSafeInteger(len)||len<40||len>MAX_WIRE)){response(res,413,{error:'Размер архива превышает лимит'});return}
    s.state='receiving';s.total=len;setExpiry(s,60*60*1000);const activity=beginActivity();s.work=(async()=>{
     const wire=join(s.dir,'archive.enc'),zip=join(s.dir,'archive.zip'),source=join(s.dir,'profile'),signal=s.controller.signal;
     try{if(len!==null)await space(s.dir,len+128*1024**2);
      async function* chunks(){let nextCheck=0;for await(const b of req){signal.throwIfAborted();s.bytes+=b.length;if(s.bytes>MAX_WIRE||len!==null&&s.bytes>len)fail('Архив превышает лимит',413);if(s.bytes>=nextCheck){await space(s.dir,128*1024**2+b.length);nextCheck=s.bytes+64*1024**2}yield b}if(len!==null&&s.bytes!==len)fail('Передача оборвалась')}
      await pipeline(Readable.from(chunks()),createWriteStream(wire,{flags:'wx',mode:0o600}),{signal});s.state='validating';req.socket.setTimeout(0);await space(s.dir,s.bytes+128*1024**2);await decryptArchive(wire,zip,s.key,s.ticket,signal);await rm(wire,{force:true});await extractArchive(zip,source,signal,(done,total)=>{s.progress={done,total}});await rm(zip,{force:true});
      const scan=await scanMigration(source,{validate:true,signal,manifestLimits:{progress:p=>{s.progress=p}}});if(scan.state!=='scanned'||scan.partial||scan.validation?.limited)fail('Переданная библиотека не прошла полную проверку');scan.validation.capacity=await migrationCapacity(base,scan.validation,{lazy:true});s.scan=scan;s.state='ready';setExpiry(s,ttl);s.key='';s.ticket='';response(res,200,{ok:true});stopListener(s);
     }catch(e){s.key='';s.ticket='';s.state='failed';s.error=e instanceof LibraryError?e.message:'Передача прервана или архив повреждён';response(res,400,{error:s.error});stopListener(s);await rm(s.dir,{recursive:true,force:true}).catch(()=>{})}finally{activity.finish()}
    })();
   });s.listener=listener;listener.setTimeout(60000,socket=>socket.destroy());await new Promise((resolve,reject)=>{listener.once('error',reject);listener.listen(0,ip,resolve)});listener.on('error',()=>void expire(s));setExpiry(s,ttl);
   const code='TV1.'+Buffer.from(JSON.stringify({ip,port:listener.address().port,ticket:s.ticket,key:s.key})).toString('base64url');return {...status(),code};
  }catch(e){if(s)await clear(s).catch(()=>{});if(e instanceof LibraryError)throw e;fail('Не удалось открыть локальный приёмник. Проверь IPv4 Wi-Fi.')}finally{starting=false}
 }
 async function commit(fingerprint){const s=session;if(!s||s.state!=='ready'||Date.now()>=s.expiresAt||fingerprint!==s.scan.validation.fingerprint)fail('Сначала проверь полученный архив');if(s.scan.validation.capacity?.spaceAllowed===false)fail('Недостаточно места для новой библиотеки',413);
  s.state='importing';clearTimeout(s.timer);const activity=beginActivity();try{const result=await createMigrationSnapshot(base,{source:join(s.dir,'profile'),fingerprint,lazy:true,signal:s.controller.signal,progress:p=>{s.progress=p}});s.result=result;s.state='complete';await rm(s.dir,{recursive:true,force:true}).catch(()=>{});s.scan=null;return status()}catch(e){s.state='failed';s.error=e instanceof LibraryError?e.message:'Не удалось создать отдельную библиотеку';await rm(s.dir,{recursive:true,force:true}).catch(()=>{});throw e}finally{activity.finish();setExpiry(s,ttl)}
 }
 return {start,status,cancel,commit,close:async()=>{if(session&&session.state!=='importing')await clear(session)}};
}
