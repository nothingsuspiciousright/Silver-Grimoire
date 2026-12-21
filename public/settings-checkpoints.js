import {formatDefaults,formatKeys,formatScope,formatSwitch,hasFormatText} from './roleplay-format.js';

// Keep the original IndexedDB key and the separate pre-restore safety slot.
// Opening an older record never rewrites it or consumes a slot.
export const checkpointHistory=record=>[record?.saved,...(record?.older??[])].filter(Boolean);
export function pushCheckpoint(record,value){
 return {...record,saved:value,older:checkpointHistory(record).slice(0,2),previous:record?.previous??null};
}

// Snapshot all orders of the presets included in this checkpoint. The minimal
// preset is a separate scope, only included when selected.
function scopes(record){
 const keys=new Set();
 if(!(record.shared??record.local)?.preset)keys.add(formatScope(null));
 for(const {id,preset} of record.presets){
  const orders=preset.prompt_order;
  if(!Array.isArray(orders)||!orders.length)keys.add(formatScope(id,'100001'));
  else for(const order of orders)keys.add(formatScope(id,order.character_id??'100001'));
 }
 return keys;
}
export function captureFormat(record,config){
 const orders={},texts={};
 for(const scope of scopes(record)){
  const states={};
  for(const key of formatKeys){
   const state=formatSwitch(config.states?.[scope],key);
   states[key]=state;
   if(state!==null)texts[key]=config.texts[key]??formatDefaults[key];
  }
  orders[scope]={states,positions:{...config.positions[scope]}};
 }
 return {texts,orders};
}

export function restoreFormat(record,config,mapping){
 const positions={...config.positions},states={...config.states},texts={...config.texts};
 for(const scope of scopes(record)){
  const [id,order]=JSON.parse(scope),target=formatScope(mapping.get(id)??id,order);
  const saved=record.format?.orders?.[scope];
  const switches={};
  for(const key of formatKeys){
   // A legacy checkpoint did not contain these virtual rows. Never synthesize
   // either one, even if the current factory configuration enables both.
   const state=saved?.states?.[key]??null;
   if(state!==true)switches[key]=state;
   if(state===null)continue;
   const text=record.format.texts?.[key];
   if(!hasFormatText(text))throw Error('Повреждён текст встроенного промпта.');
   if(text===formatDefaults[key])delete texts[key];else texts[key]=text;
  }
  if(Object.keys(switches).length)states[target]=switches;else delete states[target];
  if(saved?.positions&&Object.keys(saved.positions).length)positions[target]={...saved.positions};
  else delete positions[target];
 }
 return {revision:config.revision,texts,positions,states};
}
