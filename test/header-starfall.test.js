import test from 'node:test';
import assert from 'node:assert/strict';
import {headerWeather,headerStarfall} from '../public/manuscript-core.js';
test('silver starfall detects bilingual atmosphere cues',()=>{for(const v of ['звездопад','метеорный дождь','падающие звёзды','звёздное небо','Млечный Путь','cosmic dust','shooting stars','meteor shower','starry skies','🌠'])assert.equal(headerWeather(v),'starfall',v);for(const v of ['без звездопада','no shooting stars','calm night'])assert.equal(headerStarfall(v),false,v);assert.equal(headerWeather('rain'),'rain');assert.equal(headerWeather('snow'),'snow')});
