import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runLiterary} from '../scripts/literary-benchmark.mjs';
test('literary benchmark dry-run compiles all scenarios without requests or credentials',{timeout:180000},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'literary-'));
 try{
  const {report}=await runLiterary({out:dir,fetcher:()=>{throw Error('Network forbidden in dry run')}});
  assert.equal(report.status,'dry-run');assert.equal(report.attempted,0);assert.equal(report.results.length,19);
  const p=JSON.parse(await readFile(join(dir,'tea-prompt.json'),'utf8'));
  assert(p.messages.some(m=>typeof m.content==='string'&&m.content.includes('Роуэн')));
  assert(p.memory.evidence.homeostasis.deck.eligible>0);
  assert(p.messages.some(m=>typeof m.content==='string'&&m.content.includes('Роуэн скрывает от Миры')));
  const audit=JSON.parse(await readFile(join(dir,'audit-prompt.json'),'utf8'));assert(audit.messages.length>=2);
 }finally{await rm(dir,{recursive:true,force:true})}
});
