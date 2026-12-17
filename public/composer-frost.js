// Celestial Frost · original, deterministic, static ice on the composer.
// Shared by the Atmosphere preview and the live story composer.
import {headerFields,headerEffects,displaySpaces} from './manuscript-core.js';
// Draw only on size/theme changes; no animation loop or external assets.
function rng(seed){return ()=>{seed=(seed+0x6d2b79f5)|0;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296}}
export function paintComposerFrost(ctx,w,h,{light=false}={}){
 if(!ctx||w<1||h<1)return;
 const random=rng(0xF1057),r=(a,b)=>a+(b-a)*random();
 const rgb=light?'111,145,164':'222,239,250',bright=light?'145,172,188':'244,250,255';
 const color=(a,ice=rgb)=>'rgba('+ice+','+Math.max(0,Math.min(1,a))+')';
 ctx.clearRect(0,0,w,h);
 function haze(x,y,reach,alpha){
  const g=ctx.createRadialGradient(x,y,0,x,y,reach);
  g.addColorStop(0,color(alpha));g.addColorStop(.38,color(alpha*.48));g.addColorStop(1,color(0));
  ctx.fillStyle=g;ctx.fillRect(Math.max(0,x-reach),Math.max(0,y-reach),reach*2,reach*2);
 }
 function stroke(x,y,xx,yy,a,thick=.5,ice=rgb){
  ctx.strokeStyle=color(a,ice);ctx.lineWidth=thick;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(xx,yy);ctx.stroke();
 }
 const reach=Math.min(108,w*.23),depth=Math.min(h*.56,44);
 // Uneven deposits: right top and left bottom dominate; opposite corners
 // are only lightly dusted. The middle of the input stays clear.
 haze(w-6,0,reach*1.05,.15);haze(4,h-2,reach*.88,.14);
 haze(0,0,reach*.47,.045);haze(w,h,reach*.42,.045);
 // Narrow irregular meniscus along the top edge. No solid white border.
 const rim=[];
 for(let x=9;x<=w-9;x+=2.3){
  const u=x/w;
  const a=.47+.14*Math.sin(x*.073)+.12*Math.sin(x*.39)+r(-.09,.09);
  const y=1.3+.52*Math.sin(x*.057)+.34*Math.sin(x*.51)+r(-.24,.35);
  rim.push([x,y,a,u]);
 }
 for(let i=1;i<rim.length;i++){
  const [x,y,a]=rim[i], [px,py]=rim[i-1];
  stroke(px,py,x,y+.35,a*.26,2.7);
  stroke(px,py,x,y,a*.92,.95,bright);
  if(random()<.18)stroke(x,y,x+r(-.8,.8),y+r(.7,2.9),r(.09,.35),r(.35,.7),bright);
 }
 // Angular dendrites made of a tapered spine and crystalline side branches.
 // Geometry is deliberately non-symmetric, thin and nearly transparent.
 function dendrite(x,y,angle,len,alpha){
  const steps=Math.max(3,Math.floor(len/3.7)),step=len/steps;
  for(let i=0;i<steps;i++){
   const p=i/steps, a=angle+r(-.09,.09), nx=x+Math.cos(a)*step,ny=y+Math.sin(a)*step;
   stroke(x,y,nx,ny,alpha*(1-p*.7),.36+(1-p)*.28,bright);
   for(const sign of [-1,1]){
    if(random()<.2)continue;
    const ba=a+sign*r(.7,1.15), bl=len*r(.12,.27)*(1-p*.79);
    const bx=nx+Math.cos(ba)*bl,by=ny+Math.sin(ba)*bl;
    stroke(nx,ny,bx,by,alpha*.66*(1-p*.6),.38);
    if(bl>3.2&&random()>.27){
     const cx=nx+(bx-nx)*.53,cy=ny+(by-ny)*.53,sl=bl*r(.28,.5);
     stroke(cx,cy,cx+Math.cos(ba-sign*.66)*sl,cy+Math.sin(ba-sign*.66)*sl,alpha*.40,.3);
    }
   }
   x=nx;y=ny;
  }
 }
 function corner(right,bottom,count,strength){
  const sx=right?-1:1,sy=bottom?-1:1,ox=right?w:0,oy=bottom?h:0;
  ctx.save();ctx.translate(ox,oy);ctx.scale(sx,sy);
  for(let i=0;i<count;i++){
   const edge=random()<.7, x=edge?r(5,reach*.82):r(1,6),y=edge?r(.4,4):r(3,depth*.76);
   const fall=1-Math.min(.86,x/reach);
   const angle=edge?r(.48,1.36):r(.08,.67);
   const length=Math.min(depth*1.25,r(8,32)*(0.6+fall*.4));
   dendrite(x,y,angle,length,r(.12,.44)*strength*(.45+.55*fall));
  }
  // Tiny faceted grains: no large snowflakes or glowing stars.
  for(let i=0;i<Math.round(reach*depth*.075);i++){
   const x=r(0,reach),y=r(0,depth),fade=(1-x/reach)**1.5*(1-y/depth)**1.8;
   const a=r(.12,.64)*fade*strength,sz=r(.25,.93);
   if(a<.018)continue;
   ctx.fillStyle=color(a,bright);ctx.beginPath();ctx.moveTo(x,y-sz);ctx.lineTo(x+sz*.62,y);ctx.lineTo(x,y+sz);ctx.lineTo(x-sz*.55,y);ctx.closePath();ctx.fill();
  }
  ctx.restore();
 }
 corner(true,false,19,1);corner(false,true,16,.9);corner(false,false,6,.4);corner(true,true,7,.43);
 // A few sparse grains on the lower edge, nearly invisible away from corners.
 for(let i=0;i<Math.min(85,w*.11);i++){
  const x=r(12,w-12),y=h-r(.5,3),a=r(.035,.12);
  ctx.fillStyle=color(a,bright);ctx.fillRect(x,y,r(.4,1.2),r(.35,.85));
 }
}
// Read only a complete scene header, never an unfinished attribute or recap.
export function composerFrostScene(text){
 if(typeof text!=='string'||!text.includes('<mobile_header'))return null;
 const prose=text.slice(0,256000).split(/<(?:en|reasoning|think|statblock)\b/i,1)[0];
 const tags=Array.from(prose.matchAll(/<mobile_header\b((?:"[^"]*"|'[^']*'|[^'">])*)\/\s*>/gi));
 if(!tags.length)return null;
 const fields=headerFields(tags.at(-1)[1]);if(!fields.length)return null;
 const values=Object.fromEntries(fields.map(([k,v])=>[k.toLowerCase(),displaySpaces(v).trim()]));
 function temperature(...keys){
  for(const k of keys){
   const value=values[k]??'',m=/^([+\-−]?\d+(?:[.,]\d+)?)\s*(?:°\s*)?([CFСФ])?$/iu.exec(value);
   if(m){const n=Number(m[1].replace('−','-').replace(',','.'));return /[FФ]/iu.test(m[2]??'')?(n-32)*5/9:n}
  }
  return null;
 }
 const indoor=temperature('indoor','inside'),outdoor=temperature('outdoor','outside','temperature','temp','temperature_c');
 const effects=headerEffects(fields);
 const cue=[values.weather,values.atmosphere,values.ambience,values.ambient].filter(Boolean).join(' · ');
 const cold=/(?:^|[^\p{L}])(?:мороз[а-яё]*|заморозк[а-яё]*|иней|инея|изморозь|freezing|frosty|frost|subzero)(?![\p{L}])/iu.test(cue)&&!/(?:без мороза|мороз отступил|иней растаял|no frost|frost melted)/iu.test(cue);
 const wintry=effects.includes('snow')||effects.includes('frost')||cold;
 // Indoor temperature is authoritative: a heated room does not freeze
 // merely because snow is falling outside.
 if(indoor!==null)return indoor<=0||(indoor<=3&&wintry);
 if(outdoor!==null)return outdoor<=0||(outdoor<=3&&wintry);
 return wintry;
}
export function mountComposerFrost(node){
 const canvas=document.createElement('canvas');canvas.className='composer-frost-layer';canvas.setAttribute('aria-hidden','true');node.prepend(canvas);
 let previous='',disposed=false,frame=0;
 canvas.dataset.visible='false';
 function draw(){
  if(disposed||!node.isConnected)return;
  const w=node.clientWidth,h=node.clientHeight;if(!w||!h)return;
  const light=document.body.dataset.theme==='light',scale=Math.min(2.5,window.devicePixelRatio||1,Math.sqrt(900000/(w*h)));
  const key=[w,h,light,scale].join(':');if(previous===key)return;previous=key;
  canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
  const ctx=canvas.getContext('2d');if(!ctx)return;ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  paintComposerFrost(ctx,w,h,{light});
 }
 const resize=new ResizeObserver(draw);resize.observe(node);
 const theme=new MutationObserver(draw);theme.observe(document.body,{attributes:true,attributeFilter:['data-theme']});
 draw();
 function setVisible(value){
  if(disposed)return;
  cancelAnimationFrame(frame);frame=0;
  if(!value){canvas.dataset.visible='false';return}
  if(canvas.dataset.visible==='true')return;
  // Allow the initial transparent frame to paint before the transition.
  frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>{frame=0;if(!disposed)canvas.dataset.visible='true'})});
 }
 setVisible(true);
 const dispose=()=>{if(disposed)return;disposed=true;cancelAnimationFrame(frame);resize.disconnect();theme.disconnect();canvas.width=canvas.height=0;canvas.remove()};
 return Object.assign(dispose,{setVisible});
}

let liveMount=null,liveNode=null,liveVisible=false;
export function syncComposerFrost(cold){
 const node=document.querySelector('.composer>.composer-line');
 const prefs=document.body.dataset;
 const visible=!!node&&cold===true&&prefs.weatherEffects!=='off'&&prefs.reading!=='book'&&!(prefs.disabledWeatherEffects??'').split(' ').includes('frost');
 if(node!==liveNode){liveMount?.();liveMount=null;liveNode=node;liveVisible=false}
 if(visible===liveVisible)return;liveVisible=visible;
 if(visible&&!liveMount)liveMount=mountComposerFrost(node);
 else liveMount?.setVisible(visible);
}
export function clearComposerFrost(){liveMount?.();liveMount=null;liveNode=null;liveVisible=false}

}
