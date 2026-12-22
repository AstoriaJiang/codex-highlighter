import test from 'node:test';
import assert from 'node:assert/strict';
import {anchor} from '../src/anchors.js';
import {normalize,backupText,parseBackup,mergeRecords} from '../src/storage.js';
import {conversationPath,canonicalKey,groupRecords} from '../src/conversations.js';
const old={id:'legacy',key:'message:42',hex:'#F5C545',anchor:anchor('测试文本和上下文',0,4)};
test('v1 records migrate to highlight mode without losing text',()=>{
  const r=normalize(old);assert.equal(r.mode,'highlight');assert.equal(r.anchor.quote,'测试文本');
  assert.equal(r.id,old.id);assert.equal(r.hex,'#f5c545');
});
test('round trip preserves underline, conversation and text',()=>{
  const r={...normalize(old),mode:'underline',conversation:{id:'chat:abcde',title:'Research'}};
  assert.deepEqual(parseBackup(backupText([r])),[r]);
});
test('import merges without replacing original or adding duplicates',()=>{
  const r=normalize(old),other={...r,id:'two',key:'message:43'};
  const m=mergeRecords([r],[{...r,mode:'underline'},other,{...other,id:'dup'}]);
  assert.equal(m.added,1);assert.equal(m.skipped,2);assert.equal(m.records[0].mode,'highlight');
});
test('reject malformed imported data',()=>{
  assert.throws(()=>parseBackup('{"format":"wrong","version":2,"records":[]}'));
  assert.throws(()=>parseBackup(JSON.stringify([{...old,hex:'javascript:'}])));
});
test('conversation routes and cross-host canonical transcript key',()=>{
  assert.deepEqual(conversationPath('/g/gpt-example/c/123456?x=2'),{id:'chat:123456',title:''});
  assert.equal(canonicalKey('transcript:/local/abcd123?hostId=host1:item:7'),canonicalKey('transcript:/local/abcd123?hostId=host2:item:7'));
  assert.equal(conversationPath('/local/home'),null);
});
test('group legacy transcript, named conversations, and unassigned old marks',()=>{
  const records=[normalize(old),normalize({...old,id:'legacy-transcript',key:'transcript:/local/abcde?hostId=1:row'}),
    normalize({...old,id:'named',conversation:{id:'local:abcde',title:'Algorithm research'}})];
  const groups=groupRecords(records);
  assert.equal(groups.length,2);assert.equal(groups[0].id,'local:abcde');assert.equal(groups[0].title,'Algorithm research');
  assert.equal(groups[0].records.length,2);assert.equal(groups[1].id,'unknown');
  assert.equal(parseBackup(backupText(groups[0].records)).length,2);
});
