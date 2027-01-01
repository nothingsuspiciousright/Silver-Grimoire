import {downloadStabilityReport,initLocalPulse,localPulseEnabled,setLocalPulseEnabled} from './stability-trace.js';
import {eventSource,event_types,nexus_events} from './nexus.js';
import {getGuardian, mountGuardianChoice, mountGuardianSettings, paintGuardian} from './home-guardian.js';
import {applyWonders, mountWondersSettings, mountWinterLetter, showChapter, dismissChapter} from './gentle-wonders.js';
import {initializeExtensions} from './constellations.js';
import {mountSoundscape} from './soundscape.js';
import {mountQuickReplies} from './quick-replies.js';
import {smoothStreamingEnabled,setSmoothStreaming,poeticStreamingEnabled,setPoeticStreaming} from './smooth-presenter.js';
import {recentMessageLimit,setRecentMessageLimit,refreshHeaderWeather,showStatus} from './reader.js';
import {mountVariables} from './variables.js';
import {mountBackups,mountSettingsCheckpoint} from './backup.js';
import {mountStarbridge} from './starbridge.js';
import {flushIdentityEdits} from './identity-autosave.js';
import {initWorkspace,mountWorkspace,bindPanelReorder,finishPanelReorder} from './workspace.js';
// Native workspace navigation; only implemented panels are mounted.
import {mountMagic} from './narrative-magic.js';
import {mountAtmosphere,applyAtmosphere} from './atmosphere.js';
import {mountSpectrum} from './spectrum.js';
import {mountMemory} from './memory.js';
import {backgroundChronicleAllowed} from './memory-live.js';
import {mountSummary} from './summary.js';
import {mountObservatory,refreshOrbitContext,cancelOrbitContext} from './observatory.js';
import {restorePanelPosition} from './loading.js';
import {mountMigration} from './migration.js';
import {mountUpdater,consumeUpdaterHandoff} from './updater.js';
import {mountLinguisticInstall} from './linguistic-install.js';
import {openStory,currentStory,readyChronicle,saveSpectrum,saveMemory,generateOpening,createCharacterStory,createEmptyCharacterStory,characterStoriesPage,ASSISTANT_SCOPE,mountCharacterChats,mountSceneFinder,mountStoryLuminance,mountRecoveryVault} from './narrative.js';
import {mountConnections,selectedConnection} from './connections.js';
import {normalizeTheme,themeDocument,glassPresets} from './theme-core.js';
import {mountIdentity} from './identity.js';
import {mountRegexStudio} from './regex-studio.js';
const $=id=>document.getElementById(id);
const groups=[
 ['Пространство',[['search','⌕','Scene Finder'],['character','♙','Персонажи'],['persona','✧','Персоны'],['gallery','▧','Celestial Gallery'],['lore','◇','Лорбуки']]],
 ['Повествование',[['memory','◈','Chronicle · Anima'],['summary','▱','Summary'],['arcana','♧','Arcana & Origin']]],
 ['Система',[['prompt','≋','Prompt Engine'],['regex','⌁','Regex Studio'],['automation','✳','Spectrum · Макросы и автоматизация'],['providers','⇄','Подключения'],['observatory','◉','Observatory'],['recovery','↻','Recovery Vault'],['appearance','☼','Appearance Studio'],['atmosphere','☾','Атмосфера'],['luminance','✦','Luminance'],['backup','▣','Backup Manager'],['starbridge','⇄','Starbridge · Переехать'],['migration','⇥','Migration Studio'],['settings','☷','Настройки']]]];
// One visual identity per navigation destination, across desktop, Atlas and Orbit.
const sectionGlyphs=new Map(groups.flatMap(([,items])=>items.map(([key,glyph])=>[key,glyph])));
sectionGlyphs.set('chatLore',sectionGlyphs.get('lore'));
sectionGlyphs.set('palimpest',sectionGlyphs.get('summary'));
const sectionPaths={prompt:'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1',providers:'M9 3v3m6-3v3M9 18v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3M10 10h4v4h-4z'};
function sectionIcon(key){
 const node=document.createElement('span');node.className='menu-section-icon';node.dataset.menuIcon=key;node.setAttribute('aria-hidden','true');
 if(key==='persona'){node.classList.add('persona-star-glyph');return node}
 if(sectionPaths[key]){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.35');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
  if(key==='providers'){const rect=document.createElementNS(ns,'rect');for(const [k,v] of Object.entries({x:6,y:6,width:12,height:12,rx:2}))rect.setAttribute(k,v);svg.append(rect)}
  const path=document.createElementNS(ns,'path');path.setAttribute('d',sectionPaths[key]);svg.append(path);node.append(svg);
 }else node.textContent=sectionGlyphs.get(key)??'';
 return node;
}
function syncStaticSectionIcons(){
 for(const b of document.querySelectorAll('#preset-shortcut,.horizon-nav > button[data-panel],.header-actions > button[data-panel],#orbit-menu .arcana-action[data-panel]')){
  const icon=sectionIcon(b.dataset.panel);
  if(b.classList.contains('arcana-action'))b.firstElementChild.replaceWith(icon);else b.replaceChildren(icon);
 }
}
const catalog={
 search:"Scene Finder",
 characterChats:"Чаты персонажа",
 character:"Characters",
 persona:"Personas · Facets",
 gallery:"Celestial Gallery",
 lore:"Silver Lorebooks",
 chatLore:"Лорбуки только для этого чата",
 memory:"Chronicle · Anima · Genesis",
 summary:"Summary",
 palimpest:"Ручная книга памяти",
 arcana:"Arcana & Diverse Origin",
 prompt:"Prompt Engine",
 regex:"Regex Studio",
 automation:"Spectrum · Макросы и автоматизация",
 providers:"Connection Profiles",
 observatory:"Observatory",
 recovery:"Recovery Vault",
 atmosphere:"Celestial Atmosphere",
 luminance:"Luminance",
 backup:"Backup Manager",
 starbridge:"Starbridge · Переехать",
 migration:"Migration Studio",
 settings:"Silver Control Atlas"
};
const defaults={edgeFade:18,edgeFadeTop:18,edgeFadeBottom:18,layout:'horizon',avatars:true,mobilePortraitLayout:'header',avatarSize:matchMedia('(max-width:760px)').matches?72:44,gap:12,customColors:false,textColor:'#e0dedd',accentColor:'#dedbd8',surfaceColor:'#222223',fontWeight:300,uiSize:13,composerHeight:42,backgroundPosition:'center',backgroundScale:'cover',dropFont:'Georgia,serif',theme:'dark',background:'moonlight',chatAlpha:65,font:'system-ui,sans-serif',ui:'system-ui,sans-serif',size:15,leading:1.22,letter:0,width:820,pad:16,alpha:38,blur:0,panelBlur:12,dim:22,radius:9,drop:true,dropSize:3.3,dropColor:'#dedbd8',ornaments:true,motion:true};
const key='starlight-appearance-v1',localKey='starlight-story-appearance-v1',profileKey='starlight-theme-profiles-v1';
function readJSON(k,fallback){try{return JSON.parse(localStorage.getItem(k)||'null')??fallback}catch{return fallback}}
function writeJSON(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}
let globalPrefs=normalizeTheme(readJSON(key,{}),defaults),prefs={...globalPrefs},storyId=null,localScope=false;
let storyThemes=readJSON(localKey,{});if(!storyThemes||typeof storyThemes!=='object'||Array.isArray(storyThemes))storyThemes={};
let profiles=readJSON(profileKey,[]);if(!Array.isArray(profiles))profiles=[];profiles=profiles.filter(x=>x&&typeof x.name==='string'&&x.theme&&typeof x.theme==='object').slice(0,30);
function persistPrefs(){
 if(localScope&&storyId){delete storyThemes[storyId];storyThemes[storyId]={...prefs};if(!writeJSON(localKey,storyThemes))showStatus('Не удалось сохранить тему истории: хранилище браузера заполнено',{ttl:12000})}
 else{globalPrefs={...prefs};writeJSON(key,globalPrefs)}
}
function switchStory(id){if(id===storyId)return;storyId=/^[a-f0-9]{32}$/.test(id||'')?id:null;localScope=!!(storyId&&Object.hasOwn(storyThemes,storyId));prefs=localScope?normalizeTheme({...globalPrefs,...storyThemes[storyId]},defaults):{...globalPrefs};apply(false)}

const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number(v)||0));
const fontOptions=['Georgia,serif','Times New Roman,serif','system-ui,sans-serif','monospace'];
let lastGeometry='';
const backgroundPresets=[['none','Без фона'],['moonlight','Moonlit Silver'],['forest','Silent Forest'],['paper','Old Manuscript'],['nebula','Silver Nebula']];
let backgrounds=[];try{const saved=JSON.parse(localStorage.getItem('starlight-backgrounds-v1')||'[]');if(Array.isArray(saved))backgrounds=saved.filter(x=>x&&/^[a-f0-9]{64}$/.test(x.hash)&&typeof x.name==='string').slice(0,512)}catch{}
function saveBackgrounds(){try{localStorage.setItem('starlight-backgrounds-v1',JSON.stringify(backgrounds))}catch{}}
function apply(persist=true){
 const root=document.documentElement.style,body=document.body;
 body.dataset.layout=prefs.layout==='workspace'?'workspace':'horizon';body.dataset.avatars=prefs.avatars?'on':'off';body.dataset.mobilePortrait=prefs.mobilePortraitLayout;body.dataset.theme=prefs.theme==='light'?'light':'dark';body.dataset.drop=prefs.drop?'on':'off';body.dataset.ornaments=prefs.ornaments?'on':'off';body.dataset.motion=prefs.motion?'on':'off';
 const selected=prefs.background;const custom=/^[a-f0-9]{64}$/.test(selected);body.dataset.background=custom?'custom':backgroundPresets.some(x=>x[0]===selected)?selected:'none';const bg=custom?'url("/api/identity/asset/'+selected+'")':'';if($('sky').style.backgroundImage!==bg)$('sky').style.backgroundImage=bg;
 const color=(v,f)=>/^#[0-9a-f]{6}$/i.test(v)?v:f;const props={'--edge-fade':clamp(prefs.edgeFade,0,36)+'px','--edge-fade-top':clamp(prefs.edgeFadeTop,0,80)+'px','--edge-fade-bottom':clamp(prefs.edgeFadeBottom,0,80)+'px','--avatar-size':clamp(prefs.avatarSize,28,96)+'px','--message-gap':clamp(prefs.gap,4,24)+'px','--prose-weight':clamp(prefs.fontWeight,300,600),'--ui-size':clamp(prefs.uiSize,11,16)+'px','--composer-height':clamp(prefs.composerHeight,36,80)+'px','--background-position':['center','top','bottom','left','right'].includes(prefs.backgroundPosition)?prefs.backgroundPosition:'center','--background-size':prefs.backgroundScale==='contain'?'contain':'cover','--drop-font':fontOptions.includes(prefs.dropFont)?prefs.dropFont:defaults.dropFont,'--chat-alpha':clamp(prefs.chatAlpha,0,100)/100,'--prose-font':fontOptions.includes(prefs.font)?prefs.font:defaults.font,'--ui-font':fontOptions.includes(prefs.ui)?prefs.ui:defaults.ui,'--prose-size':clamp(prefs.size,13,24)+'px','--leading':clamp(prefs.leading,1.2,2.2),'--letter':clamp(prefs.letter,0,2)+'px','--story-width':clamp(prefs.width,420,1200)+'px','--pad':clamp(prefs.pad,8,30)+'px','--panel-alpha':clamp(prefs.alpha,0,100)/100,'--background-blur':clamp(prefs.blur,0,24)+'px','--panel-blur':clamp(prefs.panelBlur,0,16)+'px','--dim':clamp(prefs.dim,0,65)/100,'--round':clamp(prefs.radius,0,20)+'px','--drop-size':clamp(prefs.dropSize,2,4.5)+'em','--drop-color':/^#[0-9a-f]{6}$/i.test(prefs.dropColor)?prefs.dropColor:defaults.dropColor};
 for(const [k,v] of Object.entries(props))root.setProperty(k,String(v));for(const [k,v] of [['--ink',color(prefs.textColor,defaults.textColor)],['--accent',color(prefs.accentColor,defaults.accentColor)],['--surface',color(prefs.surfaceColor,defaults.surfaceColor)]]){if(prefs.customColors)root.setProperty(k,v);else root.removeProperty(k)}
 const geometry=JSON.stringify([props['--prose-font'],props['--ui-font'],props['--prose-size'],props['--leading'],props['--letter'],props['--story-width'],props['--pad'],prefs.drop,prefs.dropSize,prefs.layout,prefs.avatars,prefs.mobilePortraitLayout,prefs.avatarSize,prefs.gap,prefs.fontWeight,prefs.uiSize,prefs.composerHeight,prefs.dropFont]);if(geometry!==lastGeometry){lastGeometry=geometry;document.dispatchEvent(new Event('starlight:appearance'))}if(persist)persistPrefs()
}
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const button=(t,fn,cls)=>{const n=el('button',cls,t);n.type='button';n.onclick=fn;return n};
const panel=$('panel'),content=$('panel-content');let lastTrigger=null,panelMotion=null;
function note(t){content.append(el('p','panel-note',t))}
function section(t){content.append(el('h3','panel-section',t))}
function range(label,k,min,max,step,suffix=''){
 const wrap=el('div','setting'),l=el('label','',label),o=el('output','',String(prefs[k])+suffix),input=el('input');input.type='range';input.min=min;input.max=max;input.step=step;input.value=prefs[k];input.setAttribute('aria-label',label);l.append(o);wrap.append(l,input);content.append(wrap);input.oninput=()=>{prefs[k]=Number(input.value);o.textContent=input.value+suffix;apply()};
}
function choice(label,k,options){const wrap=el('div','setting'),l=el('label','',label),s=el('select');s.setAttribute('aria-label',label);for(const [v,t] of options){const op=el('option','',t);op.value=v;s.append(op)}s.value=prefs[k];s.onchange=()=>{prefs[k]=s.value;apply()};wrap.append(l,s);content.append(wrap)}
function toggle(label,k){const l=el('label','setting-toggle',label),i=el('input');i.type='checkbox';i.checked=prefs[k];i.onchange=()=>{prefs[k]=i.checked;apply()};l.append(i);content.append(l)}
function clearBackground(){prefs.background='none';apply()}
function backgroundPicker(){
 const options=[...backgroundPresets,...backgrounds.map(x=>[x.hash,x.name])];if(/^[a-f0-9]{64}$/.test(prefs.background)&&!options.some(x=>x[0]===prefs.background))options.push([prefs.background,'Фон из профиля']);choice('Фон','background',options);
 const file=el('input');file.type='file';file.accept='image/png,image/jpeg,image/webp';file.setAttribute('aria-label','Загрузить фон');const result=el('p','panel-note','Файлы сохраняются локально. PNG, JPEG, WebP до 12 MiB.');
 file.onchange=async()=>{const f=file.files?.[0];if(!f)return;const scope=storyId;file.disabled=true;try{if(f.size>12*1024*1024)throw Error('Лимит фона 12 MiB');const response=await fetch('/api/identity/asset',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Starlight-Import':'1'},body:f});const data=await response.json();if(!response.ok)throw Error(data.error||'Ошибка загрузки');if(!backgrounds.some(x=>x.hash===data.hash)){if(backgrounds.length>=512)throw Error('До 512 сохранённых фонов');backgrounds.push({hash:data.hash,name:f.name.slice(0,160)});saveBackgrounds()}if(scope!==storyId||!file.isConnected||!panel.open)return;prefs.background=data.hash;apply();if(panel.open&&file.isConnected)show('appearance',false)}catch(e){result.textContent=e.message}finally{file.disabled=false;file.value=''}};
 const label=el('label','setting','Добавить свой фон');label.append(file);content.append(label,result);
 const grid=el('div','background-grid');for(const [id,title] of [...backgroundPresets,...backgrounds.map(x=>[x.hash,x.name])]){const b=button('',()=>{prefs.background=id;apply();show('appearance',false)});b.className='background-choice';b.dataset.preview=/^[a-f0-9]{64}$/.test(id)?'custom':id;b.setAttribute('aria-pressed',String(prefs.background===id));if(b.dataset.preview==='custom'){const img=el('img');img.src='/api/identity/asset/'+id;img.alt='';img.loading='lazy';b.append(img)}b.append(el('span','',title));grid.append(b)}content.append(grid);
 content.append(button('Убрать фон',()=>{clearBackground();show('appearance',false)}));if(/^[a-f0-9]{64}$/.test(prefs.background))content.append(button('Убрать из списка фонов',()=>{backgrounds=backgrounds.filter(x=>x.hash!==prefs.background);saveBackgrounds();clearBackground();show('appearance',false)}));
}
let pickedProfile='';
function themeProfiles(){
 section('Темы · Silver Grimoire');const status=el('p','panel-note',localScope?'✧ Только эта история · изменения сохраняются автоматически':'✧ Общая тема · изменения сохраняются автоматически');content.append(status);
 const scope=el('div','theme-scope');const globalButton=button('Для всех чатов',()=>{if(localScope){delete storyThemes[storyId];writeJSON(localKey,storyThemes);localScope=false;prefs={...globalPrefs};apply(false)}show('appearance',false)}),localButton=button('Для этого чата',()=>{if(!storyId)return;localScope=true;persistPrefs();show('appearance',false)});globalButton.setAttribute('aria-pressed',String(!localScope));localButton.setAttribute('aria-pressed',String(localScope));localButton.disabled=!storyId;scope.append(globalButton,localButton);content.append(scope);
 function persist(next){if(!writeJSON(profileKey,next)){status.textContent='Не удалось сохранить тему';return false}profiles=next;return true}
 const form=el('div','theme-save-form'),name=el('input');name.placeholder='Название новой темы';name.maxLength=80;name.setAttribute('aria-label','Название темы');
 const saveNew=button('Сохранить как новую',()=>{const title=name.value.trim();if(!title){name.focus();status.textContent='Введите название темы';return}if(profiles.some(p=>p.name===title)){status.textContent='Тема уже существует. Выбери её и нажми «Обновить». ';return}if(profiles.length>=30){status.textContent='Лимит: 30 тем';return}if(persist([...profiles,{name:title,theme:{...prefs}}])){pickedProfile=title;show('appearance',false)}});form.append(name,saveNew);content.append(form);
 const picker=el('select');picker.setAttribute('aria-label','Сохранённые темы');const empty=el('option','','Выбрать сохранённую тему');empty.value='';picker.append(empty);for(const v of profiles){const o=el('option','',v.name);o.value=v.name;picker.append(o)}picker.value=pickedProfile;content.append(picker);
 const selected=()=>profiles.find(p=>p.name===picker.value);
 const actions=el('div','theme-profile-actions');
 const applyProfile=button('Применить',()=>{const p=selected();if(!p)return;prefs=normalizeTheme(p.theme,defaults);apply();pickedProfile=p.name;show('appearance',false)});
 const update=button('Обновить',()=>{const p=selected();if(!p||!confirm('Обновить тему «'+p.name+'» текущим оформлением?'))return;if(persist(profiles.map(x=>x===p?{name:p.name,theme:{...prefs}}:x))){status.textContent='✧ Тема обновлена'}});
 const rename=button('Переименовать',()=>{const p=selected();if(!p)return;const n=prompt('Название темы',p.name)?.trim();if(!n||n===p.name)return;if(n.length>80||profiles.some(x=>x.name===n)){status.textContent='Название занято или слишком длинное';return}if(persist(profiles.map(x=>x===p?{...p,name:n}:x))){pickedProfile=n;show('appearance',false)}});
 const remove=button('Удалить',()=>{const p=selected();if(!p||!confirm('Удалить сохранённую тему «'+p.name+'»? Текущее оформление не изменится.'))return;if(persist(profiles.filter(x=>x!==p))){pickedProfile='';show('appearance',false)}});
 const change=()=>{pickedProfile=picker.value;for(const b of actions.children)b.disabled=!selected()};actions.append(applyProfile,update,rename,remove);picker.onchange=change;change();content.append(actions);
 const tools=el('div','library-bar');tools.append(button('Экспорт темы',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(themeDocument(prefs),null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download='starlight-theme.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}));const file=el('input');file.type='file';file.accept='.json,application/json';file.setAttribute('aria-label','Импорт темы');file.onchange=async()=>{const f=file.files?.[0];if(!f)return;try{if(f.size>65536)throw Error('Файл темы слишком большой');const doc=JSON.parse(await f.text());if(doc.schema!==1||doc.type!=='starlight-theme'||!doc.theme||typeof doc.theme!=='object'||Array.isArray(doc.theme))throw Error('Некорректная тема Starlight');const next=normalizeTheme(doc.theme,defaults);if(/^[a-f0-9]{64}$/.test(next.background)){const res=await fetch('/api/identity/asset/'+next.background);if(!res.ok)next.background='moonlight';else await res.body?.cancel()}if(!file.isConnected)return;prefs=next;apply();show('appearance',false)}catch(e){status.textContent=e.message}finally{file.value=''}};const label=el('label','library-field','Импорт темы JSON');label.append(file);content.append(tools,label,el('p','panel-note','Профили и настройки локальны в браузере. Экспорт темы переносит параметры, а не файлы картинок; пользовательский фон должен быть в локальном хранилище.'));
}
const appearanceOpen=new Map();
function groupAppearance(){
 const headings=[...content.querySelectorAll(':scope > .panel-section')];
 for(const heading of headings){
  const title=heading.textContent,group=el('details','appearance-group'),summary=el('summary','',title),body=el('div','appearance-group-body');
  group.open=appearanceOpen.get(title)??true;group.append(summary,body);heading.before(group);
  let next=heading.nextElementSibling;
  while(next&&!next.classList.contains('panel-section')){const following=next.nextElementSibling;body.append(next);next=following}
  heading.remove();group.addEventListener('toggle',()=>appearanceOpen.set(title,group.open));
 }
}
function appearance(){
 note('Живое оформление: изменения видны сразу и сохраняются в браузере.');themeProfiles();section('Компоновка');choice('Рабочее пространство','layout',[['horizon','Celestial Horizon'],['workspace','Desktop Observatory']]);
 const preview=el('div','preview-sample appearance-live-preview');preview.append(el('span','drop-cap','З'),document.createTextNode('вёзды мерцали в тишине, пока ночь бережно перелистывала страницы.'));content.insertBefore(preview,content.children[1]??null);
 section('Палитра и фон');const glass=el('div','glass-presets');for(const [k,label] of [['dense','Плотно'],['balanced','Баланс'],['airy','Воздушно'],['ethereal','Почти прозрачно']]){const b=button(label,()=>{Object.assign(prefs,glassPresets[k]);apply();const y=content.scrollTop;show('appearance',false);content.scrollTop=y});b.setAttribute('aria-pressed',String(Object.entries(glassPresets[k]).every(([k,v])=>prefs[k]===v)));glass.append(b)}content.append(glass);note('Прозрачность регулируется отдельно от размытия. 0% у сообщений — полностью прозрачная карточка.');choice('Тема','theme',[['dark','Серебряная ночь'],['light','Лунная бумага']]);backgroundPicker();choice('Положение фона','backgroundPosition',[['center','Центр'],['top','Верх'],['bottom','Низ'],['left','Слева'],['right','Справа']]);choice('Масштаб фона','backgroundScale',[['cover','Заполнить'],['contain','Вписать']]);range('Непрозрачность сообщений','chatAlpha',0,100,1,'%');range('Размытие фона','blur',0,24,1,' px');range('Затемнение','dim',0,65,1,'%');range('Размытие панели','panelBlur',0,16,1,' px');range('Непрозрачность панели','alpha',0,100,1,'%');content.append(button('Стекло Starlight Echo Tarot',()=>{Object.assign(prefs,{alpha:38,panelBlur:12});apply();show('appearance',false)}));
 section('Типографика');content.append(button('Типографика Starlight Echo Tarot',()=>{Object.assign(prefs,{font:'system-ui,sans-serif',fontWeight:300,size:15,leading:1.22,letter:.15});apply();show('appearance',false)}));const fonts=fontOptions.map(x=>[x,x.split(',')[0]]);choice('Шрифт повествования','font',fonts);choice('Шрифт интерфейса','ui',fonts);range('Размер текста','size',13,24,1,' px');range('Межстрочный интервал','leading',1.2,2.2,.05);range('Межбуквенный интервал','letter',0,2,.1,' px');range('Толщина текста','fontWeight',300,600,100);range('Размер интерфейса','uiSize',11,16,1,' px');
 section('Геометрия');range('Верхний фейд чата','edgeFadeTop',0,80,1,' px');range('Нижний фейд чата','edgeFadeBottom',0,80,1,' px');range('Ширина истории','width',420,1200,20,' px');range('Внутренний отступ','pad',8,30,1,' px');range('Скругления','radius',0,20,1,' px');range('Промежуток между сообщениями','gap',4,24,1,' px');range('Высота поля ввода','composerHeight',36,80,2,' px');toggle('Аватары сообщений','avatars');range('Размер аватара','avatarSize',28,96,2,' px');choice('Аватар на телефоне','mobilePortraitLayout',[['header','Рядом с хедером · широкий текст'],['center','По центру сверху'],['side','Слева вдоль сообщения']]);section('Цвета');toggle('Своя палитра','customColors');for(const [k,l] of [['textColor','Текст'],['accentColor','Акцент'],['surfaceColor','Панели и сообщения']]){const wrap=el('label','setting',l),i=el('input');i.type='color';i.value=prefs[k];i.oninput=()=>{prefs[k]=i.value;apply()};wrap.append(i);content.append(wrap)}section('Буквица и звёзды');toggle('Буквица первого сообщения','drop');choice('Шрифт буквицы','dropFont',fonts);range('Размер буквицы','dropSize',2,4.5,.1,' em');const col=el('label','setting','Цвет буквицы');const color=el('input');color.type='color';color.value=prefs.dropColor;color.oninput=()=>{prefs.dropColor=color.value;apply()};col.append(color);content.append(col);toggle('Созвездие на полях','ornaments');toggle('Мерцание','motion');
 mountGuardianSettings(content,()=>{if($('canvas').querySelector('.grimoire-home'))showHome()});
 mountWondersSettings(content);
 groupAppearance();
 content.append(button('Восстановить тему',()=>{if(!confirm('Восстановить оформление по умолчанию для выбранной области? Сохранённые темы останутся.'))return;prefs={...defaults};apply();show('appearance',false)}));
}
function realCard(title,description,action,fn){const card=el('div','panel-card');card.append(el('h3','',title),el('p','',description),button(action,fn));content.append(card)}
let selectedCharacter=null;
const panelTrail=[];let panelDescriptor=null,returningPanel=false,panelEpoch=0;
// Assistant's close button dismisses the entire panel stack. The orbit and
// explicit Back controls still navigate one level at a time.
function closeAssistantPanel(){
 if(!panel.open)return;
 if(panelDescriptor?.diagnostic?.characterId!==ASSISTANT_SCOPE&&!content.querySelector('.assistant-profile-navigation')){backPanel();return}
 const editing=content.querySelector('.identity-view,.spectrum-view,.regex-studio');
 const ticket=panelEpoch;
 const close=()=>{if(!panel.open||ticket!==panelEpoch)return;editing?.starlightCleanup?.();panel.close()};
 if(editing?.starlightDirty?.()){void editing.starlightFlush().then(close).catch(()=>{});return}
 close();
}
function backPanel(){
 const nested=content.querySelector('.identity-view');if(nested?.starlightBack?.())return;
 const editing=content.querySelector('.identity-view,.spectrum-view,.regex-studio');if(editing?.starlightDirty?.()){void editing.starlightFlush().then(()=>{if(editing.isConnected&&panel.open)backPanel()}).catch(()=>{});return}
 const prior=panelTrail.pop();if(!prior){panel.close();return}
 returningPanel=true;try{show(prior.id,false,prior.diagnostic);const ticket=panelEpoch;requestAnimationFrame(()=>{if(!panel.open||ticket!==panelEpoch)return;content.dataset.velvetScroll=String(prior.scroll);restorePanelPosition(content);setTimeout(()=>{if(ticket===panelEpoch&&!content.dataset.panelPending)delete content.dataset.velvetScroll},2500)})}finally{returningPanel=false}
}
function showPanelError(id,diagnostic){
 const editing=content.querySelector('.identity-view,.spectrum-view,.regex-studio');editing?.starlightCleanup?.();
 delete content.dataset.panelPending;content.removeAttribute('aria-busy');
 const error=el('section','panel-card panel-mount-error'),message=el('p','panel-note','Не удалось загрузить раздел.');message.setAttribute('role','alert');
 error.append(message,button('Повторить загрузку',()=>show(id,false,diagnostic)));content.replaceChildren(error);
}
function show(id,remember=true,diagnostic=null){
 if(id==='memory'||id==='palimpest')stopBackgroundChronicle();
 const editing=content.querySelector('.identity-view,.spectrum-view,.regex-studio');if(editing?.starlightDirty?.()){void editing.starlightFlush().then(()=>{if(editing.isConnected)show(id,remember,diagnostic)}).catch(()=>{});return}
 editing?.starlightCleanup?.();content.querySelector('.obs-view')?.starlightCleanup?.();finishPanelReorder();
 if(id!=='appearance'&&!catalog[id])return;if(remember&&!panel.open)lastTrigger=document.activeElement;const switching=panel.open&&panel.dataset.section!==id,opening=!panel.open,previousScroll=!opening&&!switching?content.scrollTop:0;panelEpoch++;panelMotion?.cancel();panelMotion=null;
 if(!panel.open)panelTrail.length=0;else if(switching&&!returningPanel&&panelDescriptor){panelTrail.push({...panelDescriptor,scroll:content.scrollTop});if(panelTrail.length>12)panelTrail.shift()}panelDescriptor={id,diagnostic};
 delete content.dataset.velvetScroll;delete content.dataset.panelPending;content.removeAttribute('aria-busy');content.replaceChildren();panel.dataset.section=id;$('panel-kicker').textContent=id==='appearance'?'APPEARANCE STUDIO':'STARLIGHT CONSTELLATIONS';$('panel-title').textContent=id==='appearance'?'Appearance Studio':catalog[id];$('panel-title').title=$('panel-title').textContent;
 const staged=['regex','prompt','providers','migration'].includes(id);const ready=[];let placeholder=null;const stage=fn=>{try{ready.push(Promise.resolve(fn()))}catch(error){ready.push(Promise.reject(error))}};
 if(staged){content.dataset.panelPending='true';content.setAttribute('aria-busy','true');placeholder=el('p','panel-note panel-loading-label','Загрузка…');placeholder.setAttribute('role','status');content.append(placeholder)}
 try{if(id==='appearance')appearance();else{
 
 if(id==='chatLore')mountIdentity(content,'lore',{chatOnly:true});
 if(['character','persona','gallery','lore'].includes(id))mountIdentity(content,id,id==='character'?{...(diagnostic??{}),selectedCharacterId:currentStory()?.identity?.character??selectedCharacter?.id??null}:{});
 if(id==='characterChats'){if(diagnostic?.characterId===ASSISTANT_SCOPE){$('panel-title').textContent='Чаты Assistant';$('panel-title').title='Чаты Assistant';content.append(button('‹ Профиль Assistant',()=>show('character',false,{characterId:ASSISTANT_SCOPE})))}mountCharacterChats(content,diagnostic?.characterId,()=>panel.close())}
 if(id==='regex')stage(()=>mountRegexStudio(content,diagnostic));
 if(id==='automation'){
  note('Продвинутые инструменты для авторов пресетов, карт и интерактивных историй. Макросы в пресетах работают автоматически. Для ручного запуска из поля ввода: /help, /qr имя, /stscript сценарий.');
  mountVariables(content,{collapsed:true});mountQuickReplies(content,currentStory);
 }
 if(id==='prompt')stage(()=>mountSpectrum(content));
 if(id==='memory'||id==='palimpest')mountMemory(content,id);
 if(id==='summary')mountSummary(content,()=>show('providers',false),()=>show('palimpest',false));
 if(id==='providers')stage(()=>mountConnections(content,currentStory()));
 if(id==='observatory'){const stabilityDrawer=el('details','panel-card');stabilityDrawer.append(el('summary','','Диагностика зависаний'),el('p','panel-note','Только этапы, время и паузы сервера. Без текста, ключей и запросов к моделям. Скачай после зависания, не обновляя страницу и не перезапуская сервер.'),button('Скачать отчёт зависания',()=>void downloadStabilityReport()));const pulseLabel=el('label','panel-note'),pulseToggle=document.createElement('input');pulseToggle.type='checkbox';pulseToggle.checked=localPulseEnabled();pulseToggle.onchange=()=>setLocalPulseEnabled(pulseToggle.checked);pulseLabel.append(pulseToggle,document.createTextNode(' Сигнал жизни · эксперимент Termux'));stabilityDrawer.append(pulseLabel,el('p','panel-note','Только пока эта вкладка видима: один пустой локальный запрос примерно раз в 10 секунд. Не запускает модели, память или фоновые задачи; выключено по умолчанию. Может помочь при фоновой заморозке, но не гарантирует её устранение.'));content.append(stabilityDrawer);void mountObservatory(content,currentStory());const drawer=el('details','panel-card');drawer.append(el('summary','','Диагностика читателя'));const d=window.starlightReaderDiagnostics?.();if(d)drawer.append(el('p','panel-note',d.messages+' сообщений · max DOM '+d.maxDom+' · max cache '+d.maxCache));drawer.append(button('Скачать отчёт читателя',()=>$('report').click()));content.append(drawer)}
 if(id==='migration')stage(()=>mountMigration(content));
 if(id==='starbridge')mountStarbridge(content,{currentStory,flushIdentityEdits});
 if(id==='backup'){mountSettingsCheckpoint(content,{currentStory,saveSpectrum,saveMemory,flushIdentityEdits});mountBackups(content,()=>show('migration',false))}
 if(id==='recovery')mountRecoveryVault(content,()=>panel.close());
 if(id==='search')mountSceneFinder(content,()=>panel.close());
 if(id==='luminance')mountStoryLuminance(content,()=>panel.close());
 if(id==='atmosphere'){mountSoundscape(content);mountAtmosphere(content)}
 if(id==='arcana')mountMagic(content,currentStory(),()=>panel.close());
 if(id==='settings'){section('Все разделы');const grid=el('div','panel-grid');for(const [,items] of groups)for(const [key,,label] of items)if(key!=='settings'){const b=button('',()=>show(key,false)),line=el('span','atlas-section-label');line.append(sectionIcon(key),el('span','',label));b.append(line);b.dataset.sectionKey=key;grid.append(b)}content.append(grid);bindPanelReorder(grid,'atlas','button[data-section-key]')}
 if(id==='settings'){
 mountSettingsCheckpoint(content,{currentStory,saveSpectrum,saveMemory,flushIdentityEdits});
 mountWorkspace(content);
 const smoothRow=el('section','workspace-privacy-compact smooth-streaming-preference'),smoothLabel=el('label','workspace-incognito-label','Smooth Streaming · плавный текст'),smoothInput=el('input');smoothInput.type='checkbox';smoothInput.checked=smoothStreamingEnabled();smoothLabel.append(smoothInput);smoothRow.append(smoothLabel);const smoothHint=el('small','recent-limit-hint');smoothHint.hidden=true;smoothHint.setAttribute('role','status');smoothRow.append(smoothHint);content.append(smoothRow);smoothInput.onchange=()=>{const ok=setSmoothStreaming(smoothInput.checked);smoothHint.hidden=ok;if(!ok){smoothInput.checked=smoothStreamingEnabled();smoothHint.textContent='Не удалось сохранить настройку'}};
 const poemRow=el('section','workspace-privacy-compact poetic-streaming-preference'),poemLabel=el('label','workspace-incognito-label','Lyric of the Stars · стихи вместо потока'),poemInput=el('input');poemInput.type='checkbox';poemInput.checked=poeticStreamingEnabled();poemLabel.append(poemInput);poemRow.append(poemLabel);const poemHint=el('small','recent-limit-hint','Даже со Streaming: стихи до сохранения готового ответа.');poemHint.setAttribute('role','status');poemRow.append(poemHint);content.append(poemRow);poemInput.onchange=()=>{const ok=setPoeticStreaming(poemInput.checked);if(!ok)poemInput.checked=poeticStreamingEnabled();poemHint.textContent=ok?'Даже со Streaming: стихи до сохранения готового ответа.':'Не удалось сохранить настройку'};
 const row=el('section','workspace-privacy-compact recent-message-preference'),label=el('label','workspace-incognito-label','Последние сообщения'),input=el('input');
 input.type='number';input.inputMode='numeric';input.min='0';input.step='1';input.value=String(recentMessageLimit());input.title='0 — все сообщения';input.setAttribute('aria-label','Количество последних сообщений, 0 — все');label.append(input);row.append(label);content.append(row);
 const hint=el('small','recent-limit-hint','0 — все сообщения');row.append(hint);
 input.oninput=()=>{const n=input.valueAsNumber;if(input.value!==''&&Number.isSafeInteger(n)&&n>=0){const ok=setRecentMessageLimit(n);hint.textContent=ok?'0 — все сообщения':'Не удалось сохранить настройку'}};
 input.onblur=()=>{input.value=String(recentMessageLimit())};
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur()}};
 mountUpdater(content);mountLinguisticInstall(content,{compact:true})
 }
 }}catch(error){console.error('Starlight panel mount:',id,error);showPanelError(id,diagnostic);if(opening)panel.showModal();$('panel-title').focus({preventScroll:true});return}
 if(opening)panel.showModal();content.scrollTop=previousScroll;
 if(staged){const ticket=panelEpoch;Promise.allSettled(ready).then(results=>{if(ticket!==panelEpoch||!panel.open||panel.dataset.section!==id)return;placeholder?.remove();delete content.dataset.panelPending;content.removeAttribute('aria-busy');if(results.some(r=>r.status==='rejected')){for(const result of results)if(result.status==='rejected')console.error('Starlight panel mount:',id,result.reason);showPanelError(id,diagnostic);return}if(!restorePanelPosition(content))content.scrollTop=previousScroll;const target=id==='regex'?content.querySelector('.regex-diagnostic-target'):null;if(diagnostic?.length&&target)target.scrollIntoView({block:'center',behavior:'instant'})})}
 if(switching||opening){$('panel-title').focus({preventScroll:true});if(!['character','persona','gallery','lore','memory','palimpest','summary','regex','observatory','characterChats','luminance','prompt','providers','migration'].includes(id)&&document.body.dataset.motion!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&typeof content.animate==='function'){const a=content.animate([{opacity:.64},{opacity:1}],{duration:180,easing:'cubic-bezier(.18,.78,.28,1)'});panelMotion=a;a.onfinish=()=>{if(panelMotion===a)panelMotion=null}}}
}
for(const event of ['pointerdown','wheel','touchstart','keydown'])content.addEventListener(event,()=>{delete content.dataset.velvetScroll},{passive:true});
const nav=$('desktop-nav');function paintDesktopNav(){nav.replaceChildren();for(const [name,items] of groups){const visible=items.filter(([key])=>key!=='automation');if(!visible.length)continue;nav.append(el('div','nav-group',name));for(const [key,glyph,label] of visible){const b=button('',()=>show(key),'nav-item');b.dataset.shortcut=key;b.dataset.shortcutGroup=name;b.append(sectionIcon(key),el('span','',label),el('small','','›'));nav.append(b)}}}syncStaticSectionIcons();paintDesktopNav();initWorkspace();
// Offer a newly prepared volume once, only when the reader is idle and no other panel is open.
const offeredChronicles=new Set();let chronicleOfferTimer=null,backgroundChronicle=null;
function stopBackgroundChronicle(){const job=backgroundChronicle;if(!job)return;backgroundChronicle=null;job.host.replaceChildren();job.host.remove();job.notice.remove()}
function startBackgroundChronicle(ready){
 const host=el('div');host.hidden=true;document.body.append(host);
 const notice=el('div','chronicle-background-notice'),message=el('span','','✧ Память · подготовка');message.setAttribute('role','status');
 const stop=button('Остановить',()=>{if(backgroundChronicle?.host===host)host.querySelector('[data-memory-stop]:not([hidden]):not(:disabled)')?.click();stopBackgroundChronicle()});notice.append(message,stop);document.querySelector('.composer').prepend(notice);
 const job={host,notice,story:ready.id};backgroundChronicle=job;
 mountMemory(host,'memory',{background:true,onStatus:text=>{if(backgroundChronicle===job)message.textContent=text},onSettled:outcome=>{
  if(backgroundChronicle!==job)return;
  if(outcome?.state==='error'||outcome?.state==='stopped'){host.replaceChildren();host.remove();message.textContent=outcome.text;stop.textContent='Закрыть';return}
  stopBackgroundChronicle();
 }});
}
function offerChronicle(){clearTimeout(chronicleOfferTimer);if(backgroundChronicle)return;const ready=readyChronicle();if(!ready)return;const key=ready.id+':'+ready.draft;if(offeredChronicles.has(key))return;if(panel.open){if(panel.dataset.section==='memory')offeredChronicles.add(key);return}chronicleOfferTimer=setTimeout(async()=>{try{const r=await fetch('/api/chronicle/settings',{headers:{'X-Starlight-Import':'1'}});if(!r.ok)return;const v=await r.json(),now=readyChronicle();if(v.settings?.autoGenerate===false||panel.open||now?.id!==ready.id||now.draft!==ready.draft||offeredChronicles.has(key))return;offeredChronicles.add(key);if(backgroundChronicleAllowed(v.settings))startBackgroundChronicle(ready);else show('memory')}catch{}},300)}
eventSource.on(nexus_events.STORY_IDLE,detail=>{const ready=readyChronicle();if(ready?.id===detail?.story)offerChronicle()});document.addEventListener('starlight:opened',offerChronicle);panel.addEventListener('close',offerChronicle);
eventSource.on(nexus_events.STORY_VIEW_CHANGED,detail=>{if(backgroundChronicle&&detail?.story!==backgroundChronicle.story)stopBackgroundChronicle()});
eventSource.on(event_types.GENERATION_STARTED,()=>stopBackgroundChronicle());
document.addEventListener('starlight:quick-reply-settings',()=>show('automation',false));
document.addEventListener('starlight:regex-diagnostic',e=>show('regex',false,e.detail?.refs??[]));
document.querySelectorAll('[data-panel]').forEach(n=>n.addEventListener('click',()=>show(n.dataset.panel)));$('panel-close').onclick=closeAssistantPanel;$('panel-orbit-close').onclick=backPanel;panel.addEventListener('cancel',e=>{e.preventDefault();backPanel()});panel.addEventListener('click',e=>{if(e.target===panel)backPanel()});panel.addEventListener('close',()=>{if(panel.open)return;content.querySelector('.obs-view')?.starlightCleanup?.();delete content.dataset.panelPending;content.removeAttribute('aria-busy');content.replaceChildren();finishPanelReorder();panelTrail.length=0;panelDescriptor=null;panelEpoch++;panelMotion?.cancel();panelMotion=null;if(lastTrigger?.isConnected)lastTrigger.focus({preventScroll:true})});
function showHome(){
 if(document.body.dataset.reader==='open')return;selectedCharacter=null;$('character-defs').hidden=true;$('cancel').hidden=true;
 const canvas=$('canvas');canvas.style.height='auto';canvas.replaceChildren($('demo').content.cloneNode(true));
 const guardian=getGuardian();paintGuardian(canvas,guardian);mountGuardianChoice(canvas,()=>showHome());refreshHeaderWeather();
 $('story-title').textContent='Silver Grimoire';$('story-subtitle').textContent=guardian==='doll'?'Сад Охотника':'Зимний сад';$('story-state').textContent='ГЛАВНАЯ';
 mountWinterLetter(canvas,{guardian});
 for(const b of canvas.querySelectorAll('[data-home]'))b.onclick=()=>show(b.dataset.home);
 const recent=canvas.querySelector('.home-recent');if(!recent)return;

 const dictionaries=mountLinguisticInstall(recent,{compact:true});
 const list=el('div','home-recent-list'),notice=el('p','panel-note');notice.setAttribute('role','status');notice.hidden=true;
 recent.append(list,notice);list.hidden=true;
 const tell=message=>{notice.textContent=message;notice.hidden=!message};
 async function load(){
  list.replaceChildren();list.hidden=true;tell('');
  try{
   const r=await fetch('/api/stories/recent');if(!r.ok)throw Error('HTTP '+r.status);
   const data=await r.json();if(!recent.isConnected)return;
   if(!Array.isArray(data.stories))throw Error('Invalid catalog');
   for(const story of data.stories.slice(0,3)){
    const b=button('✧  '+story.title,async()=>{b.disabled=true;tell('');try{await openStory(story.id,null,()=>recent.isConnected)}catch(e){if(recent.isConnected)tell('Не удалось открыть историю: '+e.message)}finally{b.disabled=false}});
    b.classList.add('home-story-title');list.append(b);
   }
   list.hidden=!list.childElementCount;
  }catch{if(recent.isConnected){tell('Не удалось загрузить недавние истории.');const retry=button('Повторить',()=>void load());list.append(retry);list.hidden=false}}
 }
 // Keep the already visible home interactive even if the catalog or dictionaries are slow.
 void Promise.allSettled([dictionaries,load()]).then(()=>{if(recent.isConnected)refreshHeaderWeather()});
}
document.addEventListener('starlight:opening',e=>{selectedCharacter=null;$('character-defs').hidden=true;switchStory(e.detail?.id);$('story-title').textContent='Локальная история';$('story-state').textContent='ЗАГРУЗКА';$('story-subtitle').textContent='First Light · только чтение'});
document.addEventListener('starlight:opened',e=>{const character=currentStory()?.identity?.character;selectedCharacter=character?{id:character}:null;$('character-defs').hidden=!character&&!currentStory()?.assistant;$('story-title').textContent=e.detail.name;$('story-state').textContent=e.detail.working?'ИСТОРИЯ':'ЧТЕНИЕ';$('story-subtitle').textContent=e.detail.working?'История':'Исходный JSONL · без изменений'});
const orbit=$('orbit-menu'),orbitToggle=$('orbit-toggle');function closeOrbit(){if(!orbit.hidden)cancelOrbitContext();finishPanelReorder();orbit.hidden=true;orbitToggle.setAttribute('aria-expanded','false')}orbitToggle.onclick=()=>{if(!orbit.hidden){closeOrbit();return}orbit.hidden=false;orbitToggle.setAttribute('aria-expanded','true');void refreshOrbitContext()};for(const id of ['first','last','jump','cancel','narrative-undo','narrative-redo','generation-impersonate'])$(id).addEventListener('click',()=>closeOrbit());$('mode').addEventListener('change',closeOrbit);orbit.addEventListener('click',e=>{if(e.target.closest('[data-panel]')){closeOrbit();lastTrigger=orbitToggle}});document.addEventListener('pointerdown',e=>{if(!orbit.hidden&&!orbit.contains(e.target)&&!orbitToggle.contains(e.target))closeOrbit()});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!orbit.hidden){closeOrbit();orbitToggle.focus()}});document.addEventListener('starlight:opening',closeOrbit);document.addEventListener('starlight:closed',closeOrbit);
 const chatShortcut=$('character-chats'),newChatShortcut=$('character-new-chat');
 function syncChatShortcut(){const story=currentStory(),assistant=story?.assistant===true,hidden=!assistant&&!story?.identity?.character;chatShortcut.hidden=newChatShortcut.hidden=hidden;for(const [node,label] of [[chatShortcut,assistant?'Чаты Assistant':'Чаты персонажа'],[newChatShortcut,assistant?'Новый чат Assistant':'Новый чат с персонажем'],[$('character-defs'),assistant?'Профиль Assistant':'Дефы персонажа']]){node.title=label;node.setAttribute('aria-label',label)}if(assistant)$('character-defs').hidden=false}
 newChatShortcut.onclick=async()=>{const current=currentStory(),scope=current?.assistant?ASSISTANT_SCOPE:current?.identity?.character;if(!scope||newChatShortcut.disabled)return;closeOrbit();newChatShortcut.disabled=true;try{await createEmptyCharacterStory(scope,()=>currentStory()?.id===current.id)}catch(e){showStatus(e.message,{ttl:12000})}finally{newChatShortcut.disabled=false}};
 document.addEventListener('starlight:swipe-state',syncChatShortcut);document.addEventListener('starlight:opened',syncChatShortcut);document.addEventListener('starlight:opening',()=>{chatShortcut.hidden=newChatShortcut.hidden=true});document.addEventListener('starlight:closed',()=>{chatShortcut.hidden=newChatShortcut.hidden=true});
 chatShortcut.onclick=()=>{const story=currentStory(),id=story?.assistant?ASSISTANT_SCOPE:story?.identity?.character;if(id){closeOrbit();show('characterChats',true,{characterId:id})}};
 $('character-defs').onclick=()=>{const story=currentStory(),id=story?.assistant?ASSISTANT_SCOPE:story?.identity?.character??selectedCharacter?.id;if(id){closeOrbit();show('character',true,{characterId:id})}};
 function emptyCharacter(character,story=null){selectedCharacter=character;$('character-defs').title='Дефы персонажа';$('character-defs').setAttribute('aria-label','Дефы персонажа');$('character-defs').hidden=false;$('cancel').hidden=!story;$('cancel').disabled=!story;const canvas=$('canvas');canvas.style.height='auto';const stage=el('div','character-empty-state'),stars=el('span','epigraph-stars','✧ · ✦ · ✧'),quote=el('span','epigraph-quote','Omnis fabula sub stella incipit'),actions=el('div','character-empty-actions');stage.append(stars,quote,actions);canvas.replaceChildren(stage);refreshHeaderWeather();if(!story){$('story-title').textContent=character.name;$('story-state').textContent='НОВАЯ ИСТОРИЯ';$('story-subtitle').textContent='Ещё не начата'}
 const choose=kind=>show('character',true,{characterId:character.id,action:kind});
 if(story){const star=button('✧',()=>{if(!selectedConnection(story.id)){show('providers');return}generateOpening()});star.className='opening-star';star.title='Сгенерировать первое сообщение';star.setAttribute('aria-label',star.title);actions.append(star)}
 const newChat=button('Начать новый чат',async()=>{newChat.disabled=true;try{if(story){await choose('new');return}await createCharacterStory(character,character.name+' · история','',()=>stage.isConnected)}catch(e){if(stage.isConnected)newChat.title=e.message;showStatus(e.message,{ttl:12000})}finally{newChat.disabled=false}});actions.append(newChat,button('Дефы персонажа',()=>choose(null)));
 characterStoriesPage(character.id,0,2).then(v=>{if(stage.isConnected&&v.stories.some(s=>!s.assistant&&s.id!==story?.id&&s.identity?.character===character.id))actions.append(button('Выбрать старый',()=>choose('old')))}).catch(()=>{});
 }
 document.addEventListener('starlight:empty-story',()=>{const story=currentStory();if(story&&!story.messages&&story.identity?.character)emptyCharacter({id:story.identity.character,name:story.title},story)});
 document.addEventListener('starlight:closed',e=>{switchStory(null);if(e.detail?.character)emptyCharacter(e.detail.character);else showHome()});apply(false);applyWonders();applyAtmosphere();
 consumeUpdaterHandoff(document.querySelector('meta[name="starlight-instance"]')?.content);showHome();
 document.addEventListener('starlight:new-story',e=>{if(currentStory()?.id===e.detail.id&&!currentStory()?.assistant)showChapter(e.detail.title)});
 document.addEventListener('starlight:opening',dismissChapter);document.addEventListener('starlight:closed',dismissChapter);
initLocalPulse();
// Shell initialization complete; late subscribers receive upstream sticky events.
void (async()=>{await initializeExtensions();await eventSource.emit(event_types.APP_INITIALIZED);await eventSource.emit(event_types.APP_READY);const moved=sessionStorage.getItem('starbridge-open-story');if(moved){sessionStorage.removeItem('starbridge-open-story');try{await openStory(moved)}catch{showStatus('Переезд завершён. Открой историю из библиотеки.',{ttl:12000})}}})();
