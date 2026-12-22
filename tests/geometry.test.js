import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeLineRects,paddedRect} from '../src/geometry.js';
const r=(left,top,right,bottom)=>({left,top,right,bottom,width:right-left,height:bottom-top});
test('wrapped lines remain separate; inline fragments merge',()=>{
  const out=mergeLineRects([r(0,10,15,26),r(15,10,40,26),r(0,38,28,54)]);
  assert.deepEqual(out,[{left:0,top:10,right:40,bottom:26},{left:0,top:38,right:28,bottom:54}]);
});
test('pads glyph highlight by several pixels within line height and clipping',()=>{
  const out=paddedRect(r(4,10,40,26),{left:0,top:8,right:100,bottom:80},26);
  assert.equal(out.top,8);assert.ok(Math.abs(out.bottom-29.04)<.001);assert.ok(out.height>16);
});
test('clip excludes completely offscreen marks',()=>{
  assert.equal(paddedRect(r(10,100,40,116),{left:0,top:0,right:100,bottom:80},22),null);
});
