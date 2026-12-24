// Gentle Wonders: local presentation only. No model, request, or story writes.
import {guardianLettersTitle} from './home-guardian.js';
const KEY='starlight-gentle-wonders-v1';
const defaults={herbarium:true,chapter:true,letters:true,opacity:45,frequency:12};
export {letters} from './v-letters-core.js';
import {letters,letterForGuardian,letterIdentity} from './v-letters-core.js';
import {collected,letterFortune,saveLetterFortune,acknowledgeLetter} from './v-letter-storage.js';
const scenes=[
 'Ви отложил раскрытую книгу. Из-под её обложки он извлёк конверт и протянул его тебе. «A little something from the garden.»',
 'Ви поднял глаза от страницы; между его пальцами поблёскивала серебряная печать. Он молча протянул тебе письмо, чуть улыбнувшись.',
 'Трость тихо коснулась пола. Ви подошёл к окну, достал из кармана сложенный конверт и протянул его тебе. «For you.»',
 'Тень лениво перевернулась у кресла. Ви убрал книгу на стол и протянул тебе письмо, стараясь не потревожить дремлющую кошку.',
 'На подоконнике лежал конверт. Ви взял его, смахнул с бумаги невидимую пылинку и протянул тебе. «I thought you might enjoy this.»',
 'Ви придержал страницу закладкой, закрыл книгу и протянул тебе конверт. «Some things are better written than spoken.»'
];
const dollScenes=[
 'Кукла склонилась над белыми цветами. Между стеблями блеснула серебряная печать; она подняла конверт и бережно протянула его тебе.',
 'На каменной скамье под луной лежало письмо. Кукла тихо поправила уголок конверта и отошла на шаг, оставляя тебя наедине с посланием.',
 'Кукла подошла, не нарушив тишины сада. В её сложенных ладонях покоился запечатанный конверт; заметив тебя, она чуть наклонила голову.',
 'У подножия старого фонаря белый лепесток опустился на конверт. Кукла смахнула его мягким движением и положила письмо рядом с тобой.',
 'Кукла задержалась у каменной ограды. Она достала из складок передника маленький серебристый конверт и с тихим поклоном оставила его тебе.',
 'В саду уже рассеивался туман. Кукла положила письмо на раскрытую книгу и отошла к белым цветам, чтобы ты мог спокойно его прочесть.'
];
export function letterDeliveryScene(id,guardian='v'){
 const pool=guardian==='doll'?dollScenes:scenes;
 return pool[(id-1)%pool.length];
}
const plants=[
 ['Незабудка · Myosotis · память','#8f9fb8','cluster'],
 ['Папоротник · Dryopteris · укромный лес','#8b9e83','fern'],
 ['Лаванда · Lavandula · покой','#a098b6','lavender'],
 ['Фиалка · Viola · скромность','#a292b6','violet'],
 ['Дикая роза · Rosa canina · нежность','#c39a9c','rose'],
 ['Ландыш · Convallaria majalis · возвращение весны','#d4d5c5','bell'],
 ['Подснежник · Galanthus · надежда','#e2e1d9','snow']
];
function read(k,f){try{return JSON.parse(localStorage.getItem(k)||'null')??f}catch{return f}}
function write(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}
export function wonderPrefs(){const s=read(KEY,{});return {...defaults,herbarium:s?.herbarium!==false,chapter:s?.chapter!==false,letters:s?.letters!==false,opacity:Number.isFinite(s?.opacity)?Math.max(0,Math.min(100,s.opacity)):defaults.opacity,frequency:Number.isFinite(s?.frequency)?Math.max(0,Math.min(40,s.frequency)):defaults.frequency}}
export function applyWonders(){const p=wonderPrefs();document.body.dataset.herbarium=p.herbarium?'on':'off';document.body.dataset.vLetters=p.letters?'on':'off';document.documentElement.style.setProperty('--herb-opacity',String(p.opacity/100));document.documentElement.style.setProperty('--herb-frequency',String(p.frequency))}
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const button=(text,fn,cls)=>{const n=el('button',cls,text);n.type='button';n.onclick=fn;return n};
const reduced=()=>document.body.dataset.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches;
export function selectLetter(random,owned=[]){const missing=letters.filter(x=>!owned.includes(x.id));const pool=missing.length?missing:letters;return pool[Math.floor(random()*pool.length)]}
export function rollLetter(random,owned=[],chance=.05){return random()<chance?selectLetter(random,owned):null}
// Visits are not opportunities: a persisted wall-clock gate prevents rerender/reload spam.
export const LETTER_COOLDOWN_MS=24*60*60*1000,LETTER_ATTEMPT_MS=6*60*60*1000;
export function gentleFortune(random,owned=[],state={},now=Date.now()){
 const validTime=t=>Number.isSafeInteger(t)&&t>0&&t<=now?t:0;
 const missing=letters.filter(l=>!owned.includes(l.id)),pool=missing.length?missing:letters;
 const lastReceived=validTime(state.lastReceived),lastAttempt=validTime(state.lastAttempt);
 const misses=Number.isSafeInteger(state.misses)?Math.max(0,Math.min(19,state.misses)):0;
 const pending=pool.find(l=>l.id===state.pending);
 const next={misses,pending:pending?.id??null,lastReceived,lastAttempt};
 // An existing unopened envelope is not a new delivery and is never rerolled.
 if(pending)return {letter:pending,state:next};
 if(lastReceived&&now-lastReceived<LETTER_COOLDOWN_MS||lastAttempt&&now-lastAttempt<LETTER_ATTEMPT_MS)return {letter:null,state:next};
 // Keep a welcoming first letter, but subsequent letters are genuinely rare.
 const cap=owned.length?20:3,chance=owned.length?Math.min(.15,.04+misses*.005):.1+misses*.05;
 next.lastAttempt=now;
 if(misses+1>=cap||random()<chance){const letter=selectLetter(random,owned);return {letter,state:{...next,misses:0,pending:letter.id}}}
 return {letter:null,state:{...next,misses:misses+1}};
}
export function paper(letter,guardian='v'){const p=el('div','wonder-paper'),identity=letterIdentity(guardian),selected=letterForGuardian(letter.id,guardian)??letter;p.append(el('div','wonder-paper-star','✧'),el('p','',identity.salutation),el('p','',selected.body),el('p','wonder-signature',identity.signature));p.lang='en';return p}
export function mountWinterLetter(root,{random=Math.random,now=Date.now(),guardian='v',preserveWelcome=guardian==='doll'}={}){
 const host=root.querySelector('.demo-text');if(!host||!wonderPrefs().letters||host.querySelector('.wonder-letter-scene'))return null;
 const draw=gentleFortune(random,collected(),letterFortune(),now);if(!saveLetterFortune(draw.state))return null;const letter=draw.letter;if(!letter)return null;
 // Preserve the author and weather header, replacing only the welcome prose.
 if(!preserveWelcome)for(const n of [...host.children])if(n.matches('p,blockquote'))n.remove();
 const scene=el('section','wonder-letter-scene');scene.append(el('p','wonder-letter-action',letterDeliveryScene(letter.id,guardian)));
 const env=button('',()=>open(),'wonder-envelope');env.setAttribute('aria-label',guardian==='doll'?'Открыть письмо':'Открыть письмо от Ви');env.append(el('span','wonder-envelope-fold'),el('span','wonder-envelope-flap'),el('span','wonder-envelope-seal',letterIdentity(guardian).seal),el('span','wonder-envelope-to','For you.'));
 const hint=el('small','wonder-letter-hint','Коснись серебряной печати'),sheet=paper(letter,guardian),result=el('small','wonder-letter-hint');sheet.hidden=true;scene.append(env,hint,sheet,result);host.append(scene);
 let opened=false;
 function open(){if(opened)return;opened=true;env.disabled=true;scene.classList.add('is-opening');hint.hidden=true;
  const reveal=()=>{if(!scene.isConnected)return;env.hidden=true;sheet.hidden=false;scene.classList.add('is-open');result.textContent=acknowledgeLetter(letter.id)?'✧ Сохранено в Luminance · '+guardianLettersTitle(guardian):'Письмо открыто · локальное сохранение недоступно'};
  if(reduced())reveal();else setTimeout(reveal,650)
 }
 return scene;
}
export function hashWonder(value){let h=2166136261;for(const ch of String(value)){h^=ch.codePointAt(0);h=Math.imul(h,16777619)}return h>>>0}
export function herbariumSpec(story,row){const h=hashWonder(story+':'+row),roll=h%100,kind=(h>>>8)%plants.length;return {roll,kind,tilt:((h>>>16)%17)-8}}
const NS='http://www.w3.org/2000/svg';
function shape(tag,attrs){const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n}
function botanical(kind){
 const [name,tint,type]=plants[kind],svg=shape('svg',{viewBox:'0 0 40 100',role:'img','aria-label':name});const title=shape('title',{});title.textContent=name;svg.append(title);
 const path=(d,stroke,fill='none',width=.8)=>svg.append(shape('path',{d,stroke,fill,'stroke-width':width,'stroke-linecap':'round','stroke-linejoin':'round'}));
 const leaf=(x,y,side)=>path('M'+x+' '+y+' Q'+(x+side*16)+' '+(y-17)+' '+(x+side*15)+' '+(y-1)+' Q'+(x+side*7)+' '+(y+4)+' '+x+' '+y,'#8b9074','#87907255');
 const flower=(x,y,r)=>{for(let j=0;j<5;j++){const a=j*Math.PI*2/5;svg.append(shape('ellipse',{cx:x+Math.cos(a)*r*.7,cy:y+Math.sin(a)*r*.7,rx:r*.63,ry:r*.63,fill:tint,stroke:'#ded3bc55','stroke-width':.45}))}svg.append(shape('circle',{cx:x,cy:y,r:r*.26,fill:'#c3ab74'}))};
 path('M19 96 Q28 58 19 8','#8d9476','none',1.25);
 if(type==='fern'){for(let i=0;i<8;i++){const y=20+i*8;const x=21+Math.sin(i/8*Math.PI)*3;leaf(x,y,-1);leaf(x,y+3,1)}}
 else if(type==='lavender'){leaf(23,77,-1);leaf(23,64,1);for(let i=0;i<7;i++){const y=10+i*6;for(const side of [-1,1])svg.append(shape('ellipse',{cx:20+side*(3+i*.28),cy:y+side,rx:2.8,ry:4,fill:tint,transform:'rotate('+(side*24)+' '+(20+side*(3+i*.28))+' '+(y+side)+')'}))}}
 else if(type==='bell'||type==='snow'){leaf(23,76,-1);leaf(23,65,1);for(let i=0;i<(type==='snow'?2:4);i++){const y=18+i*12,x=i%2?9:32;path('M22 '+(y+8)+' Q'+x+' '+(y-7)+' '+x+' '+y,'#8d9476');path('M'+(x-4)+' '+y+' Q'+x+' '+(y-6)+' '+(x+4)+' '+y+' L'+(x+5)+' '+(y+7)+' Q'+x+' '+(y+4)+' '+(x-5)+' '+(y+7)+' Z','#b7beab',tint,.6)}}
 else {leaf(23,73,-1);leaf(23,58,1);leaf(22,42,-1);if(type==='cluster'){for(const [x,y] of [[12,15],[25,10],[30,25],[14,32]]){path('M22 44 Q'+x+' 34 '+x+' '+y,'#8d9476');flower(x,y,4)}}else{flower(19,13,type==='rose'?8:6);if(type==='violet')flower(29,30,5)}}
 return svg;
}
export function decorateHerbarium(article,story,row){
 // Render only the deterministic maximum-frequency candidates in the virtual
 // reader. CSS controls visibility without touching message geometry.
 const {roll,kind,tilt}=herbariumSpec(story,row);if(roll>=40)return;
 const n=el('span','wonder-herbarium');n.dataset.herbRoll=String(roll);n.title=plants[kind][0];n.style.setProperty('--herb-tilt',tilt+'deg');n.append(botanical(kind));
 article.append(n);paintHerb(n,wonderPrefs().frequency)
}
function paintHerb(n,frequency){n.hidden=Number(n.dataset.herbRoll)>=frequency}
let chapter=null,chapterTimer=null;
export function dismissChapter(){clearTimeout(chapterTimer);chapter?.remove();chapter=null}
export function showChapter(title){
 dismissChapter();if(!wonderPrefs().chapter||reduced())return;
 const stage=el('div','wonder-chapter');stage.setAttribute('aria-hidden','true');
 const inner=el('div','wonder-chapter-inner');inner.append(el('small','','✧  ONCE UPON A STAR  ✧'),el('div','wonder-chapter-title',title),el('div','wonder-chapter-rule','────── ✧ ──────'),el('p','','Omnis fabula sub stella incipit.'));
 for(let i=0;i<24;i++){const star=el('span','wonder-chapter-star',i%5===0?'✧':'·');star.style.left=((i*37+13)%97)+'%';star.style.top=((i*53+7)%93)+'%';star.style.animationDelay=-(i%8)*.27+'s';stage.append(star)}
 stage.append(inner);chapter=stage;document.body.append(stage);chapterTimer=setTimeout(dismissChapter,2800);
 // Nonblocking overlay: any interaction skips the opening immediately.
 document.addEventListener('pointerdown',dismissChapter,{once:true,capture:true}); 
}
export function mountWondersSettings(root){
 const section=el('section','wonder-settings');section.append(el('h3','panel-section','✧ Gentle Wonders'),el('p','panel-note','Локальные украшения · общие для всех чатов. Не входят в текст, память или запросы.'));
 const p=wonderPrefs(),save=()=>{write(KEY,p);applyWonders();for(const n of document.querySelectorAll('.wonder-herbarium'))paintHerb(n,p.frequency);if(!p.chapter)dismissChapter()};
 for(const [key,label] of [['herbarium','Herbarium · цветы на полях'],['chapter','Once Upon a Star · начало истории'],['letters','Редкие письма хранителя']]){const l=el('label','setting-toggle',label),input=el('input');input.type='checkbox';input.checked=p[key];input.onchange=()=>{p[key]=input.checked;save()};l.append(input);section.append(l)}
 for(const [key,label,max] of [['opacity','Прозрачность гербария',100],['frequency','Частота цветов',40]]){const w=el('div','setting'),l=el('label','',label),o=el('output','',p[key]+'%'),i=el('input');i.type='range';i.min=0;i.max=max;i.value=p[key];i.setAttribute('aria-label',label);i.oninput=()=>{p[key]=Number(i.value);o.textContent=i.value+'%';save()};l.append(o);w.append(l,i);section.append(w)}
 section.append(el('p','panel-note','Полученные письма и переписка: Luminance → письма хранителя.'));root.append(section)
}
