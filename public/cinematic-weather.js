// Celestial Atmospherium II: procedural light, depth and motion.
// No network assets, no per-effect timers, no pixel reads during animation.
const TAU=Math.PI*2,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),mix=(a,b,t)=>a+(b-a)*t;
const wrap=(x,n)=>((x%n)+n)%n;
export const cinematicKinds=Object.freeze(['moonveil','aurora','tempest','rainveil','sylph','abyss','surf','dust','vesper','arcana','ashen','rosarium','sirocco','stars']);
const budgets={moonveil:22,aurora:3,tempest:44,rainveil:16,sylph:11,abyss:14,surf:48,dust:34,vesper:14,arcana:19,ashen:24,rosarium:12,sirocco:29,stars:38};
const rgba=(rgb,a)=>'rgba('+rgb+','+clamp(a,0,1)+')';
function rng(seed){let x=seed>>>0||1;return()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296}}
function sprite(factory,rgb){const c=factory();c.width=c.height=64;const g=c.getContext('2d');if(!g)return null;const p=g.createRadialGradient(32,32,0,32,32,32);p.addColorStop(0,rgba(rgb,1));p.addColorStop(.12,rgba(rgb,.85));p.addColorStop(.35,rgba(rgb,.26));p.addColorStop(1,rgba(rgb,0));g.fillStyle=p;g.fillRect(0,0,64,64);return c}
function path(ctx,pts){ctx.beginPath();ctx.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)ctx.lineTo(...pts[i]);}
function ellipse(ctx,x,y,rx,ry,color){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);ctx.fillStyle=color;ctx.fill()}
function glow(ctx,x,y,r,rgb,a){if(a<=0||r<=0)return;const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,rgba(rgb,a));g.addColorStop(.3,rgba(rgb,a*.5));g.addColorStop(1,rgba(rgb,0));ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)}
function mote(ctx,img,x,y,r,a,rgb='255,244,222'){if(a<=0)return;ctx.globalAlpha=clamp(a,0,1);if(img)ctx.drawImage(img,x-r*4,y-r*4,r*8,r*8);ellipse(ctx,x,y,Math.max(.35,r*.52),Math.max(.35,r*.52),rgba(rgb,.85));ctx.globalAlpha=1}
function star(ctx,img,x,y,r,a,ray=false){mote(ctx,img,x,y,r,a,'236,244,255');if(!ray)return;ctx.strokeStyle=rgba('223,237,255',a*.7);ctx.lineWidth=.6;path(ctx,[[x-r*2.6,y],[x+r*2.6,y]]);ctx.stroke();path(ctx,[[x,y-r*4],[x,y+r*4]]);ctx.stroke()}
// A bounded, resolution-aware canvas. The caller owns all timing and teardown.
export function createCinematicWeather(layer,kind,width,height,{factory=()=>document.createElement('canvas'),random=Math.random,dpr=globalThis.devicePixelRatio||1,light=false}={}){
 if(!cinematicKinds.includes(kind)||!(width>0&&height>0))return null;
 const canvas=factory(),scale=Math.min(1.5,Math.max(1,dpr),Math.sqrt(720000/(width*height)));
 canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
 canvas.className='cinematic-weather-canvas';layer.append(canvas);
 const ctx=canvas.getContext('2d');if(!ctx){canvas.remove?.();return null}
 ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
 const rand=rng(Math.floor(random()*4294967295)),W=width,H=height;
 const density=clamp(Math.sqrt(W*H/42000),.65,1.35),count=Math.min(54,Math.max(3,Math.round(budgets[kind]*density)));
 const ps=Array.from({length:count},(_,i)=>({x:rand(),y:rand(),z:.2+.8*rand(),phase:rand()*TAU,speed:.6+rand()*.9,spin:(rand()-.5)*2,variant:i%5}));
 const cool=sprite(factory,'190,220,255'),warm=sprite(factory,'255,204,133'),magic=sprite(factory,'184,165,255');
 const rgb=kind==='dust'||kind==='vesper'?'255,221,168':'220,238,255';
 let elapsed=0,last=null;const opacity=light?.68:1;
 function floating(p,t,dx,dy){return [wrap(p.x*W+Math.sin(t*.25+p.phase)*dx+t*dx*.08,W+24)-12,wrap(p.y*H-t*dy*p.speed+Math.cos(t*.4+p.phase)*5,H+24)-12]}
 function dust(t,mode){for(const p of ps){const [x,y]=floating(p,t,mode==='dust'?12:8,mode==='vesper'?3:1.3);const a=(.14+.34*p.z)*(.65+.35*Math.sin(t*.65+p.phase));mote(ctx,mode==='moonveil'?cool:warm,x,y,.35+p.z*1.35,a,rgb)}}
 function moon(t){const ox=W*(.06+.07*Math.sin(t*.09));glow(ctx,ox,0,H*1.45,'150,190,255',.13);for(let i=0;i<3;i++){const x=ox+i*W*.22,shift=Math.sin(t*.14+i)*W*.045,wide=W*(.10+i*.025);const g=ctx.createLinearGradient(x,0,x+wide,0);g.addColorStop(0,'transparent');g.addColorStop(.45,rgba('192,217,255',.10-i*.02));g.addColorStop(1,'transparent');ctx.fillStyle=g;path(ctx,[[x-wide*.3,0],[x+wide,0],[x+wide+W*.47+shift,H],[x+W*.28+shift,H]]);ctx.closePath();ctx.fill()}dust(t,'moonveil')}
 function aurora(t){glow(ctx,W*.55,0,H*1.1,'88,174,171',.08);for(let b=0;b<3;b++){const phase=t*.17+b*1.6,y=H*(.17+b*.17),amp=H*(.12+b*.018);const colors=['100,244,188','112,163,248','204,148,255'];for(let j=0;j<9;j++){ctx.beginPath();for(let i=0;i<=28;i++){const u=i/28,x=u*W,yy=y+Math.sin(u*TAU*1.2+phase)*amp+Math.sin(u*TAU*2.1-phase*.7)*amp*.28+j*H*.018;if(i)ctx.lineTo(x,yy);else ctx.moveTo(x,yy)}ctx.strokeStyle=rgba(colors[b],.014+(.045*Math.sin((j+1)/10*Math.PI)));ctx.lineWidth=H*.055;ctx.stroke()}}}
 function rain(t,storm){const wind=storm?W*.17:W*.09;for(const p of ps){const travel=H+60,dy=wrap(p.y*travel+t*(95+160*p.z)*p.speed,travel)-30,x=wrap(p.x*(W+80)-dy*wind/Math.max(H,1)+Math.sin(p.phase)*5,W+80)-40;const len=6+23*p.z,a=(.12+.32*p.z);const g=ctx.createLinearGradient(x,dy,x-wind*len/Math.max(H,1),dy+len);g.addColorStop(0,'transparent');g.addColorStop(.75,rgba('189,213,238',a));g.addColorStop(1,'transparent');ctx.strokeStyle=g;ctx.lineWidth=.45+p.z*.9;path(ctx,[[x,dy],[x-wind*len/Math.max(H,1),dy+len]]);ctx.stroke()}
 if(storm)lightning(t)}
 // A single discharge with a stable jagged trunk and tapered side channels.
 // No repeated strobe, full-screen white fill or extra timers.
 let bolt=null,boltCycle=-1;const stormSeed=kind==='tempest'?Math.floor(rand()*4294967295):0;
 function lightning(t){
  const period=12,clock=t+10,cycle=Math.floor(clock/period),age=clock-cycle*period;
  if(age>.85)return;
  if(boltCycle!==cycle||!bolt){
   boltCycle=cycle;const random=rng(stormSeed^Math.imul(cycle+1,2654435761)),start=W*(.23+random()*.54),end=H*(.72+random()*.24),drift=(random()-.5)*Math.min(W*.22,H*.65);
   const trunk=[[start,-3]],steps=12;
   for(let i=1;i<=steps;i++){const u=i/steps,x=clamp(start+drift*u+(random()-.5)*Math.min(H*.23,24),5,W-5);trunk.push([x,-3+(end+3)*u])}
   const branches=[];
   for(const [j,index] of [3,5,8].entries()){
    const origin=trunk[index],direction=j%2?1:-1,length=H*(.18+random()*.27),reach=Math.min(W*.16,length*.85),points=[origin];
    for(let k=1;k<=5;k++){const u=k/5;points.push([clamp(origin[0]+direction*reach*u+(random()-.5)*reach*.3,0,W),Math.min(H+4,origin[1]+length*u+(random()-.5)*length*.12)])}
    branches.push(points);
   }
   bolt={trunk,branches,start};
  }
  // Fast rise, soft continuous decay. One discharge at most every 12 seconds.
  const a=age<.07?age/.07:Math.exp(-(age-.07)*5.3)*(1-clamp((age-.65)/.2,0,1));
  if(a<=.001)return;
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  glow(ctx,bolt.start,H*.05,Math.min(W*.52,H*1.7),'168,175,255',a*.12);
  function channel(points,width,strength){
   for(let i=1;i<points.length;i++){
    const taper=1-(i-1)/points.length*.72,alpha=a*strength*taper;
    path(ctx,[points[i-1],points[i]]);ctx.lineWidth=width*taper+4;ctx.strokeStyle=rgba('145,156,255',alpha*.13);ctx.stroke();
    ctx.lineWidth=width*taper+1.1;ctx.strokeStyle=rgba('188,202,255',alpha*.42);ctx.stroke();
    ctx.lineWidth=Math.max(.32,width*taper);ctx.strokeStyle=rgba(light?'111,128,195':'244,247,255',alpha);ctx.stroke();
   }
  }
  for(const branch of bolt.branches)channel(branch,.85,.68);
  channel(bolt.trunk,1.7,.96);ctx.restore();
 }
 function glass(t){for(const p of ps){const r=1.5+p.z*3.3,travel=H+40;const progress=wrap(p.y*travel+t*(3+13*p.z)*p.speed+Math.sin(t*.7+p.phase)*3,travel)-20,x=p.x*W+Math.sin(progress*.038+p.phase)*1.7;const len=8+p.z*30;const g=ctx.createLinearGradient(x,progress-len,x,progress);g.addColorStop(0,'transparent');g.addColorStop(1,rgba('195,221,245',.19*p.z));ctx.strokeStyle=g;ctx.lineWidth=.5+p.z*.55;ctx.beginPath();ctx.moveTo(x,progress-len);ctx.quadraticCurveTo(x-1,progress-len*.4,x,progress);ctx.stroke();ellipse(ctx,x,progress,r,r*1.42,rgba('92,126,159',.25));ellipse(ctx,x-.4,progress-.8,r*.73,r*1.13,rgba('207,229,248',.12));ellipse(ctx,x-r*.3,progress-r*.48,r*.35,r*.22,rgba('235,246,255',.59*p.z));ctx.strokeStyle=rgba('181,212,240',.34);ctx.lineWidth=.55;ctx.beginPath();ctx.ellipse(x,progress,r,r*1.42,0,.1,2.45);ctx.stroke()}}
 function wind(t){for(const p of ps){const x=wrap(p.x*(W+30)+t*(6+10*p.z),W+30)-15,y=wrap(p.y*H+Math.sin(t*.55+p.phase)*H*.12,H+16)-8,r=2+p.z*4;ctx.save();ctx.translate(x,y);ctx.rotate(Math.sin(t*.7+p.phase)*.9+p.spin);ctx.strokeStyle=rgba('249,240,216',.22+.28*p.z);ctx.lineWidth=.55;for(let j=0;j<8;j++){const a=Math.PI*(.05+j*.115);path(ctx,[[0,1],[Math.cos(a)*r,-Math.sin(a)*r]]);ctx.stroke()}path(ctx,[[0,1],[-.7,r*1.4]]);ctx.stroke();ellipse(ctx,-.7,r*1.4,.65,1.1,rgba('224,194,147',.45));ctx.restore()}}
 function water(t){glow(ctx,W*.5,0,H*1.7,'61,169,216',.15);for(let b=0;b<5;b++){ctx.beginPath();for(let i=0;i<=30;i++){const u=i/30,x=u*W,y=H*(.05+b*.2)+Math.sin(u*TAU*1.8+t*.35+b)*H*.085+Math.sin(u*TAU*3.1-t*.2)*H*.04;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)}ctx.lineWidth=5;ctx.strokeStyle=rgba('98,202,231',.037);ctx.stroke();ctx.lineWidth=.7;ctx.strokeStyle=rgba('161,233,249',.13);ctx.stroke()}for(const p of ps){const [x,y]=floating(p,t,10,4+6*p.z),r=.7+p.z*2.4;ctx.strokeStyle=rgba('198,240,255',.17+.24*p.z);ctx.lineWidth=.65;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.stroke();ellipse(ctx,x-r*.35,y-r*.4,.45,.45,rgba('235,250,255',.48))}}
 // Overhead white wash. Stable irregular foam cells move with the water;
 // no tinted fill, pixel readback, extra canvas or per-effect timer.
 function surf(t){
  const phase=t*TAU/8.6+.65;
  const surge=.5+.5*Math.sin(phase),retreat=.5-.5*Math.cos(phase);
  const reach=.93-.53*surge,amp=Math.min(H*.078,13),drift=t*.17;
  // Broad, gently folding headlands; small ripples are subordinate to the
  // long swell. Use analytic tangents so every join is C1 continuous.
  const modes=[[.80,1.10,drift],[.24,2.45,-drift*.8],[.075,5.2,drift*1.2],[.018,10.8,-drift*1.7]];
  function profile(u,offset=0){
   let y=H*reach+(u-.5)*H*.07+offset,slope=H*.07;
   for(const [weight,frequency,shift] of modes){
    const k=TAU*frequency,v=k*u+shift;
    y+=amp*weight*Math.sin(v);slope+=amp*weight*k*Math.cos(v);
   }
   const ripple=offset*.065,k=TAU*3.8,v=k*u-drift*.7;
   y+=ripple*Math.sin(v);slope+=ripple*k*Math.cos(v);
   return [y,slope];
  }
  const edge=u=>profile(u)[0];
  // Cubic Hermite interpolation in canvas coordinates. The analytical
  // tangents permit a smaller segment budget than dense straight lines.
  const segments=Math.min(88,Math.max(36,Math.ceil(W/12)));
  const band=Math.max(1.5,Math.min(34,H*.24));
  const white=a=>rgba('255,255,255',a);
  function curve(from,to,offset){
   const n=Math.max(2,Math.ceil(segments*(to-from))),du=(to-from)/n,dx=du*W;
   let u=from,[y,dy]=profile(u,offset);
   ctx.moveTo(u*W,y);
   for(let i=1;i<=n;i++){
    const v=from+i*du,[next,ndy]=profile(v,offset);
    ctx.bezierCurveTo(u*W+dx/3,y+dy*du/3,v*W-dx/3,next-ndy*du/3,v*W,next);
    u=v;y=next;dy=ndy;
   }
  }
  function ribbon(offset,width,alpha,fill,broken=false){
   ctx.beginPath();
   if(!broken){
    curve(0,1,offset);
    if(fill){ctx.lineTo(W,H+1);ctx.lineTo(0,H+1);ctx.closePath();ctx.fillStyle=fill;ctx.fill();return}
    ctx.strokeStyle=white(alpha);ctx.lineWidth=width;ctx.stroke();return;
   }
   // Fixed, overlapping soft foam islands. Their lengths and opacity evolve
   // continuously, rather than switching whole line segments on and off.
   const islands=Math.min(13,Math.max(5,Math.ceil(W/64)));
   for(let i=0;i<islands;i++){
    const center=(i+.5+.16*Math.sin(i*2.39+drift))/islands;
    const half=(.29+.11*Math.sin(i*1.71+offset*.23+drift*.9))/islands;
    const from=Math.max(0,center-half),to=Math.min(1,center+half);
    if(to<=from)continue;
    // Feather the ends along the horizontal extent of each short crest.
    const g=ctx.createLinearGradient(from*W,0,to*W,0);
    g.addColorStop(0,white(0));g.addColorStop(.24,white(alpha*.72));g.addColorStop(.5,white(alpha));g.addColorStop(.76,white(alpha*.72));g.addColorStop(1,white(0));
    ctx.beginPath();curve(from,to,offset);ctx.strokeStyle=g;ctx.lineWidth=width;ctx.stroke();
   }
  }
  ctx.lineJoin='round';ctx.lineCap='round';
  const veil=ctx.createLinearGradient(0,Math.max(0,H*(reach-.10)),0,Math.max(1,H));
  veil.addColorStop(0,white(0));veil.addColorStop(.3,white(.025));veil.addColorStop(1,white(.045));
  ribbon(0,0,0,veil);
  ribbon(band*.08,Math.max(.9,band*.27),.04);
  ribbon(band*.035,Math.max(.75,Math.min(2.1,H*.014)),.30+.12*surge);
  ribbon(band*.16,Math.max(.5,band*.065),.16+.07*surge,null,true);
  ribbon(band*.49,Math.max(.35,band*.038),.13,null,true);
  ribbon(band*.88,Math.max(.3,band*.027),.075,null,true);
  // Foam lattice: jittered nodes remain coherent while stretching on retreat.
  // A bounded mesh rather than isolated dots gives a lace-like, cellular edge.
  const cols=Math.min(72,Math.max(12,Math.ceil(W/10))),rows=4;
  const noise=(i,j,k)=>{const n=Math.sin(i*127.1+j*311.7+k*74.7)*43758.5453;return n-Math.floor(n)};
  const mesh=[];
  for(let j=0;j<=rows;j++){
   const line=[];
   for(let i=0;i<=cols;i++){
    const u=clamp((i+(noise(i,j,1)-.5)*.55)/cols,0,1);
    const depth=band*(.06+j*.24+(noise(i,j,2)-.5)*.14)*(1+.26*retreat);
    const x=u*W+Math.sin(t*.48+u*TAU*2+j*.8)*Math.min(2.5,W*.006);
    const y=edge(u)+depth+Math.sin(t*.7+u*TAU*3+j)*band*.035;
    line.push([x,y]);
   }
   mesh.push(line);
  }
  function strand(p,q,i,j,k){
   if(noise(i,j,k)<.23+j*.075)return;
   const a=(.075+.16*noise(i,j,k+3))*(1-j*.15)*(.72+.28*surge);
   ctx.strokeStyle=white(a);ctx.lineWidth=.38+.43*noise(i,j,k+5);
   ctx.beginPath();ctx.moveTo(...p);
   ctx.quadraticCurveTo((p[0]+q[0])*.5+(noise(i,j,k+7)-.5)*2,(p[1]+q[1])*.5+Math.sin(t*.6+i*.7+j)*band*.065,...q);ctx.stroke();
  }
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const p=mesh[j][i];
   strand(p,mesh[j][i+1],i,j,4);
   strand(p,mesh[j+1][i+(j%2)],i,j,8);
   if((i+j)%3===0)strand(p,mesh[j+1][i+1],i,j,12);
  }
  for(const p of ps){
   const u=wrap(p.x+Math.sin(t*.35+p.phase)*.012,1),x=u*W;
   const y=edge(u)+band*(.03+p.y*p.y*1.24)*(1+.25*retreat);
   const a=(.09+.22*p.z)*(.4+.6*Math.sin(phase+p.phase)**2)*(1-p.y*.68);
   const r=.3+p.z*Math.min(1.15,band*.075);
   ellipse(ctx,x,y,r,r*.62,white(a));
   if(p.variant===0&&p.z>.65)ellipse(ctx,x+r*1.9,y+r*.8,r*.38,r*.38,white(a*.8));
  }
 }
 function candle(t){for(let i=0;i<3;i++){const x=W*(.08+i*.42),y=H*(1.02+i%2*.12),f=.8+.11*Math.sin(t*3.1+i*2)+.055*Math.sin(t*7.7+i);glow(ctx,x,y,Math.max(W*.36,H*.95),'255,145,68',.14*f);glow(ctx,x,y,H*.57,'255,210,135',.17*f)}dust(t,'vesper')}
 function arcane(t){const points=ps.map(p=>{const [x,y]=floating(p,t,13,2);return {x,y,p,a:(.22+.42*p.z)*(.6+.4*Math.sin(t*.9+p.phase))}});const reach=Math.min(48,W*.17);let links=0;for(let i=0;i<points.length&&links<20;i++)for(let j=i+1;j<points.length&&links<20;j++){const a=points[i],b=points[j],d=Math.hypot(a.x-b.x,a.y-b.y);if(d>reach||d<5)continue;ctx.strokeStyle=rgba('166,193,255',(1-d/reach)*.19*Math.min(a.a,b.a));ctx.lineWidth=.65;path(ctx,[[a.x,a.y],[b.x,b.y]]);ctx.stroke();links++}for(const q of points){mote(ctx,magic,q.x,q.y,.6+q.p.z*1.6,q.a,'221,209,255');if(q.p.variant===0)star(ctx,cool,q.x,q.y,1.1,q.a*.7,true)}}
 function ash(t){for(const p of ps){const y=wrap(p.y*(H+20)+t*(5+9*p.z)*p.speed,H+20)-10,x=wrap(p.x*W+Math.sin(t*.5+p.phase)*16+t*p.spin*3,W+16)-8;ctx.save();ctx.translate(x,y);ctx.rotate(t*p.spin*.24+p.phase);const r=.6+p.z*2;ctx.fillStyle=rgba(p.variant===0?'214,131,91':'189,183,181',.16+p.z*.32);path(ctx,[[-r,0],[-r*.4,-r],[r*.6,-r*.55],[r,r*.5],[0,r*.8]]);ctx.closePath();ctx.fill();ctx.restore()}}
 function roses(t){for(const p of ps){const y=wrap(p.y*(H+32)+t*(8+12*p.z)*p.speed,H+32)-16,x=wrap(p.x*W+Math.sin(t*.53+p.phase)*22+t*p.spin*2,W+24)-12,r=3+p.z*4;ctx.save();ctx.translate(x,y);ctx.rotate(t*p.spin*.65+p.phase);ctx.scale(.62+.38*Math.abs(Math.sin(t*.8+p.phase)),1);const palette=['224,163,181','166,65,95','239,209,204','181,95,125','210,134,151'];const g=ctx.createLinearGradient(-r,-r,r,r);g.addColorStop(0,rgba(palette[p.variant],.78));g.addColorStop(1,rgba('90,28,48',.43));ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(0,r);ctx.bezierCurveTo(-r*1.5,-r*.2,-r*.8,-r*1.3,0,-r*.58);ctx.bezierCurveTo(r*.9,-r*1.5,r*1.4,-r*.15,0,r);ctx.fill();ctx.strokeStyle=rgba('255,220,229',.18);ctx.lineWidth=.6;ctx.beginPath();ctx.moveTo(0,r*.7);ctx.quadraticCurveTo(-r*.45,0,-r*.3,-r*.5);ctx.stroke();ctx.restore()}}
 function sand(t){for(let i=0;i<3;i++){const y=H*(.27+i*.26)+Math.sin(t*.25+i)*10;const g=ctx.createLinearGradient(0,y-H*.13,0,y+H*.13);g.addColorStop(0,'transparent');g.addColorStop(.5,rgba('218,166,101',.07));g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.fillRect(0,y-H*.13,W,H*.26)}for(const p of ps){const x=wrap(p.x*(W+60)+t*(22+65*p.z)*p.speed,W+60)-30,y=p.y*H+Math.sin(t*.8+p.phase)*7;ctx.strokeStyle=rgba('222,188,132',.15+.27*p.z);ctx.lineWidth=.35+p.z*.5;path(ctx,[[x,y],[x+2+12*p.z,y+1.5]]);ctx.stroke()}}
 function stars(t){for(const p of ps){const pulse=.35+.65*Math.pow(.5+.5*Math.sin(t*(.35+p.speed*.4)+p.phase),2);star(ctx,cool,p.x*W,p.y*H,.35+p.z*1.35,pulse*(.2+.55*p.z),p.variant===0&&p.z>.55)}}
 const renderers={moonveil:moon,aurora,tempest:t=>rain(t,true),rainveil:glass,sylph:wind,abyss:water,surf,dust:t=>dust(t,'dust'),vesper:candle,arcana:arcane,ashen:ash,rosarium:roses,sirocco:sand,stars};
 return (now=globalThis.performance?.now?.()||0)=>{if(last!==null)elapsed+=clamp((now-last)/1000,0,.1);last=now;ctx.clearRect(0,0,W,H);ctx.save();ctx.globalAlpha=1;renderers[kind](elapsed);ctx.restore();canvas.style.opacity=String(opacity)};
}
