import {soundTracks,sceneSounds,selectSounds} from './soundscape-core.js';
import {unlockAudio,audioRunning,activeSounds,mixAudio} from './soundscape-engine.js';
const KEY='starlight-soundscape-v1';
let stored={};try{stored=JSON.parse(localStorage.getItem(KEY)||'{}')??{}}catch{}
let prefs={enabled:stored.enabled===true,auto:stored.auto===true,weather:stored.weather===true,volume:Number.isFinite(stored.volume)?Math.max(0,Math.min(100,stored.volume)):22};
let armed=false,epoch=0,manual=new Set(),muted=new Set(),scene={auto:[],weather:null},lastRows=[],timer=0,unlocking=false,notice='';
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const button=(t,fn)=>{const b=el('button','',t);b.type='button';b.onclick=fn;return b};
let panelPaint=null;
document.addEventListener('starlight:soundscape',()=>{panelPaint?.()});
function notify(){document.dispatchEvent(new Event('starlight:soundscape'))}
function save(){try{localStorage.setItem(KEY,JSON.stringify(prefs))}catch{notice='Настройки действуют до перезапуска'}}
function desired(){return selectSounds({manual:[...manual],muted:[...muted],auto:scene.auto,weather:scene.weather,autoEnabled:prefs.auto,syncWeather:prefs.weather})}
function apply(immediate=false){mixAudio(prefs.enabled&&armed&&!document.hidden?desired():[],prefs.volume/100*.65,immediate);notify()}
function stop({preserveNotice=false}={}){epoch++;armed=false;unlocking=false;manual.clear();muted.clear();if(!preserveNotice)notice='';apply()}
async function arm(){if(!prefs.enabled||unlocking)return false;const ticket=++epoch;unlocking=true;notify();const ok=await unlockAudio();if(ticket!==epoch)return false;unlocking=false;armed=ok;notice=ok?'':'Браузер не разрешил звук. Нажми ещё раз.';apply();return ok}
export function syncSoundscapeScene(rows){const next=rows.filter(x=>typeof x==='string');if(next.length===lastRows.length&&next.every((x,i)=>x===lastRows[i]))return;lastRows=next;clearTimeout(timer);if(!next.length){scene={auto:[],weather:null};muted.clear();if(prefs.enabled&&armed)apply();return}if(!prefs.enabled||!armed||!prefs.auto&&!prefs.weather)return;timer=setTimeout(()=>{if(!prefs.enabled||!armed)return;const current=sceneSounds(lastRows);const oldKey=JSON.stringify(scene),newKey=JSON.stringify(current);if(oldKey===newKey)return;const incoming=new Set([...current.auto,current.weather]);for(const id of muted)if(!incoming.has(id))muted.delete(id);scene=current;apply()},450)}
function refreshScene(){scene=sceneSounds(lastRows)}
document.addEventListener('visibilitychange',()=>{if(document.hidden)apply(true);else if(armed){if(!audioRunning()){armed=false;notice='Нажми «Запустить звук», чтобы продолжить'}apply()}});
window.addEventListener('pagehide',()=>{clearTimeout(timer);mixAudio([],0,true)});
document.addEventListener('starlight:closed',()=>{clearTimeout(timer);lastRows=[];scene={auto:[],weather:null};stop()});
export function mountSoundscape(parent){const root=el('section','panel-card soundscape-panel');root.append(el('h3','','✧ Ambient Soundscape'));const controls=el('div','soundscape-controls'),grid=el('div','soundscape-grid'),status=el('p','panel-note','');status.setAttribute('role','status');const toggles={};
 function toggle(key,label){const row=el('label','workspace-incognito-label',label),input=el('input');input.type='checkbox';input.setAttribute('aria-label',label);input.checked=prefs[key];toggles[key]=input;input.onchange=()=>{prefs[key]=input.checked;notice='';save();if(!prefs.enabled)stop({preserveNotice:true});else{refreshScene();apply()}};row.append(input);controls.append(row)}
 toggle('enabled','Ambient Soundscape');toggle('auto','Auto-Audio · по сцене');toggle('weather','Синхронизация с погодой');
 const volume=el('input'),volumeRow=el('label','soundscape-volume','Громкость'),val=el('small','',prefs.volume+'%');volume.type='range';volume.min=0;volume.max=100;volume.value=prefs.volume;volume.setAttribute('aria-label','Громкость атмосферы');volume.oninput=()=>{prefs.volume=Number(volume.value);save();apply()};volumeRow.append(volume,val);controls.append(volumeRow);
 const actions=el('div','backup-controls'),start=button('Запустить звук',async()=>{refreshScene();await arm()}),silence=button('Тишина',()=>stop());actions.append(start,silence);root.append(controls,actions,grid,status,el('p','panel-note','13 оригинальных процедурных дорожек, без файлов и сети. Смешивай звуки вручную или включи автоматический режим. После перезапуска браузера звук запускается только по твоему нажатию. В фоновой вкладке — тишина.'));parent.append(root);
 const buttons=new Map();const glyphs=['☂','♨','≋','◉','☾','♡','✧','≈','◷','♬','▥','♢','♧'];
 soundTracks.forEach(([id,label,en],i)=>{const b=button('',async()=>{if(!prefs.enabled||unlocking)return;refreshScene();const was=armed&&desired().includes(id);if(was){manual.delete(id);muted.add(id);apply();return}muted.delete(id);manual.add(id);if(!armed){if(!await arm()){manual.delete(id);apply()}}else apply()});b.className='soundscape-track';b.title=en;b.setAttribute('aria-label',label);b.append(el('span','soundscape-glyph',glyphs[i]),el('span','soundscape-label',label));buttons.set(id,b);grid.append(b)});
 function paint(){if(!root.isConnected||!root.closest('dialog')?.open){if(!root.isConnected&&panelPaint===paint)panelPaint=null;return}for(const [k,input] of Object.entries(toggles)){input.checked=prefs[k];input.disabled=k!=='enabled'&&!prefs.enabled}volume.disabled=!prefs.enabled;val.textContent=prefs.volume+'%';start.disabled=!prefs.enabled||armed||unlocking;silence.disabled=!armed&&!unlocking&&!manual.size;const playing=new Set(activeSounds());for(const [id,b] of buttons){b.disabled=!prefs.enabled||unlocking;b.setAttribute('aria-pressed',String(playing.has(id)));b.dataset.manual=manual.has(id)?'true':'false'}status.textContent=notice||(!prefs.enabled?'Выключено':unlocking?'Подключение звука…':!armed?'Нажми «Запустить звук» или выбери дорожку':playing.size?'Дорожек: '+playing.size:'Тишина · выбери дорожку или сцену')}
 panelPaint=paint;queueMicrotask(paint)
}
