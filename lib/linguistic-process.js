// Isolated local dictionary runtime. No provider, disk writes, or history input.
import {createLocalLinguistics} from './linguistic-local.js';
const engine=createLocalLinguistics();
let busy=false;
process.on('disconnect',()=>process.exit(0));
process.on('message',async message=>{
 if(busy||!message||!Number.isSafeInteger(message.id))return;
 busy=true;let response;
 try{
  if(message.op!=='linguistic'||typeof message.data?.query!=='string'||message.data.query.length>24000)throw Error('Invalid linguistic operation');
  engine.seedShards(message.data.shards);
  const result=await engine.prepare(message.data.query);response={id:message.id,result:{result,shards:engine.snapshotShards()}};
 }catch(e){response={id:message.id,error:String(e?.message||e).slice(0,200)}}
 busy=false;if(process.connected)process.send(response,e=>{if(e)process.exit(1)});
});
