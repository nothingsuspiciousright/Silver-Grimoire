import test from 'node:test';
import assert from 'node:assert/strict';
import {createScriptDialogs} from '../lib/stscript-dialog.js';
test('one-use dialog tickets validate choices and return exact input',async()=>{
 const broker=createScriptDialogs();let event;
 const pending=broker.open({kind:'buttons',labels:['Yes','No']},e=>event=e);
 assert.equal(broker.respond(event.id,'Maybe'),false);
 assert.equal(broker.respond(event.id,'Yes'),true);
 assert.deepEqual(await pending,{cancelled:false,value:'Yes'});
 assert.equal(broker.respond(event.id,'Yes'),false);
});
test('cancelled connection clears ticket',async()=>{
 const broker=createScriptDialogs(),controller=new AbortController();let event;
 const pending=broker.open({kind:'input'},e=>event=e,controller.signal);
 controller.abort();await assert.rejects(pending,/cancelled/);
 assert.equal(broker.respond(event.id,'late'),false);
});
test('explicit dialog cancel produces aborted result marker',async()=>{
 const broker=createScriptDialogs();let event;
 const pending=broker.open({kind:'input'},e=>event=e);
 assert(broker.respond(event.id,'',true));assert.deepEqual(await pending,{cancelled:true,value:''});
});
