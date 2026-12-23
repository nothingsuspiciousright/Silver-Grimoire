import {projectScripts} from './regex-core.js';
self.onmessage=({data})=>{
 try{let text=data.text;if(typeof text!=='string'||text.length>256000)throw Error('Слишком длинный текст');
 const progress=ref=>{if(data.watchProgress)postMessage({type:'rule-start',ref})};
 for(const r of data.legacy??[]){progress({scope:'legacy',index:r._displayIndex,name:r.name});text=text.replace(new RegExp(r.pattern,r.flags),r.replacement);if(text.length>512000)throw Error('Display-замена слишком велика')}
 const options=data.options??{mode:'display'};
 const result=projectScripts(text,data.rules??[],{...options,...(options.mode==='display'?{protectMarkup:false}:{}),onRuleStart:r=>progress({...r._displayDiagnostic,name:String(r.scriptName??'Unnamed script')})});postMessage(result)
 }catch(e){postMessage({error:String(e.message||e)})}
};
