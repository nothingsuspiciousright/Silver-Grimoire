// Adapted from ST-weather-effects-extension @ 9587be9edfc1b98df83397f4bfa9d43eebb7fe1c.
// Original visual algorithms, one visible header, bounded particles.
import {createCinematicWeather,cinematicKinds} from './cinematic-weather.js';
import {createMoonGardenLayer,drawMoonGardenStill} from './moon-garden.js';
const imported=new Set(['fireflies','embers','sun','petals','leaves','frost','starfall','vhs','snow','fog','rain','moongarden']);
const atmospheric=new Set(cinematicKinds);
export const weatherEffectKinds=Object.freeze([...imported,...atmospheric]);
let host=null,activeMount=null,kind='',smokeSprites=null;
const stillframes=new Map();
const STILL_LIMIT=6,STILL_PIXELS=48000;
    function createSmokeSprite(size, seed) {
        const off = document.createElement('canvas');
        off.width = size;
        off.height = size;
        const ctx = off.getContext('2d');
        const img = ctx.createImageData(size, size);
        const data = img.data;

        function hash(x, y) {
            const n = Math.sin((x + seed) * 127.1 + (y + seed * 1.7) * 311.7) * 43758.5453;
            return n - Math.floor(n);
        }

        function noise(x, y) {
            const ix = Math.floor(x);
            const iy = Math.floor(y);
            const fx = x - ix;
            const fy = y - iy;
            const ux = fx * fx * (3 - 2 * fx);
            const uy = fy * fy * (3 - 2 * fy);
            const a = hash(ix, iy);
            const b = hash(ix + 1, iy);
            const c = hash(ix, iy + 1);
            const d = hash(ix + 1, iy + 1);
            return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
        }

        function fbm(x, y) {
            let v = 0;
            let amp = 0.5;
            let freq = 1;
            for (let i = 0; i < 5; i++) {
                v += noise(x * freq, y * freq) * amp;
                freq *= 2.05;
                amp *= 0.5;
            }
            return v;
        }

        for (let y = 0; y < size; y++) {
            const ny = (y / size) * 2 - 1;
            for (let x = 0; x < size; x++) {
                const nx = (x / size) * 2 - 1;
                const dist = Math.sqrt(nx * nx + ny * ny);
                if (dist >= 1) continue;

                const radialFalloff = Math.pow(1 - dist, 1.8);
                const qx = fbm(nx * 2.2, ny * 2.2);
                const qy = fbm(nx * 2.2 + 5.2, ny * 2.2 + 1.3);
                const nVal = fbm(nx * 2.5 + qx * 1.8, ny * 2.5 + qy * 1.8);

                let wisp = Math.max(0, (nVal - 0.42) * 2.3);
                wisp = Math.pow(wisp, 1.35);

                const alpha = Math.min(255, Math.floor(wisp * radialFalloff * 255));
                const idx = (y * size + x) * 4;
                data[idx] = 200;
                data[idx + 1] = 208;
                data[idx + 2] = 216;
                data[idx + 3] = alpha;
            }
        }

        ctx.putImageData(img, 0, 0);
        return off;
    }


function releaseCanvas(root){for(const c of root?.querySelectorAll('canvas')??[]){c.width=0;c.height=0}}
function enabled(){return !document.hidden&&document.body.dataset.weatherEffects!=='off'&&document.body.dataset.motion!=='off'&&document.body.dataset.reading!=='book'&&!matchMedia('(prefers-reduced-motion: reduce)').matches}
export function enabledWeatherKinds(node){
 if(!node)return [];
 const disabled=new Set((document.body.dataset.disabledWeatherEffects??'').split(' '));
 const names=[...node.classList],first=names.find(c=>c.startsWith('header-weather-'))?.slice('header-weather-'.length),second=names.find(c=>c.startsWith('header-atmosphere-'))?.slice('header-atmosphere-'.length);
 return [...new Set([first,second].filter(k=>(imported.has(k)||atmospheric.has(k))&&!disabled.has(k)))].slice(0,2);
}
function createWeatherMount(node,kinds,canAnimate){
 const layer=document.createElement('div');layer.className='original-weather-layer';layer.dataset.effect=kinds.join(' ');layer.setAttribute('aria-hidden','true');node.append(layer);
 let prior='',frame=0,disposed=false,resize=null;
 function build(){
  if(disposed||!node.isConnected)return;const w=Math.min(900,Math.max(1,node.clientWidth)),h=Math.min(650,Math.max(1,node.clientHeight)),size=w+':'+h;if(size===prior)return;prior=size;
  cancelAnimationFrame(frame);frame=0;releaseCanvas(layer);layer.replaceChildren();layer.style.setProperty('--weather-travel',h+24+'px');
  const draws=[];
  for(const k of kinds){
   const sub=document.createElement('div');sub.className='atmosphere-sublayer';sub.dataset.effect=k;layer.append(sub);
   if(k==='moongarden'){sub.append(createMoonGardenLayer());continue}
   if(atmospheric.has(k)){const cinematic=createCinematicWeather(sub,k,w,h,{light:document.body.dataset.theme==='light'});if(cinematic)draws.push(cinematic);else atmosphereParticles(sub,k);continue}
   if(k==='rain'){sub.classList.add('legacy-rain-layer');continue}
   if(['petals','leaves','starfall','snow'].includes(k)){particles(sub,k,w,h);continue}
   const draw=canvasEffect(sub,k,w,h);if(draw)draws.push(draw);
  }
  if(!draws.length)return;
  let last=0;function tick(t){if(disposed||!layer.isConnected||!canAnimate()){frame=0;return}if(t-last>=32&&!node.closest('[data-scrolling="true"]')){last=t;for(const draw of draws)draw(t)}frame=requestAnimationFrame(tick)}
  for(const draw of draws)draw(performance.now());frame=requestAnimationFrame(tick);
 }
 const dispose=()=>{if(disposed)return;disposed=true;cancelAnimationFrame(frame);resize?.disconnect();releaseCanvas(layer);layer.remove()};
 try{build();resize=new ResizeObserver(build);resize.observe(node)}catch(e){dispose();throw e}
 return {layer,dispose};
}
export function syncOriginalWeather(next){
 const kinds=enabledWeatherKinds(next),desired=kinds.join(' '),shouldMount=!!next?.isConnected&&enabled()&&!!desired;
 if(host===next){if(shouldMount&&kind===desired&&activeMount?.layer.isConnected&&activeMount.layer.parentNode===next)return;if(!shouldMount&&!activeMount)return}
 activeMount?.dispose();activeMount=null;host=next;kind='';
 if(shouldMount){activeMount=createWeatherMount(next,kinds,enabled);kind=desired}
}
export function mountWeatherPreview(node,k){
 const allowed=()=>node.isConnected&&!document.hidden&&document.body.dataset.motion!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(!weatherEffectKinds.includes(k)||!allowed())return ()=>{};
 const mount=createWeatherMount(node,[k],allowed);return ()=>mount.dispose();
}

// Recreate a weather illustration from the message identity; never keep a
// bitmap cache for history. One low-resolution canvas combines both layers.
export function stillSeed(value){
 let h=2166136261;for(const ch of String(value)){h=Math.imul(h^ch.codePointAt(0),16777619)}return h>>>0||1;
}
function stillRandom(seed){let x=seed>>>0||1;return()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296}}

const petalShape="M15,0 C8,8 2,16 8,25 C11,29 15,30 15,26 C15,30 19,29 22,25 C28,16 22,8 15,0 Z",leafShape="M32,2 L36,15 L39,13 L36,24 L52,10 L47,22 L51,22 L41,31 L61,27 L49,36 L52,39 L39,40 L52,50 L39,46 L35,44 L33,46 C33,53 35,58 37,62 L34,62 C32,57 31,52 31,46 L29,44 L25,46 L12,50 L25,40 L12,39 L15,36 L3,27 L23,31 L13,22 L17,22 L12,10 L28,24 L25,13 L28,15 Z",leafVeins="M32,44 L32,10 M32,37 L49,14 M32,37 L15,14 M32,40 L56,29 M32,40 L8,29 M32,42 L48,48 M32,42 L16,48";
function legacyStill(ctx,k,w,h,random){
 if(k==='moongarden'){drawMoonGardenStill(ctx,w,h,random);return}
 // Match the pre-ST silver, angled rain stillframe (Dec 9).
 if(k==='rain'){for(let i=0;i<40;i++){const x=random()*w,y=random()*h,z=random(),len=5+14*z;ctx.strokeStyle='rgba(180,207,236,'+(.2+z*.45)+')';ctx.lineWidth=.55+z*.5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-len*.22,y+len);ctx.stroke()}return}
 const tune=legacyWeatherTuning(k,w,h);
 if(['sun','fog','frost','fireflies','embers','vhs'].includes(k)){
  let temporary=null;const draw=canvasEffect({append(c){if(c.tagName==='CANVAS')temporary=c}},k,Math.max(1,Math.round(w)),Math.max(1,Math.round(h)),{random,staticFrame:true});
  if(draw)draw(0);if(temporary){ctx.drawImage(temporary,0,0,w,h);temporary.width=0;temporary.height=0}return;
 }
 for(let i=0;i<tune.count;i++){
  const f=fallProfile(k,w,h,random,tune),x=f.x*w/100,y=random()*h;
  ctx.save();
  if(k==='snow'){ctx.globalAlpha*=f.alpha;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x,y,f.size*.5,0,Math.PI*2);ctx.fill()}
  else if(k==='starfall'){
   const len=18+random()*34,r=.75+random()*1.1;ctx.translate(x,y);ctx.rotate(-14*Math.PI/180);
   const g=ctx.createLinearGradient(0,0,0,-len);g.addColorStop(0,'rgba(230,244,255,.72)');g.addColorStop(.55,'rgba(199,226,255,.22)');g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.fillRect(-.5,-len,1,len);ctx.fillStyle='#e4f2ff';ctx.shadowBlur=6;ctx.shadowColor='#e4f2ff';ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
  }else if(k==='petals'||k==='leaves'){
   const petal=k==='petals',size=petal?18:28,units=petal?30:64;
   ctx.translate(x,y);ctx.rotate(random()*Math.PI*2);ctx.scale(size/units,size/units);ctx.translate(-units/2,-units/2);ctx.globalAlpha*=.9;
   if(typeof Path2D==='function'){
    const g=petal?ctx.createLinearGradient(0,0,30,30):ctx.createRadialGradient(32,35,0,32,35,35.2);
    if(petal){g.addColorStop(0,'#ffc0cb');g.addColorStop(1,'#ff8da1')}else{g.addColorStop(0,'#ff1e1e');g.addColorStop(.65,'#cc0011');g.addColorStop(1,'#7a0008')}
    ctx.fillStyle=g;ctx.fill(new Path2D(petal?petalShape:leafShape));
    if(!petal){ctx.strokeStyle='rgba(82,0,5,.65)';ctx.lineWidth=.9;ctx.lineCap='round';ctx.stroke(new Path2D(leafVeins))}
   }else{ctx.fillStyle=petal?'#ffc0cb':'#cc0011';ctx.beginPath();ctx.ellipse(units/2,units/2,units*.27,units*.43,0,0,Math.PI*2);ctx.fill()}
  }
  ctx.restore();
 }
}
function removeStill(node,record){
 record.canvas.width=0;record.canvas.height=0;record.canvas.remove();node.removeAttribute('data-weather-still');stillframes.delete(node);
}
export function syncStillWeather(visible,active,{scrolling=false}={}){
 const wanted=enabled()?visible.filter(h=>h!==active&&h.isConnected&&enabledWeatherKinds(h).length).slice(0,STILL_LIMIT):[];
 const keep=new Set(wanted);for(const [h,r] of stillframes)if(!keep.has(h)||r.canvas.parentNode!==h)removeStill(h,r);
 if(scrolling)return;
 for(const h of wanted){
  const kinds=enabledWeatherKinds(h),w=Math.max(1,h.clientWidth),height=Math.max(1,h.clientHeight),scale=Math.min(1,480/w,Math.sqrt(STILL_PIXELS/(w*height)));
  const sw=Math.max(1,Math.floor(w*scale)),sh=Math.max(1,Math.floor(height*scale));
  const text=[...h.querySelectorAll('.header-field')].map(n=>n.textContent).join('|');
  const row=h.closest('.message'),seed=stillSeed([row?.dataset.id,row?.dataset.chosen,text,kinds.join(',')].join('|'));
  const light=document.body.dataset.theme==='light',key=[seed,sw,sh,light].join(':');
  const prior=stillframes.get(h);if(prior?.key===key)continue;if(prior)removeStill(h,prior);
  const canvas=document.createElement('canvas');canvas.className='weather-stillframe';canvas.setAttribute('aria-hidden','true');canvas.width=sw;canvas.height=sh;
  const ctx=canvas.getContext('2d');if(!ctx)continue;
  for(const [i,k] of kinds.entries()){
   const random=stillRandom(stillSeed(seed+':'+k+':'+i));let temporary=null;
   // Render the actual cinematic algorithm once, using a fixed seed.
   const draw=atmospheric.has(k)&&createCinematicWeather({append(c){temporary=c}},k,sw,sh,{random,dpr:1,light});
   if(draw&&temporary){draw(0);ctx.globalAlpha=light?.68:1;ctx.drawImage(temporary,0,0,sw,sh);ctx.globalAlpha=1;temporary.width=0;temporary.height=0}
   else{ctx.save();ctx.globalAlpha=light?.65:1;if(['sun','fog','frost','fireflies','embers','vhs'].includes(k)){legacyStill(ctx,k,sw,sh,random)}else{ctx.scale(sw/w,sh/height);legacyStill(ctx,k,w,height,random)}ctx.restore()}
  }
  h.append(canvas);h.setAttribute('data-weather-still','true');stillframes.set(h,{canvas,key});
 }
}

function atmosphereParticles(layer,k){
 const counts={moonveil:9,aurora:3,tempest:17,rainveil:10,sylph:9,abyss:10,surf:0,dust:14,vesper:3,arcana:12,ashen:12,rosarium:7,sirocco:10,stars:15,rain:18};
 const fragment=document.createDocumentFragment();
 for(let i=0;i<counts[k];i++){
  const p=document.createElement('span');p.className='atmosphere-particle';
  p.style.setProperty('--ax',(Math.random()*100).toFixed(1)+'%');
  p.style.setProperty('--ay',(Math.random()*100).toFixed(1)+'%');
  p.style.setProperty('--as',(1+Math.random()*3).toFixed(1)+'px');
  p.style.setProperty('--ad',(k==='rain'||k==='tempest'?1.2+Math.random()*1.5:6+Math.random()*12).toFixed(2)+'s');
  p.style.setProperty('--al',(-Math.random()*18).toFixed(2)+'s');
  p.style.setProperty('--ar',(-50+Math.random()*100).toFixed(1)+'px');
  p.style.setProperty('--ao',(.2+Math.random()*.5).toFixed(2));
  if(k==='aurora'||k==='vesper')p.style.setProperty('--ai',i);
  fragment.append(p);
 }
 layer.append(fragment);
}
// Rebuild only the story weather mount when display preferences change.
function refreshWeatherMount(){
 const next=host;
 activeMount?.dispose();activeMount=null;kind='';
 syncOriginalWeather(next);
}
const mq=matchMedia('(prefers-reduced-motion: reduce)');
mq.addEventListener('change',refreshWeatherMount);
document.addEventListener('visibilitychange',()=>{refreshWeatherMount();if(document.hidden)syncStillWeather([],null)});
new MutationObserver(refreshWeatherMount).observe(document.body,{attributes:true,attributeFilter:['data-weather-effects','data-disabled-weather-effects','data-motion','data-reading','data-theme']});

// Original ST Weather particle distributions, adapted to a clipped scene header.
// Reference counts come from the original mobile/desktop effect. Square-root
// scaling retains readable depth in a short header without full-screen cost.
export function legacyWeatherTuning(k,w,h,viewportWidth=globalThis.innerWidth||w,viewportHeight=globalThis.innerHeight||h){
 const mobile=viewportWidth<=768,vw=Math.max(1,viewportWidth),vh=Math.max(1,viewportHeight);
 const area=Math.max(0,Math.min(1,w*h/(vw*vh))),density=Math.sqrt(area);
 const source={snow:mobile?110:200,rain:mobile?120:220,petals:35,leaves:30,starfall:mobile?16:28,embers:mobile?55:95,fireflies:85,sun:30,fog:16,frost:mobile?30:46};
 const limits={snow:[24,90],rain:[24,96],petals:[7,26],leaves:[7,24],starfall:[5,20],embers:[16,48],fireflies:[12,56],sun:[10,26],fog:[8,16],frost:[12,34]};
 const [lo,hi]=limits[k]||[1,1],count=Math.min(hi,Math.max(lo,Math.round((source[k]||1)*density)));
 return {count,density,travelScale:Math.min(1,Math.max(.05,(h+24)/(vh*1.05))),referenceWidth:Math.min(vw,w)};
}
function fallProfile(k,w,h,random,tune=legacyWeatherTuning(k,w,h)){
 const duration=(10+random()*20)*tune.travelScale;
 if(k==='leaves'){
  const direction=random()<.5?-1:1;
  return {x:random()*100,duration:(20+random()*14)*Math.max(.45,tune.travelScale),phase:random(),tilt:(random()*2-1)*35,sway:direction*(10+random()*12),drift:direction*(12+random()*20)};
 }
 if(k==='snow'){
  return {x:random()*100,drift:(random()*2-1)*tune.referenceWidth*tune.travelScale,size:Math.max(.15,5*random()),alpha:random(),duration:Math.max(.65,duration),phase:random()};
 }
 if(k==='rain'){
  const speed=.5+random();return {x:Math.floor(random()*100),alpha:random(),duration:Math.max(.18,2*speed*tune.travelScale),phase:random(),size:2};
 }
 return {x:random()*100,duration:Math.max(.65,duration),phase:random()};
}

function particles(layer,k,w,h){const fragment=document.createDocumentFragment(),tune=legacyWeatherTuning(k,w,h),count=k==='petals'?Math.min(26,Math.max(7,Math.round((20+Math.random()*29)*tune.density))):tune.count;for(let i=0;i<count;i++){if(k==='starfall'){            const star = document.createElement('span');
            star.className = 'st-starfall-particle';

            const duration = Math.max(.65,(6.5 + Math.random() * 6)*tune.travelScale);

            star.style.setProperty(
                '--star-x',
                `${(3 + Math.random() * 94).toFixed(1)}%`
            );
            star.style.setProperty(
                '--star-drift',
                `${(-55 + Math.random() * 110).toFixed(1)}px`
            );
            star.style.setProperty(
                '--star-size',
                `${(1.5 + Math.random() * 2.2).toFixed(1)}px`
            );
            star.style.setProperty(
                '--star-trail',
                `${(18 + Math.random() * 34).toFixed(1)}px`
            );
            star.style.setProperty(
                '--star-alpha',
                `${(0.38 + Math.random() * 0.58).toFixed(2)}`
            );
            star.style.setProperty(
                '--star-duration',
                `${duration.toFixed(2)}s`
            );
            star.style.setProperty(
                '--star-delay',
                `${(-Math.random() * duration).toFixed(2)}s`
            );
            star.style.setProperty(
                '--star-twinkle',
                `${(1.7 + Math.random() * 2.8).toFixed(2)}s`
            );


 fragment.append(star)}else{
 const p=document.createElement('span'),f=fallProfile(k,w,h,Math.random,tune);
 p.className=k==='petals'?'petal':k==='leaves'?'leaf':k==='rain'?'rain__drop':'snowflake';
 p.style.left=f.x+'%';p.style.animationDuration=f.duration+'s';p.style.animationDelay=(-f.phase*f.duration)+'s';
 if(k==='snow'){p.style.setProperty('--snow-drift',f.drift+'px');p.style.setProperty('--snow-size',f.size+'px');p.style.opacity=f.alpha}
 if(k==='leaves'){p.style.setProperty('--leaf-tilt',f.tilt+'deg');p.style.setProperty('--leaf-sway',f.sway+'deg');p.style.setProperty('--leaf-drift',f.drift+'px')}
 if(k==='rain'){p.style.setProperty('--rain-alpha',f.alpha);p.style.opacity=f.alpha}
 fragment.append(p)
 }}layer.append(fragment)}

function canvasEffect(layer,k,width,height,{random=Math.random,staticFrame=false}={}){const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;layer.append(canvas);const ctx=canvas.getContext('2d');if(!ctx)return;let draw,step=1;const tune=legacyWeatherTuning(k,width,height);
 if(k==='embers'){const eCanvas=canvas,eCtx=ctx;
     class EmberParticle {
        constructor(startAnywhere = false) {
            this.reset(startAnywhere);
        }
        reset(startAnywhere = false) {
            this.x = random() * eCanvas.width;
            this.y = startAnywhere ? random() * eCanvas.height : eCanvas.height + 10 + random() * 40;
            this.isAsh = random() < 0.35;
            this.size = this.isAsh ? (1.5 + random() * 2.2) : (1.0 + random() * 2.2);
            this.vy = -(0.3 + random() * 0.65);
            this.vx = (random() - 0.5) * 0.4;
            this.swaySpeed = 0.01 + random() * 0.025;
            this.swayAmp = 0.25 + random() * 0.55;
            this.phase = random() * Math.PI * 2;
            this.age = 0;
            this.maxLife = 350 + random() * 450;
            this.hue = Math.round(12 + random() * 32);
        }
        update() {
            this.age+=step;
            this.phase += this.swaySpeed*step;
            this.x += (this.vx + Math.sin(this.phase) * this.swayAmp)*step;
            this.y += this.vy*step;

            if (this.age >= this.maxLife || this.y < -20 || this.x < -20 || this.x > eCanvas.width + 20) {
                this.reset(false);
            }
        }
        draw() {
            let alpha = 0.9;
            if (this.age < 50) alpha = (this.age / 50) * 0.9;
            else if (this.age > this.maxLife - 80) alpha = ((this.maxLife - this.age) / 80) * 0.9;

            eCtx.save();
            eCtx.beginPath();
            if (this.isAsh) {
                eCtx.ellipse(this.x, this.y, this.size, this.size * 0.65, this.phase, 0, Math.PI * 2);
                eCtx.fillStyle = `rgba(160, 155, 150, ${Math.max(0, alpha * 0.55)})`;
                eCtx.fill();
            } else {
                const flicker = 0.65 + 0.35 * Math.sin(this.age * 0.12 + this.phase);
                const finalAlpha = Math.max(0, alpha * flicker);
                eCtx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
                eCtx.fillStyle = `hsla(${this.hue}, 100%, 62%, ${finalAlpha})`;
                eCtx.shadowBlur = 10;
                eCtx.shadowColor = `hsla(${this.hue}, 100%, 50%, ${finalAlpha})`;
                eCtx.fill();
            }
            eCtx.restore();
        }
    }


 const list=Array.from({length:tune.count},()=>new EmberParticle(true));for(const p of list)p.age=50+random()*100;
 draw=()=>{eCtx.clearRect(0,0,width,height);const hearthGrad=eCtx.createLinearGradient(0,height,0,height*.72);hearthGrad.addColorStop(0,'rgba(255, 65, 10, 0.10)');hearthGrad.addColorStop(1,'rgba(255, 65, 10, 0)');eCtx.fillStyle=hearthGrad;eCtx.fillRect(0,height*.72,width,height*.28);for(const p of list){p.update();p.draw()}}}
 else if(k==='fireflies'){const firefliesCanvas=canvas,fCtx=ctx;
     class Firefly {
        constructor() {
            this.x = random() * firefliesCanvas.width;
            this.y = random() * firefliesCanvas.height;
            this.s = 1.2 + random() * 1.6;
            this.ang = random() * 2 * Math.PI;
            this.v = 0.08 + random() * 0.2;
            this.age = 0;
            this.maxLife = 400 + random() * 600;
        }
        move() {
            this.x += this.v * Math.cos(this.ang)*step;
            this.y += this.v * Math.sin(this.ang)*step;
            this.ang += (random() * 6 - 3) * Math.PI / 180*Math.sqrt(step);
            this.age+=step;
        }
        show() {
            let alpha = 0.85;
            if (this.age < 80) {
                alpha = (this.age / 80) * 0.85;
            } else if (this.age > this.maxLife - 80) {
                alpha = ((this.maxLife - this.age) / 80) * 0.85;
            }

            fCtx.save();
            fCtx.beginPath();
            fCtx.arc(this.x, this.y, this.s, 0, 2 * Math.PI);
            fCtx.fillStyle = `rgba(218, 245, 164, ${Math.max(0, alpha)})`;
            fCtx.shadowBlur = 8;
            fCtx.shadowColor = "#b4e67c";
            fCtx.fill();
            fCtx.restore();
        }
    }


 let list=Array.from({length:tune.count},()=>new Firefly());for(const p of list)p.age=80+random()*100;
 draw=()=>{fCtx.clearRect(0,0,width,height);list=list.map(p=>{p.move();p.show();return p.age>=p.maxLife||p.x<-10||p.x>width+10||p.y<-10||p.y>height+10?new Firefly():p})}}
 else if(k==='sun'){const rCanvas=canvas,rCtx=ctx,osCtx=ctx;
     function wave(t, a) {
        return Math.abs((t + a / 2) % a - a / 2);
    }

    class Ray {
        constructor() {
            this.ctx = osCtx;
            this.angle = 85 * Math.PI / 180;
            this.init();
        }
        init() {
            this.velocity = 0.07 - random() * 0.14;
            this.len = rCanvas.height / 2 + random() * (rCanvas.height / 2);
            this.start = { x: random() * (rCanvas.width + 100) - 50, y: 0 };
            this.end = {
                x: this.start.x + this.len * Math.cos(this.angle),
                y: this.start.y + this.len * Math.sin(this.angle)
            };
            this.ttl = 400 + random() * 500;
            this.life = 0;
            this.width = 0.5 + random() * 4;
            this.hue = Math.round(45 + random() * 15).toString();
            this.saturation = Math.round(20 + random() * 40).toString();
        }
        color() {
            const alpha = wave(this.life, this.ttl) * 0.0016;
            const color1 = `hsla(${this.hue},${this.saturation}%,60%,${alpha})`;
            const color2 = 'hsla(50,20%,20%,0)';
            const gradient = rCtx.createLinearGradient(this.start.x, this.start.y, this.end.x, this.end.y);
            gradient.addColorStop(0, color1);
            gradient.addColorStop(1, color2);
            return gradient;
        }
        draw() {
            this.ctx.beginPath();
            this.ctx.strokeStyle = this.color();
            this.ctx.lineWidth = this.width;
            this.ctx.moveTo(this.start.x, this.start.y);
            this.ctx.lineTo(this.end.x, this.end.y);
            this.ctx.stroke();
            this.ctx.closePath();
        }
        update() {
            if (this.life > this.ttl) this.init();
            this.life+=step;
            this.start.x += this.velocity*step;
            this.end.x += this.velocity*step;
        }
    }


 const list=Array.from({length:tune.count},()=>new Ray());for(const p of list)p.life=p.ttl*random();draw=()=>{ctx.clearRect(0,0,width,height);ctx.shadowBlur=30;ctx.shadowColor='white';ctx.globalCompositeOperation='lighter';for(const p of list){p.update();p.draw()}}}
 else if(k==='fog'){const fogCanvas=canvas,fogCtx=ctx;smokeSprites??=[12.3,45.8,78.1,109.4].map(seed=>createSmokeSprite(256,seed));
     class SmokeCloud {
        constructor() {
            this.sprite = smokeSprites[Math.floor(random() * smokeSprites.length)];
            this.w = width * (0.45 + random() * 0.45);
            this.h = height * (0.35 + random() * 0.40);
            this.x = random() * (width + this.w) - this.w * 0.5;
            this.y = height * (0.25 + random() * 0.65) - this.h * 0.5;
            this.vx = -(0.12 + random() * 0.22);
            this.opacity = 0.22 + random() * 0.22;
        }
        update() {
            this.x += this.vx*step;
            if (this.x + this.w < -50) {
                this.x = fogCanvas.width + 50;
                this.y = fogCanvas.height * (0.25 + random() * 0.65) - this.h * 0.5;
            }
        }
        draw() {
            fogCtx.save();
            fogCtx.globalAlpha = this.opacity;
            fogCtx.drawImage(this.sprite, this.x, this.y, this.w, this.h);
            fogCtx.restore();
        }
    }


 const list=Array.from({length:tune.count},()=>new SmokeCloud());draw=()=>{ctx.clearRect(0,0,width,height);for(const p of list){p.update();p.draw()}}}
 else if(k==='frost'){const frostCanvas=canvas,frostContext=ctx;
     function createFrostRandom(seed) {
        return () => {
            seed |= 0;
            seed = (seed + 0x6D2B79F5) | 0;

            let t = Math.imul(
                seed ^ (seed >>> 15),
                1 | seed
            );

            t ^= t + Math.imul(
                t ^ (t >>> 7),
                61 | t
            );

            return ((t ^ (t >>> 14)) >>> 0)
                / 4294967296;
        };
    }

    function drawSilverFrost() {
        if (!frostContext) return;

        const w = width;
        const h = height;

        const scale = Math.min(
            staticFrame?1:window.devicePixelRatio || 1,
            1.25
        );

        frostCanvas.width = Math.round(w * scale);
        frostCanvas.height = Math.round(h * scale);

        frostContext.setTransform(
            scale, 0, 0, scale, 0, 0
        );

        frostContext.clearRect(0, 0, w, h);

        // Серебристая морозная дымка по краям.

        function haze(
            x0, y0, x1, y1, color, box
        ) {
            const gradient =
                frostContext.createLinearGradient(
                    x0, y0, x1, y1
                );

            gradient.addColorStop(0, color);
            gradient.addColorStop(
                1,
                'rgba(210,240,255,0)'
            );

            frostContext.fillStyle = gradient;
            frostContext.fillRect(...box);
        }

        const side = Math.min(90, w * 0.19);
        const top = Math.min(78, h * 0.09);

        haze(
            0, 0, side, 0,
            'rgba(198,232,255,0.16)',
            [0, 0, side, h]
        );

        haze(
            w, 0, w - side, 0,
            'rgba(198,232,255,0.16)',
            [w - side, 0, side, h]
        );

        haze(
            0, 0, 0, top,
            'rgba(220,242,255,0.18)',
            [0, 0, w, top]
        );

        haze(
            0, h, 0, h - top,
            'rgba(207,232,255,0.12)',
            [0, h - top, w, top]
        );

        const random = createFrostRandom(0xF8057);

        function line(
            x1, y1, x2, y2,
            alpha,
            thickness = 0.6
        ) {
            frostContext.strokeStyle =
                `rgba(235,249,255,${alpha})`;

            frostContext.lineWidth = thickness;
            frostContext.lineCap = 'round';

            frostContext.beginPath();
            frostContext.moveTo(x1, y1);
            frostContext.lineTo(x2, y2);
            frostContext.stroke();
        }

        // Ветвящиеся папоротниковые кристаллы.

        function crystal(x, y, angle, length) {
            const steps = 11 + Math.floor(
                random() * 6
            );

            for (let i = 0; i < steps; i++) {
                const progress = i / steps;

                const a = angle
                    + Math.sin(progress * Math.PI)
                    * (random() - 0.5)
                    * 0.11;

                const nx = x
                    + Math.cos(a) * length / steps;

                const ny = y
                    + Math.sin(a) * length / steps;

                line(
                    x, y, nx, ny,
                    0.23 + (1 - progress) * 0.28,
                    0.85 - progress * 0.35
                );

                for (const sign of [-1, 1]) {
                    if (random() < 0.12) continue;

                    const branchAngle = a
                        + sign * (
                            0.72 + random() * 0.29
                        );

                    const branchLength = (
                        7 + random() * 15
                    ) * (1 - progress * 0.72);

                    const bx = nx
                        + Math.cos(branchAngle)
                        * branchLength;

                    const by = ny
                        + Math.sin(branchAngle)
                        * branchLength;

                    line(
                        nx, ny, bx, by,
                        0.22 + (1 - progress) * 0.24,
                        0.55
                    );

                    const subLength =
                        branchLength * (
                            0.24 + random() * 0.22
                        );

                    const midx =
                        nx + (bx - nx) * 0.62;

                    const midy =
                        ny + (by - ny) * 0.62;

                    line(
                        midx,
                        midy,
                        midx + Math.cos(
                            branchAngle + sign * 0.63
                        ) * subLength,
                        midy + Math.sin(
                            branchAngle + sign * 0.63
                        ) * subLength,
                        0.2,
                        0.4
                    );
                }

                x = nx;
                y = ny;
            }
        }

        // Четыре угла экрана.
        // Центральная область остаётся чистой.

        for (const [tx, ty, sx, sy] of [
            [0, 0, 1, 1],
            [w, 0, -1, 1],
            [0, h, 1, -1],
            [w, h, -1, -1]
        ]) {
            frostContext.save();
            frostContext.translate(tx, ty);
            frostContext.scale(sx, sy);

            const reachX = Math.min(
                w * 0.43, 170
            );

            const reachY = Math.min(
                h * 0.21, 200
            );

            for (let i = 0; i < 8; i++) {
                const horizontal = i < 10;

                const x = horizontal
                    ? random() * reachX * 0.86
                    : random() * 11;

                const y = horizontal
                    ? random() * 10
                    : random() * reachY;

                const angle = horizontal
                    ? 0.66 + random() * 0.95
                    : 0.05 + random() * 0.72;

                const maxLength = horizontal
                    ? Math.min(w * 0.24, 104)
                    : Math.min(w * 0.21, 90);

                crystal(
                    x,
                    y,
                    angle,
                    (24 + random() * maxLength)
                        * (i < 7 ? 1 : 0.72)
                );
            }

            frostContext.restore();
        }

        // Мелкие ледяные искры у кромок.

        for (let i = 0; i < 24; i++) {
            const edge = i % 4;

            const x = edge === 0
                ? random() * 31
                : edge === 1
                    ? w - random() * 31
                    : random() * w;

            const y = edge === 2
                ? random() * 26
                : edge === 3
                    ? h - random() * 23
                    : random() * h;

            const size =
                1.3 + random() * 3.4;

            const alpha =
                0.18 + random() * 0.3;

            line(
                x - size, y,
                x + size, y,
                alpha, 0.45
            );

            line(
                x, y - size * 1.45,
                x, y + size * 1.45,
                alpha, 0.45
            );
        }
    }


 drawSilverFrost();if(!staticFrame)for(let i=0;i<tune.count;i++){
 const p=document.createElement('span');p.className='st-frost-glint';const corner=i%4,horizontal=random()<.58;
 const dx=horizontal?8+random()*Math.min(145,width*.32):4+random()*Math.min(34,width*.15);
 const dy=horizontal?4+random()*Math.min(95,height*.13):8+random()*Math.min(175,height*.20);
 p.style.left=((corner%2?width-dx:dx)/width*100)+'%';p.style.top=((corner>=2?height-dy:dy)/height*100)+'%';
 p.style.setProperty('--glint-size',(1.2+random()*1.8)+'px');p.style.setProperty('--glint-duration',(3.5+random()*5.5)+'s');p.style.setProperty('--glint-delay',(-random()*12)+'s');p.style.setProperty('--glint-scale',(.7+random()*.65));layer.append(p)
 }return}

 else if(k==='vhs'){const vhsCanvas=canvas,vhsCtx=ctx;let vhsTime=0;
     const grainCanvas = document.createElement('canvas');
    grainCanvas.width = 128;
    grainCanvas.height = 128;
    const grainCtx = grainCanvas.getContext('2d');
    const grainData = grainCtx.createImageData(128, 128);
    for (let y = 0; y < 128; y++) {
        const isScanline = (y % 4 === 0);
        for (let x = 0; x < 128; x++) {
            const i = (y * 128 + x) * 4;
            if (isScanline) {
                grainData.data[i] = 0;
                grainData.data[i + 1] = 0;
                grainData.data[i + 2] = 0;
                grainData.data[i + 3] = 28;
            } else if (random() < 0.28) {
                const val = random() * 255;
                grainData.data[i] = val;
                grainData.data[i + 1] = val * 0.95;
                grainData.data[i + 2] = val * 0.85;
                grainData.data[i + 3] = 16;
            }
        }
    }
    grainCtx.putImageData(grainData, 0, 0);
    const vhsPattern = vhsCtx.createPattern(grainCanvas, 'repeat');


 draw=()=>{        const w = vhsCanvas.width;
        const h = vhsCanvas.height;
        vhsCtx.clearRect(0, 0, w, h);
        vhsTime += step/60;

        const pulse = Math.sin(vhsTime * 1.2) * 0.03 + Math.sin(vhsTime * 3.7) * 0.015;
        const radGrad = vhsCtx.createRadialGradient(w * 0.5, h * 0.5, h * 0.15, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
        radGrad.addColorStop(0, `rgba(255, 210, 165, ${0.04 + pulse * 0.3})`);
        radGrad.addColorStop(0.6, 'rgba(20, 12, 24, 0.18)');
        radGrad.addColorStop(1, `rgba(5, 3, 8, ${0.65 + pulse})`);
        vhsCtx.fillStyle = radGrad;
        vhsCtx.fillRect(0, 0, w, h);

        const trackY = ((vhsTime * 35) % (h + 260)) - 130;
        const trackGrad = vhsCtx.createLinearGradient(0, trackY - 70, 0, trackY + 70);
        trackGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        trackGrad.addColorStop(0.42, 'rgba(255, 40, 140, 0.035)');
        trackGrad.addColorStop(0.50, 'rgba(255, 255, 255, 0.045)');
        trackGrad.addColorStop(0.58, 'rgba(0, 240, 255, 0.04)');
        trackGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        vhsCtx.fillStyle = trackGrad;
        vhsCtx.fillRect(0, trackY - 70, w, 140);

        if (random() < 0.15) {
            const scratchX = random() * w;
            vhsCtx.fillStyle = `rgba(255, 235, 205, ${0.04 + random() * 0.05})`;
            vhsCtx.fillRect(scratchX, 0, 1, h);
        }

        if (vhsPattern) {
            const ox = Math.floor(random() * 128);
            const oy = Math.floor((vhsTime * 8) % 4) + Math.floor(random() * 32) * 4;
            vhsCtx.save();
            vhsCtx.translate(ox, oy);
            vhsCtx.fillStyle = vhsPattern;
            vhsCtx.fillRect(-ox, -oy, w + 128, h + 128);
            vhsCtx.restore();
        }

}}
 if(!draw)return;
 let last=null;return (now=performance.now())=>{step=staticFrame?0:last===null?1:Math.min(6,Math.max(0,(now-last)/1000*60));last=now;draw()};
}
