import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {prepareStoryDiagnostic,zipStoryDiagnostic} from '../lib/story-diagnostic-export.js';
import {openZip} from '../lib/zip-reader.js';
import {createHash} from 'node:crypto';
async function bytes(iter){const parts=[];for await(const part of iter)parts.push(Buffer.from(part));return Buffer.concat(parts)}
test('complete diagnostic JSON and ZIP bind all selected rows, alternatives and memory to the same immutable revision',async t=>{
 const root=await mkdtemp(join(tmpdir(),'history-export-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const narrative=createNarrative(root,createLibrary(root));
 let story=await narrative.create({title:'Фикстура 星',text:'First original'});
 const id=story.id;
 story=await narrative.mutate(id,{revision:story.revision,op:'alternate',message:(await narrative.snapshot(id,story.revision)).rowIds[0],text:'First selected ✦'});
 story=await narrative.mutate(id,{revision:story.revision,op:'append',text:'Последнее сообщение'});
 story=await narrative.mutate(id,{revision:story.revision,op:'memory',action:{type:'evidence-config',genesis:true,anima:true}});
 const revision=story.revision,memory=await narrative.memory(id,revision);
 const expected=[];for await(const r of narrative.contextRows(id,revision))expected.push(r);
 // New generation after inspector opens must not leak into pinned exports.
 await narrative.mutate(id,{revision,op:'append',text:'Newer message'});
 for(const include of [false,true]){
  const prepared=await prepareStoryDiagnostic(narrative,id,revision,include),json=await bytes(prepared()),data=JSON.parse(json);
  assert.equal(data.story,id);assert.equal(data.revision,revision);assert.equal(data.messages,2);assert.deepEqual(data.rows,expected);
  assert.equal(data.rows[0].mes,'First selected ✦');assert(data.rows[0].swipes.includes('First original'));assert(data.rows[0].swipes.includes('First selected ✦'));
  assert(!json.includes('Newer message'));assert.equal(Object.hasOwn(data,'memory'),include);
  if(include){assert.deepEqual(data.memory,memory.memory);assert.deepEqual(data.volumeSignatures,memory.volumeSignatures)}
  const file=join(root,include?'memory.zip':'history.zip'),name=include?'history-memory.json':'history.json';
  await writeFile(file,await bytes(zipStoryDiagnostic(prepared(),name)));
  const zip=await openZip(file);try{assert.deepEqual(zip.entries.map(e=>e.name),[name]);assert.deepEqual(await zip.buffer(zip.entries[0],16*1024*1024),json)}finally{await zip.close()}
 }
});
test('a long streamed UTF-8 history produces a real compressed ZIP with CRC integrity',async t=>{
 const root=await mkdtemp(join(tmpdir(),'history-zip-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const text='Много текста ✦ '.repeat(10000);
 async function* chunks(){for(let i=0;i<40;i++)yield text}
 const path=join(root,'long.zip'),zipBytes=await bytes(zipStoryDiagnostic(chunks(),'history.json'));await writeFile(path,zipBytes);
 const hash=createHash('sha256');for(let i=0;i<40;i++)hash.update(text);
 assert(zipBytes.length<Buffer.byteLength(text)*40/10);
 const zip=await openZip(path);try{const result=createHash('sha256');for await(const chunk of zip.stream(zip.entries[0],16*1024*1024))result.update(chunk);assert.equal(result.digest('hex'),hash.digest('hex'))}finally{await zip.close()}
});
