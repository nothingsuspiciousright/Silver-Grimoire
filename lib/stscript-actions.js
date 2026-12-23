// Narrow typed application actions, without credentials or direct store access.
export function loreFieldValue(field,value){
 if(typeof value!=='string'||value.length>100000)throw Error('Invalid lore value');
 if(['content','comment'].includes(field))return value;
 if(['key','keysecondary'].includes(field))return value.split(',').map(x=>x.trim()).filter(Boolean).slice(0,100);
 if(['disable','constant','selective'].includes(field)){
  if(!['true','false','on','off','1','0'].includes(value.toLowerCase()))throw Error('Boolean expected');
  return ['true','on','1'].includes(value.toLowerCase());
 }
 if(['sticky','cooldown','delay','order','depth','probability'].includes(field)){
  const n=Number(value),max=field==='probability'?100:1000;
  if(!value.trim()||!Number.isSafeInteger(n)||n<0||n>max)throw Error('Invalid numeric lore field');
  return n;
 }
 throw Error('Lore field not supported for writing');
}
export function validateAction(action){
 if(!action||typeof action!=='object'||Array.isArray(action))throw Error('Invalid script action');
 const id=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
 const str=(x,n)=>typeof x==='string'&&x.length<=n;
 switch(action.kind){
  case 'append':if(!['user','assistant'].includes(action.role)||!str(action.text,100000)||!action.text.trim())throw Error('Invalid message');break;
  case 'edit':if(!id(action.message)||!str(action.text,100000)||!action.text.trim())throw Error('Invalid message edit');break;
  case 'select':if(!id(action.message)||!Number.isSafeInteger(action.variant)||action.variant<0||action.variant>10000)throw Error('Invalid swipe');break;
  case 'lore':if(!id(action.book)||!Number.isSafeInteger(action.revision)||!str(action.uid,128)||!str(action.field,64)||!str(action.value,100000))throw Error('Invalid lore action');loreFieldValue(action.field,action.value);break;
  case 'preset':if(!id(action.preset))throw Error('Invalid preset');break;
  default:throw Error('Unsupported script action');
 }
 return action;
}
export function applyLoreField(payload,uid,field,value){
 const entries=payload?.entries;
 if(!entries||typeof entries!=='object')throw Error('Lore entries unavailable');
 const keys=Object.keys(entries).filter(k=>String(entries[k]?.uid??entries[k]?.id??k)===uid);
 if(keys.length!==1||!entries[keys[0]]||typeof entries[keys[0]]!=='object')throw Error('Lore entry not found or ambiguous');
 const out=structuredClone(payload);out.entries[keys[0]][field]=loreFieldValue(field,value);return out;
}
