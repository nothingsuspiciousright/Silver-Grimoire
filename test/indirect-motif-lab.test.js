import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const path=fileURLToPath(new URL('../scripts/indirect-motif-lab.mjs',import.meta.url));
const run=flag=>execFileSync(process.execPath,[path,...(flag?[flag]:[])],{encoding:'utf8',maxBuffer:4*1024*1024}).trim().split('\n').map(JSON.parse);
test('explicit, reviewed literary associations improve independent indirect archive queries without exposing private evidence',()=>{
 const ordinary=run(''),reviewed=run('--reviewed');
 for(const a of [ordinary,reviewed]){
  assert.equal(a.length,15);
  assert.equal(a.filter(x=>x.type==='negative').some(x=>x.hit||x.foil),false);
  assert.ok(a.filter(x=>x.type==='private').every(x=>x.secret&&x.secretRestricted));
  assert.ok(a.filter(x=>x.type==='edited-source').every(x=>!x.hit));
  assert.ok(a.every(x=>!x.blocked&&!x.audienceError&&(x.budget??0)<=1600&&(x.nonmutating??true)));
 }
 const score=a=>a.filter(x=>['direct','indirect'].includes(x.type)&&x.hit).length;
 assert.ok(score(reviewed)>=5);assert.ok(score(reviewed)>score(ordinary));
});
