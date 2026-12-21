import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {createLibrary} from '../lib/library-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createSceneFinder} from '../lib/scene-finder.js';
const sizes=process.argv.slice(2).map(Number);
for(const count of sizes.length?sizes:[500,1000]){
 if(!Number.isSafeInteger(count)||count<1||count>1000)throw Error('Use 1–1000 stories');
 const root=await mkdtemp(join(tmpdir(),'starlight-catalog-bench-'));
 try{
  const data=join(root,'data');
  const stores=()=>{const identity=createIdentity(data),story=createNarrative(data,createLibrary(data),identity);return {identity,story,finder:createSceneFinder(story)}};
  let s=stores();const cards=[];
  for(let i=0;i<Math.ceil(count/5);i++)cards.push(await s.identity.save({kind:'character',payload:{spec:'chara_card_v3',spec_version:'3.0',data:{name:'Character '+i,description:'Description '.repeat(1000)}}}));
  for(let i=0;i<Math.ceil(count/20);i++)await s.identity.save({kind:'persona',name:'Persona '+i,description:'Persona description '.repeat(1000)});
  for(let i=0;i<count;i++)await s.story.create({title:'Story '+i,text:'Synthetic message '.repeat(150),binding:{character:cards[i%cards.length].id}});
  const report={stories:count,cards:cards.length,measurements:[]};
  async function measure(label,fn){global.gc?.();const before=process.memoryUsage(),start=performance.now();const value=await fn();const ms=performance.now()-start,after=process.memoryUsage();report.measurements.push({label,ms:Math.round(ms*100)/100,heapDeltaMiB:(after.heapUsed-before.heapUsed)/1048576,rssMiB:after.rss/1048576});return value}
  const catalog=()=>Promise.all([s.story.list(),s.identity.list()]);
  const first=await measure('first catalog',catalog);assert.equal(first[0].stories.length,count);
  assert.deepEqual(await measure('warm catalog',catalog),first);
  s=stores();assert.deepEqual(await measure('new store instances, disk cache',catalog),first);
  await measure('home recent three',()=>s.finder.page({limit:3}));
  await measure('chat page first previews',()=>s.finder.page({limit:24,preview:'1'}));
  await measure('chat page warm previews',()=>s.finder.page({limit:24,preview:'1'}));
  console.log(JSON.stringify(report,null,2));
 }finally{await rm(root,{recursive:true,force:true})}
}
