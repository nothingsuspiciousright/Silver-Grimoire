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
