// SPDX-License-Identifier: AGPL-3.0-only
// Based on SillyTavern public/scripts/extensions.js blob f4a5131a0db1982e1865df5aa980984ed4b95f1d.
// Original manifest comparator and ordered interceptor loop adapted to native capabilities.
// No remote scripts or automatic installation. Only explicitly registered trusted modules.
export const sortManifestsByOrder = (a, b) => parseInt(a.loading_order) - parseInt(b.loading_order) || String(a.display_name).localeCompare(String(b.display_name));
const identifier=/^[a-z][a-z0-9-]{0,63}$/;
const key='starlight-constellations-v1';
const clone=v=>JSON.parse(JSON.stringify(v));
export function validateManifest(m){
 if(!m||!identifier.test(m.id)||typeof m.display_name!=='string'||!m.display_name.trim()||m.display_name.length>120)throw Error('Invalid extension manifest');
 const loading_order=Number(m.loading_order??100);
 if(!Number.isInteger(loading_order)||Math.abs(loading_order)>100000)throw Error('Invalid loading order');
 const dependencies=m.dependencies??[];
 if(!Array.isArray(dependencies)||dependencies.length>32||dependencies.some(x=>!identifier.test(x)||x===m.id))throw Error('Invalid dependencies');
 return Object.freeze({id:m.id,display_name:m.display_name,version:String(m.version??'1').slice(0,32),loading_order,dependencies:Object.freeze([...new Set(dependencies)]),defaultEnabled:m.defaultEnabled===true,description:String(m.description??'').slice(0,500)});
}
export function createExtensionRegistry({storage=null,bus,context=()=>({}),onError=()=>{}}={}){
 const modules=new Map(),active=new Map(),failures=new Map();let preferences={};let pending=Promise.resolve();
 try{const v=JSON.parse(storage?.getItem(key)??'{}');if(v&&typeof v==='object'&&!Array.isArray(v))preferences=v}catch{}
 const save=()=>{try{if(!storage)return false;storage.setItem(key,JSON.stringify(preferences));return true}catch{return false}};
 const enabled=m=>typeof preferences[m.id]?.enabled==='boolean'?preferences[m.id].enabled:m.defaultEnabled;
 const ordered=()=>[...modules.values()].sort((a,b)=>sortManifestsByOrder(a.manifest,b.manifest));
 function register(manifest,activate){
  const m=validateManifest(manifest);if(modules.has(m.id)||typeof activate!=='function')throw Error('Duplicate or invalid extension');
  modules.set(m.id,{manifest:m,activate});return m;
 }
 const list=()=>ordered().map(({manifest:m})=>({...m,enabled:enabled(m),active:active.has(m.id),error:failures.get(m.id)??null}));
 const queue=fn=>{const task=pending.then(fn,fn);pending=task.catch(()=>{});return task};
 async function stop(id){
  const state=active.get(id);if(!state)return;active.delete(id);for(const [name,fn] of state.listeners)bus?.removeListener(name,fn);state.listeners.length=0;
  try{await state.dispose?.()}catch{onError(id,'deactivate')}
 }
 async function start(record){
  const m=record.manifest;if(active.has(m.id))return;
  const state={listeners:[],interceptor:null,dispose:null};
  const api=Object.freeze({getContext:()=>context(),on(name,fn){if(typeof name!=='string'||typeof fn!=='function')throw Error('Invalid event listener');bus?.on(name,fn);state.listeners.push([name,fn]);},
   setGenerationInterceptor(fn){if(typeof fn!=='function')throw Error('Invalid interceptor');state.interceptor=fn},
   getSettings:()=>clone(preferences[m.id]?.settings??{}),
   saveSettings(value){const json=JSON.stringify(value);if(!json||json.length>65536||!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid extension settings');preferences={...preferences,[m.id]:{...preferences[m.id],settings:JSON.parse(json)}};if(!save())throw Error('Extension settings could not be saved') }
  });
  active.set(m.id,state);
  try{const dispose=await record.activate(api);if(typeof dispose==='function')state.dispose=dispose;failures.delete(m.id)}
  catch{await stop(m.id);failures.set(m.id,'activation failed');onError(m.id,'activate')}
 }
 async function reconcile(){
  failures.clear();const all=ordered(),by=new Map(all.map(x=>[x.manifest.id,x])),visiting=new Set(),done=new Set(),order=[];
  function visit(id){if(done.has(id))return true;const r=by.get(id);if(!r||!enabled(r.manifest))return false;if(visiting.has(id)){failures.set(id,'dependency cycle');return false}visiting.add(id);
   for(const dep of r.manifest.dependencies)if(!visit(dep)){visiting.delete(id);failures.set(id,'missing, disabled or cyclic dependency: '+dep);return false}
   visiting.delete(id);done.add(id);order.push(r);return true}
  for(const {manifest:m} of all)if(enabled(m))visit(m.id);
  for(const id of [...active.keys()].reverse())if(!done.has(id))await stop(id);
  for(const r of order){const m=r.manifest;if(m.dependencies.some(id=>!active.has(id))){await stop(m.id);failures.set(m.id,'dependency activation failed');continue}await start(r)}
  return list();
 }
 function initialize(){return queue(reconcile)}
 function setEnabled(id,value){return queue(async()=>{if(!modules.has(id)||typeof value!=='boolean')throw Error('Invalid extension selection');const previous=preferences;preferences={...preferences,[id]:{...preferences[id],enabled:value}};if(!save()){preferences=previous;throw Error('Extension preference could not be saved')}return reconcile()})}
 // Upstream ordered interceptor contract, with immutable native metadata instead of
 // mutable SillyTavern chat. Cancellation only; no credentials or prompt rewriting.
 async function runInterceptors(snapshot,contextSize,type,signal){
  let aborted=false,exitImmediately=false;
  
  for(const {manifest:m} of ordered()){
   signal?.throwIfAborted();const fn=active.get(m.id)?.interceptor;if(!fn)continue;
   let timer,open=true;const abort=immediately=>{if(open){aborted=true;exitImmediately=exitImmediately||immediately===true}};
   try{await Promise.race([Promise.resolve().then(()=>fn(Object.freeze(clone(snapshot)),contextSize,abort,type)),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Interceptor timeout')),1500)})])}
   catch{onError(m.id,'interceptor')}finally{open=false;clearTimeout(timer)}
   if(exitImmediately)break;
  }
  signal?.throwIfAborted();return aborted;
 }
 return Object.freeze({register,initialize,list,setEnabled,runInterceptors});
}
