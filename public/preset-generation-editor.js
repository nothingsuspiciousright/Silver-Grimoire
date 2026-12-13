import {generationOptions,normalizeGenerationOptions,generationKey} from './preset-generation.js';
import {reasoningLevels,reasoningOffMode,officialGemini4,reasoningBudgetNote} from './reasoning-capabilities.js';
import {providerOptions} from './provider-options.js';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
export function mountGenerationEditor(host,preset,profile,changed,{stored=null,showReasoning=true,onDisplay=()=>{}}={}){
 const current=stored??generationOptions(preset,profile),root=el('section');root.className='panel-card preset-generation-settings';root.append(el('h3','Параметры генерации'));host.append(root);
 const protocol=profile?.selection?.protocol??'openai',model=profile?.model??'',endpoint=profile?.selection?.base??profile?.endpoint,official=officialGemini4(model,endpoint),caps=providerOptions(model,protocol),fields={};
 const field=(parent,key,label,type,opts)=>{const l=el('label',label),n=el(type==='select'?'select':type==='textarea'?'textarea':'input');l.className=type==='checkbox'?'setting-toggle':'library-field';n.setAttribute('aria-label',label);if(type==='select'){for(const [v,t] of opts){const o=el('option',t);o.value=v;n.append(o)}if(![...n.options].some(o=>o.value===String(current[key]??''))){const o=el('option',String(current[key])+' · сохранено');o.value=current[key];n.append(o)}}else if(type!=='textarea')n.type=type;
 if(type==='checkbox')n.checked=current[key];else n.value=key==='stopSequences'?current[key].join('\n'):current[key]??'';l.append(n);parent.append(l);fields[key]=n;return n};
 const num=(p,key,label,min,max,step)=>{const n=field(p,key,label,'number');n.min=min;n.max=max;n.step=step;n.placeholder=current.inheritPresetSettings&&protocol==='openai'&&preset?.[key]!==undefined?'Из ST: '+preset[key]:'По умолчанию';return n};
 const temp=num(root,'temperature','Temperature',0,2,.05),topP=num(root,'top_p','Top P',0,1,.05);
 if(official){temp.disabled=topP.disabled=true;const p=el('p','На официальном Gemini 4 эти параметры не отправляются.');p.className='panel-note';root.append(p)}
 const levels=profile?[...(reasoningOffMode(model,protocol,endpoint)?['off']:[]),...reasoningLevels(model,protocol)]:['low','medium','high','xhigh'];
 const reasoning=field(root,'reasoning','Reasoning effort','select',[['','Auto · Provider Default'],...levels.map(v=>[v,v==='off'?'Off':v.toUpperCase()])]);
 const hint=el('p');hint.className='panel-note';root.append(hint);const hintText=()=>{hint.textContent=reasoningBudgetNote(model,reasoning.value)||''};hintText();reasoning.addEventListener('change',hintText);
 field(root,'stream','Потоковая генерация','checkbox');
 const advanced=el('details');advanced.className='panel-card';advanced.append(el('summary','Дополнительные параметры генерации'));root.append(advanced);
 field(advanced,'inheritPresetSettings','Наследовать незаполненные параметры SillyTavern (OpenAI)','checkbox');
 num(advanced,'top_k','Top K',1,2147483647,1);num(advanced,'seed','Seed',0,2147483647,1);num(advanced,'frequency_penalty','Frequency penalty',-2,2,.05);num(advanced,'presence_penalty','Presence penalty',-2,2,.05);
 field(advanced,'stopSequences','Stop Sequences · по одной на строку','textarea').rows=3;
 field(advanced,'usage','Запрашивать usage в SSE','checkbox');field(advanced,'requestTokenProbabilities','Запрашивать logprobs · топ-5 токенов (OpenAI API)','checkbox');field(advanced,'media','Разрешить inline media','checkbox');
 field(advanced,'imageQuality','Inline Image Quality','select',[['','Auto'],...['low','medium','high'].map(v=>[v,v])]);field(advanced,'requestReasoning','Request Gemini Thought Summary','checkbox');field(advanced,'saveReasoning','Save reasoning · сохранять в истории','checkbox');field(advanced,'verbosity','Verbosity','select',[['','Auto'],...['low','medium','high'].map(v=>[v,v])]);field(advanced,'webSearch','Web Search · Auto','checkbox');
 const info=el('p','Top K и Stop Sequences используются на поддерживаемых native Gemini-маршрутах; остальные дополнительные поля — только при поддержке модели. Web Search может создавать дополнительные расходы и передавать поисковые фразы внешнему сервису.');info.className='panel-note';advanced.append(info);
 const displayLabel=el('label','Oracle’s Reverie · показывать во всех чатах'),display=el('input');displayLabel.className='setting-toggle';display.type='checkbox';display.checked=showReasoning;display.setAttribute('aria-label','Oracle’s Reverie · показывать во всех чатах');displayLabel.append(display);advanced.append(displayLabel);display.onchange=()=>onDisplay(display.checked);
 let touched=false;const snapshot=()=>normalizeGenerationOptions(Object.fromEntries(Object.entries(fields).map(([k,n])=>[k,n.type==='checkbox'?n.checked:k==='stopSequences'?n.value.split(/\r?\n/).filter(Boolean):n.type==='number'?(n.value===''?null:Number(n.value)):n.value])));
 for(const n of Object.values(fields)){const event=n.type==='checkbox'||n.tagName==='SELECT'?'change':'input';n.addEventListener(event,()=>{touched=true;changed()})}
 return {snapshot,get touched(){return touched},stored:!!stored||!!preset?.extensions?.[generationKey]};
}
