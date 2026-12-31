import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,rm,writeFile,readFile,open,rename,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifiedModelDigest} from '../lib/model-file-digest.js';
const sha=s=>createHash('sha256').update(s).digest('hex');
test('large model digest is read once, misses on a modified or replaced file, and rejects corrupt memos',async t=>{
 const root=await mkdtemp(join(tmpdir(),'model-digest-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const file=join(root,'fake.gguf'),memoFile=join(root,'memo','e5.json');const data=Buffer.alloc(1024*1024,23);
 await writeFile(file,data);let opens=0;const openFile=(...args)=>{opens++;return open(...args)};
 const read=()=>verifiedModelDigest(file,{memoFile,openFile});
 assert.equal(await read(),sha(data));assert.equal(opens,1);
 assert.equal(await read(),sha(data));assert.equal(opens,1,'verified unchanged model must not be opened/read again');
 data[0]=42;await writeFile(file,data);assert.equal(await read(),sha(data));assert.equal(opens,2);
 const next=join(root,'replacement');data[1]=83;await writeFile(next,data);await rename(next,file);
 assert.equal(await read(),sha(data));assert.equal(opens,3);
 const memo=JSON.parse(await readFile(memoFile,'utf8'));memo.digest='0'.repeat(64);await writeFile(memoFile,JSON.stringify(memo));
 assert.equal(await read(),sha(data));assert.equal(opens,4);
 assert.equal(await read(),sha(data));assert.equal(opens,4);
 const abort=new AbortController();abort.abort();await assert.rejects(verifiedModelDigest(file,{memoFile,signal:abort.signal,openFile}),{name:'AbortError'});
 assert.equal(opens,4);
});
test('unwritable memo is optional; model source must remain a regular file',async t=>{
 const root=await mkdtemp(join(tmpdir(),'model-digest-bad-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const file=join(root,'fake.gguf'),memoFile=join(file,'memo.json');await writeFile(file,'test');
 assert.equal(await verifiedModelDigest(file,{memoFile}),sha('test'));
 const link=join(root,'link.gguf');try{await symlink(file,link)}catch(e){if(e.code==='EPERM')return;throw e}
 await assert.rejects(verifiedModelDigest(link,{memoFile}),/not regular/);
});

test('both cache identities stay byte-identical to legacy formula and probe the live model every time',async t=>{
 const {localModelKey}=await import('../lib/semantic-cache.js'),{localRerankerKey}=await import('../lib/reranker-cache.js');
 const root=await mkdtemp(join(tmpdir(),'model-key-compatible-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const file=join(root,'fake.gguf');await writeFile(file,'synthetic model');
 let build='first',e5Probes=0,bgeProbes=0,propsReads=0;
 const fetcher=async url=>{assert.ok(url.endsWith('/props'));propsReads++;return Response.json({model_path:file,build_info:build,default_generation_settings:{n_ctx:1024}})};
 const vec=[1,...Array(383).fill(0)],scores=[0.78,-0.23];
 const eOpts={fetcher,memoFile:join(root,'e5.json'),embed:async()=>{e5Probes++;return [vec]}};
 const bOpts={fetcher,memoFile:join(root,'bge.json'),rerank:async()=>{bgeProbes++;return scores}};
 const expectedE=()=>sha(JSON.stringify(['e5-passage-v1',sha('synthetic model'),build,vec.map(x=>Math.round(x*1e6))]));
 const expectedB=()=>sha(JSON.stringify(['bge-pair-v1',sha('synthetic model'),build,1024,scores]));
 for(let i=0;i<2;i++){assert.equal(await localModelKey(eOpts),expectedE());assert.equal(await localRerankerKey(bOpts),expectedB())}
 assert.equal(e5Probes,2);assert.equal(bgeProbes,2);assert.equal(propsReads,4);
 build='second';assert.equal(await localModelKey(eOpts),expectedE());assert.equal(await localRerankerKey(bOpts),expectedB());
 assert.equal(e5Probes,3);assert.equal(bgeProbes,3);assert.equal(propsReads,6);
});
