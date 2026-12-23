import test from 'node:test';
import assert from 'node:assert/strict';
import {compileAssistant,normalizeSettings} from '../lib/spectrum-core.js';
test('Assistant sends only ordinary conversation, no RP instructions or welcome',()=>{
 const rows=[{mes:'Welcome',extra:{assistant_welcome:true}},{mes:'System',is_system:true},{mes:'Question',is_user:true},{mes:'Answer'}];
 const v=compileAssistant(rows,'Next',normalizeSettings({recapOnly:true,regex:true,note:{enabled:true,text:'RP'}}));
 assert.deepEqual(v.messages,[{role:'user',content:'Question'},{role:'assistant',content:'Answer'},{role:'user',content:'Next'}]);assert.equal(v.blocked,false);assert.equal(v.budget.mandatory,0);
});
test('Assistant includes its own mandatory definitions unchanged, without injecting RP',()=>{
 const settings={...normalizeSettings({}),assistantDefinitions:'A custom definition.\nKeep this formatting.'};
 const v=compileAssistant([{mes:'Hello',is_user:true}],'Next',settings);
 assert.deepEqual(v.messages,[{role:'system',content:settings.assistantDefinitions},{role:'user',content:'Hello'},{role:'user',content:'Next'}]);
 assert.ok(v.budget.mandatory>0);assert.equal(v.trace[0].source,'assistant:definitions');
 assert.equal(compileAssistant([],'Hi',{...settings,context:10,output:9}).blocked,true);
});
