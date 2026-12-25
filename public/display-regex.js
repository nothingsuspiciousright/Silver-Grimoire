// Optional display projections. No rule ever edits stored messages.
import {readingText} from './manuscript-core.js';
import {scriptList,nativeSettings,characterScripts,characterScriptsAllowed} from './regex-core.js';
const KEY='starlight-display-rules-v1',MAX_TEXT=256000;
const validate=rules=>{if(!Array.isArray(rules))throw Error('Некорректный список правил');return rules.map(r=>{if(!r||typeof r.pattern!=='string'||typeof r.replacement!=='string'||typeof r.flags!=='string'||!/^[gimsuy]*$/.test(r.flags))throw Error('Некорректное правило');new RegExp(r.pattern,r.flags);return {name:String(r.name||'').slice(0,100),pattern:r.pattern,flags:r.flags,replacement:r.replacement,enabled:r.enabled!==false}})};
function load(){try{return validate(JSON.parse(localStorage.getItem(KEY)||'[]'))}catch{return []}}
// The worker startup, individual rule, and full chain have separate limits.
const START_MS=5000,RULE_MS=3000,CHAIN_MS=15000,MAX_RETRIES=2;
const diagnosticKey=ref=>ref&&typeof ref.scope==='string'&&Number.isInteger(ref.index)?ref.scope+':'+ref.index:null;
export function createDisplayPipeline(onResult,onError){
 let rules=load(),native=[],scopeEpoch=0,features=nativeSettings(),reported=new Set(),worker=null,active=null,timer=0,chainTimer=0,queue=[],seen=new WeakSet(),suspended=false,currentRule=null,retries=0;
 const quarantined=new Set();
 function clearTimers(){clearTimeout(timer);clearTimeout(chainTimer);timer=chainTimer=0;currentRule=null}
 function terminate(){clearTimers();worker?.terminate();worker=null}
 function reset(){terminate();active=null;queue=[];seen=new WeakSet();suspended=false;retries=0}
 function stop(reason){reset();suspended=true;onError(reason+' · исходный текст сохранён')}
 function timeout(kind){
  const row=active,ref=currentRule,key=diagnosticKey(ref),retry=kind==='rule'&&key&&!quarantined.has(key)&&retries<MAX_RETRIES;
  terminate();active=null;
  if(kind==='rule'&&key)quarantined.add(key);
  if(retry){retries++;onError('Display Regex · медленное правило временно пропущено: '+ref.name+' · остальные продолжают работать');start(row);return}
  retries=0;
  if(row)onResult(row,row.text);
  onError(kind==='rule'&&ref?'Display Regex · тайм-аут: '+ref.name+' · исходный текст сообщения сохранён':'Display Regex · '+(kind==='startup'?'запуск обработчика':'цепочка')+' превысил лимит · исходный текст сообщения сохранён');
  pump();
 }
 function start(row){
  if(!row)return;
  active=row;currentRule=null;
  if(!worker){
   const w=new Worker('/display-regex-worker.js',{type:'module'});worker=w;
   w.onmessage=e=>{
    if(worker!==w||!active)return;
    if(e.data.type==='rule-start'){currentRule=e.data.ref;clearTimeout(timer);timer=setTimeout(()=>timeout('rule'),RULE_MS);return}
    const row=active;clearTimers();active=null;retries=0;
    if(e.data.error){stop(e.data.error);return}
    onResult(row,e.data.text);
    const fresh=(e.data.guardedRefs??[]).filter(ref=>{const key=JSON.stringify(ref);if(reported.has(key))return false;reported.add(key);return true});
    if(fresh.length)onError('Совместимость встроенного отображения · пропущен HTML: '+fresh.map(x=>x.name).join(', '),fresh);
    pump()
   };
   w.onerror=()=>{if(worker===w)stop('Ошибка display-регексов')};
  }
  timer=setTimeout(()=>timeout('startup'),START_MS);chainTimer=setTimeout(()=>timeout('chain'),CHAIN_MS);
  worker.postMessage({text:row.role==='assistant'?readingText(row.text):row.text,watchProgress:true,legacy:rules.map((r,index)=>({...r,_displayIndex:index})).filter(r=>r.enabled&&!quarantined.has('legacy:'+r._displayIndex)),rules:native.filter(r=>!quarantined.has(diagnosticKey(r._displayDiagnostic))),options:{placement:row.role==='user'?1:2,depth:row.displayDepth??0,mode:'display',env:row.displayEnv??{}}});
 }
 function pump(){if(active||!queue.length||suspended)return;retries=0;start(queue.shift())}
 return {features:()=>features,depthSensitive:()=>native.some(r=>!r.disabled&&(r.minDepth!=null||r.maxDepth!=null)),reset,close(){scopeEpoch++;reset();native=[];reported.clear();quarantined.clear()},reload(){reset();rules=load();quarantined.clear()},async configure(preset,useShared=false,character=null){const ticket=++scopeEpoch;reset();rules=load();native=[];reported.clear();quarantined.clear();try{if(useShared){const r=await fetch('/api/spectrum/shared');if(!r.ok)throw Error('Общие RP-настройки недоступны');const s=await r.json();if(s.settings)preset=s.settings.preset}if(ticket!==scopeEpoch)return false;const [g,p,c]=await Promise.all([fetch('/api/regex/global').then(r=>{if(!r.ok)throw Error('Глобальные Regex недоступны');return r.json()}),preset?fetch('/api/spectrum/'+preset).then(r=>{if(!r.ok)throw Error('Regex пресета недоступны');return r.json()}):null,character?fetch('/api/identity/'+character).then(r=>{if(!r.ok)throw Error('Regex персонажа недоступны');return r.json()}):null]);if(ticket!==scopeEpoch)return false;features=nativeSettings(g.native);const mark=(list,scope)=>list.map((r,index)=>({...r,_displayDiagnostic:{scope,index,id:r.id??null}}));native=[...mark(g.enabled!==false?g.rules:[],'global'),...mark(p&&p.preset.extensions?.starlight_regex_enabled!==false?scriptList(p.preset):[],'preset'),...mark(characterScriptsAllowed(c)?characterScripts(c):[],'character')];reset();return true}catch(e){if(ticket===scopeEpoch)onError(e.message);return false}},enqueue(row){if(suspended||!rules.some(r=>r.enabled)&&!native.some(r=>!r.disabled)||row.text.length>MAX_TEXT||seen.has(row)||queue.length>=40)return;seen.add(row);queue.push(row);pump()}};
}
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const button=(t,fn)=>{const b=el('button','',t);b.type='button';b.onclick=fn;return b};
export function mountDisplayRules(parent){
 const root=el('section','panel-card');parent.append(root);root.append(el('h3','','Display Regex · визуальный слой'),el('p','panel-note','Правила применяются только к отображению. Исходник, экспорт и будущий промпт не меняются. HTML-оформление изолировано; активный код не исполняется. При зависании worker останавливается.'));
 const list=el('div','identity-options'),status=el('p','panel-note');root.append(list);
 let rules=load();
 function save(){try{const valid=validate(rules);if(valid.some(r=>!r.pattern))throw Error('Пустой паттерн · изменения ещё не сохранены');localStorage.setItem(KEY,JSON.stringify(valid));document.dispatchEvent(new Event('starlight:display-rules'));status.textContent='✧ Сохранено · только отображение'}catch(e){status.textContent=e.message}}
 function field(card,title,value){const l=el('label','library-field',title),i=el('input');i.value=value;i.setAttribute('aria-label',title);l.append(i);card.append(l);return i}
 function paint(){list.replaceChildren();for(const [index,r] of rules.entries()){
  const c=el('details','panel-card legacy-regex-script'),enabled=el('input');c.append(el('summary','',r.name||'Безымянное правило отображения'));c.dataset.regexIndex=String(index);enabled.type='checkbox';enabled.checked=r.enabled;enabled.onchange=()=>{r.enabled=enabled.checked;save()};const l=el('label','setting-toggle','Включено');l.append(enabled);c.append(l);
  for(const [k,title] of [['name','Название правила'],['pattern','Регулярное выражение'],['flags','Флаги'],['replacement','Замена']]){const i=field(c,title,r[k]);i.oninput=()=>r[k]=i.value;i.onchange=save}
  c.append(button('Экспорт JSON',()=>{const u=URL.createObjectURL(new Blob([JSON.stringify({scriptName:r.name,findRegex:'/'+r.pattern+'/'+r.flags,replaceString:r.replacement,placement:[1,2],disabled:r.enabled===false,markdownOnly:true,promptOnly:false,trimStrings:[]},null,2)],{type:'application/json'})),a=el('a');a.href=u;a.download='display-regex.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}),button('Убрать правило',()=>{rules.splice(index,1);save();paint()}),button('↑',()=>{if(index){[rules[index-1],rules[index]]=[rules[index],rules[index-1]];save();paint()}}));list.append(c)
 }}
 paint();root.append(button('＋ Display Regex',()=>{rules.push({name:'',pattern:'',flags:'g',replacement:'',enabled:true});paint()}),status);
}
