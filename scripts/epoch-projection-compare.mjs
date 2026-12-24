// Read-only before/after counterfactual. Removing only approved distillations
// restores their retained child volumes for the ordinary compiler. Does not
// reconstruct an actual earlier turn (history, facts & settings stay fixed).
import {compile,defaultPreset} from '../lib/spectrum-core.js';
export function compareEpochProjection({rows,memory,settings={context:100000,output:15000},preset=defaultPreset(),persona,character,draft='',counter=null}){
 const snapshot=JSON.stringify(memory);
 const baseline=structuredClone(memory);
 for(const e of baseline.epochs??[])delete e.distillation;
 const run=m=>compile({rows,memory:m,settings,preset,persona,character,draft},counter);
 const before=run(baseline),after=run(memory);
 const measure=c=>({input:c.budget.estimated,remaining:c.budget.remaining,layers:c.budget.layers,memory:c.budget.memoryBudget,archive:c.budget.archiveApplied,covered:c.memory.covered,blocked:c.blocked,method:c.budget.method,lifecycle:c.memory.evidence?.lifecycle,questions:c.memory.evidence?.questions});
 if(JSON.stringify(memory)!==snapshot)throw Error('Unexpected mutation of supplied memory');
 return {before:measure(before),after:measure(after),inputSaved:before.budget.estimated-after.budget.estimated,beforeCompiled:before,afterCompiled:after};
}
