import test from 'node:test';
import assert from 'node:assert/strict';
import {conversationForElement,groupRecords} from '../src/conversations.js';
import {normalize,backupText,parseBackup} from '../src/storage.js';
import {anchor} from '../src/anchors.js';

class Element {
  constructor(attrs={},text='',children=[]){this.attrs=attrs;this.textContent=text;this.children=children;for(const child of children)child.parentElement=this}
  getAttribute(k){return this.attrs[k]??null}
  matches(s){return s.split(',').some(x=>{const m=x.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);return m&&this.getAttribute(m[1])!==null&&(m[2]===undefined||this.getAttribute(m[1])===m[2])})}
  querySelectorAll(s){return this.children.flatMap(c=>[...(c.matches(s)?[c]:[]),...c.querySelectorAll(s)])}
  querySelector(s){return this.querySelectorAll(s)[0]??null}
}
const e=(attrs,text='',children=[])=>new Element(attrs,text,children);
function env(children,path='/'){
  const body=e({},'',children);return {doc:{body,title:'Codex',querySelectorAll:s=>body.querySelectorAll(s)},loc:{pathname:path,hash:'',href:'https://test.local'+path}};
}
function row(id,title,active='false',kind='chatgpt'){
  return e({'data-app-action-sidebar-thread-id':id,'data-app-action-sidebar-thread-kind':kind,'data-app-action-sidebar-thread-active':active},'', [e({'data-thread-title':''},title)]);
}
const role={'data-message-author-role':'assistant','data-message-id':'message-1'};
test('current response metadata is recognized without a real browser route, including exact sidebar title',()=>{
  const reply=e(role,'',[e({'data-chatgpt-selection-conversation-id':'abcdef-12345'},'answer')]);
  const {doc,loc}=env([row('chatgpt:abcdef-12345','研究会话'),reply]);
  assert.deepEqual(conversationForElement(reply,doc,loc),{id:'chat:abcdef-12345',title:'研究会话'});
});
test('reply-scoped ID wins over another active sidebar row and stale route',()=>{
  const reply=e(role,'answer'), panel=e({'data-chatgpt-conversation-selection-target':'second-id'},'',[reply]);
  const {doc,loc}=env([row('chatgpt:first-id','错误标题','true'),row('chatgpt:second-id','正确标题'),panel],'/c/first-id');
  assert.deepEqual(conversationForElement(reply,doc,loc),{id:'chat:second-id',title:'正确标题'});
});
test('annotation ID and selection ID agreement permits restoration',()=>{
  const reply=e({...role,'data-response-annotation-conversation':'chatgpt:abcde','data-chatgpt-selection-conversation-id':'abcde'},'answer');
  const {doc,loc}=env([reply]);
  assert.equal(conversationForElement(reply,doc,loc).id,'chat:abcde');
});
test('conflicting response IDs must never be assigned to the active conversation',()=>{
  const reply=e({...role,'data-response-annotation-conversation':'first-id','data-chatgpt-selection-conversation-id':'second-id'},'answer');
  const {doc,loc}=env([row('chatgpt:first-id','wrong','true'),reply]);
  assert.equal(conversationForElement(reply,doc,loc),null);
});
test('local transcript scoped composer is recognized and canonicalized',()=>{
  const reply=e({'data-transcript-key':'row1'},'answer'), panel=e({},'',[reply,e({'data-above-composer-conversation-id':'local-uuid'})]);
  const {doc,loc}=env([row('codex:thread:local:local-uuid','本地项目','false','local'),panel]);
  assert.deepEqual(conversationForElement(reply,doc,loc),{id:'local:local-uuid',title:'本地项目'});
});
test('two old marks enriched with distinct conversation IDs roundtrip as independent export groups',()=>{
  const old={id:'legacy1',key:'message:message-1',hex:'#f5c545',anchor:anchor('important content',0,9)};
  const a=e({...role,'data-chatgpt-selection-conversation-id':'first-id'},'important content');
  const b=e({...role,'data-message-id':'message-2','data-chatgpt-selection-conversation-id':'second-id'},'important content');
  const {doc,loc}=env([row('chatgpt:first-id','A'),row('chatgpt:second-id','B'),a,b]);
  const records=[{...normalize(old),conversation:conversationForElement(a,doc,loc)},{...normalize({...old,id:'legacy2',key:'message:message-2'}),conversation:conversationForElement(b,doc,loc)}];
  const groups=groupRecords(parseBackup(backupText(records)));
  assert.deepEqual(groups.map(g=>[g.id,g.title,g.records.length]),[['chat:first-id','A',1],['chat:second-id','B',1]]);
  assert.equal(parseBackup(backupText(groups[0].records))[0].id,'legacy1');
});
