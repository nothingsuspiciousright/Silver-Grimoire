import {createCatalogSummaryCache} from './catalog-summary-cache.js';
import {randomUUID,createHash} from 'node:crypto';
import {mkdir,readFile,readdir,open,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {LibraryError} from './library-store.js';
const uid=()=>randomUUID().replaceAll('-','');
const idOK=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
const hashOK=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const fail=(s,status=400)=>{throw new LibraryError(s,status)};
const kinds=['character','persona','lorebook'];
const str=(v,max=100000)=>{if(typeof v!=='string'||v.length>max)fail('Некорректное текстовое поле');return v};
const name=v=>{const s=str(v,200).trim();if(!s)fail('Введите название');return s};
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const ver=n=>String(n).padStart(10,'0')+'.json';
async function publish(path,data){const tmp=path+'.'+uid()+'.tmp';try{const h=await open(tmp,'wx',0o600);try{await h.writeFile(data);await h.sync()}finally{await h.close()}await rename(tmp,path)}finally{await rm(tmp,{force:true})}}
export function imageType(b){
 if(b.length>=24&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&b.toString('ascii',12,16)==='IHDR'){const w=b.readUInt32BE(16),h=b.readUInt32BE(20);if(w&&h&&w<=8192&&h<=8192&&w*h<=32000000)return 'image/png'}
 if(b.length>4&&b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
 if(b.length>=16&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')return 'image/webp';
 fail('Поддерживаются PNG, JPEG, WebP');
}
export function pngCard(b){
 if(imageType(b)!=='image/png')fail('Карточка должна быть PNG');
 const found={};let p=8;
 while(p+12<=b.length){const n=b.readUInt32BE(p),type=b.toString('ascii',p+4,p+8);if(n>b.length-p-12)fail('Повреждён PNG');
  if(type==='tEXt'){const chunk=b.subarray(p+8,p+8+n),z=chunk.indexOf(0);if(z>=0){const key=chunk.subarray(0,z).toString('ascii');if(['chara','ccv3'].includes(key)){if(n>6*1024*1024)fail('Слишком большая карточка');found[key]=chunk.subarray(z+1).toString('ascii')}}}
  p+=n+12;if(type==='IEND')break;
 }
 const payload=found.ccv3||found.chara;if(!payload)fail('PNG не содержит tEXt chara/ccv3');
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.from(payload,'base64')))}catch{fail('Некорректные данные карточки')}
}
export function createIdentity(root){
 const base=join(root,'identity'),assets=join(root,'assets'),queues=new Map();
 async function init(){await mkdir(base,{recursive:true});await mkdir(assets,{recursive:true})}
 async function latestFile(id){if(!idOK(id))fail('Запись не найдена',404);let files;try{files=(await readdir(join(base,id))).filter(x=>/^\d{10}\.json$/.test(x)).sort()}catch(e){if(e.code==='ENOENT')fail('Запись не найдена',404);throw e}
  if(!files.length)fail('Запись не найдена',404);return files.at(-1)}
 async function readRecord(id,file){const v=JSON.parse(await readFile(join(base,id,file),'utf8'));if(v.id!==id||v.revision!==Number(file.slice(0,10))||!kinds.includes(v.kind))throw Error('Invalid identity record');return v}
 async function get(id){return readRecord(id,await latestFile(id))}
 async function asset(hash){if(!hashOK(hash))fail('Изображение не найдено',404);let b;try{b=await readFile(join(assets,hash+'.bin'))}catch(e){if(e.code==='ENOENT')fail('Изображение не найдено',404);throw e}if(createHash('sha256').update(b).digest('hex')!==hash)throw Error('Asset checksum mismatch');return {bytes:b,type:imageType(b)}}
 async function upload(b){if(!Buffer.isBuffer(b)||b.length>12*1024*1024)fail('Лимит изображения 12 MiB',413);const type=imageType(b);await init();const hash=createHash('sha256').update(b).digest('hex');const path=join(assets,hash+'.bin');try{const old=await readFile(path);if(!old.equals(b))throw Error('Asset checksum mismatch')}catch(e){if(e.code!=='ENOENT')throw e;await publish(path,b)}return {hash,type}}
 function cardData(v){if(!object(v))fail('Некорректная карточка');if(v.spec&& !['chara_card_v2','chara_card_v3'].includes(v.spec))fail('Неизвестный формат карточки');const d=object(v.data)?v.data:v;name(d.name);for(const k of ['description','personality','scenario','first_mes','mes_example','system_prompt','post_history_instructions','creator_notes'])if(d[k]!==undefined)str(d[k]);if(d.alternate_greetings!==undefined&&(!Array.isArray(d.alternate_greetings)||d.alternate_greetings.length>100||d.alternate_greetings.some(s=>typeof s!=='string'||s.length>100000)))fail('Некорректные приветствия');return d}
 function loreData(v){if(!object(v)||!(Array.isArray(v.entries)||object(v.entries)))fail('Лорбук должен содержать entries');const e=Object.values(v.entries);if(e.length>5000||e.some(x=>!object(x)))fail('Некорректные записи лорбука');return v}
 function normal(kind,body,old){
  if(!kinds.includes(kind))fail('Unknown kind');
  if(kind==='character'){const payload=body.payload??old?.payload??{spec:'chara_card_v2',spec_version:'2.0',data:{name:body.name||'Character',description:'',personality:'',scenario:'',first_mes:'',mes_example:'',alternate_greetings:[]}};const d=cardData(payload);return {name:name(d.name),payload}}
  if(kind==='lorebook'){const payload=loreData(body.payload??old?.payload??{entries:{}});return {name:name(body.name??old?.name??payload.name??'Lorebook'),payload}}
  const facets=body.facets??old?.facets??[];if(!Array.isArray(facets)||facets.length>100)fail('До 100 вариантов');
  const ids=new Set();const fs=facets.map(f=>{if(!object(f))fail('Некорректный вариант');const id=f.id??uid();if(!idOK(id)||ids.has(id))fail('Некорректный ID варианта');ids.add(id);
   const previous=old?.facets?.find(x=>x.id===id),portrait=f.portrait===undefined?previous?.portrait??null:f.portrait;
   const variants=f.portraitVariants??previous?.portraitVariants??[];
   if((portrait!==null&&!hashOK(portrait))||!Array.isArray(variants)||variants.length>40||variants.some(h=>!hashOK(h)))fail('Некорректный гардероб Facet');
   const wardrobe=[...new Set(variants)].filter(h=>h!==portrait);
   if(previous?.portrait&&previous.portrait!==portrait&&!wardrobe.includes(previous.portrait))wardrobe.push(previous.portrait);
   if(wardrobe.length>40)fail('До 40 дополнительных портретов Facet');
   return {id,name:name(f.name),description:str(f.description??''),...(portrait||wardrobe.length?{portrait,portraitVariants:wardrobe}:{})}
  });
  if(old?.facets?.some(f=>!ids.has(f.id)))fail('Удаление существующих Facets пока отключено, чтобы сохранить ссылки историй',409);
  return {name:name(body.name??old?.name??'Persona'),description:str(body.description??old?.description??''),...(body.shortTitle!==undefined||old?.shortTitle!==undefined?{shortTitle:str(body.shortTitle??old?.shortTitle??'',1000)}:{}),facets:fs}
 }
 async function save(body,id=null,demoKey=null,lifecycle=null){
  await init();if(!object(body))fail('Invalid body');if(id&&!idOK(id))fail('Запись не найдена',404);
  const key=id||uid(),prior=queues.get(key)||Promise.resolve();
  const work=prior.catch(()=>{}).then(async()=>{const old=id?await get(id):null;if(old&&body.revision!==old.revision)fail('Запись изменилась. Откройте заново.',409);
   if(lifecycle!==null){if(!old||!['character','persona'].includes(old.kind)||typeof lifecycle!=='boolean')fail('Некорректная операция с корзиной');if(!!old.deleted===lifecycle)return old;const v={...old,deleted:lifecycle,revision:old.revision+1,updatedAt:new Date().toISOString()};await publish(join(base,key,ver(v.revision)),JSON.stringify(v));return v}
   // A favorite toggle changes catalog metadata, not the card's edit date.
   // Preserve all other fields and the optimistic revision contract.
   if(old?.kind==='character'&&Object.hasOwn(body,'favorite')&&Object.keys(body).every(k=>k==='revision'||k==='favorite')){
    if(typeof body.favorite!=='boolean')fail('Некорректное избранное');
    if(!!old.favorite===body.favorite)return old;
    const v={...old,favorite:body.favorite,revision:old.revision+1};await publish(join(base,key,ver(v.revision)),JSON.stringify(v));return v;
   }
   const kind=old?.kind??body.kind,fields=normal(kind,body,old);
   if(kind==='lorebook')fields.global=body.global===undefined?old?.global===true:body.global===true;
   if(kind==='character'){
    if(body.regexAllowed!==undefined&&typeof body.regexAllowed!=='boolean')fail('Invalid character regex permission');fields.regexAllowed=body.regexAllowed??old?.regexAllowed??false;
    if(body.favorite!==undefined&&typeof body.favorite!=='boolean')fail('Некорректное избранное');fields.favorite=body.favorite??old?.favorite??false;
    const links=body.worldInfoBooks??old?.worldInfoBooks??[];if(!Array.isArray(links)||links.length>100)fail('Invalid character lorebook links');
    for(const id of new Set(links))if((await get(id)).kind!=='lorebook')fail('Invalid character lorebook');fields.worldInfoBooks=[...new Set(links)];
    const meta=body.worldInfoIdentity??old?.worldInfoIdentity;if(meta!==undefined){if(!object(meta)||typeof meta.filename!=='string'||meta.filename.length>512||meta.tagIds!==null&&(!Array.isArray(meta.tagIds)||meta.tagIds.length>200||meta.tagIds.some(x=>typeof x!=='string'||x.length>200)))fail('Invalid World Info identity mapping');fields.worldInfoIdentity={filename:meta.filename.trim(),tagIds:meta.tagIds===null?null:[...new Set(meta.tagIds.map(x=>x.trim()).filter(Boolean))]};}
   }
   const portrait=body.portrait===undefined?old?.portrait??null:body.portrait,gallery=body.gallery??old?.gallery??[];
   if(!Array.isArray(gallery)||gallery.length>40||gallery.some(h=>!hashOK(h))||(portrait!==null&&!hashOK(portrait)))fail('Некорректные изображения');
   if(kind==='persona'){
    const links=body.worldInfoBooks??old?.worldInfoBooks??[];if(!Array.isArray(links)||links.length>100)fail('Invalid persona lorebook links');for(const id of new Set(links))if((await get(id)).kind!=='lorebook')fail('Invalid persona lorebook');fields.worldInfoBooks=[...new Set(links)];
   }
   if(kind==='persona'||kind==='character'){
    const variants=body.portraitVariants??old?.portraitVariants??[];
    if(!Array.isArray(variants)||variants.length>40||variants.some(h=>!hashOK(h)))fail('До 40 дополнительных портретов');
    fields.portraitVariants=[...new Set(variants)].filter(h=>h!==portrait);
    // Replacing an active portrait never silently loses the previous outfit.
    if(old?.portrait&&old.portrait!==portrait&&portrait!==null&&!fields.portraitVariants.includes(old.portrait))fields.portraitVariants.push(old.portrait);
    if(fields.portraitVariants.length>40)fail('До 40 дополнительных портретов');
   }
   for(const h of new Set([portrait,...gallery,...(fields.portraitVariants??[]),...(fields.facets??[]).flatMap(f=>[f.portrait,...(f.portraitVariants??[])])].filter(Boolean)))await asset(h);
   const v={schema:1,id:key,revision:old?old.revision+1:0,kind,demoKey:old?.demoKey??demoKey,...(old?.deleted?{deleted:true}:{}),...fields,portrait,gallery:[...new Set(gallery)],updatedAt:new Date().toISOString()};
   const data=JSON.stringify(v);if(Buffer.byteLength(data)>8*1024*1024)fail('Лимит записи 8 MiB',413);
   if(!old)await mkdir(join(base,key));await publish(join(base,key,ver(v.revision)),data);return v;
  });queues.set(key,work);try{return await work}finally{if(queues.get(key)===work)queues.delete(key)}
 }
 const tokens=s=>s?.trim()?Math.ceil(Buffer.byteLength(s,'utf8')/3)+6:0;
 // Only list metadata is cached, never full descriptions or card payloads.
 const summaries=new Map(),diskSummaries=createCatalogSummaryCache(join(root,'identity-list-cache.json'));
 const summarize=v=>({id:v.id,kind:v.kind,demoKey:v.demoKey??null,name:v.name,...(v.kind==='persona'?{shortTitle:v.shortTitle??'',estimatedTokens:tokens(v.description)}:{}),revision:v.revision,updatedAt:v.updatedAt,favorite:v.favorite===true,portrait:v.portrait,gallery:v.gallery,portraitVariants:v.portraitVariants??[],global:v.global===true,facets:v.facets?.map(f=>({id:f.id,name:f.name,estimatedTokens:tokens(f.description),portrait:f.portrait??null,portraitVariants:f.portraitVariants??[]}))??[]});
 async function listRecord(id){
  const file=await latestFile(id),cached=summaries.get(id);
  if(cached?.file===file){summaries.delete(id);summaries.set(id,cached);return cached}
  const entry=await diskSummaries.get(id,file,join(base,id,file),async()=>{const v=await readRecord(id,file);return {file,deleted:!!v.deleted,item:summarize(v)}});
  summaries.delete(id);summaries.set(id,entry);
  if(summaries.size>20000)summaries.delete(summaries.keys().next().value);
  return entry;
 }
 async function list({trash=false}={}){
  await init();const items=[];let warnings=0;
  const ids=(await readdir(base)).filter(idOK),present=new Set(ids);
  for(const id of summaries.keys())if(!present.has(id))summaries.delete(id);
  for(let i=0;i<ids.length;i+=8){
   const results=await Promise.allSettled(ids.slice(i,i+8).map(listRecord));
   for(const r of results){if(r.status==='rejected'){warnings++;continue}if(r.value.deleted===trash)items.push(structuredClone(r.value.item))}
  }
  await diskSummaries.flush(present);
  return {items:items.sort((a,b)=>a.name.localeCompare(b.name)),warnings};
 }

 async function bulk(body){
  if(!object(body)||!['delete','restore'].includes(body.op)||!Array.isArray(body.items)||!body.items.length||body.items.length>500)fail('Выбери от 1 до 500 записей');
  const ids=new Set();for(const x of body.items){if(!idOK(x?.id)||!Number.isInteger(x.revision)||ids.has(x.id))fail('Некорректный список записей');ids.add(x.id)}
  const records=await Promise.all(body.items.map(x=>get(x.id)));
  for(const [i,r] of records.entries())if(!['character','persona'].includes(r.kind)||r.revision!==body.items[i].revision)fail('Записи изменились. Обнови список.',409);
  const results=[];for(const x of body.items){try{const v=await save({revision:x.revision},x.id,null,body.op==='delete');results.push({id:x.id,ok:true,revision:v.revision})}catch(e){results.push({id:x.id,ok:false,error:e instanceof LibraryError?e.message:'Ошибка записи'})}}
  return {results};
 }
 // Import only display titles from an explicitly selected ST settings file, matched by original avatar ID.
 async function restorePersonaTitles(body){
  if(!object(body)||!Array.isArray(body.titles)||body.titles.length>20000)fail('Некорректный список подписей');
  const titles=new Map();for(const x of body.titles){if(typeof x?.avatar!=='string'||x.avatar.length>512||typeof x.title!=='string'||x.title.length>1000||titles.has(x.avatar))fail('Некорректная подпись');titles.set(x.avatar,x.title)}
  let map;try{map=JSON.parse(await readFile(join(root,'migration-map.json'),'utf8'))}catch(e){if(e.code==='ENOENT')fail('В этой библиотеке нет карты миграции',409);throw e}
  if(map.schema!==1||!Array.isArray(map.entries))fail('Некорректная карта миграции',409);
  const candidates=map.entries.filter(x=>x.kind==='persona'&&idOK(x.id)&&titles.get(x.avatar)?.trim()),counts=new Map();for(const x of candidates)counts.set(x.id,(counts.get(x.id)||0)+1);
  let restored=0,skipped=0;for(const x of candidates){try{const v=await get(x.id);if(counts.get(x.id)!==1||v.kind!=='persona'||v.deleted||Object.hasOwn(v,'shortTitle')){skipped++;continue}await save({revision:v.revision,shortTitle:titles.get(x.avatar)},v.id);restored++}catch{skipped++}}
  return {restored,skipped}
 }
 // The built-in Assistant shares one profile across its conversations. No RP identity.
 const assistantPath=join(root,'assistant-profile.json');
 async function assistant(){
  try{const v=JSON.parse(await readFile(assistantPath,'utf8'));if(v.schema!==1||!Number.isInteger(v.revision)||typeof v.definitions!=='string'||(v.portrait!==null&&!hashOK(v.portrait)))throw Error('Invalid Assistant profile');return {...v,id:'assistant',name:'Assistant'}}
  catch(e){if(e.code!=='ENOENT')throw e;return {id:'assistant',name:'Assistant',schema:1,revision:0,definitions:'',portrait:null}}
 }
 async function saveAssistant(body){
  if(!object(body)||Object.keys(body).some(k=>!['revision','definitions','portrait'].includes(k)))fail('Некорректный профиль Assistant');
  const prior=queues.get('assistant')||Promise.resolve(),task=prior.catch(()=>{}).then(async()=>{
   await init();const old=await assistant();if(old.revision!==body.revision)fail('Профиль изменился. Открой заново.',409);
   const portrait=body.portrait===undefined?old.portrait:body.portrait,definitions=str(body.definitions??old.definitions);
   if(portrait!==null){if(!hashOK(portrait))fail('Некорректный портрет');await asset(portrait)}
   const v={schema:1,revision:old.revision+1,definitions,portrait};await publish(assistantPath,JSON.stringify(v));return {...v,id:'assistant',name:'Assistant'};
  });queues.set('assistant',task);try{return await task}finally{if(queues.get('assistant')===task)queues.delete('assistant')}
 }
 async function binding(b,old={}){
  if(!object(b))fail('Invalid identity binding');
  const character=b.character??null,persona=b.persona??null,facet=b.facet??null,lorebooks=b.lorebooks??[],locked=b.locked===true,media=b.media??[];
  if(old.locked&&(persona!==old.persona||facet!==old.facet)&&(b.unlock!==true||locked))fail('Персона закреплена. Сначала снимите блокировку.',409);
  if(character){const c=await get(character);if(c.kind!=='character'||c.deleted&&character!==old.character)fail('Некорректный или удалённый персонаж')}
  if(persona){const p=await get(persona);if(p.kind!=='persona'||p.deleted&&persona!==old.persona||(facet&&!p.facets.some(f=>f.id===facet)))fail('Некорректная персона или Facet')}else if(facet)fail('Facet без персоны');
  if(!Array.isArray(lorebooks)||lorebooks.length>100||!Array.isArray(media)||media.length>40)fail('Некорректные ссылки');
  for(const id of new Set(lorebooks))if((await get(id)).kind!=='lorebook')fail('Некорректный лорбук');
  for(const h of new Set(media))await asset(h);
  return {character,persona,facet,lorebooks:[...new Set(lorebooks)],locked,media:[...new Set(media)]};
 }
 // Resolve scopes once; global wins duplicate scope, then character, persona and chat.
 // Embedded card entries use their own namespace and retain their original JSON.
 async function worldInfo(binding={}){
  const [character,persona,catalog]=await Promise.all([binding.character?get(binding.character):null,binding.persona?get(binding.persona):null,list()]);
  if(catalog.warnings)fail('World Info scope cannot verify all local identity records',409);
  const scopes=new Map();
  for(const item of catalog.items)if(item.kind==='lorebook'&&item.global)scopes.set(item.id,'global');
  for(const id of character?.worldInfoBooks??[])if(!scopes.has(id))scopes.set(id,'character');
  for(const id of persona?.worldInfoBooks??[])if(!scopes.has(id))scopes.set(id,'persona');
  for(const id of binding.lorebooks??[])if(!scopes.has(id))scopes.set(id,'chat');
  if(scopes.size>100)fail('Too many active World Info books (100 maximum)',413);
  const books=await Promise.all([...scopes].map(async([id,scope])=>{const b=await get(id);if(b.kind!=='lorebook')fail('Invalid World Info scope');return {...b,scope}}));
  const card=character?.payload?.data??character?.payload,embedded=card?.character_book;
  if(embedded?.entries)books.push({id:'embedded:'+character.id,revision:character.revision,scope:'embedded',payload:{entries:embedded.entries}});
  return {character,persona,books};
 }
 return {get,list,save,assistant,saveAssistant,bulk,restorePersonaTitles,upload,asset,binding,worldInfo};
}
