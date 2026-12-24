import test from 'node:test';
import assert from 'node:assert/strict';
import {createStatusBanner} from '../public/status-banner.js';
function setup(){
 let now=0,id=0;const timers=new Map(),classes=new Set(['quiet-status']);
 const node={textContent:'initial',classList:{contains:k=>classes.has(k),toggle(k,v){if(v)classes.add(k);else classes.delete(k)}}};
 const banner=createStatusBanner(node,{schedule:(fn,ms)=>{const key=++id;timers.set(key,{at:now+ms,fn});return key},cancel:key=>timers.delete(key)});
 const advance=ms=>{now+=ms;for(const [id,v] of [...timers])if(v.at<=now&&timers.delete(id))v.fn()};
 return {banner,node,advance,quiet:()=>classes.has('quiet-status')};
}
test('generation-owned progress stays while active and disappears immediately when settled',()=>{
 const {banner,node,advance,quiet}=setup(),old={},next={};
 banner.show('Stopping…',{owner:old,ttl:null});advance(60000);assert.equal(node.textContent,'Stopping…');
 banner.clear(old);assert.equal(node.textContent,'');assert.equal(quiet(),true);
 banner.show('Another generation…',{owner:next,ttl:null});assert.equal(banner.clear(old),false);assert.equal(node.textContent,'Another generation…');
 banner.clear(next);assert.equal(quiet(),true);
});
test('ordinary notices expire and an older timer does not hide a new message',()=>{
 const {banner,node,advance,quiet}=setup();
 banner.show('first');advance(4000);banner.show('second',{ttl:12000});advance(4000);assert.equal(node.textContent,'second');
 advance(8000);assert.equal(node.textContent,'');assert.equal(quiet(),true);
});
test('copy overlay cannot resurrect completed progress or timed-out notices',()=>{
 const {banner,node,advance,quiet}=setup(),owner={};
 banner.show('Stopping…',{owner,ttl:null});banner.copy('Copied');banner.clear(owner);assert.equal(node.textContent,'Copied');
 advance(5000);assert.equal(node.textContent,'');assert.equal(quiet(),true);
 banner.show('brief',{ttl:1000});banner.copy('Copied again');advance(1000);assert.equal(node.textContent,'Copied again');advance(4000);assert.equal(node.textContent,'');
 banner.copy('Third');banner.show('A new error',{ttl:12000});advance(5000);assert.equal(node.textContent,'A new error');
});
test('reader indexing progress can update only its own quiet diagnostic',()=>{
 const {banner,node,quiet}=setup(),reader={};
 banner.show('Indexing',{owner:reader,ttl:null});banner.owned(reader,'indexed',{quiet:true});
 assert.equal(quiet(),true);banner.append(reader,' · first text');assert.equal(node.textContent,'indexed · first text');
 banner.show('New notice');assert.equal(banner.append(reader,' stale'),false);assert.equal(banner.owned(reader,'stale'),false);assert.equal(node.textContent,'New notice');
});
