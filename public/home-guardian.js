// The home guardian is a local presentation preference, not a story persona.
const KEY='starlight-home-guardian-v1';
const valid=v=>v==='v'||v==='doll';
let sessionChoice=null;
function storedChoice(){try{const v=localStorage.getItem(KEY);return valid(v)?v:null}catch{return null}}
export function getGuardian(){return storedChoice()??sessionChoice??'v'}
export function guardianLettersTitle(guardian=getGuardian()){return guardian==='doll'?'Letters from Plain Doll':'Letters from V'}
export function guardianCorrespondenceTitle(guardian=getGuardian()){return guardian==='doll'?'Plain Doll’s Correspondence':'V’s Correspondence'}
function choose(v){if(!valid(v))return;sessionChoice=v;try{localStorage.setItem(KEY,v)}catch{}}
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
export function mountGuardianChoice(root,onChange){
 const host=root.querySelector('.grimoire-home');if(!host||storedChoice()||sessionChoice)return;
 const panel=el('section','home-guardian-choice');panel.setAttribute('aria-label','Выбор хранителя');
 panel.append(el('p','guardian-choice-heading','Кто встретит тебя в Гримуаре?'));
 const choices=el('div','guardian-choices');
 for(const [id,name,desc] of [['v','Ви','Мужчина · Зимний сад'],['doll','Кукла','Женщина · Сон Охотника']]){
  const b=el('button','guardian-choice');b.type='button';b.dataset.guardian=id;b.append(el('strong','',name),el('small','',desc));b.onclick=()=>{choose(id);onChange()};choices.append(b);
 }
 panel.append(choices,el('small','guardian-choice-note','Выбор можно изменить в Appearance Studio.'));
 host.append(panel);
}
export function mountGuardianSettings(root,onChange){
 const block=el('section','guardian-settings');block.append(el('h3','panel-section','✧ Хранитель Гримуара'));
 const label=el('label','setting','Кто встречает на главной'),select=el('select');select.setAttribute('aria-label','Хранитель Гримуара');
 for(const [v,t] of [['v','Ви · Зимний сад'],['doll','Кукла · Сон Охотника']]){const option=el('option','',t);option.value=v;select.append(option)}
 select.value=getGuardian();select.onchange=()=>{choose(select.value);onChange()};label.append(select);block.append(label,el('p','panel-note','Хранитель определяет приветствие, оформление и переписку. Коллекция писем, истории, персоны и память сохраняются.'));root.append(block);
}
export function paintGuardian(root,guardian=getGuardian()){
 if(guardian!=='doll')return;
 const host=root.querySelector('.demo-text'),header=host?.querySelector('.demo-winter-header');if(!header)return;
 root.querySelector('.demo').dataset.guardian='doll';
 root.querySelector('.chapter-mark span').textContent="HUNTER'S DREAM";
 host.querySelector('.demo-author').textContent='Кукла';
 header.classList.remove('header-weather-snow');header.classList.add('guardian-dream-header');
 header.querySelector('strong').textContent='СОН ОХОТНИКА · САД БЕЛЫХ ЦВЕТОВ';
 header.querySelector('.demo-header-time').textContent='Лунная ночь';
 header.querySelector('.demo-header-weather').textContent='☾ Лепестки в тишине';
 header.querySelector('.demo-header-atmosphere').textContent='✧ Бледная луна · белые цветы · серебряный туман';
 const layer=el('div','guardian-dream-layer');layer.setAttribute('aria-hidden','true');
 layer.append(el('span','guardian-moon'),el('span','guardian-mist'));
 for(let i=0;i<12;i++){
  const p=el('span','guardian-petal');
  p.style.setProperty('--petal-left',((i*37+7)%97)+'%');
  p.style.setProperty('--petal-size',(4+(i*5)%7)+'px');
  p.style.setProperty('--petal-delay',(-i*1.73)+'s');
  p.style.setProperty('--petal-duration',(10+(i*3)%9)+'s');
  p.style.setProperty('--petal-drift',((i%2?-1:1)*(16+i*3))+'px');layer.append(p);
 }
 header.prepend(layer);
 for(const n of [...host.children])if(n.matches('p,blockquote'))n.remove();
 const opening=el('p','opening');opening.append(el('span','drop-cap','Б'),document.createTextNode('елые цветы тихо склонялись под луной. Кукла стояла у каменной ограды, сложив руки на переднике. Услышав шаги, она повернулась к тебе и чуть наклонила голову.'));
 const greeting=el('div','guardian-dream-greeting celestial-whisper','«С возвращением в сон, добрый охотник…»');
 host.append(opening,greeting,el('div','celestial-whisper','«Покойся здесь, сколько пожелаешь. Твои истории будут ждать тебя.»'));
}
