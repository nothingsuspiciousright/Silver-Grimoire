import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {recentRelicariumTrails} from '../lib/relicarium-trails.js';
import {emptyMemory,memoryAction,projectMemory} from '../lib/memory-core.js';
import {sourceTimeline} from '../lib/world-pulse/source-timeline.mjs';

const row=(i,place,prose,extra={})=>{
 const mes='<mobile_header location="'+place+'" time="15:00" date="2020-09-12" /><ru>'+prose+'</ru>\n<en><details closed><summary>recap</summary>Ordinary events occurred.</details></en>';
 return {mes,_memoryRef:{id:'trail-'+i,hash:createHash('sha256').update(mes).digest('hex')},...extra};
};
const measure=s=>Math.ceil(s.length/3);
const cover=rows=>new Set(rows.map(r=>r._memoryRef.id));
const cue=(rows,opts={})=>recentRelicariumTrails(rows,{covered:cover(rows),timeline:sourceTimeline(rows),recent:2,measure,...opts});
function fixture(){return [
 row(0,'The lodge','Nora took the satchel with silver clasp from a hook.'),
 row(1,'The lodge','The rain tapped the windows.'),
 row(2,'The station','Nora carried the satchel with silver clasp onto the platform.\n[LOCATION CHANGE - Train cabin]\nThe satchel with silver clasp was no longer on her.'),
 row(3,'The train cabin','The conductor checked the ticket.'),
 row(4,'Hill village','Nora looked out the window.'),
 row(5,'Hill village','The day ended quietly.')
];}
test('distinct ordinary prop at departure produces short exact narrator-only last-observation hints, never a current state',()=>{
 const rs=fixture(),before=JSON.stringify(rs),h=cue(rs);
 assert.equal(h.length,1);assert.equal(h[0].index,2);
 assert.match(h[0].line,/m3/);assert.match(h[0].line,/carried the satchel with silver clasp/);
 assert.match(h[0].line,/was no longer on her/);assert.match(h[0].line,/not a reviewed state/);
 assert.match(h[0].line,/leave it unknown/);assert.ok(h[0].archiveCard&&h[0].f.hidden);
 assert.equal(JSON.stringify(rs),before);
 assert.deepEqual(cue(rs,{covered:new Set()}),[]);
 assert.deepEqual(cue(rs,{budget:90}),[]);
 assert.deepEqual(cue(rs,{reviewed:[{kind:'anima',category:'object',source:rs[2]._memoryRef,quote:'The satchel with silver clasp was no longer on her.'}]}),[]);
});
test('no wardrobe, no same-room routine dressing, no inferred identity for competing objects or later ambiguous move',()=>{
 const rs=fixture();
 assert.deepEqual(cue(rs.map((r,i)=>row(i,'The lodge',['Nora put on the socks with yellow stripes.','The rain tapped the windows.','Nora took off the socks with yellow stripes.','She put on the socks with yellow stripes.','She drank tea.','The day ended.'][i]))),[]);
 assert.deepEqual(cue(rs.map((r,i)=>row(i,'The lodge',['Nora wore the coat with silver buttons.','The rain tapped the windows.','Nora removed the coat with silver buttons.','She put on another layer.','She drank tea.','The day ended.'][i]))),[]);
 const competing=rs.slice();competing[2]=row(2,'The station','Nora carried the satchel with silver clasp. The satchel with brass buckle was placed apart.');assert.deepEqual(cue(competing),[]);
 const later=rs.slice();later[4]=row(4,'Hill village','Nora took the satchel from a stranger.');assert.deepEqual(cue(later),[]);
 const hidden=rs.slice();hidden[2]={...hidden[2],is_hidden:true};assert.deepEqual(cue(hidden),[]);
 const abandoned={changes:new Map([[3,'new']]),current:[true,true,false,false,true,true]};assert.deepEqual(cue(rs,{timeline:abandoned}),[]);
});
test('Russian oblique forms are retrieval labels, not invented custody assertions',()=>{
 const rs=[
 row(0,'Квартира','Нора взяла плащ с серебряными пуговицами.'),
 row(1,'Трамвай','Нора прихватила плащ с серебряными пуговицами.\n[LOCATION CHANGE - Вокзал]\nПлаща с серебряными пуговицами на ней уже не было.'),
 row(2,'Вокзал','Прибыл поезд.'),
 row(3,'Горы','Дорога вилась вдоль реки.'),
 row(4,'Горы','Вечер наступил.')
 ];const h=cue(rs);assert.equal(h.length,1);assert.match(h[0].line,/Плаща с серебряными пуговицами на ней уже не было/);
});
test('Living Composer selects only bounded source breadcrumbs, leaves canonical ledger unchanged and stays within budget',async()=>{
 const rows=fixture(),refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(r=>r._memoryRef.id===ref.id);
 let state={...emptyMemory(),mode:'chronicle',budget:6000,recent:2,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},evidenceConfig:{genesis:true,anima:true},worldPulseEnabled:false};
 state=await memoryAction(state,{type:'volume-draft',from:1,to:4},refs,read);
 state=await memoryAction(state,{type:'draft-edit',id:state.draft.id,text:'# Historical scene\nNora usually keeps a distinctive bag in her lodge.'},refs,read);
 state=await memoryAction(state,{type:'volume-apply',id:state.draft.id},refs,read);
 const before=JSON.stringify(state),p=projectMemory(state,rows,'','.',null,measure,null,{contextualCues:[{text:'.'}],adaptiveMandatoryBudget:true});
 assert.equal(p.blocked,false);assert.equal(p.relicarium.recentSourceTrail.selected,1);assert.ok(p.tokens<=6000);
 assert.equal(p.evidence.factSelection.total,0);assert.equal(JSON.stringify(state),before);
 assert.match(p.blocks.map(b=>b.content).join('\n'),/RELICARIUM · recent original excerpts/);
});
