import test from 'node:test';
import assert from 'node:assert/strict';
import {rangeChange,timecode,parseTime} from '../src/model.ts';
test('trim edges cannot cross or extend beyond the source',()=>{
 assert.deepEqual(rangeChange(2,5,8,'start',9),[4.95,5]);
 assert.deepEqual(rangeChange(2,5,8,'end',0),[2,2.05]);
 assert.deepEqual(rangeChange(2,5,8,'start',-1),[0,5]);
 assert.deepEqual(rangeChange(2,5,8,'end',99),[2,8]);
 assert.deepEqual(rangeChange(2,5,8,'start',NaN),[2,5]);
});
test('shorter sources can retain their entire duration',()=>assert.deepEqual(rangeChange(0,.03,.03,'start',1),[0,.03]));
test('timecodes round and parse millisecond precision',()=>{
 for(const value of [0,1.123,59.999,61.2,3661.234])assert.equal(parseTime(timecode(value,true)),value);
 assert.equal(parseTime('1:60'),null);assert.equal(parseTime('NaN'),null);assert.equal(parseTime('-2'),null);assert.equal(parseTime('2.252'),2.252);
});
import {BoundedOutput} from '../src/bounded-output.ts';
test('bounded memory target supports muxer rewrites and rejects oversize output before allocating',async()=>{
 const out=new BoundedOutput(8);
 out.write({position:4,data:new Uint8Array([7,8])});
 out.write({position:0,data:new Uint8Array([1,2,3,4])});
 out.write({position:2,data:new Uint8Array([9,10])});
 assert.deepEqual(Array.from(new Uint8Array(await out.takeBlob('video/mp4').arrayBuffer())),[1,2,9,10,7,8]);
 assert.throws(()=>out.write({position:8,data:new Uint8Array([4])}),/output limit/);
 assert.throws(()=>out.write({position:-1,data:new Uint8Array([4])}),/output limit/);
});
import {validateRangeDraft} from '../src/model.ts';
test('both draft fields must independently parse and agree with the video timeline',()=>{
 const both=validateRangeDraft('bad!','oops',6);assert.equal(both.valid,false);assert(both.invalidStart&&both.invalidEnd);
 const one=validateRangeDraft('2','oops',6);assert.equal(one.valid,false);assert(!one.invalidStart&&one.invalidEnd);
 assert.equal(validateRangeDraft('4','3',6).valid,false);
 assert.equal(validateRangeDraft('1','7',6).valid,false);
 assert.equal(validateRangeDraft('181','182',180).valid,false);
 assert.deepEqual(validateRangeDraft('2.200','3.800',6),{valid:true,start:2.2,end:3.8});
 assert.deepEqual(validateRangeDraft('0','6.036',6.0364),{valid:true,start:0,end:6.0364});
});

test('taking the export releases muxer pages before verification and resets the target',async()=>{
 const page=1024*1024,out=new BoundedOutput(3*page);
 out.write({position:page-1,data:Uint8Array.of(1,2)});
 out.write({position:page,data:Uint8Array.of(3)});
 const blob=out.takeBlob('video/webm');
 assert.equal(out.pages.size,0);
 assert.throws(()=>out.takeBlob('video/webm'),/No video data/);
 out.write({position:0,data:Uint8Array.of(4)});
 assert.equal(out.takeBlob('video/mp4').size,1);
 assert.equal(blob.type,'video/webm');
 assert.equal(blob.size,page+1);
 assert.deepEqual([...new Uint8Array(await blob.slice(-3).arrayBuffer())],[0,1,3]);
});
