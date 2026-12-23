import test from 'node:test';
import assert from 'node:assert/strict';
import {headerGlitch} from '../public/manuscript-core.js';
test('header glitch supports digital, psychological and combat cues',()=>{for(const t of ['паника','сенсорная перегрузка','тревожность','бой','адреналин','перестрелка','дереализация','помехи','combat','signal loss','panic','hallucinations'])assert.equal(headerGlitch([['atmosphere',t]]),true,t);for(const t of ['без паники','no combat','любой','уют и чай','спокойствие'])assert.equal(headerGlitch([['atmosphere',t]]),false,t);assert.equal(headerGlitch([['location','Бой']]),false)});
