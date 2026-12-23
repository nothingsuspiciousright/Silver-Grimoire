import test from 'node:test';
import assert from 'node:assert/strict';
import {macroParserStatus,parseMacroDocument} from '../lib/macro-parser-adapter.js';
import {macro} from '../lib/spectrum-core.js';
const installed=macroParserStatus()==='chevrotain';
test('optional original parser status is explicit',()=>{
 assert.notEqual(macroParserStatus(),'unavailable','Reinstall the local parser');
 if(process.env.STARLIGHT_REQUIRE_CHEVROTAIN==='1')assert.equal(macroParserStatus(),'chevrotain','Install the original parser first');
});
test('original CST controls top-level token boundaries and argument splitting',{skip:!installed},()=>{
 const text='A {{reverse:abc::def}} B {{setvar::x::{{user}}}} C';
 const doc=parseMacroDocument(text);assert.equal(doc.mode,'chevrotain');
 const a=doc.next(0);assert.equal(text.slice(a.at,a.end),'{{reverse:abc::def}}');assert.deepEqual(a.parsed.args,['abc::def']);
 const b=doc.next(a.end);assert.equal(text.slice(b.at,b.end),'{{setvar::x::{{user}}}}');assert.deepEqual(b.parsed.args,['x','{{user}}']);assert.equal(doc.next(b.end),null);
 const warnings=new Set();assert.equal(macro(text,{user:'User'},warnings,'fixture'),'A fed::cba B  C');assert.deepEqual([...warnings],[]);
});
test('original CST excludes literal brace prefix',{skip:!installed},()=>{
 const text='{{{user}}}',doc=parseMacroDocument(text);assert.equal(doc.next(0).at,1);
 const warnings=new Set();assert.equal(macro(text,{user:'User'},warnings,'fixture'),'{User}');assert.equal(warnings.size,0);
});
