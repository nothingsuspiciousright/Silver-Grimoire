import {createHash} from 'node:crypto';
import {mkdir,open,lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {LibraryError} from './library-store.js';

// Operational tombstones, scoped to the server's base library, not a selected
// snapshot. Rolling back or switching a library must not re-arm old request IDs.
// Files store no provider, prompt, IDs in clear, credentials or story metadata.
export function createGenerationReceipts(base){
 const dir=join(base,'generation-start-receipts');
 function path(id){
  if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id))throw new LibraryError('Invalid generation job');
  return join(dir,createHash('sha256').update(id).digest('hex')+'.started');
 }
 function used(){throw new LibraryError('Generation job already used; create a new request to retry',409)}
 async function assertUnused(id){
  const dest=path(id);try{await lstat(dest);used()}catch(e){if(e.code!=='ENOENT')throw e}
 }
 async function syncDir(folder){
  // Node cannot open directories on Windows. File fsync still protects a
  // process restart there; POSIX also syncs the directory metadata.
  if(process.platform==='win32')return;
  const h=await open(folder,'r');try{await h.sync()}finally{await h.close()}
 }
 async function markStarted(id){
  const dest=path(id);
  await mkdir(dir,{recursive:true,mode:0o700});
  let handle;try{handle=await open(dest,'wx',0o600)}catch(e){if(e.code==='EEXIST')used();throw e}
  // Exclusive creation is the reservation. If fsync fails or the process is
  // interrupted here, retain the tombstone conservatively and never send.
  try{await handle.sync()}finally{await handle.close()}
  await syncDir(dir);await syncDir(base);
 }
 return {assertUnused,markStarted};
}
