import test from 'node:test';import assert from 'node:assert/strict';import {headerEffect,headerDisplayField} from '../public/manuscript-core.js';
test('original weather triggers and visual-only header labels',()=>{for(const [field,value,effect] of [['location','Ниша у очага','embers'],['atmosphere','тлеющий вереск','embers'],['weather','морось','rain'],['weather','снег','snow'],['weather','туман','fog'],['atmosphere','момидзи','leaves'],['atmosphere','maple leaves','leaves'],['atmosphere','лепестки сакуры','petals'],['atmosphere','светлячки','fireflies'],['weather','солнечные лучи','sun'],['weather','морозные узоры','frost'],['atmosphere','meteor shower','starfall'],['atmosphere','VHS','vhs']])assert.equal(headerEffect([[field,value]]),effect,value);assert.equal(headerEffect([['location','без очага']]),'');for(const k of ['inside','indoor'])assert.equal(headerDisplayField(k,'23°C'),'I: 23°C');for(const k of ['outside','outdoor'])assert.equal(headerDisplayField(k,'14°C'),'O: 14°C');assert.equal(headerDisplayField('atmosphere','Тлеющий вереск'),'Тлеющий вереск')});


import {reconcileStream} from '../public/manuscript.js';
test('streamed header updates keep the independent live weather layer',()=>{
 const node=(tag,cls='',data=null)=>{
  const n={nodeType:tag==='#text'?3:1,nodeName:tag,tagName:tag,className:cls,data,childNodes:[],classList:{contains:s=>cls.split(' ').includes(s)}};
  n.append=(...items)=>{for(const x of items){x.parentNode=n;n.childNodes.push(x)}};
  n.remove=()=>{const p=n.parentNode;if(p){p.childNodes.splice(p.childNodes.indexOf(n),1);n.parentNode=null}};
  return n;
 };
 const field=value=>{const f=node('SMALL','header-field');f.append(node('#text','',value));return f};
 const a=node('DIV','scene-header manuscript-header header-weather-embers'),b=node('DIV',a.className);
 const f=field('Morning'),weather=node('DIV','original-weather-layer'),canvas=node('CANVAS');weather.append(canvas);
 a.append(f,weather);b.append(field('Morning'),field('Ash'));
 reconcileStream(a,b,{final:true});
 assert.equal(weather.parentNode,a);assert.equal(weather.childNodes[0],canvas);
 assert(a.childNodes.some(x=>x.className==='header-field'&&x.childNodes[0]?.data==='Ash'));
});

import {headerEffects} from '../public/manuscript-core.js';
import {drawMoonGardenStill} from '../public/moon-garden.js';
test('Moon Garden recognizes May through August, explicit summer and bilingual twilight/moon cues',()=>{
 const yes=[
  [['date','Сб, 12 | Май'],['time','Ночь'],['weather','Ясно']],
  [['date','15 июня'],['weather','Лунный свет']],
  [['date','12 | Июл'],['time','Сумерки']],
  [['date','31 августа'],['time','Вечер']],
  [['date','May 7'],['time','Dusk']],
  [['date','June 9'],['weather','Moonlit sky']],
  [['date','Jul 13'],['time','23:40']],
  [['date','2026-08-05'],['time','Night']],
  [['date','29.05.2013'],['atmosphere','бледная луна']],
  [['season','Лето'],['atmosphere','серебристое лунное сияние']],
  [['atmosphere','Летняя ночь · белые цветы']],
  [['atmosphere','Summer evening']],
  [['date','Май'],['location','Ханами'],['time','Сумерки']],
  [['date','July'],['location','Evening festival']],
  [['date','08 | Авг'],['location','Ночная ярмарка']],
  [['date','June'],['location','Hanami'],['time','Night']],
  [['date','июль'],['atmosphere','полная луна · лепестки']],
 ];
 for(const f of yes){
  const k=headerEffects(f);assert.ok(k.includes('moongarden'),JSON.stringify(f));assert.ok(!k.includes('moonveil'),JSON.stringify(f));
  assert.ok(k.length<=2);
 }
 const no=[
  [['date','Апрель'],['time','Ночь'],['location','Ханами']],
  [['date','September 2'],['time','Dusk']],
  [['date','Май'],['time','День'],['location','Фестиваль']],
  [['date','Июль'],['time','10:00 · Утро'],['weather','Солнечно']],
  [['date','Август'],['time','Ночь'],['weather','Без луны']],
  [['date','July'],['time','Night'],['weather','Moonless']],
  [['date','June'],['time','Night'],['weather','Heavy clouds']],
  [['date','July'],['time','Night'],['weather','Rain']],
  [['date','Июнь'],['time','День'],['location','Ночная ярмарка']],
  [['location','Летний сад'],['time','Ночь']],
  [['atmosphere','We may meet at night']],
  [['date','Декабрь'],['weather','Снег'],['time','Ночь']],
 ];
 for(const f of no)assert.ok(!headerEffects(f).includes('moongarden'),JSON.stringify(f));
 assert.deepEqual(headerEffects([['date','Июнь'],['weather','Дождь'],['time','Ночь']]),['rain']);
 const mixed=headerEffects([['date','Июнь'],['weather','Дождь'],['atmosphere','Лунный свет']]);
 assert.ok(mixed.includes('moongarden')&&mixed.includes('rain'));
 assert.deepEqual(headerEffects([['date','Октябрь'],['weather','Лунный свет']]),['moonveil']);
});
test('Moon Garden still draws its moon, mist and twelve petals with finite coordinates',()=>{
 let petals=0,moons=0,gradients=0;
 const check=a=>a.forEach(x=>{if(typeof x==='number')assert.ok(Number.isFinite(x))});
 const ctx=new Proxy({globalAlpha:1,bezierCurveTo(...a){check(a);petals++},arc(...a){check(a);moons++}},{get(o,k){if(k in o)return o[k];return (...a)=>{check(a);if(String(k).includes('Gradient')){gradients++;return {addColorStop(...args){check(args)}}}}},set(o,k,v){check([v]);o[k]=v;return true}});
 drawMoonGardenStill(ctx,360,140,()=>.42);assert.equal(moons,1);assert.equal(petals,24);assert.ok(gradients>=16);
});
