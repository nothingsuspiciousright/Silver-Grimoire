// Read-only audit of first-party tracked ESM. No imports are executed.
// Static missing relative imports and parse failures are errors. Cycles and
// unreferenced modules are review candidates, not proof of dead code.
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync,statSync} from 'node:fs';
import {dirname,resolve,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {SourceTextModule} from 'node:vm';

const root=fileURLToPath(new URL('../',import.meta.url));
const tracked=execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
const firstParty=p=>/^(?:lib|public|scripts|test|browser)\//.test(p)&&!p.startsWith('lib/vendor/')||!p.includes('/');
const files=tracked.filter(p=>firstParty(p)&&/\.(?:mjs|js)$/.test(p));
const nodes=new Set(files),edges=new Map(files.map(p=>[p,new Set()]));
const errors=[],heuristicReferences=new Set();
const rel=p=>relative(root,p).split(sep).join('/');
for(const p of files){
 const source=readFileSync(resolve(root,p),'utf8');
 let module;
 try{module=new SourceTextModule(source,{identifier:p})}catch(e){errors.push(p+': '+e.message);continue}
 const imports=module.moduleRequests?.map(x=>x.specifier)??module.dependencySpecifiers;
 for(const spec of imports){
  if(!spec.startsWith('./')&&!spec.startsWith('../'))continue;
  const target=resolve(root,dirname(p),spec.split(/[?#]/)[0]);
  if(!existsSync(target)||!statSync(target).isFile()){errors.push(p+' → '+spec+' (missing static import)');continue}
  const name=rel(target);if(nodes.has(name))edges.get(p).add(name);
 }
 // Literal runtime paths are hints only; computed paths and external callers
 // cannot be resolved by this static audit.
 for(const m of source.matchAll(/['"]((?:\.{1,2}\/|\/)[^'"\n\r]+\.(?:mjs|js))(?:[?#][^'"\n\r]*)?['"]/g)){
  const target=m[1].startsWith('/')?resolve(root,'public',m[1].slice(1)):resolve(root,dirname(p),m[1]);
  const name=rel(target);if(nodes.has(name)&&name!==p)heuristicReferences.add(name);
 }
}
for(const p of tracked.filter(p=>p.startsWith('public/')&&p.endsWith('.html'))){
 const html=readFileSync(resolve(root,p),'utf8');
 for(const m of html.matchAll(/\bsrc\s*=\s*['"]([^'"]+\.(?:mjs|js))['"]/g)){
  const name=rel(resolve(root,'public',m[1].replace(/^\//,'')));
  if(nodes.has(name))heuristicReferences.add(name);
 }
}
// Iterative Kosaraju: no recursive traversal even on large dependency graphs.
const seen=new Set(),order=[];
for(const start of files){
 if(seen.has(start))continue;
 seen.add(start);
 const stack=[[start,edges.get(start).values()]];
 while(stack.length){
  const [id,it]=stack.at(-1),next=it.next();
  if(next.done){order.push(id);stack.pop();continue}
  if(!seen.has(next.value)){seen.add(next.value);stack.push([next.value,edges.get(next.value).values()])}
 }
}
const reversed=new Map(files.map(p=>[p,new Set()]));
for(const [from,targets] of edges)for(const to of targets)reversed.get(to).add(from);
seen.clear();const cycles=[];
for(const start of order.reverse()){
 if(seen.has(start))continue;
 const members=[],stack=[start];seen.add(start);
 while(stack.length){
  const id=stack.pop();members.push(id);
  for(const from of reversed.get(id))if(!seen.has(from)){seen.add(from);stack.push(from)}
 }
 if(members.length>1||edges.get(start).has(start))cycles.push(members.sort());
}
const unreferenced=files.filter(p=>/^(lib|public)\//.test(p)&&!reversed.get(p).size&&!heuristicReferences.has(p));
console.log(JSON.stringify({scope:'first-party tracked .js/.mjs; static ESM imports; literal runtime paths are hints',files:files.length,staticEdges:[...edges.values()].reduce((n,x)=>n+x.size,0),errors,cycles,unreferencedCandidates:unreferenced},null,2));
if(errors.length)process.exitCode=1;
