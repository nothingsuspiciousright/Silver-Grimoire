// The provider callback is synchronous. Do not accumulate an unbounded
// response queue when a sleeping browser stops reading. Below the cap
// frames are still sent losslessly in order. Above it detach the socket,
// not an individual frame: direct generation's existing close handler
// cancels and preserves Recovery Vault; independently owned drafts keep
// their server-side disposition. The cap bounds pending bytes, not total
// reply length. No timeout or abort for ordinary brief backpressure.
export const MAX_PENDING_GENERATION_BYTES=8*1024*1024;
export function writeGenerationFrame(response,frame,{limit=MAX_PENDING_GENERATION_BYTES}={}){
 if(response.destroyed||response.writableEnded)return false;
 const bytes=Buffer.byteLength(frame),pending=Number(response.writableLength)||0;
 if(pending+bytes>limit){response.destroy();return false}
 try{response.write(frame);return true}catch{response.destroy();return false}
}
