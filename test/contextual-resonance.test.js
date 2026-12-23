import test from 'node:test';
import assert from 'node:assert/strict';
import {contextualResonance} from '../lib/contextual-resonance.js';
const record=(id,text,quote=text,extra={})=>({id,f:{id,kind:'genesis',category:'event',scope:'current',hidden:false,knows:[],text,quote,source:{id:'row-'+id,hash:'hash-'+id},...extra}});
const entities=[{id:'ada',en:'Ada Vale',ru:'Ада Вейл'},{id:'noah',en:'Noah Reed',ru:'Ноа Рид'}];
const sources=records=>new Map(records.map(({f})=>[f.source.id,{hash:f.source.hash,row:{is_user:true,mes:f.quote}}]));
test('contextual resonance uses original cues and one bounded identity/content hop without changing evidence',()=>{
 const rs=[record('seed','Ada Vale observed an amber telescope with a cedar tripod.'),record('target','Ada Vale repaired the cedar tripod.'),record('other','Noah Reed repaired the cedar tripod.'),record('chain','Ada Vale stored a wooden cabinet.'),record('private','Ada Vale concealed the cedar tripod.',undefined,{hidden:true,knows:['Ada Vale']})];
 // The shared cues must actually be rare in the corpus, not in three of four records.
 rs.push(...Array.from({length:36},(_,i)=>record('unrelated-'+i,'Morgan catalogued a porcelain vessel.')));
 const before=JSON.stringify(rs),map=sources(rs);
 const result=contextualResonance(rs,entities,map,['amber telescope'],{targetIds:new Set(['target','other','chain','private'])});
 assert.equal(result.scores.get('target')?.family,'contextual-bridge');
 assert(!result.scores.has('other'));assert(!result.scores.has('chain'));assert(!result.scores.has('private'));
 assert.equal(JSON.stringify(rs),before);
 const again=contextualResonance(rs,entities,map,['amber telescope'],{targetIds:new Set(['target'])});
 assert.equal(again.diagnostics.reused,40);
 assert.equal(again.scores.get('target')?.family,'contextual-bridge');
});
test('original source words can retrieve a paraphrased record; stale and recap-only quotes cannot seed it',()=>{
 const r=record('gift','Ada Vale received a keepsake.','The silver thimble lay in her palm.');
 const valid=contextualResonance([r],entities,sources([r]),['silver thimble']);
 assert.equal(valid.scores.get('gift')?.family,'contextual-direct');
 const stale=new Map([[r.f.source.id,{hash:'stale',row:{is_user:true,mes:r.f.quote}}]]);
 assert.equal(contextualResonance([r],entities,stale,['silver thimble']).scores.size,0);
 const recap=new Map([[r.f.source.id,{hash:r.f.source.hash,row:{mes:'<ru>Unrelated original.</ru><en>'+r.f.quote+'</en>'}}]]);
 assert.equal(contextualResonance([r],entities,recap,['silver thimble']).scores.size,0);
 assert.equal(contextualResonance([r],entities,sources([r]),['']).scores.size,0);
});
