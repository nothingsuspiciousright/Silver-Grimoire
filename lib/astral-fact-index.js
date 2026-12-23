// Persistent index of already reviewed and source-verified facts; never infers new facts.
import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,renameSync,rmSync,statSync} from 'node:fs';
import {join} from 'node:path';
const VERSION=2,MAX_BYTES=16*1024*1024;
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const norm=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function aliasesFor(entities){
 const aliases=new Map();
 for(const e of entities)for(const n of [e.en,e.ru,...(e.aliases_en??[]),...(e.aliases_ru??[])]){
  const k=norm(n);if(!k)continue;if(!aliases.has(k))aliases.set(k,new Set());aliases.get(k).add(e.id);
 }
 return aliases;
}
function contribution(f,aliases){
 const text=' '+norm(f.text)+' ',seen=new Set();
 for(const [n,a] of aliases)if(a.size===1&&text.includes(' '+n+' '))seen.add([...a][0]);
 let direction=null;
 if(f.category==='relationship'){
  const m=/^\s*([^\n:→]{1,100})\s*→\s*([^\n:→]{1,100}):/u.exec(f.text);
  if(m){
   const exact=n=>{const a=aliases.get(norm(n));return a?.size===1?[...a][0]:null};
   const a=exact(m[1]),b=exact(m[2]);if(a&&b&&a!==b)direction=a+'→'+b;
  }
 }
 return {participants:[...seen],direction};
}
function assemble(facts,links,rows){
 const ids=new Set(facts.map(x=>x.id)),categories=Object.create(null),scopes=Object.create(null),participants=Object.create(null),directions=Object.create(null);
 const add=(m,k,id)=>{if(!k)return;(m[k]??=[]).push(id)};
 for(let i=0;i<facts.length;i++){
  const f=facts[i],c=rows[i];
  add(categories,f.category??'other',f.id);add(scopes,f.scope??'unknown',f.id);
  for(const id of c.participants)add(participants,id,f.id);
  if(c.direction)add(directions,c.direction,f.id);
 }
 return {categories,scopes,participants,directions,links:links.filter(l=>[l.from,l.to,l.evidence].every(id=>ids.has(id))).map(l=>({kind:l.kind,from:l.from,to:l.to,evidence:l.evidence}))};
}
export function buildFactIndex(facts,entities,links){
 const aliases=aliasesFor(entities);
 return assemble(facts,links,facts.map(f=>contribution(f,aliases)));
}
export function astralFactIndex(facts,entities,links,storage){
 // Contributions depend only on the exact fact text, category and alias map.
 // Scope, record ordering and links are reconstructed from the current verified inputs.
 const signature=digest([VERSION,facts,entities,links]),entitySignature=digest(entities);
 const path=storage?.root&&/^[a-f0-9]{32}$/.test(storage.story)?join(storage.root,'astral-index',storage.story,'facts.json'):null;
 let prior=new Map(),unchanged=false;
 if(path)try{
  if(statSync(path).size>MAX_BYTES)throw Error('oversized fact index');
  const v=JSON.parse(readFileSync(path,'utf8'));
  if(v.version===VERSION&&v.entitySignature===entitySignature&&Array.isArray(v.rows)&&v.checksum===digest([v.signature,v.entitySignature,v.rows])){
   if(v.rows.every(x=>Array.isArray(x)&&x.length===2&&typeof x[0]==='string'&&x[1]&&Array.isArray(x[1].participants)&&x[1].participants.every(p=>typeof p==='string')&&(x[1].direction===null||typeof x[1].direction==='string'))){prior=new Map(v.rows);unchanged=v.signature===signature;}
  }
 }catch{}
 const aliases=aliasesFor(entities),next=new Map();let reusedRows=0,builtRows=0;
 const rows=facts.map(f=>{
  const key=digest([f.id,f.category,f.text]),old=prior.get(key);
  const c=old??contribution(f,aliases);
  if(old)reusedRows++;else builtRows++;
  next.set(key,c);return c;
 });
 const index=assemble(facts,links,rows);
 if(path&&(!unchanged||builtRows>0||prior.size!==next.size)){let tmp;try{
  const entries=[...next],body=JSON.stringify({version:VERSION,signature,entitySignature,rows:entries,checksum:digest([signature,entitySignature,entries])});
  // A disposable cache is never allowed to grow without bound.
  if(Buffer.byteLength(body)<=MAX_BYTES){
   mkdirSync(join(storage.root,'astral-index',storage.story),{recursive:true,mode:0o700});
   tmp=path+'.'+randomUUID()+'.tmp';writeFileSync(tmp,body,{flag:'wx',mode:0o600});renameSync(tmp,path);
  }
 }catch{}finally{if(tmp)try{rmSync(tmp,{force:true})}catch{}}}
 return {...index,reused:builtRows===0&&reusedRows>0,incremental:{reusedRows,builtRows}};
}
