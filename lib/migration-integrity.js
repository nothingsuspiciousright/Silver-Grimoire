// Independent verification of immutable copied migration sources.
import {createHash} from 'node:crypto';
import {open,lstat,realpath,readFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join,relative} from 'node:path';
import {LibraryError} from './library-store.js';
const safe=p=>typeof p==='string'&&p.split('/').every(x=>x&&x!=='.'&&x!=='..'&&!/[\\:\x00-\x1f]/.test(x));
const hashOK=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const fail=(s)=>{throw new LibraryError(s,409)};
async function metadata(root,name,max){const p=join(root,name),st=await lstat(p);if(!st.isFile()||st.size>max||relative(p,await realpath(p)))fail('Invalid migration metadata');return JSON.parse(await readFile(p,'utf8'))}
export async function migrationIntegrity(root,{signal,progress=()=>{},requireManifest=false}={}){
 root=await realpath(root);
 let manifest;try{manifest=await metadata(root,'migration-integrity.json',32*1024*1024)}catch(e){if(e.code==='ENOENT'&&!requireManifest)return {state:'unavailable',verified:0};throw e}
 const report=await metadata(root,'migration-report.json',4*1024*1024);
 if(manifest.schema!==1||!hashOK(manifest.fingerprint)||manifest.fingerprint!==report.fingerprint||!Array.isArray(manifest.files)||manifest.files.length!==report.sourceFiles||manifest.files.length>20000)fail('Invalid integrity manifest');
 const seen=new Set(),byPath=new Map();for(const f of manifest.files){
  if(!f||!safe(f.path)||seen.has(f.path)||!hashOK(f.sha256)||!Number.isSafeInteger(f.bytes)||f.bytes<0)fail('Invalid integrity entry');seen.add(f.path);byPath.set(f.path,f);
 }
 if(report.lazy){const catalog=await metadata(root,'migration-lazy.json',64*1024*1024);
  if(catalog.schema!==1||!Array.isArray(catalog.stories)||catalog.stories.length!==report.stats?.lazyStories)fail('Invalid lazy catalog');
  const ids=new Set(),paths=new Set();
  for(const s of catalog.stories){if(!s||typeof s.id!=='string'||!/^[a-f0-9]{32}$/.test(s.id)||ids.has(s.id)||paths.has(s.path)||!s.path?.startsWith('chats/'))fail('Invalid lazy catalog entry');ids.add(s.id);paths.add(s.path);
   for(const f of [s,s.memoryExport].filter(Boolean)){const original=byPath.get(f.path);if(!original||original.sha256!==f.sha256||original.bytes!==f.bytes)fail('Lazy catalog differs from original manifest')}
  }
 }
 let verified=0,bytes=0;const failures=[];const buf=Buffer.allocUnsafe(128*1024);
 for(const f of manifest.files){signal?.throwIfAborted();let h;try{
  const p=join(root,'migration-sources',...f.path.split('/')),st=await lstat(p);
  if(!st.isFile()||st.size!==f.bytes||relative(p,await realpath(p)))fail('Missing or redirected archive file');
  h=await open(p,constants.O_RDONLY|(constants.O_NOFOLLOW??0));const initial=await h.stat();if(initial.dev!==st.dev||initial.ino!==st.ino||initial.size!==st.size)fail('Archive changed');
  const digest=createHash('sha256');let at=0;
  while(at<f.bytes){signal?.throwIfAborted();const {bytesRead:n}=await h.read(buf,0,Math.min(buf.length,f.bytes-at),at);if(!n)fail('Truncated archive file');digest.update(buf.subarray(0,n));at+=n;bytes+=n}
  const end=await h.stat(),last=await lstat(p);
  if(end.size!==initial.size||end.mtimeMs!==initial.mtimeMs||end.ctimeMs!==initial.ctimeMs||last.ino!==initial.ino||last.dev!==initial.dev||digest.digest('hex')!==f.sha256)fail('Archive hash mismatch');
  verified++;
 }catch(e){signal?.throwIfAborted();failures.push({path:f.path,reason:'Missing, changed or unreadable archive file'})}finally{await h?.close()}
 progress({phase:'verify',done:verified+failures.length,total:manifest.files.length,bytes});
 }
 return {state:failures.length?'failed':'verified',verified,total:manifest.files.length,bytes,failures};
}
