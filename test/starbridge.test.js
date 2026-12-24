import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,readFile,writeFile,readdir,rename,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {get,createServer} from 'node:http';
import {createIdentity} from '../lib/identity-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createLibrary} from '../lib/library-store.js';
import {createCredentials} from '../lib/credentials.js';
import {createLibrarySelection} from '../lib/library-selection.js';
import {makeBackup} from '../lib/library-backup.js';
import {packStarbridge,unpackStarbridge,scheduleStarbridge,applyPendingStarbridge,pendingStarbridgeBrowser,ackStarbridgeBrowser,createStarbridge,listStarbridgeRollbacks,restoreStarbridgeRollback} from '../lib/starbridge.js';
const version='test',empty={local:[],checkpoints:[],story:null},hash=s=>createHash('sha256').update(s).digest('hex'),key=()=>randomBytes(32).toString('base64url');
async function setup(t){const root=await mkdtemp(join(tmpdir(),'starlight-starbridge-'));t.after(()=>rm(root,{recursive:true,force:true}));const src=join(root,'source'),dst=join(root,'destination');await mkdir(src);await mkdir(dst);return {root,src,dst}}
test('portable full move preserves vault, identities, every revision, selected library, browser scopes and rollback',async t=>{
 const {root,src,dst}=await setup(t),identity=createIdentity(src),story=createNarrative(src,createLibrary(src),identity),profile=randomUUID(),address='https://example.test/v1',secret='synthetic-test-only-secret';
 const vault=createCredentials(src);await vault.set(profile,address,secret,'Fixture');await vault.setupPassword('fixture-password');
 const card=await identity.save({kind:'character',payload:{name:'Fixture',description:'Definitions'}});let s=await story.create({title:'Story',text:'First',binding:{character:card.id}});const msg=(await story.snapshot(s.id)).rowIds[0];s=await story.mutate(s.id,{revision:s.revision,op:'alternate',message:msg,text:'Other'});const branch=await story.mutate(s.id,{revision:s.revision,op:'branch',message:msg,title:'Branch'});
 const backup=join(root,'backup');await makeBackup(src,backup);const selection=await createLibrarySelection(src),restored=await selection.restore(backup);await selection.select(restored.id,'original');
 await mkdir(src+'.backups');await makeBackup(src,join(src+'.backups','fixture'));
 const oldProfile=randomUUID(),targetVault=createCredentials(dst);await targetVault.set(oldProfile,address,'old-secret');await writeFile(join(dst,'keep.txt'),'old instance');
 const archive=join(root,'transfer.starlight'),k=key(),scope=hash(restored.root),browser={story:s.id,local:[['starlight-connections-v1',JSON.stringify({selected:profile})],['starlight_generation_options','{}'],['starlight-magic-v1:'+scope,'{"prefs":true}']],checkpoints:[[scope+':'+s.id,{scope,story:s.id,saved:{scope},older:[{scope},{scope}],previous:{scope}}]]};
 await packStarbridge(src,archive,k,browser,{version});assert.equal((await readFile(archive)).includes(Buffer.from(secret)),false);
 const transferId=randomUUID().replaceAll('-',''),dir=dst+'.starbridge';await mkdir(dir);const stage=join(dir,'stage-'+transferId);const imported=await unpackStarbridge(archive,k,stage,dst,{version});assert.equal(imported.browser.story,s.id);const nextScope=hash(join(dst+'.migrations',restored.id));assert.equal(imported.browser.local[2][0],'starlight-magic-v1:'+nextScope);assert.equal(imported.browser.checkpoints[0][1].scope,nextScope);
 const movedSettings=imported.browser.checkpoints[0][1];
 for(const item of [movedSettings.saved,...movedSettings.older,movedSettings.previous])assert.equal(item.scope,nextScope);
 await scheduleStarbridge(dst,transferId,imported.browser,empty);assert.equal(await readFile(join(dst,'keep.txt'),'utf8'),'old instance');assert.equal(await applyPendingStarbridge(dst),true);assert.equal(await applyPendingStarbridge(dst),false);
 assert.equal((await (await createLibrarySelection(dst)).current()).id,restored.id);const moved=createCredentials(dst);assert.equal((await moved.resolve({profileId:profile,endpoint:address})).key,secret);const entries=await moved.list(profile,address);assert.equal(entries.passwordConfigured,true);assert.equal((await moved.reveal(entries.attachedId,'fixture-password')).key,secret);
 const native=createNarrative(dst,createLibrary(dst),createIdentity(dst));assert.deepEqual(await native.snapshot(s.id),await story.snapshot(s.id));assert.deepEqual(await native.snapshot(branch.id),await story.snapshot(branch.id));assert.deepEqual(await createIdentity(dst).get(card.id),await identity.get(card.id));assert.equal((await readdir(dst+'.backups')).includes('fixture'),true);
 const pending=await pendingStarbridgeBrowser(dst);assert.equal(pending.id,transferId);await ackStarbridgeBrowser(dst,'wrong');assert.ok(await pendingStarbridgeBrowser(dst));await ackStarbridgeBrowser(dst,transferId);assert.equal(await pendingStarbridgeBrowser(dst),null);
 const rollback=join(dir,'rollback-'+transferId,'data');assert.equal(await readFile(join(rollback,'keep.txt'),'utf8'),'old instance');assert.equal((await createCredentials(rollback).resolve({profileId:oldProfile,endpoint:address})).key,'old-secret');assert.equal((await vault.resolve({profileId:profile,endpoint:address})).key,secret);assert.equal((await listStarbridgeRollbacks(dst))[0].id,transferId);await restoreStarbridgeRollback(dst,transferId,imported.browser);await applyPendingStarbridge(dst);assert.equal(await readFile(join(dst,'keep.txt'),'utf8'),'old instance');assert.equal((await createCredentials(dst).resolve({profileId:oldProfile,endpoint:address})).key,'old-secret');assert.equal((await listStarbridgeRollbacks(dst)).length,2);
});
test('wrong key, corrupt archive, or different version never activate and leave target unchanged',async t=>{
 const {root,src,dst}=await setup(t);await writeFile(join(src,'message.txt'),'hello');await writeFile(join(dst,'original.txt'),'keep');const archive=join(root,'a'),k=key();await packStarbridge(src,archive,k,empty,{version});
 await assert.rejects(unpackStarbridge(archive,key(),join(root,'wrong'),dst,{version}));await assert.rejects(unpackStarbridge(archive,k,join(root,'version'),dst,{version:'other'}));
 const bytes=await readFile(archive);bytes[bytes.length-1]^=1;await writeFile(archive,bytes);await assert.rejects(unpackStarbridge(archive,k,join(root,'bad'),dst,{version}));assert.equal(await readFile(join(dst,'original.txt'),'utf8'),'keep');assert.equal(await applyPendingStarbridge(dst),false);assert.equal((await readdir(root)).some(x=>['wrong','version','bad'].includes(x)),false);
});
test('reject data symlinks rather than copy files outside the instance',async t=>{const {root,src}=await setup(t);const secret=join(root,'private.txt');await writeFile(secret,'private');await symlink(secret,join(src,'link'));await assert.rejects(packStarbridge(src,join(root,'archive'),key(),empty,{version}));});
test('restart resumes transaction after old root was moved, then preserves browser receipt',async t=>{const {root,src,dst}=await setup(t);await writeFile(join(src,'new.txt'),'new');await writeFile(join(dst,'old.txt'),'old');const k=key(),archive=join(root,'a');await packStarbridge(src,archive,k,empty,{version});const transferId=randomUUID().replaceAll('-',''),dir=dst+'.starbridge';await mkdir(dir);const stage=join(dir,'stage-'+transferId),data=await unpackStarbridge(archive,k,stage,dst,{version});await scheduleStarbridge(dst,transferId,data.browser,empty);await rename(dst,join(dir,'rollback-'+transferId,'data'));assert.equal(await applyPendingStarbridge(dst),true);assert.equal(await readFile(join(dst,'new.txt'),'utf8'),'new');assert.equal(await readFile(join(dir,'rollback-'+transferId,'data','old.txt'),'utf8'),'old');});
test('private LAN offer rejects unauthenticated request and resumes an encrypted range',async t=>{
 const {src,dst}=await setup(t);
 await writeFile(join(src,'message.txt'),randomBytes(200000));const opts={version,allowLoopback:true,interfaces:()=>({test:[{family:'IPv4',internal:true,address:'127.0.0.1'}]})};const sender=createStarbridge(src,opts),receiver=createStarbridge(dst,opts);t.after(()=>sender.closeOffer());const offer=await sender.prepare(empty,{network:true});const p=JSON.parse(Buffer.from(offer.codes[0].code.slice(4),'base64url'));const request=(headers={})=>new Promise((resolve,reject)=>get({host:p.ip,port:p.port,path:'/starbridge',headers},resolve).on('error',reject));
 let res=await request();assert.equal(res.statusCode,404);res.resume();res=await request({'X-Starbridge-Ticket':p.ticket});assert.equal(res.statusCode,200);const chunks=[];for await(const b of res)chunks.push(b);const full=Buffer.concat(chunks),tgt=await receiver.prepareReceive(empty);await writeFile(join(dst+'.starbridge','receive-'+hash(p.ticket)+'.part'),full.subarray(0,8192));
 const production=createStarbridge(dst,{version});const prod=await production.prepareReceive(empty);await assert.rejects(production.receiveNetwork(offer.codes[0].code,prod.ticket),/локальной сети/);const result=await receiver.receiveNetwork(offer.codes[0].code,tgt.ticket);assert.equal(result.restarting,true);await applyPendingStarbridge(dst);assert.deepEqual(await readFile(join(dst,'message.txt')),await readFile(join(src,'message.txt')));
});

test('missing staged sibling cannot silently activate a mixed installation; untouched originals remain',async t=>{
 const {root,src,dst}=await setup(t);
 for(const [base,value] of [[src,'new'],[dst,'old']]){
  await writeFile(join(base,'story.txt'),value);
  await mkdir(base+'.migrations');await writeFile(join(base+'.migrations','marker.txt'),value);
  await mkdir(base+'.backups');await writeFile(join(base+'.backups','marker.txt'),value);
 }
 const k=key(),archive=join(root,'a');await packStarbridge(src,archive,k,empty,{version});
 const transferId=randomUUID().replaceAll('-',''),dir=dst+'.starbridge';await mkdir(dir);
 const stage=join(dir,'stage-'+transferId);const data=await unpackStarbridge(archive,k,stage,dst,{version});
 await scheduleStarbridge(dst,transferId,data.browser,empty);
 // Corruption after scheduling: missing stage while old sibling still exists.
 await rm(join(stage,'data.migrations'),{recursive:true});
 await assert.rejects(applyPendingStarbridge(dst),/Неполный журнал/);
 assert.equal(await readFile(join(dst,'story.txt'),'utf8'),'old');
 assert.equal(await readFile(join(dst+'.migrations','marker.txt'),'utf8'),'old');
 assert.equal(await readFile(join(dst+'.backups','marker.txt'),'utf8'),'old');
 assert.equal(await pendingStarbridgeBrowser(dst),null);
 assert.equal((await listStarbridgeRollbacks(dst)).length,0);
 assert.equal(await readFile(join(src,'story.txt'),'utf8'),'new');
 assert.equal(await applyPendingStarbridge(dst),false);
});

test('every directory rename boundary resumes the same whole-instance transaction',async t=>{
 for(let boundary=0;boundary<=6;boundary++)await t.test('boundary '+boundary,async t=>{
  const {root,src,dst}=await setup(t);
  for(const base of [src,dst])for(const suffix of ['', '.migrations','.backups']){
   await mkdir(base+suffix,{recursive:true});await writeFile(join(base+suffix,'marker.txt'),base===src?'new':'old');
  }
  const k=key(),archive=join(root,'a');await packStarbridge(src,archive,k,empty,{version});
  const transferId=randomUUID().replaceAll('-',''),dir=dst+'.starbridge';await mkdir(dir);const stage=join(dir,'stage-'+transferId),backup=join(dir,'rollback-'+transferId);
  const data=await unpackStarbridge(archive,k,stage,dst,{version});await scheduleStarbridge(dst,transferId,data.browser,empty);
  const suffixes=['','.migrations','.backups'];for(let i=0;i<boundary;i++){
   const suffix=suffixes[Math.floor(i/2)],name='data'+suffix;
   if(i%2===0)await rename(dst+suffix,join(backup,name));else await rename(join(stage,name),dst+suffix);
  }
  assert.equal(await applyPendingStarbridge(dst),true);
  for(const suffix of suffixes){assert.equal(await readFile(join(dst+suffix,'marker.txt'),'utf8'),'new');assert.equal(await readFile(join(backup,'data'+suffix,'marker.txt'),'utf8'),'old');}
  assert.equal((await pendingStarbridgeBrowser(dst)).id,transferId);
 });
});

test('actual network disconnect preserves encrypted progress and retry resumes without activating early',async t=>{
 const {root,src,dst}=await setup(t),k=key(),ticket=key(),archive=join(root,'network.starlight');
 await writeFile(join(src,'payload.bin'),randomBytes(256*1024));await writeFile(join(dst,'keep.txt'),'original');
 await packStarbridge(src,archive,k,empty,{version});const bytes=await readFile(archive),requests=[];
 const server=createServer((req,res)=>{
  if(req.headers['x-starbridge-ticket']!==ticket){res.writeHead(404);res.end();return}
  requests.push(req.headers.range??null);
  if(requests.length===1){
   res.writeHead(200,{'Content-Length':bytes.length});res.write(bytes.subarray(0,32768));
   setTimeout(()=>res.destroy(),50);return;
  }
  const start=Number(/^bytes=(\d+)-$/.exec(req.headers.range??'')?.[1]);
  if(!Number.isSafeInteger(start)||start<=0||start>=bytes.length){res.writeHead(400);res.end();return}
  res.writeHead(206,{'Content-Length':bytes.length-start,'Content-Range':`bytes ${start}-${bytes.length-1}/${bytes.length}`});res.end(bytes.subarray(start));
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 t.after(()=>{server.closeAllConnections();server.close()});
 const code='SB1.'+Buffer.from(JSON.stringify({ip:'127.0.0.1',port:server.address().port,ticket,key:k})).toString('base64url');
 const receiver=createStarbridge(dst,{version,allowLoopback:true}),target=await receiver.prepareReceive(empty);
 await assert.rejects(receiver.receiveNetwork(code,target.ticket),/Передача прервана/);
 const part=join(dst+'.starbridge','receive-'+hash(ticket)+'.part'),partial=(await readFile(part)).length;
 assert.ok(partial>0&&partial<bytes.length);assert.equal(await readFile(join(dst,'keep.txt'),'utf8'),'original');assert.equal(await applyPendingStarbridge(dst),false);
 const received=await receiver.receiveNetwork(code,target.ticket);assert.equal(received.restarting,true);
 assert.deepEqual(requests,[null,'bytes='+partial+'-']);assert.equal(await readFile(join(dst,'keep.txt'),'utf8'),'original');
 assert.equal(await applyPendingStarbridge(dst),true);assert.deepEqual(await readFile(join(dst,'payload.bin')),await readFile(join(src,'payload.bin')));
 await assert.rejects(readFile(part),{code:'ENOENT'});
});

test('Starbridge remaps global settings checkpoint key and all retained snapshot scopes',async t=>{
 const {root,src,dst}=await setup(t),scope=hash(src),next=hash(dst),snapshot={scope,schema:2,shared:null},archive=join(root,'global.starlight'),k=key();
 await packStarbridge(src,archive,k,{...empty,checkpoints:[[scope+':global',{saved:snapshot,older:[snapshot],previous:snapshot}]]},{version});
 const stage=join(root,'global-stage'),value=await unpackStarbridge(archive,k,stage,dst,{version});
 assert.deepEqual(value.browser.checkpoints,[[next+':global',{saved:{...snapshot,scope:next},older:[{...snapshot,scope:next}],previous:{...snapshot,scope:next}}]]);
});
