import test from 'node:test';
import assert from 'node:assert/strict';
import {readLiveState,readSceneHeader,isSceneTelemetry,HISTORICAL_CHRONICLE_RULES} from '../lib/memory-layers.js';
import {evidenceProjection} from '../lib/evidence-core.js';
import {AUDIT_INSTRUCTION} from '../lib/astral-auditor.js';
test('live state comes from the latest eligible assistant header and never a quoted or user header',()=>{
 const rows=[{mes:'<mobile_header location="Library" time="11:19"/>'},{mes:'<mobile_header location="Pub" time="10:12" date="Saturday"/>',_memoryRef:{id:'two',hash:'b'}},{mes:'<mobile_header location="Wrong"/>',is_user:true}];
 assert.equal(readLiveState(rows).fields.location,'Pub');assert.equal(readLiveState(rows).message,2);
 assert.equal(readLiveState([...rows,{mes:'A reply without a header.'}]),null);
 assert.deepEqual(readSceneHeader('<ru>Quoted <mobile_header location="Wrong"/></ru>'),{});
});
test('only routine global Anima slots are treated as scene telemetry; historical and private facts stay intact',()=>{
 const base={kind:'anima',scope:'current',slot:'location',hidden:false,knows:[],source:{id:'one'}};
 assert(isSceneTelemetry(base));assert(!isSceneTelemetry({...base,kind:'genesis'}));assert(!isSceneTelemetry({...base,slot:'condition:Anne'}));assert(!isSceneTelemetry({...base,hidden:true}));assert(!isSceneTelemetry({...base,slot:'location:missing-letter'}));
 const p=evidenceProjection([base,{...base,kind:'genesis'}],new Map([['one',{index:0}]]));assert.equal(p.active.length,1);assert.equal(p.historical.length,1);
 assert.match(HISTORICAL_CHRONICLE_RULES,/Never add a Current State/);assert.match(AUDIT_INSTRUCTION,/gift remains given after consumption/);
});

import {SENSITIVE_EVENT_OUTPUT_CHECK} from '../lib/memory-layers.js';
import {combinedInstruction} from '../lib/chronicle-evidence.js';
test('combined memory instructions end with non-graphic evidence requirements',()=>{
 for(const kind of ['genesis','anima','both'])assert.ok(combinedInstruction(kind).endsWith(SENSITIVE_EVENT_OUTPUT_CHECK));
 assert.match(SENSITIVE_EVENT_OUTPUT_CHECK,/Never fabricate or rewrite an exact quotation/);
 assert.match(SENSITIVE_EVENT_OUTPUT_CHECK,/otherwise omit the unsupported candidate/);
 assert.match(SENSITIVE_EVENT_OUTPUT_CHECK,/do not retry rejected material automatically/);
});
