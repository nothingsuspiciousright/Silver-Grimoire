import test from 'node:test';
import assert from 'node:assert/strict';
import {presentProviderStream,poeticStreamingEnabled,setPoeticStreaming} from '../public/smooth-presenter.js';
test('poems are a local display choice, independent of provider stream',()=>{
 assert.equal(presentProviderStream(true,false),true);
 assert.equal(presentProviderStream(true,true),false);
 assert.equal(presentProviderStream(false,false),false);
 assert.equal(presentProviderStream(false,true),false);
 const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),values=new Map();
 try{
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)}});
  assert.equal(poeticStreamingEnabled(),false);
  assert.equal(setPoeticStreaming(true),true);
  assert.equal(poeticStreamingEnabled(),true);
  assert.equal(presentProviderStream(true),false);
  assert.equal(setPoeticStreaming(false),true);
  assert.equal(presentProviderStream(true),true);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}}});
  assert.equal(poeticStreamingEnabled(),false);
  assert.equal(setPoeticStreaming(true),false);
  assert.equal(presentProviderStream(true),true);
 }finally{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage}
});
