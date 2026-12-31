// Small, disposable memo of model file digests. Source and model integrity
// are still checked by a high-resolution file fingerprint and the caller's
// live server build/probe. Never use a path alone as a model identity.
import {createHash,randomUUID} from 'node:crypto';
import {lstat,open,readFile,mkdir,writeFile,rename,rm} from 'node:fs/promises';
import {dirname} from 'node:path';
const sha=s=>createHash('sha256').update(s).digest('hex');
const fingerprint=st=>[st.dev,st.ino,st.size,st.mtimeNs,st.ctimeNs].map(String).join(':');
const validDigest=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export async function verifiedModelDigest(path,{signal,memoFile,openFile=open}={}){
 const check=()=>signal?.throwIfAborted();
 check();
 const first=await lstat(path,{bigint:true});
 if(!first.isFile())throw Error('Model file is not regular');
 const stamp=fingerprint(first),binding=sha(path),matches=st=>st.isFile()&&fingerprint(st)===stamp;
 if(memoFile)try{
  const stat=await lstat(memoFile);
  if(!stat.isFile()||stat.size>4096)throw Error('Invalid model digest memo');
  const memo=JSON.parse(await readFile(memoFile,{encoding:'utf8',signal}));
  check();
  if(memo.schema===1&&memo.binding===binding&&memo.stamp===stamp&&validDigest(memo.digest)&&memo.checksum===sha(JSON.stringify([binding,stamp,memo.digest]))&&matches(await lstat(path,{bigint:true}))){
   check();return memo.digest;
  }
 }catch{check();}
 // A cache miss or file change hashes the actual opened immutable snapshot.
 const handle=await openFile(path,'r');
 let digest;
 try{
  check();if(!matches(await handle.stat({bigint:true})))throw Error('Model file changed before hashing');
  const h=createHash('sha256');
  for await(const chunk of handle.createReadStream({signal,autoClose:false})){check();h.update(chunk);}
  check();if(!matches(await handle.stat({bigint:true}))||!matches(await lstat(path,{bigint:true})))throw Error('Model file changed during hashing');
  digest=h.digest('hex');
 }finally{await handle.close()}
 if(memoFile)try{
  check();await mkdir(dirname(memoFile),{recursive:true,mode:0o700});
  const tmp=memoFile+'.'+randomUUID()+'.tmp';
  try{
   check();await writeFile(tmp,JSON.stringify({schema:1,binding,stamp,digest,checksum:sha(JSON.stringify([binding,stamp,digest]))}),{flag:'wx',mode:0o600,signal});
   check();await rename(tmp,memoFile);
  }finally{await rm(tmp,{force:true})}
 }catch{check()}
 check();return digest;
}
