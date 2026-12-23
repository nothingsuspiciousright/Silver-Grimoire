import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createSpectrum} from '../lib/spectrum-store.js';
import {createGeneration} from '../lib/generation.js';
import {recapEnvelope,recapSource} from '../lib/memory-core.js';
import {createLocalTokenizer} from '../lib/local-tokenizer.js';
import {tokenizedCompile} from '../lib/tokenized-compile.js';

test('real Gemma tokenizer: neutral message cost comparison and exact budget boundary',async t=>{
 const tokenizer=createLocalTokenizer();t.after(()=>tokenizer.close());
 const model='gemini-4-carbon';
 const engine=await tokenizer.prepare(model);
 assert(engine,'Install the local Gemma tokenizer pack before running this audit');
 const fixtures=[
  {role:'user',content:'Hello, how are you?'},
  {role:'assistant',content:'Садовник открыл дверь.'},
  {role:'system',content:'A garden.\\nA blue gate.'},
  {role:'assistant',content:'<en><details><summary>Recap</summary>Ada found a key.</details></en>'},
  {role:'user',content:'Where is the gate?',name:'Ada'},
 ];
 // SillyTavern staging c96a1d0: SentencePiece over Object.values(message).join('\n\n'),
 // client subtracts two per individual message; ChatCompletion reserves three globally.
 const results=fixtures.map((m,i)=>({fixture:i+1,starlight:engine.count(m.content)+6,silly:engine.count(Object.values(m).join('\n\n'))-2}));
 t.diagnostic('Message cost comparison (neutral fixtures): '+JSON.stringify(results));
 t.diagnostic('Totals: '+JSON.stringify({starlight:results.reduce((n,r)=>n+r.starlight,0),silly:3+results.reduce((n,r)=>n+r.silly,0)}));
 const mes='A gardener watered the flowers. '.repeat(200),cost=engine.count(mes)+6;
 const input={assistantOnly:true,rows:[{mes,is_user:false}],draft:'',settings:{context:cost+256,output:256},tokenizerModel:model,localTokenizer:true};
 const exact=await tokenizedCompile(input,{tokenizer});
 assert.equal(exact.budget.tokenizerStatus,'local');assert.equal(exact.budget.available,cost);assert.equal(exact.budget.safety,0);
 assert.equal(exact.budget.estimated,cost);assert.equal(exact.budget.kept,1);assert.equal(exact.blocked,false);
 const excess=await tokenizedCompile({...input,settings:{...input.settings,context:cost+255}},{tokenizer});
 assert.equal(excess.budget.available,cost-1);assert.equal(excess.budget.kept,0);assert.equal(excess.blocked,true);
});

test('new chat: generated recap survives storage and is sent only at configured depth',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-final-recap-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity),s=createSpectrum(root,n,identity);
 const wrapper='<en><details><summary>Recap</summary>Ada found the garden key.</details></en>';
 const prose='<ru>FULL_SCENE_MARKER '+('The gardener walked along the path. '.repeat(30))+'</ru>';
 const answer=prose+wrapper;
 let v=await n.create({title:'New neutral garden chat',text:'A garden opens.'});
 const id=v.id;
 const settings={context:100000,output:8000,recapOnly:true,recapDepth:2,regex:false};
 v=await n.mutate(id,{revision:v.revision,op:'spectrum',settings});
 const requests=[];
 const generate=createGeneration(n,s,identity,async(url,o)=>{
  requests.push(JSON.parse(o.body));
  return Response.json({model:'fixture',choices:[{message:{content:requests.length===1?answer:'A new flower bloomed.'},finish_reason:'stop'}]});
 });
 const connection={endpoint:'https://example.invalid/v1',model:'mock-model',key:'fixture-key',stream:false};
 const send=async draft=>{v=await generate({story:id,revision:v.revision,connection,draft},new AbortController().signal,()=>{});};
 const exportRows=async()=>{let raw='';for await(const line of n.exportRows(id,v.revision))raw+=line;return raw.trim().split('\n').map(JSON.parse);};
 await send('Find the key.');
 let rows=await exportRows();
 assert.equal(rows.at(-1).mes,answer);
 assert.equal(recapEnvelope(rows.at(-1).mes).wrapper,wrapper);
 assert.equal(recapSource(rows.at(-1)).text,'Ada found the garden key.');
 const preview=()=>s.preview({story:id,revision:v.revision,settings});
 let p=await preview();
 assert.equal(p.blocked,false,p.warnings.join('; '));assert(p.messages.some(m=>m.content.includes('FULL_SCENE_MARKER')));
 await send('Water the flowers.');
 assert(requests[1].messages.some(m=>m.content.includes('FULL_SCENE_MARKER')));
 p=await preview();assert.equal(p.blocked,false,p.warnings.join('; '));
 assert(!p.messages.some(m=>m.content.includes('FULL_SCENE_MARKER')));
 assert.equal(p.messages.filter(m=>m.content.includes(wrapper)).length,1);
 assert(p.savings.allocated.recap>0);
 await send('Look at the gate.');
 assert(!requests[2].messages.some(m=>m.content.includes('FULL_SCENE_MARKER')));
 assert.equal(requests[2].messages.filter(m=>m.content.includes(wrapper)).length,1);
 rows=await exportRows();
 assert.equal(rows.filter(r=>r.mes===answer).length,1);
 assert.equal(recapSource({mes:'<en>Broken'}).fallback,true);
 assert.equal(recapSource({mes:'<en>One</en><en>Two</en>'}).fallback,true);
});
