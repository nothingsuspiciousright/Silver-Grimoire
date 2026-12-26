import test from 'node:test';
import assert from 'node:assert/strict';
import {fingerprint,normalizeAnchor,anchorMatches,overlap,sourceSelection,selectionProjectionSafe} from '../public/margin-core.js';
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

 test('mixed horizontal spaces map to precise original code units',()=>{
 const raw='<ru>Перо\u2800лунный\u00a0свет\u202fтихо.</ru>',node='Перо лунный свет тихо.';
 const pick='лунный свет ',m=sourceSelection(raw,pick,node,5);
 assert.equal(raw.slice(m.start,m.end),'лунный\u00a0свет\u202f');
 assert.equal(raw.slice(0,m.start)+raw.slice(m.end),'<ru>Перо\u2800тихо.</ru>');
 assert.equal(sourceSelection('A\u00a0B A\u2800B','A B','A B',0),null);
 });
 test('metadata-only projections preserve deletion safety, changed narrative does not',()=>{
 const raw='<mobile_header location="Garden" /><ru>First\u2800sentence. Remove\u00a0me. Last.</ru>\n<!--SC_MEMORY\nINTERIOR [PRIVATE]: A memory.\n-->\n<en><details><summary>recap</summary>Old recap.</details></en>';
 const projected='<mobile_header location="Pier" /><ru>First sentence. Remove me. Last.</ru>\n<en><details><summary>recap</summary>New recap.</details></en>';
 assert.equal(selectionProjectionSafe(raw,projected),true);
 assert.equal(selectionProjectionSafe(raw,projected.replace('Remove me','Inserted')),false);
 assert.equal(selectionProjectionSafe(raw,projected.replace('Last.','First sentence.')),false);
 assert.equal(selectionProjectionSafe(raw,projected.replace('<ru>','<ru>[LOCATION CHANGE - Pier]\n')),false);
 assert.equal(selectionProjectionSafe(raw,projected,{assistant:true}),false);
 });
