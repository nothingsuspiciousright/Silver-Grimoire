// Shared original Hunter's Dream visual: the home and story weather use
// the same twelve white petals, silver mist and pale moon.
export function createMoonGardenLayer(){
 const make=(tag,cls)=>{const n=document.createElement(tag);n.className=cls;return n};
 const layer=make('div','guardian-dream-layer');layer.setAttribute('aria-hidden','true');
 layer.append(make('span','guardian-moon'),make('span','guardian-mist'));
 for(let i=0;i<12;i++){
  const p=make('span','guardian-petal');
  p.style.setProperty('--petal-left',((i*37+7)%97)+'%');
  p.style.setProperty('--petal-size',(4+(i*5)%7)+'px');
  p.style.setProperty('--petal-delay',(-i*1.73)+'s');
  p.style.setProperty('--petal-duration',(10+(i*3)%9)+'s');
  p.style.setProperty('--petal-drift',((i%2?-1:1)*(16+i*3))+'px');layer.append(p);
 }
 return layer;
}

// Historical headers are bounded deterministic illustrations, never animated DOM.
export function drawMoonGardenStill(ctx,w,h,random){
 const glow=(x,y,r,stops)=>{const g=ctx.createRadialGradient(x,y,0,x,y,r);for(const [offset,color] of stops)g.addColorStop(offset,color);ctx.fillStyle=g;ctx.fillRect(0,0,w,h)};
 const moonX=w*.91-28,moonY=15;
 glow(moonX,moonY,55,[[0,'rgba(224,230,235,.23)'],[1,'transparent']]);
 const disk=ctx.createRadialGradient(moonX-7,moonY-4,0,moonX,moonY,28);
 disk.addColorStop(0,'rgba(250,249,235,.60)');disk.addColorStop(.6,'rgba(202,208,211,.42)');disk.addColorStop(1,'rgba(226,230,230,.14)');
 ctx.fillStyle=disk;ctx.beginPath();ctx.arc(moonX,moonY,28,0,Math.PI*2);ctx.fill();
 glow(w*.38,h*.9,Math.max(1,w*.4),[[0,'rgba(226,229,232,.20)'],[1,'transparent']]);
 glow(w*.84,h*.85,Math.max(1,w*.35),[[0,'rgba(216,230,221,.16)'],[1,'transparent']]);
 for(let i=0;i<12;i++){
  const size=4+(i*5)%7,x=((i*37+7)%97)*w/100,y=random()*h;
  ctx.save();ctx.translate(x,y);ctx.rotate(random()*Math.PI*2);ctx.globalAlpha*=.38+random()*.26;
  const g=ctx.createLinearGradient(-size/2,-size*.8,size/2,size*.8);g.addColorStop(0,'#fffef0');g.addColorStop(1,'#b1b7b4');ctx.fillStyle=g;
  ctx.beginPath();ctx.moveTo(0,-size*.8);ctx.bezierCurveTo(size*.7,-size*.45,size*.55,size*.6,0,size*.8);ctx.bezierCurveTo(-size*.65,size*.4,-size*.5,-size*.6,0,-size*.8);ctx.fill();ctx.restore();
 }
}
