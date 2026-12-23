import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeTheme,themeDocument} from '../public/theme-core.js';
const defaults={size:17,layout:'horizon',background:'moonlight',drop:true,textColor:'#e0dedd',font:'Georgia,serif',gap:12};
test('theme import only uses known data properties, bounds and enum values',()=>{
 const input=JSON.parse('{"size":999,"layout":"other","background":"url(https://example.com)","drop":false,"textColor":"red","font":"evil","gap":-9,"unknown":"x","__proto__":{"bad":1}}');
 const theme=normalizeTheme(input,defaults);assert.deepEqual(theme,{...defaults,size:24,drop:false,gap:4});assert.equal({}.bad,undefined);
 assert.equal(normalizeTheme({background:'a'.repeat(64),textColor:'#ffffff',layout:'workspace'},defaults).layout,'workspace');
 assert.deepEqual(normalizeTheme(null,defaults),defaults);assert.deepEqual(themeDocument(theme),{schema:1,type:'starlight-theme',theme});
});

test('legacy fade migrates independently and explicit zero survives',()=>{const d={edgeFade:18,edgeFadeTop:18,edgeFadeBottom:18};assert.deepEqual(normalizeTheme({edgeFade:27},d),{edgeFade:27,edgeFadeTop:27,edgeFadeBottom:27});assert.deepEqual(normalizeTheme({edgeFade:27,edgeFadeTop:0,edgeFadeBottom:100},d),{edgeFade:27,edgeFadeTop:0,edgeFadeBottom:80});});

test('old default panel tint migrates; customized tint and blur remain',()=>{const d={alpha:38,panelBlur:12};assert.deepEqual(normalizeTheme({alpha:86,panelBlur:0},d),d);assert.deepEqual(normalizeTheme({alpha:72,panelBlur:3},d),{alpha:72,panelBlur:3});assert.deepEqual(normalizeTheme({alpha:15,panelBlur:0},d),{alpha:15,panelBlur:0});});

test('mobile portrait and transparent theme values are preserved',()=>{const d={avatarSize:72,chatAlpha:65,alpha:38};assert.deepEqual(normalizeTheme({avatarSize:96,chatAlpha:0,alpha:0},d),{avatarSize:96,chatAlpha:0,alpha:0});assert.equal(normalizeTheme({avatarSize:200},d).avatarSize,96)});

test('mobile portrait layout accepts three named compositions only',()=>{const d={mobilePortraitLayout:'header'};for(const k of ['header','center','side'])assert.equal(normalizeTheme({mobilePortraitLayout:k},d).mobilePortraitLayout,k);assert.equal(normalizeTheme({mobilePortraitLayout:'invalid'},d).mobilePortraitLayout,'header')});
