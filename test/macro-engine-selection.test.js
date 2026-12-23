import test from 'node:test';
import assert from 'node:assert/strict';
import {selectMacroEngine,originalMacroEnabled} from '../lib/macro-engine-runtime.js';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const good={evaluateOriginal:()=> 'Reader|cba|yes|Blue'};
test('auto selects verified original',async()=>{const r=await selectMacroEngine('auto',async()=>good);assert.equal(r.engine,good);assert.equal(r.status,'original-ready')});
test('auto retains portable if initialization fails',async()=>{const r=await selectMacroEngine('auto',async()=>{throw Error('fixture')});assert.equal(r.engine,null);assert.equal(r.status,'portable-startup-check-failed')});
test('auto rejects wrong expansion',async()=>{const r=await selectMacroEngine('auto',async()=>({evaluateOriginal:()=> 'wrong'}));assert.equal(r.engine,null)});
test('explicit portable needs no dependencies',async()=>{assert.equal((await selectMacroEngine('portable',async()=>{throw Error('must not load')})).status,'portable-explicit')});
test('explicit original surfaces errors',async()=>{await assert.rejects(selectMacroEngine('original',async()=>{throw Error('fixture')}))});

test('ordinary runtime startup selects the original without special flags',{skip:!originalMacroEnabled()},()=>{
 const env={...process.env};delete env.NODE_TEST_CONTEXT;delete env.STARLIGHT_MACRO_ENGINE;
 const url=new URL('../lib/macro-engine-runtime.js',import.meta.url).href;
 const source='const m=await import('+JSON.stringify(url)+');process.stdout.write(m.macroEngineStatus());if(!m.originalMacroEnabled())process.exitCode=1';
 const r=spawnSync(process.execPath,['--input-type=module','-e',source],{env,cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8',timeout:15000});
 assert.equal(r.status,0,r.stderr);assert.equal(r.stdout,'original-ready');
});
