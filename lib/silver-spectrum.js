import {Prompt,PromptCollection,Message,MessageCollection,ChatCompletion} from './silver-spectrum-engine.js';
// The native compiler remains the source of truth for token counts and source metadata.
export function presetCollection(prompts){
 const collection=new PromptCollection(),ids=new Set();
 for(const p of prompts){
  if(!p||typeof p.identifier!=='string'||!p.identifier||ids.has(p.identifier))throw Error('Invalid or duplicate prompt identifier');
  ids.add(p.identifier);
  const item=new Prompt(p);item.native=p;collection.add(item);
 }
 return collection;
}
export function countedMessage(row,cost){
 if(!Number.isFinite(cost)||cost<0)throw Error('Invalid message token cost');
 const m=new Message(row.role,row.content,row.source);m.tokens=cost;
 if(row.completionName)m.name=row.completionName;
 m.native=row;return m;
}
export function createSpectrumBudget(context,output,mandatory=0){
 const completion=new ChatCompletion();completion.setTokenBudget(context,output);
 completion.reserveBudget(mandatory);
 return completion;
}
// Allocate a contiguous suffix. Preserve native history provenance and never skip
// a newer oversized message in order to include older history.
export function allocateHistory(completion,history,cost){
 const selected=new MessageCollection('history');completion.add(selected);
 for(let i=history.length-1;i>=0;i--){
  const m=countedMessage(history[i],cost(history[i]));
  if(!completion.canAfford(m))break;
  // Upstream insertion skips empty content; native raw history preserves it.
  if(m.content||m.tool_calls)completion.insertAtEnd(m,'history');
  else{selected.add(m);completion.reserveBudget(m)}
 }
 selected.collection.reverse();
 return selected.getCollection().map(m=>m.native);
}
export function allocateOptional(completion,row,cost){
 const m=countedMessage(row,cost);if(!completion.canAfford(m))return false;
 completion.add(new MessageCollection('optional:'+row.source,m));return true;
}
// Build the final prompt from original MessageCollections, not from a second
// independent allocation. Overflow previews remain inspectable and blocked.
export function assembleSpectrum(rows,cost,context,output){
 const collection=new MessageCollection('assembled');
 for(const row of rows)collection.add(countedMessage(row,cost(row)));
 const completion=new ChatCompletion();completion.setTokenBudget(context,output);
 const fits=completion.canAfford(collection);
 if(fits)completion.add(collection);
 else completion.getMessages().add(collection);
 const messages=collection.getCollection().some(m=>!m.content&&!m.tool_calls)
  ?collection.flatten().map(m=>({role:m.role,content:m.content,...(m.name?{name:m.name}:{})}))
  :completion.getChat();
 return {messages,tokens:completion.getTotalTokenCount(),fits};
}

/** Chronicle-only hysteresis. The prior anchor is an index in the supplied
 * unmodified candidate history, or -1 when unavailable. Never skip the tail.
 * Headroom is created only when the full candidate history no longer fits.
 */
export function stableHorizon(history,cost,available,minimum,protectedCount,anchor=-1){
 const n=history.length;
 let start=n,total=0;
 while(start>0){const next=cost(history[start-1]);if(total+next>available)break;total+=next;start--}
 if(start===0)return {start:0,headroom:0,reason:'all-fit'};
 const required=Math.max(0,minimum),protectedStart=Math.max(0,n-protectedCount);
 if(start>protectedStart||total<required)return {start,headroom:0,reason:'pressure'};
 if(Number.isInteger(anchor)&&anchor>=start&&anchor<n&&anchor<=protectedStart){
  let retained=0;for(let i=anchor;i<n;i++)retained+=cost(history[i]);
  if(retained>=required)return {start:anchor,headroom:available-retained,reason:'retained'};
 }
 const target=Math.min(4096,Math.floor(Math.max(0,available)*0.05));
 let chosen=start;
 while(chosen<protectedStart&&chosen<n-1&&available-total<target){
  const next=cost(history[chosen]);if(total-next<required)break;
  total-=next;chosen++;
 }
 return {start:chosen,headroom:available-total,reason:'rebased'};
}
