import {createIdentityAutosave} from './identity-autosave.js';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
async function api(body){const r=await fetch('/api/spectrum/shared',body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify(body)}),v=await r.json();if(!r.ok)throw Error(v.error??'Настройки лора недоступны');return v.settings}
export function mountLoreSettings(host,story){
 const d=el('details');d.className='panel-card lore-global-settings';d.append(el('summary','Настройки World Info'));host.append(d);
 let loaded=false;d.addEventListener('toggle',async()=>{if(!d.open||loaded)return;loaded=true;const status=el('p','Загрузка…');status.className='panel-note';status.setAttribute('role','status');d.append(status);
 try{
 const shared=await api();if(!d.isConnected)return;const base=shared??story?.spectrum??{},controls={};
 const field=(key,label,fallback,min,max)=>{const wrap=el('label',label),n=el('input');const bool=typeof fallback==='boolean';wrap.className=bool?'setting-toggle':'library-field';n.type=bool?'checkbox':'number';n.setAttribute('aria-label',label);if(bool)n.checked=base[key]??fallback;else{n.value=base[key]??fallback;n.min=min;n.max=max;n.step=1}wrap.append(n);d.append(wrap);controls[key]=()=>bool?n.checked:Math.max(min,Math.min(max,Number(n.value)||0));return n};
 d.append(el('p','Общие правила поиска для RP-историй. Индивидуальные параметры записей лорбука остаются в редакторе записи.'));
 field('scanDepth','Глубина поиска лора',8,0,1000);field('loreBudget','Бюджет лора',4000,0,100000);
 for(const [k,l] of [['loreCase','Учитывать регистр'],['loreWhole','Только целые слова'],['loreNames','Учитывать имена'],['loreRecursive','Рекурсивный поиск'],['loreGroupScoring','Учитывать оценку групп'],['loreNoteScan','Искать в заметке автора']])field(k,l,false);
 field('loreRecursionSteps','Максимум шагов рекурсии',8,0,1000);field('loreMinActivations','Минимум активаций',0,0,1000);field('loreMinDepthMax','Лимит глубины минимальных активаций',0,0,1000);
 const wrap=el('label','Порядок вставки глобальных и персонажных лорбуков'),select=el('select');wrap.className='library-field';select.setAttribute('aria-label','Порядок вставки глобальных и персонажных лорбуков');for(const [v,label] of ['Равномерно по порядку','Сначала персонажные','Сначала глобальные'].entries()){const o=el('option',label);o.value=v;select.append(o)}select.value=base.loreStrategy??0;wrap.append(select);d.append(wrap);controls.loreStrategy=()=>Number(select.value);
 const snapshot=()=>Object.fromEntries(Object.entries(controls).map(([k,read])=>[k,read()]));
 const auto=createIdentityAutosave({snapshot,initial:JSON.stringify(snapshot()),write:async settings=>{await api({settings:base,loreSettings:settings});document.dispatchEvent(new Event('starlight:display-rules'))},onState:(phase,error)=>status.textContent=phase==='error'?error.message:phase==='saved'?'Сохранено':phase==='saving'?'Сохраняется…':'Есть изменения'});
 status.textContent='Изменения сохраняются автоматически.';d.append(status);d.addEventListener('input',()=>auto.changed());d.addEventListener('change',()=>auto.changed());
 }catch(e){status.textContent=e.message;loaded=false;d.addEventListener('toggle',()=>status.remove(),{once:true})}
 });
 return d;
}
