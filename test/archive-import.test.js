import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Readable} from 'node:stream';
import {deflateRawSync} from 'node:zlib';
import {createIdentity} from '../lib/identity-store.js';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createSpectrum} from '../lib/spectrum-store.js';
import {makeBackup,restoreBackup} from '../lib/library-backup.js';
import {importArchive,matchCharacter} from '../lib/archive-import.js';
import {openZip} from '../lib/zip-reader.js';
const crc=b=>{let c=-1;for(const x of b){c^=x;for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1}return (c^(-1))>>>0};
function zip(files,{badCRC=false,zip64=false}={}){
 const local=[],central=[];let offset=0;
 for(const [name,value] of files){const n=Buffer.from(name),raw=Buffer.from(value),data=deflateRawSync(raw),sum=crc(raw)^(badCRC?1:0),l=Buffer.alloc(30),c=Buffer.alloc(46);
  l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt16LE(0x800,6);l.writeUInt16LE(8,8);l.writeUInt32LE(sum>>>0,14);l.writeUInt32LE(data.length,18);l.writeUInt32LE(raw.length,22);l.writeUInt16LE(n.length,26);
  c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(0x800,8);c.writeUInt16LE(8,10);c.writeUInt32LE(sum>>>0,16);c.writeUInt32LE(data.length,20);c.writeUInt32LE(raw.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42);
  local.push(l,n,data);central.push(c,n);offset+=l.length+n.length+data.length;
 }
 const cd=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);
 if(zip64){const z=Buffer.alloc(56),loc=Buffer.alloc(20);z.writeUInt32LE(0x06064b50);z.writeBigUInt64LE(44n,4);z.writeBigUInt64LE(BigInt(files.length),24);z.writeBigUInt64LE(BigInt(files.length),32);z.writeBigUInt64LE(BigInt(cd.length),40);z.writeBigUInt64LE(BigInt(offset),48);loc.writeUInt32LE(0x07064b50);loc.writeBigUInt64LE(BigInt(offset+cd.length),8);loc.writeUInt32LE(1,16);end.writeUInt16LE(65535,8);end.writeUInt16LE(65535,10);end.writeUInt32LE(0xffffffff,12);end.writeUInt32LE(0xffffffff,16);return Buffer.concat([...local,cd,z,loc,end])}
 return Buffer.concat([...local,cd,end]);
}
const chat=(name,body)=>JSON.stringify({character_name:name,user_name:'User',chat_metadata:{}})+'\n'+JSON.stringify({name,mes:body,is_user:false,swipes:[body,'other'],swipe_id:0,extra:{note:'retain'}})+'\n';
function png(name){const signature=Buffer.from([137,80,78,71,13,10,26,10]),ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(1);ihdr.writeUInt32BE(1,4);ihdr[8]=8;ihdr[9]=6;const chunk=(type,b)=>{const head=Buffer.alloc(8);head.writeUInt32BE(b.length);head.write(type,4);const tail=Buffer.alloc(4);tail.writeUInt32BE(crc(Buffer.concat([Buffer.from(type),b])));return Buffer.concat([head,b,tail])};return Buffer.concat([signature,chunk('IHDR',ihdr),chunk('tEXt',Buffer.from('chara\0'+Buffer.from(JSON.stringify({name,description:'Imported defs'})).toString('base64'))),chunk('IEND',Buffer.alloc(0))])}
test('Assistant profile persists and is not an RP card',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-assistant-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),portrait=(await identity.upload(png('portrait'))).hash;
 const saved=await identity.saveAssistant({revision:0,definitions:'My instructions',portrait});
 assert.equal(saved.revision,1);assert.deepEqual(await createIdentity(root).assistant(),saved);assert.equal((await identity.list()).items.length,0);
 const library=createLibrary(root),narrative=createNarrative(root,library,identity),spectrum=createSpectrum(root,narrative,identity);t.after(()=>spectrum.resetLinguistics());
 const story=await narrative.create({assistant:true});const preview=await spectrum.preview({story:story.id,revision:story.revision,draft:'Hello'});
 assert.deepEqual(preview.messages,[{role:'system',content:'My instructions'},{role:'user',content:'Hello'}]);
 await assert.rejects(identity.saveAssistant({revision:0,definitions:'stale'}),/изменился/);
});
test('ZIP64 batch imports only cards with chats, deduplicates and merges without touching raw history',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-archive-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const library=createLibrary(root),identity=createIdentity(root),narrative=createNarrative(root,library,identity);
 const old=await identity.save({kind:'character',payload:{name:'Alice Smith',description:'Original definitions'}});
 await narrative.create({title:'Already here',text:'Different history',binding:{character:old.id}});
 const files=[['wrapper/Unseen/Already here.jsonl',chat('Unseen','Changed contents')],['wrapper/Alice-Smith/One.jsonl',chat('Alice Smith','Existing')],['wrapper/Bob.card/Two.jsonl',chat('Bob','New')],['wrapper/Bob.card.png',png('Bob')],['wrapper/Unused.png',png('Unused')],['wrapper/Сова/Three.jsonl',chat('Сова','Missing card')],['wrapper/Bob.card/copy.jsonl',chat('Bob','New')]];
 const archive=zip(files,{zip64:true});const run=()=>importArchive({root,library,identity,narrative,stream:Readable.from([archive])});
 const r=await run();assert.equal(r.imported,3);assert.equal(r.duplicates,2);assert.equal(r.duplicateTitles,1);assert.equal(r.skippedTitles[0].title,'Already here');assert.equal(r.created,1);assert.equal(r.placeholders,1);assert.equal(r.existing,1);assert.equal(r.ignoredCards,1);assert.deepEqual(r.errors,[]);
 const cards=(await identity.list()).items;assert.equal(cards.length,3);const bob=cards.find(x=>x.name==='Bob'),owl=cards.find(x=>x.name==='Сова');assert.ok(bob.portrait);assert.equal(owl.portrait,null);
 assert.equal((await identity.get(old.id)).payload.description,'Original definitions');
 const list=(await narrative.list()).stories;assert.equal(list.length,4);assert.equal(list.filter(s=>s.lazy).length,3);assert.equal((await run()).duplicates,5);
 const restart=createNarrative(root,library,identity),merged=await restart.mergeCharacter(bob.id,old.id);assert.equal(merged.moved,1);assert.equal(merged.archived,true);
 const story=(await restart.list()).stories.find(x=>x.title==='Two');assert.equal(story.identity.character,old.id);assert.equal(story.lazy,true);
 const opened=await restart.materialize(story.id);assert.equal(opened.identity.character,old.id);assert.equal(opened.messages,1);assert.equal(opened.lazy,undefined);
 const exported=[];for await(const line of restart.exportRows(story.id,opened.revision))exported.push(String(line));assert.ok(exported.join('').includes('"swipes":["New","other"]'));
 assert.equal((await identity.list({trash:true})).items[0].id,bob.id);
 const backup=root+'-backup',restored=root+'-restored';t.after(()=>Promise.all([rm(backup,{recursive:true,force:true}),rm(restored,{recursive:true,force:true})]));
 await identity.saveAssistant({revision:0,definitions:'Backup me'});await makeBackup(root,backup);await restoreBackup(backup,restored);
 const restoredIdentity=createIdentity(restored),restoredNarrative=createNarrative(restored,createLibrary(restored),restoredIdentity);assert.equal((await restoredIdentity.assistant()).definitions,'Backup me');
 assert.equal((await restoredNarrative.list()).stories.filter(s=>s.lazy).length,2);
});
test('ZIP refuses traversal and verifies CRC before publishing',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-zip-'));t.after(()=>rm(root,{recursive:true,force:true}));const path=join(root,'a.zip');
 await writeFile(path,zip([['../escape.jsonl','abc']]));await assert.rejects(openZip(path),/Небезопасный/);
 await writeFile(path,zip([['safe.jsonl','abc']],{badCRC:true}));const reader=await openZip(path);try{await assert.rejects(reader.buffer(reader.entries[0],100),/CRC/)}finally{await reader.close()}
 assert.equal(matchCharacter(['Alice'],[{names:['Alice']},{names:['ALICE']}]).ambiguous,true);
});
