import {mkdir,mkdtemp,open,rm} from 'node:fs/promises';
import {join,posix} from 'node:path';
import {LibraryError,MAX_BYTES} from './library-store.js';
import {pngCard} from './identity-store.js';
import {openZip} from './zip-reader.js';
const MAX_ZIP=8*1024**3,MAX_CARD=12*1024**2,MAX_TOTAL=24*1024**3;
const stem=s=>posix.basename(s).replace(/\.(?:jsonl|png|json)$/i,'').replace(/\.card$/i,'');
export const normalizedName=s=>String(s??'').normalize('NFKC').toLocaleLowerCase().replace(/\.card(?:\.png)?$/i,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const titleKey=s=>String(s??'').normalize('NFKC').trim().replace(/ · рабочая копия$/i,'').replace(/\.jsonl$/i,'').trim().toLocaleLowerCase();
const exactKeys=names=>[...new Set(names.map(normalizedName).filter(Boolean))];
function distance(a,b){let prev=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const row=[i];for(let j=1;j<=b.length;j++)row[j]=Math.min(row[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=row}return prev[b.length]}
export function matchCharacter(names,records){
 const keys=exactKeys(names),rows=records.map(r=>({r,keys:exactKeys(r.names)}));
 const exact=rows.filter(x=>x.keys.some(k=>keys.includes(k)));if(exact.length===1)return {record:exact[0].r};if(exact.length>1)return {ambiguous:true};
 // Conservative typo match only. Different titles/versions must not be silently merged.
 const near=rows.filter(x=>x.keys.some(a=>keys.some(b=>a.length>=8&&b.length>=8&&Math.abs(a.length-b.length)<=1&&a.split(' ').length===b.split(' ').length&&distance(a,b)<=1)));
 return near.length===1?{record:near[0].r,fuzzy:true}:near.length>1?{ambiguous:true}:{};
}
const cardName=payload=>payload?.data?.name??payload?.name;
async function readCard(zip,entry){const b=await zip.buffer(entry,MAX_CARD),payload=/\.png$/i.test(entry.name)?pngCard(b):JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));if(typeof cardName(payload)!=='string'||!cardName(payload).trim())throw Error('Not a card');return {payload,bytes:/\.png$/i.test(entry.name)?b:null}}
const issue=(report,path,error)=>{report.errors.push({path,error:error instanceof LibraryError?error.message:'Некорректный или неподдерживаемый файл'})};
export async function importArchive({root,library,identity,narrative,stream,progress=()=>{},signal}){
 const incoming=join(root,'incoming');await mkdir(incoming,{recursive:true});const stage=await mkdtemp(join(incoming,'zip-')),path=join(stage,'archive.zip');let zip,handle;
 const report={imported:0,duplicates:0,duplicateTitles:0,skippedTitles:[],existing:0,created:0,placeholders:0,ignoredCards:0,groups:[],errors:[]};
 try{
  handle=await open(path,'wx',0o600);let bytes=0;
  for await(const b of stream){signal?.throwIfAborted();bytes+=b.length;if(bytes>MAX_ZIP)throw new LibraryError('ZIP превышает 8 GiB',413);await handle.writeFile(b);progress({phase:'upload',bytes})}
  await handle.close();handle=null;zip=await openZip(path);
  const files=zip.entries.filter(e=>!e.name.split('/').some(s=>s==='__MACOSX'||s.startsWith('._')));
  const chats=files.filter(e=>/\.jsonl$/i.test(e.name)),cards=files.filter(e=>/\.(?:png|json)$/i.test(e.name));
  if(!chats.length)throw new LibraryError('В ZIP нет историй JSONL');
  if([...chats,...cards].reduce((n,e)=>n+e.bytes,0)>MAX_TOTAL)throw new LibraryError('Истории превышают 24 GiB в распакованном виде',413);
  const catalog=await identity.list();if(catalog.warnings)throw new LibraryError('Не все карточки доступны; импорт отменён',409);
  const existing=[];for(const x of catalog.items.filter(x=>x.kind==='character')){const record=await identity.get(x.id);existing.push({record,names:[record.name,stem(record.worldInfoIdentity?.filename??'')]})}
  // Only metadata is retained; source PNG buffers are released as we scan.
  const available=[];let scanned=0;
  for(const entry of cards){signal?.throwIfAborted();try{const {payload}=await readCard(zip,entry);available.push({entry,names:[stem(entry.name),cardName(payload)]})}catch{/* standalone images/settings are not cards; never import them */}progress({phase:'cards',done:++scanned,total:cards.length})}
  const active=await narrative.list(),trash=await narrative.list({trash:true});
  if(active.warnings||trash.warnings)throw new LibraryError('Не все истории доступны; проверка дублей невозможна',409);
  const titles=new Set([...active.stories,...trash.stories].map(s=>titleKey(s.title)).filter(Boolean));
  const known=await narrative.archiveSourceHashes(),groups=new Map(),usedCards=new Set();let done=0;
  for(const entry of chats){signal?.throwIfAborted();const folder=posix.dirname(entry.name),groupName=folder==='.'?stem(entry.name):stem(folder);
   try{
    const title=posix.basename(entry.name).replace(/\.jsonl$/i,'').slice(0,200)||'История';
    if(titles.has(titleKey(title))){report.duplicates++;report.duplicateTitles++;report.skippedTitles.push({path:entry.name,title});continue}
    const original=await library.importStream(zip.stream(entry,MAX_BYTES),posix.basename(entry.name));
    if(known.has(original.entry.id)){report.duplicates++;continue}
    const headerName=original.entry.character,groupKey=folder==='.'?normalizedName(headerName||groupName):folder;
    let group=groups.get(groupKey);
    if(!group){
     // Folder matches a filename first; metadata names help with renamed/random PNGs.
     const byFile=available.filter(c=>normalizedName(stem(c.entry.name))===normalizedName(groupName));
     const cardMatch=byFile.length===1?{record:byFile[0]}:matchCharacter([groupName,headerName],available);
     const card=cardMatch.record;const folderMatch=matchCharacter([groupName],existing);const match=folderMatch.record||folderMatch.ambiguous?folderMatch:matchCharacter([headerName,...(card?.names??[])],existing);
     let target=match.record?.record,action='existing',warning='';
     if(match.ambiguous||cardMatch.ambiguous)warning='Неоднозначное имя — проверь вручную';
     if(!target){action='placeholder';if(card){try{const {payload,bytes}=await readCard(zip,card.entry),portrait=bytes?(await identity.upload(bytes)).hash:null;
       target=await identity.save({kind:'character',payload,portrait,worldInfoIdentity:{filename:posix.basename(card.entry.name),tagIds:null}});usedCards.add(card.entry.name);action='created';
      }catch(e){warning='Карточка не прошла проверку: '+(e instanceof LibraryError?e.message:'некорректные данные')}}
      if(!target)target=await identity.save({kind:'character',name:(headerName||groupName||'Imported character').slice(0,200)});
      existing.push({record:target,names:[target.name,groupName,...(card?.names??[])]});
     }else if(card)usedCards.add(card.entry.name);
     report[action==='placeholder'?'placeholders':action]++;
     group={target,summary:{folder,name:target.name,action,count:0,warning}};groups.set(groupKey,group);report.groups.push(group.summary);
    }
    await narrative.registerArchiveStory(original.entry,title,{character:group.target.id});
    known.add(original.entry.id);report.imported++;group.summary.count++;
   }catch(e){issue(report,entry.name,e)}finally{progress({phase:'chats',done:++done,total:chats.length,imported:report.imported,duplicates:report.duplicates,errors:report.errors.length})}
  }
  report.ignoredCards=available.length-usedCards.size;return report;
 }finally{await handle?.close().catch(()=>{});await zip?.close().catch(()=>{});await rm(stage,{recursive:true,force:true})}
}
