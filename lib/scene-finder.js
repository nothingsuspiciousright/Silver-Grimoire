import {cleanCopy,inlineTokens} from '../public/manuscript-core.js';
import {createHash} from 'node:crypto';
import {LibraryError} from './library-store.js';
import {createLibraryIndex} from './astral-library-index.js';
import {createSceneIndexBackground} from './scene-index-background.js';
const fail=(s,status=400)=>{throw new LibraryError(s,status)};
const normalize=s=>String(s??'').normalize('NFC').replace(/[\s\u2800]+/gu,' ').toLocaleLowerCase('ru');
const display=s=>String(s??'').normalize('NFC').replace(/[\s\u2800]+/gu,' ');
const int=(v,fallback,max)=>v==null?fallback:Math.max(0,Math.min(max,Number.isSafeInteger(Number(v))?Number(v):fallback));
function select(stories,{query='',character='',persona='',story='',sort='recent',kind=''}={}){
 const q=normalize(query).trim();
 const rows=stories.filter(s=>(!character||s.identity?.character===character)&&(!persona||s.identity?.persona===persona)&&(!story||s.id===story)&&(!kind||kind==='assistant'&&s.assistant||kind==='rp'&&!s.assistant)&&(!q||normalize(s.title).includes(q)));
 if(sort==='title')rows.sort((a,b)=>a.title.localeCompare(b.title,'ru')||a.id.localeCompare(b.id));
 else if(sort==='size')rows.sort((a,b)=>b.messages-a.messages||a.id.localeCompare(b.id));
 else if(sort==='messages')rows.sort((a,b)=>b.messages-a.messages||String(b.updatedAt).localeCompare(String(a.updatedAt))||a.id.localeCompare(b.id));
 else if(sort==='custom')rows.sort((a,b)=>Number(!!b.customTitle)-Number(!!a.customTitle)||String(b.updatedAt).localeCompare(String(a.updatedAt))||a.id.localeCompare(b.id));
 else if(sort==='created')rows.sort((a,b)=>String(b.createdAt??b.updatedAt).localeCompare(String(a.createdAt??a.updatedAt))||a.id.localeCompare(b.id));
 else rows.sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt))||a.id.localeCompare(b.id));
 return rows;
}
// A clone is an independent chat; only explicit branch ancestry groups.
// The root may be outside the selected search filter, so use the full
// catalogue. Corrupt cycles fail closed to the individual story.
export function sceneLineages(stories){
 const byId=new Map(stories.map(s=>[s.id,s])),memo=new Map();
 return story=>{
  if(memo.has(story.id))return memo.get(story.id);
  let current=story;const seen=new Set([story.id]);
  while(current.parent?.message&&typeof current.parent.id==='string'){
   const id=current.parent.id;if(seen.has(id)){current=story;break}seen.add(id);
   const parent=byId.get(id);
   if(!parent){current={id,title:'Исходный чат недоступен'};break}
   current=parent;
  }
  const value={lineageId:current.id,lineageTitle:current.title};memo.set(story.id,value);return value;
 };
}
// SillyTavern imported branches do not have native parent references.
// Recognize an explicit Branch # suffix only inside the same character and
// exact base title, and require matching original selected opening text.
// Native clones remain independent even when their titles resemble branches.
function importName(story){
 if(story.parent||!story.identity?.character||typeof story.title!=='string')return null;
 const m=/^(.*?)(?:\s*[-–—]\s*Branch\s*#\d+)+\s*$/iu.exec(story.title);
 const base=(m?.[1]??story.title).normalize('NFC').trim();
 return base?{base,key:JSON.stringify([story.identity.character,base.toLocaleLowerCase()]),branch:!!m}:null;
}
const selectedSignature=row=>JSON.stringify([row.is_system?'system':row.is_user?'user':'assistant',row.name??'',display(row.mes??'').trim()]);
function importedLineages(stories,narrative,signal){
 const native=sceneLineages(stories),byId=new Map(stories.map(s=>[s.id,s])),families=new Map(),prefixes=new Map(),resolved=new Map();
 for(const story of stories){const name=importName(story);if(!name)continue;const group=families.get(name.key)??[];group.push({story,...name});families.set(name.key,group)}
 // Lazy and native source reads are bounded to the first substantive row.
 // No full scan, materialization, source mutation, or inferred linkage.
 async function prefix(story){
  if(prefixes.has(story.id))return prefixes.get(story.id);
  const task=(async()=>{try{
   let count=0;
   for await(const {row} of narrative.searchRows(story,signal,0)){
    signal?.throwIfAborted();if(++count>4)return null;
    if(row.is_system||typeof row.mes!=='string'||display(row.mes).trim().length<20)continue;
    return createHash('sha256').update(selectedSignature(row)).digest('hex');
   }
  }catch(e){signal?.throwIfAborted();return null}return null})();
  prefixes.set(story.id,task);return task;
 }
 async function resolve(story){
  const baseLineage=native(story),root=byId.get(baseLineage.lineageId)??story,name=importName(root);
  if(!name)return baseLineage;
  const family=families.get(name.key)??[];
  if(family.length<2||!family.some(x=>x.branch)||typeof narrative.searchRows!=='function')return baseLineage;
  const sig=await prefix(root);if(!sig)return baseLineage;
  const roots=[];for(const x of family)if(!x.branch&&await prefix(x.story)===sig)roots.push(x.story);
  if(roots.length===1){
   // A root with no matching branch must not be relabelled.
   if(!name.branch){let match=false;for(const x of family)if(x.branch&&await prefix(x.story)===sig){match=true;break}if(!match)return baseLineage}
   return {lineageId:roots[0].id,lineageTitle:roots[0].title,imported:true};
  }
  // A missing or ambiguous original: only matching explicit branches form
  // a virtual group, never merge independent same-title roots.
  if(!name.branch)return baseLineage;let match=false;
  for(const x of family)if(x.branch&&x.story.id!==root.id&&await prefix(x.story)===sig){match=true;break}
  if(!match)return baseLineage;
  return {lineageId:'imported:'+createHash('sha256').update(JSON.stringify([name.key,sig])).digest('hex'),lineageTitle:name.base,imported:true};
 }
 return story=>{if(!resolved.has(story.id))resolved.set(story.id,resolve(story));return resolved.get(story.id)};
}
function importMessageKey(index,row){return createHash('sha256').update(JSON.stringify([index,selectedSignature(row)])).digest('hex')}
// Standalone SillyTavern exports often omit the original chat title entirely.
// Equal full selected messages at the same position can share a search drawer,
// not an asserted lineage. Never infer ancestry from a truncated excerpt.
function anonymousBranchMatchKey(story,family,index,row,nativeBranchParents){
 if(story.parent||nativeBranchParents.has(story.id)||family.imported||!(story.lazy||story.source)||!story.identity?.character||!/^Branch\s*#\d+\s*[-–—]\s*\d{4}-\d{2}-\d{2}@\d{2}h\d{2}m\d{2}s(?:\d+ms)?\s*$/iu.test(story.title))return null;
 if(typeof row.mes!=='string'||display(row.mes).trim().length<20)return null;
 return createHash('sha256').update(JSON.stringify([story.identity.character,index,row.is_system?'system':row.is_user?'user':'assistant',row.name??'',row.mes])).digest('hex');
}
function readFailure(story,e,next){
 const message=typeof e?.message==='string'?e.message:'';
 let reason='Не удалось прочитать исходную запись';
 if(e?.code==='ENOENT'||/not found|не найден[ао]?|unavailable/i.test(message))reason='Не найден файл или ревизия истории';
 else if(['EACCES','EPERM'].includes(e?.code))reason='Нет разрешения читать файл';
 else if(e?.code==='EIO')reason='Ошибка чтения накопителя';
 else if(/checksum mismatch|SHA-256|контрольная сумма/i.test(message))reason='Контрольная сумма исходных данных не совпала';
 else if(/invalid revision/i.test(message))reason='Некорректный формат ревизии';
 else if(/Index source range changed|Архивный файл изменился/i.test(message))reason='Каталог не совпадает с исходным архивом или порядком сообщений';
 else if(e instanceof SyntaxError||/Некорректная запись архива|invalid json/i.test(message))reason='Некорректная JSON-запись истории';
 return {story:story.id,title:story.title,reason,lazy:!!story.lazy,revision:story.revision??null,fromMessage:Math.min(story.messages,Math.max(1,next+1))};
}
function sharedMessageKey(refId,row,role){
 if(typeof refId!=='string'||!refId)return null;
 // Same stable row ID plus exact selected text and author. A changed swipe
 // or edited scene remains a different hit even inside the same lineage.
 return createHash('sha256').update(JSON.stringify([refId,role,row.name??'',row.mes??''])).digest('hex');
}
export function chatExcerpt(row){
 if(typeof row?.mes!=='string')return null;
 // Keep only display prose; never parse the text as HTML in the client.
 const prose=cleanCopy(row.mes).replace(/<<[^<>\n]+>>/g,'[скрыто]').replace(/<\/?(?:details|summary|span|br|b|strong|i|em|u|s|del|sub|sup|small|mark|q)\b[^>]*>/gi,' ').replace(/^\s*\[[A-Z][A-Z ]{1,40}(?:\s*[-–—:]\s*[^\]]*)?\]\s*$/gm,'');
 const plain=display(inlineTokens(prose).map(x=>x.text).join('')).trim();
 const chars=Array.from(plain.slice(0,1200)),cut=chars.slice(0,600).join('');
 return {text:cut+(chars.length>600?'…':''),role:row.is_system?'system':row.is_user?'user':'assistant'};
}
export function createSceneFinder(narrative,root=null,{canRun=()=>true}={}){
 const index=createLibraryIndex(root,narrative),background=createSceneIndexBackground(root,narrative,index,{canRun});
 narrative.setSearchIndexObserver?.(background.enqueue);
 // Keep only cleaned excerpts, not raw messages. Lazy archives are rechecked
 // on every request because their source is not an immutable working revision.
 const previews=new Map();
 async function previewFor(s){
  if(s.lazy||s.revision==null)return chatExcerpt(await narrative.lastChatRow(s));
  const key=s.id+':'+s.revision;
  if(previews.has(key)){const value=previews.get(key);previews.delete(key);previews.set(key,value);return value?{...value}:null}
  const value=chatExcerpt(await narrative.lastChatRow(s));
  previews.set(key,value);
  if(previews.size>512)previews.delete(previews.keys().next().value);
  return value?{...value}:null;
 }

 async function ordered(stories,options,signal){
  signal?.throwIfAborted();if(options.sort!=='created')return select(stories,options);
  const rows=select(stories,{...options,sort:'recent'});
  await narrative.creationDates(rows,signal);signal?.throwIfAborted();return select(rows,options);
 }
 async function page(options={}){
  const data=await narrative.list({trash:options.trash==='1'}),rows=await ordered(data.stories,options),offset=int(options.offset,0,20000),limit=Math.max(1,int(options.limit,24,100));
  if(options.favorites==='1'&&!['custom','messages','created'].includes(options.sort))rows.sort((a,b)=>Number(!!b.favorite)-Number(!!a.favorite));
  const page=rows.slice(offset,offset+limit);
  if(options.preview==='1'){
   // Bounded parallel reads only for the visible page; independent failures
   // must not prevent opening a story.
   for(let i=0;i<page.length;i+=4)await Promise.all(page.slice(i,i+4).map(async(s,j)=>{
    let preview=null;try{preview=await previewFor(s)}catch{}
    page[i+j]={...s,preview};
   }));
  }
  return {stories:page,offset,total:rows.length,warnings:data.warnings,next:offset+limit<rows.length?offset+limit:null};
 }
 async function search(options={},signal){
  const indexOnly=options.mode==='index',query=normalize(options.query).trim();if(!indexOnly&&(!query||query.length>500))fail('Введи фразу до 500 символов');
  const field=options.field??'all';if(!['all','prose','recap'].includes(field))fail('Некорректная область текста');
  const pattern=new RegExp(Array.from(query,c=>'.*+?^$(){}[]|\\'.includes(c)?'\\'+c:c).join(''),'iu');
  signal?.throwIfAborted();const data=await narrative.list({signal}),lineage=importedLineages(data.stories,narrative,signal),rows=select(data.stories,{...options,query:'',sort:'recent'}),limit=Math.max(1,int(options.limit,40,40));
  const signature=createHash('sha256').update(JSON.stringify([indexOnly?'index':'search',query,field,options.role??'',rows.map(s=>[s.id,s.revision,s.messages,s.title,s.parent?.id,s.parent?.message])])).digest('hex');
  let at=0,start=0;
  if(options.cursor){let c;try{c=JSON.parse(Buffer.from(options.cursor,'base64url').toString('utf8'))}catch{fail('Некорректный курсор')};if(c.signature!==signature)fail('Библиотека изменилась. Начни поиск заново.',409);if(!Number.isSafeInteger(c.at)||c.at<0||c.at>=rows.length||!Number.isSafeInteger(c.start)||c.start<0||c.start>rows[c.at].messages)fail('Некорректный курсор');at=c.at;start=c.start}
  const cursor=(at,start)=>at<rows.length?Buffer.from(JSON.stringify({signature,at,start})).toString('base64url'):null;
  const hits=[],errors=[],totalMessages=rows.reduce((n,s)=>n+s.messages,0),totalChats=rows.length;let visited=0,indexed=0,unindexed=0;const deadline=Date.now()+1500;
  for(let i=at;i<rows.length;i++){
   signal?.throwIfAborted();const story=rows[i];let next=i===at?start:0;
   try{
    for await(const item of index.rows(story,signal,next,query,indexOnly)){
     const {index:position,row}=item;if(position<next)continue;
     signal?.throwIfAborted();next=position+1;visited+=item.skipped??1;indexed+=item.indexed?(item.skipped??1):0;unindexed+=item.unindexed?(item.skipped??1):0;
     if(row&&!indexOnly){
     const index=position,role=row.is_system?'system':row.is_user?'user':'assistant';
     if(!options.role||options.role===role){
      const raw=String(row.mes??''),source=field==='prose'?cleanCopy(raw):field==='recap'?[...raw.matchAll(/<en(?:\s[^>]*)?>([\s\S]*?)<\/en\s*>/gi)].map(m=>m[1]).join('\n'):raw,mes=display(source),match=pattern.exec(mes);
      if(match){const pos=match.index,from=Math.max(0,pos-90),to=Math.min(mes.length,pos+match[0].length+130),prefix=pos>90?'…':'',snippet=prefix+mes.slice(from,to)+(to<mes.length?'…':'');const family=await lineage(story);hits.push({lineageId:family.lineageId,lineageTitle:family.lineageTitle,sharedKey:family.imported?importMessageKey(index,row):sharedMessageKey(item.refId,row,role),story:story.id,title:story.title,revision:story.revision,index,role,name:String(row.name??'').slice(0,200),snippet,highlight:{start:prefix.length+pos-from,length:match[0].length},lazy:!!story.lazy});}
     }
     }
     if(hits.length>=limit||Date.now()>=deadline||visited>=20000)return {hits,next:next<story.messages?cursor(i,next):cursor(i+1,0),visited,indexed,unindexed,totalMessages,totalChats,errors,warnings:data.warnings};
    }
   }catch(e){signal?.throwIfAborted();errors.push(readFailure(story,e,next));}
   if(Date.now()>=deadline)return {hits,next:cursor(i+1,0),visited,indexed,unindexed,totalMessages,totalChats,errors,warnings:data.warnings};
  }
  return {hits,next:null,visited,indexed,unindexed,totalMessages,totalChats,errors,warnings:data.warnings};
 }
 // Return each matching chat once, including imported archives, with resumable work.
 async function chatSearch(options={},signal){
  const query=normalize(options.query).trim();
  if(!query||query.length>500||typeof options.character!=='string'||!options.character)fail('Введи фразу и выбери персонажа');
  const pattern=new RegExp(Array.from(query,c=>'.*+?^$(){}[]|\\'.includes(c)?'\\'+c:c).join(''),'iu');
  signal?.throwIfAborted();const trash=options.trash==='1',data=await narrative.list({trash,signal}),lineage=importedLineages(data.stories,narrative,signal),sort=['custom','messages','created'].includes(options.sort)?options.sort:'recent',rows=await ordered(data.stories,{...(options.character==='assistant'?{kind:'assistant'}:{character:options.character,kind:'rp'}),sort},signal);
  if(!trash&&sort==='recent')rows.sort((a,b)=>Number(!!b.favorite)-Number(!!a.favorite));
  const nativeBranchParents=new Set(data.stories.filter(s=>s.parent?.message).map(s=>s.parent.id));
  const signature=createHash('sha256').update(JSON.stringify(['chat-search',query,options.character,trash,sort,rows.map(s=>[s.id,s.title,s.revision,s.messages,s.favorite])])).digest('hex');
  let at=0,start=0;
  if(options.cursor){let c;try{c=JSON.parse(Buffer.from(options.cursor,'base64url').toString('utf8'))}catch{fail('Некорректный курсор')}
   if(c.signature!==signature)fail('Библиотека изменилась. Начни поиск заново.',409);
   if(!Number.isSafeInteger(c.at)||c.at<0||c.at>=rows.length||!Number.isSafeInteger(c.start)||c.start<0||c.start>rows[c.at].messages)fail('Некорректный курсор');
   at=c.at;start=c.start;
  }
  const limit=Math.max(1,int(options.limit,24,24)),deadline=Date.now()+1500,hits=[],errors=[];let visited=0;
  const result=(i,next)=>({stories:hits,next:i<rows.length?Buffer.from(JSON.stringify({signature,at:i,start:next})).toString('base64url'):null,scanned:i,totalChats:rows.length,visited,errors,warnings:data.warnings});
  for(let i=at;i<rows.length;i++){
   signal?.throwIfAborted();const story=rows[i];let next=i===at?start:0;
   if(normalize(story.title).includes(query)){
    let preview=null;try{preview=chatExcerpt(await narrative.lastChatRow(story))}catch{}
    signal?.throwIfAborted();const family=await lineage(story);signal?.throwIfAborted();hits.push({...story,lineageId:family.lineageId,lineageTitle:family.lineageTitle,preview,match:{kind:'title'}});
   }else{
    try{
     for await(const item of index.rows(story,signal,next,query)){
      const {index,row}=item;if(index<next)continue;signal?.throwIfAborted();next=index+1;visited+=item.skipped??1;
      const mes=row?display(row.mes):'',match=row?pattern.exec(mes):null;
      if(match){
       const pos=match.index,from=Math.max(0,pos-90),to=Math.min(mes.length,pos+match[0].length+130),snippet=(from?'…':'')+mes.slice(from,to)+(to<mes.length?'…':'');
       const family=await lineage(story),identicalMatchKey=anonymousBranchMatchKey(story,family,index,row,nativeBranchParents);hits.push({...story,lineageId:family.lineageId,lineageTitle:family.lineageTitle,preview:{text:snippet},match:{kind:'content',index},...(identicalMatchKey?{identicalMatchKey}:{})});break;
      }
      if(Date.now()>=deadline||visited>=20000)return next<story.messages?result(i,next):result(i+1,0);
     }
    }catch(e){signal?.throwIfAborted();errors.push(readFailure(story,e,next))}
   }
   if(hits.length>=limit||Date.now()>=deadline||visited>=20000)return result(i+1,0);
  }
  return result(rows.length,0);
 }
 return {page,search,chatSearch,pauseBackground:background.pause,resumeBackground:background.resume,waitForBackground:background.waitForIdle,flushBackground:background.flushPending,closeBackground:background.close};
}
