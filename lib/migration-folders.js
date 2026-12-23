// Read-only local folder navigation. No file contents, hidden folders or symlink traversal.
import {homedir} from 'node:os';
import {lstat,realpath,opendir} from 'node:fs/promises';
import {resolve,dirname,join,relative,isAbsolute,basename,sep} from 'node:path';
import {LibraryError} from './library-store.js';
const exists=async p=>{try{return await lstat(p)}catch{return null}};
const inside=(root,p)=>{const r=relative(root,p);return !r||(!isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+sep))};
const safeDir=async p=>{const s=await exists(p);return !!s?.isDirectory()&&!s.isSymbolicLink()};
const kind=async p=>{
 if(await safeDir(join(p,'data')))return 'SillyTavern / data';
 if(await safeDir(join(p,'default-user')))return 'data / default-user';
 if(await safeDir(join(p,'chats'))&&await safeDir(join(p,'characters')))return 'Профиль SillyTavern';
 return '';
};
export async function migrationFolders({path='',project,home=homedir(),shared=true}={}){
 const roots=[];
 for(const [label,p] of [['Домашняя папка',home],['Рядом со Starlight',dirname(resolve(project||home))],...(shared?[['Общая память Android',join(home,'storage','shared')]]:[])]){
  try{const actual=await realpath(p);if(await safeDir(actual)&&!roots.some(x=>!relative(x.path,actual)))roots.push({label,path:actual})}catch{}
 }
 if(!roots.length)throw new LibraryError('Нет доступных папок');
 const shortcuts=[];
 for(const root of roots){
  for(const name of ['SillyTavern','sillytavern','SillyTavern-main','SillyTavern-release','SillyTavern-staging']){
   const p=join(root.path,name);if(!await safeDir(p))continue;
   const actual=await realpath(p);if(!inside(root.path,actual))continue;
   const k=await kind(actual);if(k&&!shortcuts.some(x=>!relative(x.path,actual)))shortcuts.push({name,path:actual,kind:k});
  }
 }
 if(typeof path!=='string'||path.length>4096)throw new LibraryError('Некорректный путь');
 const requested=path?resolve(path):roots[0].path;
 if(!roots.some(r=>inside(r.path,requested)))throw new LibraryError('Выбери папку из доступных областей');
 if(!await safeDir(requested))throw new LibraryError('Папка недоступна или является ссылкой');
 const current=await realpath(requested);
 if(relative(requested,current)||!roots.some(r=>inside(r.path,current)))throw new LibraryError('Переход по ссылкам не поддерживается');
 let entries=[],limited=false,visited=0;
 const dir=await opendir(current).catch(()=>{throw new LibraryError('Не удалось открыть папку')});
 for await(const e of dir){
  if(++visited>10000||entries.length>=300){limited=true;break}
  if(!e.isDirectory()||e.isSymbolicLink()||e.name.startsWith('.'))continue;
  const p=join(current,e.name);
  if(!await safeDir(p))continue;
  entries.push({name:e.name,path:p});
 }
 entries.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:'base'}));
 const parent=dirname(current);
 return {current,name:basename(current)||current,parent:parent!==current&&roots.some(r=>inside(r.path,parent))?parent:null,roots,shortcuts,entries,limited,kind:await kind(current)};
}
