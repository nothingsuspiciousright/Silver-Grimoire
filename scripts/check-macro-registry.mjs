// Read a pinned local reference checkout; never fetch or execute SillyTavern.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
const root=resolve(process.argv[2]??'../SillyTavern');
const expected=JSON.parse(readFileSync(new URL('../test/macro-registry-reference.json',import.meta.url),'utf8'));
const sha=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(sha,expected.commit,'Use the pinned reference checkout');
for(const [group,record] of Object.entries(expected.groups)){
 const source=readFileSync(join(root,'public','scripts','macros','definitions',group+'-macros.js'),'utf8');
 const names=[...source.matchAll(/registerMacro\('([^']+)'/g)].map(x=>x[1]),aliases=[...source.matchAll(/alias:\s*'([^']+)'/g)].map(x=>x[1]);
 for(const m of source.matchAll(/registerSimple\(\[([^\]]+)\]/g)){const x=[...m[1].matchAll(/'([^']+)'/g)].map(q=>q[1]);names.push(x[0]);aliases.push(...x.slice(1))}
 assert.deepEqual({names:names.sort(),aliases:aliases.sort()},{names:[...record.names].sort(),aliases:[...record.aliases].sort()},group);
 console.log(group,names.length,'primary,',aliases.length,'aliases');
}
