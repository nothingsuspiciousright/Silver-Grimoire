import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {auditLegacyFile,compareLegacyFiles,legacyPaths} from '../lib/legacy-integrity.js';
test('legacy audit is read-only and never emits arbitrary keys, values, paths or names',async t=>{
 const d=await mkdtemp(join(tmpdir(),'legacy-'));t.after(()=>rm(d,{recursive:true,force:true}));
 const p=join(d,'private-file.jsonl'),secret='PRIVATE_SENTINEL';
 const src=Buffer.from('\ufeff'+JSON.stringify({chat_metadata:{note_prompt:secret,variables:{[secret]:secret}}})+'\r\n'+JSON.stringify({name:secret,mes:'<en>Recap</details></en> {{getvar::'+secret+'}}',is_user:false,swipes:['Other','Active'],swipe_id:1,extra:{[secret]:secret,api:'old'},swipe_info:[null,{extra:{api:'new'}}]})+'\n'+ '{"mes":"a","mes":"b"}\n');
 await writeFile(p,src);const result=await auditLegacyFile(p);
 assert.equal(result.stats.messages,2);assert.equal(result.stats.swipes,2);
 for(const c of ['SWIPE_DESYNC','SWIPE_EXTRA_DIFF','DUPLICATE_JSON_KEY','UNMATCHED_CLOSE','RAW_MACRO','MIXED_EOL','FILE_BOM'])assert(result.findings.some(x=>x.code===c),c);
 assert(!JSON.stringify(result).includes(secret));assert(!JSON.stringify(result).includes(p));assert.deepEqual(await readFile(p),src);
 const paths=[];for await(const q of legacyPaths(d))paths.push(q);assert.deepEqual(paths,[p]);
});
test('semantic pair comparison ignores EOL, not changed records or invalid input',async t=>{
 const d=await mkdtemp(join(tmpdir(),'pair-'));t.after(()=>rm(d,{recursive:true,force:true}));
 const a=join(d,'a.jsonl'),b=join(d,'b.jsonl');
 await writeFile(a,'{"chat_metadata":{}}\r\n{"mes":"A"}\r\n{"mes":"B"}\r\n');
 await writeFile(b,'{"chat_metadata":{}}\n{"mes":"A"}\n{"mes":"C"}');
 const r=await compareLegacyFiles(a,b);assert.equal(r.equal,2);assert.equal(r.different,1);assert.deepEqual(r.differentRecordSamples,[3]);
 await writeFile(b,Buffer.from([0xff,10]));const bad=await auditLegacyFile(b);assert(bad.findings.some(x=>x.code==='INVALID_UTF8'));
});
test('ordinary legacy conventions are observations, not corruption',async t=>{
 const d=await mkdtemp(join(tmpdir(),'normal-'));t.after(()=>rm(d,{recursive:true,force:true}));
 const p=join(d,'chat.jsonl');
 await writeFile(p,[{chat_metadata:{note_prompt:'Garden'}},{name:'A',is_user:false,mes:'<en><details><summary>Recap</summary>Key.</details></en>'},{name:'B',is_user:false,mes:'\u2800Flowers'}].map(JSON.stringify).join('\n'));
 const r=await auditLegacyFile(p);assert(!r.findings.some(x=>x.severity==='ERROR'||x.severity==='WARN'));assert.equal(r.stats.distinctNames.assistant,2);
});
