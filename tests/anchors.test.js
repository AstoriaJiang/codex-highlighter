import test from 'node:test';
import assert from 'node:assert/strict';
import {anchor,resolve,overlap} from '../src/anchors.js';
test('Chinese and emoji offsets survive unrelated insertion',()=>{
  const t='前文：重要的 🟠 概念。结尾。';
  const a=anchor(t,3,12);
  assert.equal(resolve('新段落'+t,a).start,6);
  assert.equal(resolve(t,a).end,12);
});
test('repeated selections resolve by surrounding context',()=>{
  const t='first: same. second: same. final';
  const i=t.lastIndexOf('same');
  assert.equal(resolve('prefix '+t,anchor(t,i,i+4)).start,i+7);
});
test('ambiguous anchors are not restored to an arbitrary occurrence',()=>{
  assert.equal(resolve('same same',{quote:'same',before:'',after:'',start:0,end:4}),null);
});
test('missing text is skipped',()=>{
  assert.equal(resolve('changed',anchor('original',0,8)),null);
});
test('adjacent intervals do not overlap',()=>{
  assert.equal(overlap({start:0,end:3},{start:3,end:5}),false);
  assert.equal(overlap({start:0,end:3},{start:2,end:5}),true);
});
