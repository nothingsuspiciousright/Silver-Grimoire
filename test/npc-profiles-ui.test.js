import test from 'node:test';
import assert from 'node:assert/strict';
import {mountNpcProfiles} from '../public/npc-profiles.js';

// Minimal DOM for pagination/visibility/escaping behavior. A separate browser
// smoke test verifies the actual route, details controls and mobile geometry.
class Element {
 constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.dataset={};this.listeners=new Map();this.attributes={};this.className='';this._text='';this.hidden=false;this.open=false;this.classList={add:v=>this.className+=(this.className?' ':'')+v};}
 get isConnected(){return !!this.connected||!!this.parentElement?.isConnected}
 set textContent(v){this._text=String(v);this.children=[]}
 get textContent(){return this._text+this.children.map(v=>v.textContent).join('')}
 append(...nodes){for(const n of nodes){if(n.tagName==='#fragment'){this.append(...n.children);n.children=[];continue}n.parentElement=this;this.children.push(n)}}
 remove(){if(this.parentElement){this.parentElement.children=this.parentElement.children.filter(x=>x!==this);this.parentElement=null}}
 querySelector(q){if(q===':scope > summary')return this.children.find(x=>x.tagName==='summary')??null;return this.all(n=>n.tagName===q)[0]??null}
 all(fn){return this.children.flatMap(n=>[...(fn(n)?[n]:[]),...n.all(fn)])}
 setAttribute(k,v){this.attributes[k]=v}
 addEventListener(k,fn){if(!this.listeners.has(k))this.listeners.set(k,new Set());this.listeners.get(k).add(fn)}
 removeEventListener(k,fn){this.listeners.get(k)?.delete(fn)}
 emit(k){for(const fn of [...(this.listeners.get(k)??[])])fn()}
 expand(){this.open=true;this.emit('toggle')}
}
function documentFixture(){const doc={createElement:tag=>new Element(tag,doc),createDocumentFragment:()=>new Element('#fragment',doc)};const host=doc.createElement('div');host.connected=true;return {doc,host}}
const wait=()=>new Promise(r=>setImmediate(r));
const byClass=(host,cls)=>host.all(n=>n.className.split(' ').includes(cls));
const records=Array.from({length:42},(_,i)=>({id:'p'+i,name:'Character '+i,origin:i===0?'canon':'unknown',facets:i===0?[
 {facet:'appearance',text:'Silver coat',status:'current',hidden:false,message:13,quote:'Exact public quote.'},
 {facet:'appearance',text:'Old uniform',status:'historical',hidden:true,knows:['Alma'],message:5,quote:'Exact past quote.'},
 {facet:'preferences',text:'Possibly likes tea',status:'unreviewed',hidden:true,knows:['Rin'],message:15,quote:'<script>literal text</script>'},
 {facet:'condition',text:'Unresolved detail',status:'uncertain',hidden:true,knows:[],message:20}
 ]:[],count:i===0?4:0}));
function response(offset){return {story:'s',revision:1,collection:'npcProfiles',count:42,offset,records:records.slice(offset,offset+40),next:offset===0?40:null}}
test('Personae: lazy pages, source-bound facets, statuses and author-only permissions',async()=>{
 const {doc,host}=documentFixture();globalThis.document=doc;
 const calls=[],sources=[];
 const panel=mountNpcProfiles(host,{story:'s',revision:1,npcProfilesCount:42},{read:async n=>{calls.push(n);return response(n)},onSource:n=>sources.push(n)});
 assert.deepEqual(calls,[]);assert.equal(byClass(panel,'npc-profile-card').length,0);
 panel.expand();await wait();assert.deepEqual(calls,[0]);assert.equal(byClass(panel,'npc-profile-card').length,40);
 const first=byClass(panel,'npc-profile-card')[0];assert(!first.textContent.includes('Silver coat'));
 first.expand();assert.match(first.textContent,/Текущее подтверждённое/);assert.match(first.textContent,/История/);
 assert.match(first.textContent,/Знающие на момент источника: Alma/);
 assert.match(first.textContent,/Заявленные знающие \(не проверено\): Rin/);assert.match(first.textContent,/Круг знающих не подтверждён/);
 const proof=byClass(first,'npc-profile-proof')[2];assert(!proof.textContent.includes('<script>'));
 proof.expand();assert.equal(byClass(proof,'npc-profile-quote')[0].textContent,'<script>literal text</script>');
 byClass(proof,'npc-profile-jump')[0].onclick();assert.deepEqual(sources,[15]);
 panel.all(n=>n.tagName==='button'&&n.textContent==='Показать ещё 2')[0].onclick();await wait();
 assert.equal(byClass(panel,'npc-profile-card').length,42);assert.deepEqual(calls,[0,40]);
 delete globalThis.document;
});
test('Personae: unknown count fetches first page once; stale or wrong revision never renders',async()=>{
 const {doc,host}=documentFixture();globalThis.document=doc;const calls=[];
 const panel=mountNpcProfiles(host,{story:'s',revision:1},{read:async n=>{calls.push(n);return response(n)}});
 panel.expand();await wait();await wait();assert.deepEqual(calls,[0]);assert.equal(byClass(panel,'npc-profile-card').length,40);
 let resolve;const stale=mountNpcProfiles(host,{story:'s',revision:1,npcProfilesCount:42},{read:()=>new Promise(r=>resolve=r)});
 stale.expand();stale.remove();resolve(response(0));await wait();assert.equal(byClass(stale,'npc-profile-card').length,0);
 const wrong=mountNpcProfiles(host,{story:'s',revision:1,npcProfilesCount:42},{read:async()=>({...response(0),revision:2})});
 wrong.expand();await wait();assert.equal(byClass(wrong,'npc-profile-card').length,0);assert.match(wrong.textContent,/Страница не загружена/);
 delete globalThis.document;
});
