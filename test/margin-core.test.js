import test from 'node:test';
import assert from 'node:assert/strict';
import {fingerprint,normalizeAnchor,anchorMatches,overlap,sourceSelection} from '../public/margin-core.js';
test('exact display anchors reject changed source or rendering and detect overlap',()=>{const raw='<ru>silver moon</ru>',text='silver moon',a={body:0,start:0,end:6,quote:'silver',display:fingerprint(text),source:fingerprint(raw),mode:'reader'};assert.deepEqual(normalizeAnchor(a,raw),a);assert.equal(anchorMatches(a,raw,text,'reader'),true);assert.equal(anchorMatches(a,raw+'!',text,'reader'),false);assert.equal(anchorMatches(a,raw,text+'!','reader'),false);assert.equal(overlap(a,{...a,start:4,end:8}),true);assert.equal(normalizeAnchor({...a,source:'fake'},raw),null)});
test('unique source selection maps Braille spaces without guessing duplicated nodes',()=>{assert.deepEqual(sourceSelection('<ru>silver⠀moon</ru>','silver moon','silver moon',0),{start:4,end:15});assert.equal(sourceSelection('moon moon','moon','moon',0),null)});

test('legacy raw margin anchors survive display-only Braille projection',()=>{
 const raw='silver\u2800moon',body='silver moon',a={body:0,start:0,end:11,quote:raw,display:fingerprint(raw),source:fingerprint(raw),mode:'raw'};
 assert(anchorMatches(a,raw,body,'raw'));assert(!anchorMatches(a,raw,body+'!','raw'));assert(!anchorMatches(a,raw+'!',body,'raw'));
});

test('normalized raw annotations survive restoration of the exact source view',()=>{
 const raw='silver\u2800moon',normalized='silver moon',a={body:0,start:0,end:11,quote:normalized,display:fingerprint(normalized),source:fingerprint(raw),mode:'raw'};
 assert(anchorMatches(a,raw,raw,'raw'));assert(!anchorMatches(a,raw+'!',raw+'!','raw'));assert(!anchorMatches({...a,quote:'silver star'},raw,raw,'raw'));assert(!anchorMatches(a,raw,raw,'reader'));
});
