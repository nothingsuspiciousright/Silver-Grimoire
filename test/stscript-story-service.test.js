import test from 'node:test';
import assert from 'node:assert/strict';
import {createStoryScriptService,planScriptCommit} from '../lib/stscript-story-service.js';
test('commit planner validates and refuses mixed writes before mutation',()=>{
 assert.deepEqual(planScriptCommit({x:'1'},{y:'2'},{local:{x:'3'},global:{y:'2'}}),{kind:'local',values:{x:'3'}});
 assert.throws(()=>planScriptCommit({x:'1'},{y:'2'},{local:{x:'3'},global:{y:'4'}}),/Nothing saved/);
 assert.deepEqual(planScriptCommit({}, {}, {aborted:true}),{kind:'none'});
});
function fixture(){
 const story='a'.repeat(32),snap={id:story,revision:2,messages:0,macroVariables:{x:'1'}},g={revision:3,values:{y:'2'}},calls=[];
 const narrative={snapshot:async()=>({...snap}),lastChatRow:async()=>null,mutate:async(id,body)=>{calls.push(body);assert.equal(body.revision,snap.revision);snap.revision++;snap.macroVariables=body.values;return {...snap}}};
 const globals={get:async()=>({...g}),save:async body=>{calls.push(body);assert.equal(body.revision,g.revision);g.revision++;g.values=body.values;return {...g}}};
 return {story,snap,g,calls,narrative,globals,identity:{worldInfo:async()=>({})},replies:{get:async()=>({replies:[]})}};
}
test('successful story script saves only its local delta and returns new revision',async()=>{
 const x=fixture(),run=createStoryScriptService(x.narrative,x.identity,x.globals,x.replies,async(_,ctx)=>({pipe:'ok',events:[],local:{...ctx.local,x:'3'},global:ctx.global}));
 const r=await run({story:x.story,revision:2,source:'/pass ok'});assert.equal(r.revision,3);assert.equal(r.committed,'local');assert.equal(x.calls.length,1);assert.equal(r.local,undefined);
});
test('conflicting snapshot and failed/aborted scripts never write',async()=>{
 const x=fixture(),call={story:x.story,revision:2,source:'/pass ok'};
 const make=execute=>createStoryScriptService(x.narrative,x.identity,x.globals,x.replies,execute);
 await assert.rejects(make(async()=>{throw Error('failure')})(call));
 const r=await make(async()=>({aborted:true,pipe:'',events:[]}))(call);assert.equal(r.committed,'none');
 await assert.rejects(make(async(_,ctx)=>{x.g.revision++;return {local:ctx.local,global:ctx.global}})(call),/snapshot changed/);assert.equal(x.calls.length,0);
});
