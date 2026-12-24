import {auxiliaryConnection,requestCompletion} from './generation.js';
import {LibraryError} from './library-store.js';
import {letterMessages,LETTER_MAX_REPLY} from '../public/v-letters-core.js';
export function createCorrespondence(fetcher=fetch){
 let running=false;
 return async function reply(body,signal){
  if(running)throw new LibraryError('Другое письмо ещё в пути',409);
  let messages;try{messages=letterMessages(body.id,body.history,body.text,body.guardian)}catch(e){throw new LibraryError(e.message,400)}
  const config=auxiliaryConnection(body.connection,{stream:false});
  running=true;
  try{
   signal.throwIfAborted();
   const result=await requestCompletion(config,messages,2048,signal,()=>{},fetcher);
   signal.throwIfAborted();
   const text=typeof result.text==='string'?result.text.trim():'';
   if(!text||text.length>LETTER_MAX_REPLY)throw new LibraryError('Модель вернула пустое или слишком длинное письмо',502);
   return {text,model:config.model};
  }finally{running=false}
 };
}
