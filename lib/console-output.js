// Diagnostics are optional: never let a slow/suspended terminal stall a
// generation or reserve unbounded memory. On POSIX, console.log on a TTY
// performs a synchronous write; async fs.write keeps that syscall off JS.
import {write as fsWrite} from 'node:fs';
const LIMIT=8*1024*1024;
// Windows interactive TTY writes are already asynchronous; keep Node's
// console Unicode translation there instead of writing raw CRT bytes.
const systemWrite=process.platform==='win32'
 ? (fd,buffer,offset,length,position,done)=>{const stream=fd===1?process.stdout:fd===2?process.stderr:null;return stream?.isTTY===true?stream.write(buffer.subarray(offset,offset+length),error=>done(error,length)):fsWrite(fd,buffer,offset,length,position,done)}
 : fsWrite;
export function createAsyncConsoleWriter({fd=1,writeBytes=systemWrite,maxBytes=LIMIT,retryMs=50}={}){
 const queue=[];let retained=0,busy=false,retry=null,disabled=false,dropped=0,unreported=0;
 function discard(n=1){dropped+=n;unreported+=n;}
 function enqueue(buffer){queue.push({buffer,offset:0});retained+=buffer.length;}
 function pump(){
  if(busy||retry||disabled)return;
  if(!queue.length&&unreported){
   const notice=Buffer.from('[Starlight · Console Trace] '+unreported+' diagnostic record(s) omitted because terminal output exceeded its buffer.\n');
   unreported=0;if(notice.length<=maxBytes)enqueue(notice);
  }
  if(!queue.length)return;
  const item=queue[0];busy=true;
  const complete=(error,written)=>{
   busy=false;
   if(error?.code==='EAGAIN'||error?.code==='EWOULDBLOCK'||error?.code==='EINTR'||(!error&&written===0)){
    retry=setTimeout(()=>{retry=null;pump()},retryMs);retry.unref?.();return;
   }
   if(error||!Number.isSafeInteger(written)||written<0||written>item.buffer.length-item.offset){
    // Broken output is not an application failure. Avoid retrying a dead
    // terminal on every generation; diagnostics remain available elsewhere.
    discard(queue.length);queue.length=0;retained=0;disabled=true;return;
   }
   item.offset+=written;
   if(item.offset===item.buffer.length){retained-=queue.shift().buffer.length;}
   pump();
  };
  try{writeBytes(fd,item.buffer,item.offset,item.buffer.length-item.offset,null,complete)}catch(error){complete(error)}
 }
 function writeRaw(chunk){
  if(!Buffer.isBuffer(chunk)&&!(chunk instanceof Uint8Array))return false;
  const size=chunk.byteLength;
  if(!size)return true;
  if(disabled||size>maxBytes||retained+size>maxBytes){discard();pump();return false;}
  enqueue(Buffer.from(chunk));pump();return true;
 }
 function write(text){
  if(typeof text!=='string')return false;
  const size=Buffer.byteLength(text,'utf8')+1;
  if(disabled||size>maxBytes||retained+size>maxBytes){discard();pump();return false;}
  enqueue(Buffer.from(text+'\n','utf8'));pump();return true;
 }
 return {write,writeRaw,stats:()=>({retainedBytes:retained,queuedRecords:queue.length,dropped,disabled})};
}
const consoleOutput=createAsyncConsoleWriter(),consoleErrors=createAsyncConsoleWriter({fd:2});
export const writeDiagnosticConsole=consoleOutput.write;
export const diagnosticConsoleStats=consoleOutput.stats;

export const writeDiagnosticError=consoleErrors.write;
export function drainChildConsole(child){child.stdout?.on('data',consoleOutput.writeRaw);child.stderr?.on('data',consoleErrors.writeRaw);return child}
