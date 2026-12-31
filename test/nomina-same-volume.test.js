import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {emptyMemory,memoryAction,projectMemory} from '../lib/memory-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {inheritStableMemory} from '../lib/stable-memory.js';
const env=(ru,en,notes=[],ops=[])=>'<ru>'+ru+'</ru>\n'+(notes.length?'<!--SC_MEMORY\n'+notes.join('\n')+'\n-->\n':'')+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details><summary>recap</summary>'+en+'</details></en>';
const en='Mira Vale',ru='Мира Вейл',intro=env(ru+' вошла.',en+' entered.');
const pub=ru+' публично сказала всем: «Зовите меня Ворон или Сова».';
const priv=ru+' наедине сказала Iris: «Моё настоящее имя Лиора».';
function marker(variant,quote,hidden=false,kind='nickname'){
 return 'NOMINA '+JSON.stringify({source:'self',canonical:ru,variant,kind,giver:ru,giverRole:'speaker',quote,lang:'ru',scope:'current',hidden,knows:hidden?[ru,'Iris']:[]});
}
const aliases=env(pub,en+' publicly adopted the names Raven and Owl.',[marker('Ворон',pub),marker('Сова',pub)]);
const secret=env(priv,en+' privately disclosed the name Liora.',[marker('Лиора',priv,true,'real-name')]);
const pair=(message,en,ru)=>({message,en,ru,quote:en,ruQuote:ru});
async function setup({order=[intro,aliases,secret],names=[pair(1,en,ru)],preexisting=false}={}){
 const rows=[...order,'Tail'].map((mes,i)=>({mes,_memoryRef:{id:'nomina-same-'+i,hash:createHash('sha256').update(mes).digest('hex')}})),refs=rows.map(r=>r._memoryRef),read=async r=>rows[refs.findIndex(x=>x.id===r.id&&x.hash===r.hash)];
 let s={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,evidenceConfig:{genesis:true,anima:true}};
 const act=async action=>s=await memoryAction(s,action,refs,read);
 if(preexisting)await act({type:'nomina-import',text:en+' — '+ru});
 await act({type:'volume-draft',from:1,to:rows.length-1});
 await act({type:'volume-generated-apply',id:s.draft.id,text:'History [m1] [m2] [m3]',jobId:'fixture',finish:'stop',bundledEvidence:{kind:'both',items:[],questions:[],names}});
 return {get s(){return s},refs,rows,read,act};
}
const canonical=c=>c.kind==='entity'&&!c.nominaProof?.variantOnly;
const variant=c=>c.kind==='entity'&&c.nominaProof?.variantOnly;
const verdict=(c,decision='approve')=>({id:c.id,fingerprint:auditFingerprint(c),decision,privacy:c.hidden?'restricted':'public',reason:'Synthetic independent source.',...(c.hidden&&decision==='approve'?{confirmedKnows:c.knows,permissionProof:c.knows.map(name=>({name,message:c.message,quote:c.quote}))}:{})});
const block=(s,rows)=>projectMemory(s,rows,'',ru).blocks.map(b=>b.content).join('\n').match(/\[NOMINA · CANONICAL SPELLINGS\][\s\S]*?\[\/NOMINA\]/)?.[0]??'';
const listed=s=>s.entities[0]?.aliasProofs?.map(p=>p.name).sort()??[];
for(const reverse of [false,true])test('one volume: two public aliases share one independently approved card, verdict order '+(reverse?'reversed':'ordinary'),async()=>{
 const x=await setup({names:[pair(1,en,ru),pair(2,'Raven','Ворон'),pair(2,'Owl','Сова'),pair(3,'Liora','Лиора')]});
 assert.equal(x.s.entities.length,0);assert.equal(x.s.candidates.filter(canonical).length,1);assert.equal(x.s.candidates.filter(variant).length,2);
 const ids=x.s.candidates.map(c=>c.id),items=x.s.candidates.map(c=>verdict(c));if(reverse)items.reverse();
 await x.act({type:'evidence-audit',items});
 assert.equal(x.s.entities.length,1);assert.deepEqual(listed(x.s),['Ворон','Сова']);assert.equal(x.s.evidenceQuarantine.length,0);
 assert.deepEqual(x.s.evidenceReport.results.map(r=>r.id),reverse?ids.reverse():ids);
 assert(x.s.facts.some(f=>f.hidden&&f.text.includes('Лиора')&&f.knows.includes('Iris')));
 const output=block(x.s,x.rows);assert.match(output,/Ворон/);assert.match(output,/Сова/);assert.doesNotMatch(output,/Лиора/);
 const fork=inheritStableMemory(x.s,x.refs.slice(0,1));assert.equal(fork.entities.length,1);assert.equal(fork.entities[0].id,x.s.entities[0].id);assert.deepEqual(listed(fork),[]);assert(!block(fork,x.rows.slice(0,1)).includes('Ворон'));
 assert.deepEqual(listed(x.s),['Ворон','Сова']);
});
test('one volume: rejecting the independent name holds both aliases, never creates a character',async()=>{
 const x=await setup();const items=x.s.candidates.map(c=>verdict(c,canonical(c)?'reject':'approve')).reverse();
 await x.act({type:'evidence-audit',items});assert.equal(x.s.entities.length,0);assert.equal(x.s.evidenceQuarantine.filter(variant).length,2);
 const v=x.s.evidenceQuarantine.find(variant);await x.act({type:'evidence-quarantine-review',items:[{id:v.id,decision:'approve'}]});
 assert.equal(x.s.entities.length,0);assert.equal(x.s.evidenceReport.results[0].status,'error');assert(x.s.evidenceQuarantine.some(c=>c.id===v.id));
 // The public attribution remains eligible as a historical fact.
 assert(x.s.facts.some(f=>f.text.includes('Ворон')));
});
test('one volume: canonical name pending in an earlier audit batch, manual recovery still requires exact approved owner',async()=>{
 const x=await setup();const v=x.s.candidates.find(variant),c=x.s.candidates.find(canonical);
 await x.act({type:'evidence-audit',items:[verdict(v)]});assert.equal(x.s.entities.length,0);assert(x.s.evidenceQuarantine.some(z=>z.id===v.id));
 await x.act({type:'evidence-audit',items:x.s.candidates.map(z=>verdict(z))});assert.equal(x.s.entities.length,1);assert.equal(x.s.entities[0].en,en);assert.equal(x.s.evidenceQuarantine.length,1);
 await x.act({type:'evidence-quarantine-review',items:[{id:v.id,decision:'approve'}]});assert.equal(x.s.evidenceQuarantine.length,0);assert.equal(x.s.evidenceReport.results[0].status,'consolidated');assert.deepEqual(listed(x.s),['Ворон','Сова']);
});
test('one volume: manual mode resolves canonical card first even when aliases are checked before it',async()=>{
 const x=await setup();const ns=x.s.candidates.filter(c=>c.kind==='entity').reverse();
 await x.act({type:'evidence-review',items:ns.map(c=>({id:c.id,decision:'approve'}))});
 assert.equal(x.s.entities.length,1,JSON.stringify(x.s.evidenceReport));assert.equal(x.s.entities[0].en,en);assert(x.s.entities[0].nominaProof);assert.deepEqual(listed(x.s),['Ворон','Сова']);assert.deepEqual(x.s.evidenceReport.results.map(r=>r.id),ns.map(c=>c.id));
});
test('one volume: a preceding alias and an ambiguous branch transition cannot borrow a later pending identity',async()=>{
 const x=await setup({order:[aliases,intro,secret],names:[pair(2,en,ru)]});assert.equal(x.s.candidates.filter(variant).length,0);
 const y=await setup({order:[intro,env('Another timeline began.','Another timeline began.',[],[{op:'BRANCH',id:'other'}]),aliases,secret],names:[pair(1,en,ru)]});
 assert.equal(y.s.candidates.filter(variant).length,0);
});
test('one volume: stale canonical source cannot be added indirectly through an approved nickname',async()=>{
 const x=await setup(),c=x.s.candidates.find(canonical),v=x.s.candidates.find(variant);
 const changed=x.refs.map((r,i)=>i===0?{...r,hash:'changed'}:r);
 const next=await memoryAction(x.s,{type:'evidence-audit',items:[verdict(v),verdict(c)]},changed,r=>x.read(r));
 assert.equal(next.entities.length,0);assert(next.evidenceQuarantine.some(z=>z.id===v.id));
});

test('earlier short spelling promotes to the full name and acquires two nicknames from the same later volume',async()=>{
 const raw=[env('Мира кивнула.','Mira nodded.'),'A quiet moment.',intro,aliases,secret,'Tail'];
 const rows=raw.map((mes,i)=>({mes,_memoryRef:{id:'nomina-promotion-'+i,hash:createHash('sha256').update(mes).digest('hex')}})),refs=rows.map(r=>r._memoryRef),read=async r=>rows[refs.findIndex(x=>x.id===r.id)];
 let s={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,evidenceConfig:{genesis:true,anima:true}};
 const act=async action=>s=await memoryAction(s,action,refs,read);
 await act({type:'volume-draft',from:1,to:2});await act({type:'volume-generated-apply',id:s.draft.id,text:'History [m1] [m2]',jobId:'first',finish:'stop',bundledEvidence:{kind:'both',items:[],questions:[],names:[pair(1,'Mira','Мира')]}});
 await act({type:'evidence-audit',items:s.candidates.map(c=>verdict(c))});const id=s.entities[0].id;
 await act({type:'volume-draft',from:3,to:5});await act({type:'volume-generated-apply',id:s.draft.id,text:'History [m3] [m4] [m5]',jobId:'second',finish:'stop',bundledEvidence:{kind:'both',items:[],questions:[],names:[pair(3,en,ru)]}});
 assert.equal(s.candidates.filter(variant).length,2);
 await act({type:'evidence-audit',items:s.candidates.map(c=>verdict(c)).reverse()});
 assert.equal(s.entities.length,1);assert.equal(s.entities[0].id,id);assert.equal(s.entities[0].en,en);assert.deepEqual(listed(s),['Mira','Ворон','Мира','Сова'].sort());assert.equal(s.evidenceQuarantine.length,0);
 const fork=inheritStableMemory(s,refs.slice(0,2));assert.equal(fork.entities[0].id,id);assert.equal(fork.entities[0].en,'Mira');assert(!block(fork,rows.slice(0,2)).includes('Ворон'));
});
test('actual audit packet includes the independent canonical and both variants in one request',async()=>{
 const {buildAuditInput}=await import('../lib/evidence-service.js');const x=await setup();
 const n={async *contextRows(){yield* x.rows}},body={story:'fixture',context:100000,maxOutput:16000};
 const packet=await buildAuditInput(n,body,{method:'fixture',measure:async messages=>messages.reduce((n,m)=>n+Math.ceil(m.content.length/3),0)},{revision:1,messages:x.rows.length,memory:x.s});
 assert.equal(packet.candidates.filter(canonical).length,1);assert.equal(packet.candidates.filter(variant).length,2);
 assert.match(packet.messages[0].content,/separate exact canonical-name proposal in this same batch/);
 const claims=JSON.parse(packet.messages[1].content).candidates;assert.equal(claims.filter(c=>c.nominaProof?.variantOnly).length,2);assert.equal(claims.filter(c=>c.nominaProof&&!c.nominaProof.variantOnly).length,1);
 assert.equal(x.s.entities.length,0);
});

test('name and nicknames first seen in the exact same response; one rejected nickname stays out',async()=>{
 const x=await setup({order:[aliases,secret],names:[pair(1,en,ru)]});
 assert.equal(x.s.candidates.filter(canonical).length,1);assert.equal(x.s.candidates.filter(variant).length,2);
 const items=x.s.candidates.map(c=>verdict(c,variant(c)&&c.nominaProof.variants[0].name==='Сова'?'reject':'approve')).reverse();
 await x.act({type:'evidence-audit',items});assert.equal(x.s.entities.length,1);assert.deepEqual(listed(x.s),['Ворон']);
 assert.equal(x.s.evidenceQuarantine.filter(variant).length,1);assert.doesNotMatch(block(x.s,x.rows),/Сова|Лиора/);
});
