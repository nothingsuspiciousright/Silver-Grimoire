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

test('an interrupted final recap is display-only metadata, and original remains the Chronicle fallback',async()=>{
 const {splitMessage,hasIncompleteFinalRecap}=await import('../public/manuscript-core.js');
 const {recapSource}=await import('../lib/recap-source.js');
 const pose='[CURRENT POSES AND PHYSICAL CONTACT]At the desk.[/CURRENT POSES AND PHYSICAL CONTACT]';
 const annotation='<!--SC_MEMORY\nUNRESOLVED [subject: letter | thread: letter]: Who sent it?\n-->';
 const raw='<ru>Ada waited.</ru>\n'+pose+'\n'+annotation+'\n<en><details closed><summary>recap</summary>She started';
 assert.equal(hasIncompleteFinalRecap(raw),true);
 const parts=splitMessage(raw).parts;assert.deepEqual(parts.map(p=>p.kind),['prose','stat','recap']);
 assert.equal(parts.at(-1).incomplete,true);assert.equal(parts.at(-1).text,'She started');
 assert.equal(recapSource({mes:raw}).fallback,true);
 assert.equal(hiddenMemoryBlocks(raw)[0].text,annotation);
 const rich=splitMessage(raw.replace('<en>',''),0,false,true).parts;
 assert.equal(rich.at(-1).kind,'recap');assert.equal(rich.at(-1).incomplete,true);
 const complete=raw+'</details></en>';assert.equal(hasIncompleteFinalRecap(complete),false);assert.equal(splitMessage(complete).parts.at(-1).incomplete,undefined);
 const user=splitMessage(raw,0,false,false,true).parts;assert.equal(user.at(-1).kind,'prose');
});
