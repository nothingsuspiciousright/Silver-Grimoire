import test from 'node:test';
import assert from 'node:assert/strict';
import {cinematicKinds,createCinematicWeather} from '../public/cinematic-weather.js';
test('all cinematic effects render bounded frames with finite coordinates',()=>{
 let calls=0;
 function factory(){
  const check=args=>{for(const a of args)if(typeof a==='number')assert.ok(Number.isFinite(a))};
  const ctx=new Proxy({}, {get(o,p){if(p in o)return o[p];return (...args)=>{check(args);calls++;if(String(p).includes('Gradient'))return {addColorStop(...a){check(a)}}}},set(o,p,v){check([v]);o[p]=v;return true}});
  return {style:{},getContext:()=>ctx};
 }
 for(const kind of cinematicKinds)for(const [w,h] of [[320,135],[860,240],[1,1]]){
  const layer={append(c){this.canvas=c}};
  const render=createCinematicWeather(layer,kind,w,h,{factory,random:()=>.42,dpr:3});
  assert.equal(typeof render,'function');assert.ok(layer.canvas.width*layer.canvas.height<=725000);
  for(const t of [0,33,66,100,4000,16000,16033])render(t);
 }
 assert.ok(calls>1000);
 assert.equal(createCinematicWeather({},'unknown',320,100,{factory}),null);
});

test('surf uses neutral white pigment and bounded continuous strokes through a full tidal cycle',()=>{
 let strokes=0;const pigments=[];
 function factory(){
  const ctx=new Proxy({},{
   get(o,p){if(p in o)return o[p];return (...args)=>{
    for(const a of args)if(typeof a==='number')assert.ok(Number.isFinite(a));
    if(p==='stroke')strokes++;
    if(String(p).includes('Gradient'))return {addColorStop(offset,color){assert.ok(Number.isFinite(offset));pigments.push(color)}};
   }},
   set(o,p,v){if((p==='fillStyle'||p==='strokeStyle')&&typeof v==='string')pigments.push(v);o[p]=v;return true}
  });return {style:{},getContext:()=>ctx};
 }
 const draw=createCinematicWeather({append(){}},'surf',360,140,{factory,random:()=>.42,dpr:2});
 for(let i=0;i<=90;i++)draw(i*100);
 assert.ok(strokes>90&&strokes<100000);
 assert.ok(pigments.some(c=>c.startsWith('rgba(255,255,255,')));
 // Sprite construction also records the shared colored sprites. Frame pigment
 // after their gradient stops is exclusively neutral.
 for(const c of pigments.slice(12))assert.match(c,/^rgba\(255,255,255,/);
});

test('surf crest uses bounded C1-continuous cubic curves with feathered white foam',()=>{
 let frame=0,curves=0,joins=0,previous=null,point=null;
 function factory(){
  const ctx=new Proxy({},{
   get(o,p){if(p in o)return o[p];return (...args)=>{
    for(const a of args)if(typeof a==='number')assert.ok(Number.isFinite(a));
    if(p==='clearRect'){frame++;previous=null;point=null}
    if(p==='beginPath'||p==='moveTo'||p==='lineTo'||p==='quadraticCurveTo'||p==='closePath'){previous=null;point=p==='moveTo'?args:null}
    if(p==='bezierCurveTo'){
     const [x1,y1,x2,y2,x,y]=args;assert.ok(point);
     assert.ok(point[0]<=x1+1e-8&&x1<=x2+1e-8&&x2<=x+1e-8);
     if(previous){
      const [px,py]=point;
      assert.ok(Math.abs((x1-px)-(px-previous[0]))<1e-7);
      assert.ok(Math.abs((y1-py)-(py-previous[1]))<1e-7);
      joins++;
     }
     previous=[x2,y2];point=[x,y];curves++;
    }
    if(String(p).includes('Gradient'))return {addColorStop(){}};
   }},
   set(o,p,v){o[p]=v;return true}
  });return {style:{},getContext:()=>ctx};
 }
 for(const [w,h] of [[1,1],[360,135],[860,240]]){
  const draw=createCinematicWeather({append(){}},'surf',w,h,{factory,random:()=>.42,dpr:2});
  for(let i=0;i<=86;i++)draw(i*100);
 }
 assert.equal(frame,261);assert.ok(joins>1000);assert.ok(curves/frame<700);
});
