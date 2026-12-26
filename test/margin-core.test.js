import test from 'node:test';
import assert from 'node:assert/strict';
import {fingerprint,normalizeAnchor,anchorMatches,overlap,sourceSelection,selectionProjectionSafe,formattedSourceSelection,multiBlockSourceSelection} from '../public/margin-core.js';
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

test('cross-paragraph selection maps separated dialogue and Braille spacing to one exact deletion',()=>{
 const raw='<mobile_header location="School" /><ru>Opening.\n\nShe⠀paused by the door.\n\n"Did you notice?"\n\n— she asked.\n\n"That was unusual."\n\nHe waited.</ru>\n<!--SC_MEMORY\nNOTE: Keep.\n-->\n<en>Recap.</en>';
 const pieces=[['paragraph','She paused by the door.'],['speech','"Did you notice?"'],['paragraph','— she asked.'],['speech','"That was unusual."']].map(([kind,text])=>({kind,text}));
 const m=multiBlockSourceSelection(raw,pieces,0,pieces.at(-1).text.length);
 assert.equal(raw.slice(0,m.start)+m.replacement+raw.slice(m.end),raw.replace('She⠀paused by the door.\n\n"Did you notice?"\n\n— she asked.\n\n"That was unusual."',''));
});
test('cross-block partial selection keeps Markdown ownership and unchanged original code units',()=>{
 const raw='<ru>Before *keep⠀remove*\n\n**throw away keep** after.</ru>';
 const pieces=[{kind:'paragraph',text:'Before keep remove'},{kind:'paragraph',text:'throw away keep after.'}];
 const m=multiBlockSourceSelection(raw,pieces,12,11);
 assert.equal(raw.slice(0,m.start)+m.replacement+raw.slice(m.end),'<ru>Before *keep⠀***keep** after.</ru>');
});
test('multiple dialogue pieces in one source paragraph use trimmed fragment boundaries',()=>{
 const raw='<ru>Before.\n\nShe said: "Discard this." — she murmured. "And this."\n\nAfter.</ru>';
 const pieces=[['paragraph','She said:'],['speech','"Discard this."'],['paragraph','— she murmured.'],['speech','"And this."']].map(([kind,text])=>({kind,text}));
 const m=multiBlockSourceSelection(raw,pieces,0,pieces.at(-1).text.length);
 assert.equal(raw.slice(0,m.start)+m.replacement+raw.slice(m.end),'<ru>Before.\n\n\n\nAfter.</ru>');
});
test('multi-block mapping refuses duplicate sequences and crossing protected markup or hidden source',()=>{
 const pieces=[{kind:'paragraph',text:'First.'},{kind:'speech',text:'"Second."'}];
 for(const raw of [
  '<ru>First.\n\n"Second."\n\nFirst.\n\n"Second."</ru>',
  '<ru>First.\n[LOCATION CHANGE - Garden]\n"Second."</ru>',
  '<ru>First.\n\n<!--SC_MEMORY\nNOTE: hidden.\n-->\n\n"Second."</ru>',
  '<ru>First.\n</ru><en>First.\n\n"Second."</en><ru>"Second."</ru>',
  '<ru>First.\n\n{DIARY|date|body|city|author}\n\n"Second."</ru>'
 ])assert.equal(multiBlockSourceSelection(raw,pieces,0,9),null,raw);
});

test('native prose provenance selects the correct occurrence despite repeated visible blocks',()=>{
 const raw='<ru>First.\n\n"Second."\n\nFirst.\n\n"Second."\n\nAfter.</ru>';
 const p=[{kind:'paragraph',text:'First.'},{kind:'speech',text:'"Second."'}];
 const m=multiBlockSourceSelection(raw,p,0,9,{provenance:{ordinal:0,unit:2}});
 assert.equal(raw.slice(0,m.start)+m.replacement+raw.slice(m.end),'<ru>First.\n\n"Second."\n\n\n\nAfter.</ru>');
 assert.equal(multiBlockSourceSelection(raw,p,0,9,{provenance:{ordinal:0,unit:1}}),null);
});
