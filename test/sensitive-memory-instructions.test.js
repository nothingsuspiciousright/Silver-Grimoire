import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SENSITIVE_EVENT_RULES,HISTORICAL_CHRONICLE_RULES,EVIDENCE_LAYER_RULES} from '../lib/memory-layers.js';
import {combinedInstruction} from '../lib/chronicle-evidence.js';
test('trauma-informed memory instructions cover standalone and combined extraction without overriding review',()=>{
 for(const instruction of [HISTORICAL_CHRONICLE_RULES,EVIDENCE_LAYER_RULES,combinedInstruction('both')])assert.ok(instruction.includes(SENSITIVE_EVENT_RULES));
 assert.match(SENSITIVE_EVENT_RULES,/if no suitable quotation exists, omit the candidate/);
 assert.match(SENSITIVE_EVENT_RULES,/never retry rejected material automatically/);
 assert.match(SENSITIVE_EVENT_RULES,/confirmed knowledge permissions/);
});
