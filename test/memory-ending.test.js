import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hiddenMemoryBlocks,readingText,cleanCopy,streamProjection} from '../public/manuscript-core.js';
test('memory ending exposes only complete reserved envelopes in original order and does not change literary projection',()=>{
 const memory='<!--SC_MEMORY\nPROFILE {"owner":"Ada","text":"Ada is a librarian."}\n-->';
 const delta='<!--SC_WORLD_DELTA [{"op":"CLOCK","time":"12:30"}]-->';
 const raw='<ru>Quiet scene.</ru>\n'+memory+'\n'+delta+'\n<en>Recap.</en>';
 assert.deepEqual(hiddenMemoryBlocks(raw),[{kind:'SC_MEMORY',text:memory},{kind:'SC_WORLD_DELTA',text:delta}]);
 assert.equal(cleanCopy(raw),'Quiet scene.');
 assert.doesNotMatch(readingText(raw),/PROFILE|SC_WORLD_DELTA/);
 assert.deepEqual(hiddenMemoryBlocks('<!--other comment--><!--SC_MEMORY\n -->\n<!--SC_WORLD_DELTA ['),[]);
 assert.doesNotMatch(streamProjection('<ru>Quiet scene.</ru><!--SC_MEMORY\nPROFILE'),/PROFILE/);
});
