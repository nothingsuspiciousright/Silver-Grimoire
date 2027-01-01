import test from 'node:test';
import assert from 'node:assert/strict';

// Exercise the real updater and delayed loader with a minimal dialog DOM.
// The document deliberately stays alive when reload() is requested, just as
// it does while a mobile browser waits for the next document response.
test('successful updater keeps cover until document navigation; one-shot startup handoff; stalled reload cannot reapply',async t=>{
 const old={document:globalThis.document,window:globalThis.window,sessionStorage:globalThis.sessionStorage,confirm:globalThis.confirm,fetch:globalThis.fetch,setTimeout:globalThis.setTimeout};
 const nodes=new Map(),storage=new Map();function element(tag){return {tagName:tag,dataset:{},children:[],textContent:'',open:false,disabled:false,append(...xs){this.children.push(...xs)},remove(){},setAttribute(){},addEventListener(){},querySelector(id){return nodes.get(id)}}}
 for(const name of ['#loading-title','#loading-detail','#loading-progress'])nodes.set(name,element('element'));
 const cover=element('dialog');let closed=0,reloads=0,applies=0,applied=false,fallback;cover.showModal=()=>{cover.open=true};cover.close=()=>{cover.open=false;closed++};
 globalThis.document={getElementById:id=>id==='starlight-loading'?cover:null,createElement:element};globalThis.window={location:{reload(){reloads++}}};globalThis.confirm=()=>true;
 globalThis.sessionStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 globalThis.setTimeout=(fn,ms,...args)=>{if(ms===20000){fallback=fn;return 1}return old.setTimeout(fn,ms,...args)};
 globalThis.fetch=async path=>{const name=path.split('/').at(-1);let json;
  if(name==='status')json={version:'fixture',runningCommit:(applied?'b':'a').repeat(40),instance:applied?'new-instance':'old-instance',supervised:true,updating:false};
  else if(name==='check')json={version:'fixture',branch:'test',head:'a'.repeat(40),target:'b'.repeat(40),available:true,behind:1,supervised:true};
  else if(name==='apply'){applied=true;applies++;json={instance:'old-instance',restarting:true}}else throw Error(path);
  return {ok:true,json:async()=>json};
 };
 t.after(()=>{for(const [k,v] of Object.entries(old))if(v===undefined)delete globalThis[k];else globalThis[k]=v});
 const {mountUpdater,rememberUpdaterHandoff,consumeUpdaterHandoff}=await import('../public/updater.js');const host=element('main');mountUpdater(host);const card=host.children[0],bar=card.children[2],[check,apply]=bar.children;
 await Promise.resolve();await Promise.resolve();await Promise.resolve();assert.match(card.children[1].textContent,/aaaaaaa/);
 await check.onclick();assert.equal(apply.disabled,false);await apply.onclick();
 assert.equal(applies,1);assert.equal(reloads,1);assert.equal(cover.open,true,'old document remains covered during asynchronous reload');assert.equal(closed,0,'success must not close the loader in finally');assert.equal(check.disabled,true);assert.equal(apply.disabled,true);assert.match(nodes.get('#loading-detail').textContent,/Обновлено/);
 assert.equal(consumeUpdaterHandoff('new-instance'),true);assert.equal(consumeUpdaterHandoff('new-instance'),false);rememberUpdaterHandoff('one');assert.equal(consumeUpdaterHandoff('other'),false);assert.equal(consumeUpdaterHandoff('one'),false);
 fallback();assert.equal(cover.open,false);assert.equal(apply.textContent,'Перезагрузить страницу');assert.equal(apply.disabled,false);assert.equal(check.disabled,true);apply.onclick();assert.equal(reloads,2);assert.equal(applies,1);
});

test('updater shows startup commit without pressing check and distinguishes a later on-disk revision',async()=>{
 const {updaterVersionText}=await import('../public/updater.js'),v={version:'0.5.0-beta.1',runningCommit:'a'.repeat(40)};
 assert.equal(updaterVersionText(v),'Версия 0.5.0-beta.1 · aaaaaaa');
 assert.equal(updaterVersionText({...v,branch:'dev',head:v.runningCommit}),'Версия 0.5.0-beta.1 · dev · aaaaaaa');
 assert.match(updaterVersionText({...v,branch:'dev',head:'b'.repeat(40)}),/aaaaaaa · на диске bbbbbbb$/);
 assert.match(updaterVersionText({version:v.version,head:'b'.repeat(40)}),/коммит неизвестен · на диске bbbbbbb$/);
 assert.doesNotMatch(updaterVersionText({version:v.version,runningCommit:'arbitrary'}),/arbitrary/);
});
