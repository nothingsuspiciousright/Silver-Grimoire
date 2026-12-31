import test from 'node:test';
import assert from 'node:assert/strict';
import {writeGenerationFrame} from '../lib/generation-stream-output.js';
test('backpressure keeps all frames in order until the real pending-byte cap; never silently drops one frame',()=>{
 const frames=[],res={writableLength:0,destroyed:false,writableEnded:false,write(value){frames.push(value);this.writableLength+=Buffer.byteLength(value);return false},destroy(){this.destroyed=true}};
 assert(writeGenerationFrame(res,'123',{limit:8}));
 assert(writeGenerationFrame(res,'456',{limit:8}));
 assert.equal(res.destroyed,false);
 res.writableLength=0;assert(writeGenerationFrame(res,'78901234',{limit:8}));
 assert.equal(writeGenerationFrame(res,'9',{limit:8}),false);
 assert.equal(res.destroyed,true);assert.deepEqual(frames,['123','456','78901234']);
 assert.equal(writeGenerationFrame(res,'more',{limit:8}),false);
});
test('failed write detaches the observer and a finished response is untouched',()=>{
 let destroys=0;const res={writableLength:0,destroy(){this.destroyed=true;destroys++},write(){throw Error('closed pipe')}};
 assert.equal(writeGenerationFrame(res,'frame'),false);assert.equal(destroys,1);
 assert.equal(writeGenerationFrame({writableEnded:true,write(){throw Error('bad')}},'frame'),false);
});
