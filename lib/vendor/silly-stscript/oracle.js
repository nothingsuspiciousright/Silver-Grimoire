import {state,isTrueBoolean} from './bridge.js';
export function normalizeDialog(kind,args,value){
 const text=String(value??'').slice(0,16000);
 if(kind==='input')return {kind,text,initial:String(args.default??'').slice(0,16384),placeholder:String(args.placeholder??'').slice(0,200),ok:String(args.okButton??'OK').slice(0,80)};
 if(isTrueBoolean(args.multiple))throw Error('Multiple selection not supported yet');
 let labels;try{labels=JSON.parse(String(args.labels??''))}catch{throw Error('Invalid button labels')}
 if(!Array.isArray(labels)||labels.length<1||labels.length>12)throw Error('Button count limit');
 labels=labels.map(x=>typeof x==='string'?x:x?.text);
 if(labels.some(x=>typeof x!=='string'||!x.trim()||x.length>200)||new Set(labels).size!==labels.length)throw Error('Invalid button label');
 return {kind:'buttons',text,labels};
}
async function ask(kind,a,v){
 const s=state();
 if(s.automation||typeof s.requestDialog!=='function')throw Error('Interactive command requires a manual browser run');
 if(++s.dialogCount>8)throw Error('Script dialog count limit');
 if(a.onSuccess||a.onCancel)throw Error('Input callbacks are not supported yet');
 const d=normalizeDialog(kind,a,v),start=Date.now();
 const reply=await s.requestDialog(d);
 s.deadline+=Date.now()-start;
 if(reply.cancelled){a._abortController.abort('Dialog cancelled',true);return ''}
 return reply.value;
}
export function registerOracle(add){
 add('input',(a,v)=>ask('input',a,v),{aliases:['prompt']});
 add('buttons',(a,v)=>ask('buttons',a,v));
}
