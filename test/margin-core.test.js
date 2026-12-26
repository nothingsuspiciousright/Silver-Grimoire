import test from 'node:test';
import assert from 'node:assert/strict';
import {fingerprint,normalizeAnchor,anchorMatches,overlap,sourceSelection,selectionProjectionSafe,formattedSourceSelection} from '../public/margin-core.js';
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

 test('delete mixed italic and ordinary text with its exact formatting delimiters',()=>{
 const raw='<ru>Before.\n\n*Quiet\u2800thought,* — said she. *More\u00a0thought.*\n[MEANWHILE - END]\nAfter.</ru><en>Recap.</en>';
 const node='Quiet thought, — said she. More thought.',m=formattedSourceSelection(raw,node,node,0);
 assert.deepEqual(m,{start:raw.indexOf('*Quiet'),end:raw.indexOf('\n[MEANWHILE'),replacement:''});
 assert.equal(raw.slice(0,m.start)+m.replacement+raw.slice(m.end),'<ru>Before.\n\n\n[MEANWHILE - END]\nAfter.</ru><en>Recap.</en>');
 });
 test('partial styled deletion preserves surviving style and exact spaces',()=>{
 const raw='<ru>*One\u2800two* plain **three four**.</ru>',node='One two plain three four.';
 const m=formattedSourceSelection(raw,'two plain three ',node,4);
 // The spaces on each side of the surviving tokens must stay exactly as written.
 assert.equal(m.replacement,'*One\u2800***four**.');
 });
 test('formatted matching refuses duplicate visible paragraphs, changed text and markup boundaries',()=>{
 const raw='<ru>*Same* thought.\n\n**Same** thought.</ru>';
 assert.equal(formattedSourceSelection(raw,'Same thought.','Same thought.',0),null);
 assert.equal(formattedSourceSelection('<ru>*Before* after</ru>','Different','Different',0),null);
 assert.equal(formattedSourceSelection('<ru>*A* text <b>B</b></ru>','A text B','A text B',0),null);
 assert.equal(formattedSourceSelection('<ru>*Prefix* # Heading</ru>','Prefix ','Prefix # Heading',0),null);
 });
