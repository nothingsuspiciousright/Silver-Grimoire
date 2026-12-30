import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createLinguisticInstaller} from '../lib/linguistic-installer.js';
const file=(name,text)=>[name,Buffer.byteLength(text),createHash('sha1').update('blob '+Buffer.byteLength(text)+'\0').update(text).digest('hex')];
test('verified install reuses unchanged resources and protects old pack on mismatch',async()=>{
 const p=await mkdtemp(join(tmpdir(),'starlight-dict-')),old=join(p,'linguistic-local'),source=join(p,'source');
 try{
  await mkdir(old);await mkdir(source);await writeFile(join(old,'manifest.json'),'same');await writeFile(join(old,'b'),'old');await writeFile(join(source,'b'),'bad');
  const index={commit:'fixture',files:[file('manifest.json','same'),file('b','new')]};let downloads=0,invalidated=0;const progress=[];
  const svc=createLinguisticInstaller({project:p,index,fetchSource:async()=>{downloads++;return source},onInstalled:()=>invalidated++});
  await assert.rejects(svc.install({progress:x=>progress.push(x)}),/mismatched/);assert.equal(await readFile(join(old,'b'),'utf8'),'old');assert.equal(invalidated,0);
  await writeFile(join(source,'b'),'new');await svc.install({progress:x=>progress.push(x)});assert.equal((await svc.status()).state,'ready');assert.equal(await readFile(join(old,'b'),'utf8'),'new');assert.equal(progress.at(-1).reused,1);assert.equal(invalidated,1);assert.equal(downloads,2);
  await svc.install();assert.equal(downloads,2);
 }finally{await rm(p,{recursive:true,force:true})}
});
test('local source works without network, cancellation preserves existing pack',async()=>{
 const p=await mkdtemp(join(tmpdir(),'starlight-dict-')),src=join(p,'source');try{await mkdir(src);await writeFile(join(src,'manifest.json'),'x');const index={commit:'a',files:[file('manifest.json','x')]};
 const svc=createLinguisticInstaller({project:p,index,fetchSource:async()=>{throw Error('unexpected network')}});
 const c=new AbortController();c.abort();await assert.rejects(svc.install({mode:'local',source:src,signal:c.signal}));assert.equal((await svc.status()).state,'not installed');
 await svc.install({mode:'local',source:src});assert.equal((await svc.status()).state,'ready');
 }finally{await rm(p,{recursive:true,force:true})}
});

 test('bundled resources are preferred and bypass network installation',async()=>{const p=await mkdtemp(join(tmpdir(),'starlight-bundle-'));try{const root=join(p,'linguistic-bundled'),index={commit:'a',files:[file('manifest.json','x')]};await mkdir(root);await writeFile(join(root,'manifest.json'),'x');await writeFile(join(root,'.constellations-pack.json'),JSON.stringify({commit:'a',files:1,bytes:1}));const svc=createLinguisticInstaller({project:p,index,fetchSource:async()=>{throw Error('network must not be used')}});assert.equal((await svc.status()).origin,'bundled');assert.equal((await svc.install()).state,'ready');const {preferredLinguisticRoot,verifyPack}=await import('../lib/linguistic-bundle.js');assert.equal(preferredLinguisticRoot(p,index),root);assert.equal((await verifyPack(root,index)).files,1);await writeFile(join(root,'manifest.json'),'y');await assert.rejects(verifyPack(root,index),/mismatch/)}finally{await rm(p,{recursive:true,force:true})}});

test('dictionary inventory remains cached across panel reads until explicit refresh, including missing and restored packs',async()=>{
 const p=await mkdtemp(join(tmpdir(),'starlight-dict-status-')),root=join(p,'linguistic-bundled'),index={commit:'a',files:[file('manifest.json','x')]};
 try{
  const svc=createLinguisticInstaller({project:p,index});
  const first=await svc.status();assert.equal(first.state,'not installed');
  await mkdir(root);await writeFile(join(root,'manifest.json'),'x');await writeFile(join(root,'.constellations-pack.json'),JSON.stringify({commit:'a',files:1,bytes:1}));
  assert.equal((await svc.status()).state,'not installed');
  const results=await Promise.all([svc.status({refresh:true}),svc.status({refresh:true}),svc.status()]);
  assert(results.every(x=>x.state==='ready'&&x.origin==='bundled'));
  await rm(join(root,'manifest.json'));
  assert.equal((await svc.status()).state,'ready');
  assert.equal((await svc.status({refresh:true})).state,'not installed');
 }finally{await rm(p,{recursive:true,force:true})}
});
