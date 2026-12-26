import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assets,upstream} from '../lib/tokenizer-pack.js';
import {downloadTokenizerAsset,validTokenizerAsset} from '../lib/tokenizer-download.js';
const pause=async()=>{};
test('two transient raw failures fall back to the exact official Git blob, with the pinned vocabulary hash',async()=>{
 const [name,size,sha]=assets[0],data=await readFile(new URL('../tokenizer-local/'+name,import.meta.url)),calls=[];
 assert(validTokenizerAsset(data,size,sha));
 const downloaded=await downloadTokenizerAsset(name,{pause,fetcher:async url=>{calls.push(url);return calls.length<=2?new Response('',{status:503}):Response.json({sha,size,encoding:'base64',content:data.toString('base64')})}});
 assert.deepEqual(downloaded,data);assert.deepEqual(calls,[`https://raw.githubusercontent.com/SillyTavern/SillyTavern/${upstream}/src/tokenizers/${name}`,`https://raw.githubusercontent.com/SillyTavern/SillyTavern/${upstream}/src/tokenizers/${name}`,`https://api.github.com/repos/SillyTavern/SillyTavern/git/blobs/${sha}`]);
});
test('integrity failures do not install or silently switch to another vocabulary',async()=>{
 let n=0;await assert.rejects(downloadTokenizerAsset(assets[0][0],{pause,fetcher:async()=>{n++;return new Response('wrong bytes')}}),/differs from pinned upstream/);assert.equal(n,1);
 n=0;await assert.rejects(downloadTokenizerAsset(assets[0][0],{pause,fetcher:async()=>{n++;return n<3?new Response('',{status:503}):Response.json({sha:'bad',size:1,encoding:'base64',content:'AA=='})}}),/metadata mismatch/);assert.equal(n,3);
 n=0;await assert.rejects(downloadTokenizerAsset(assets[0][0],{pause,fetcher:async()=>{n++;return new Response('',{status:503})}}),/download failed/);assert.equal(n,4);
});
