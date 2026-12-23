import {spawnSync} from 'node:child_process';
const r=spawnSync(process.execPath,['--test','test/macro-original.test.js','test/macro-registry.test.js','test/macro-engine-selection.test.js','test/stscript.test.js','test/stscript-alchemist.test.js'],{stdio:'inherit',env:{...process.env,STARLIGHT_MACRO_ENGINE:'original'}});
if(r.error)throw r.error;
process.exitCode=r.status??1;
