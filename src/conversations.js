// Only derive conversation identity from the visible route / DOM metadata.
export function conversationPath(path){
  if(typeof path!=='string')return null;
  const p=path.split(/[?#]/)[0];
  const local=p.match(/^\/local\/([^/]+)\/?$/);
  const chat=p.match(/(?:^|\/)c\/([^/]+)\/?$/);
  const m=local||chat;if(!m||!m[1]||m[1]==='home'||m[1]==='new')return null;
  let id=m[1];try{id=decodeURIComponent(id)}catch{}
  if(!/^[a-zA-Z0-9_-]{5,200}$/.test(id))return null;
  return {id:(local?'local:':'chat:')+id,title:''};
}
export function fromLegacyKey(key){
  if(typeof key!=='string'||!key.startsWith('transcript:'))return null;
  const match=key.slice('transcript:'.length).match(/^(\/[^:]+):(.+)$/);
  return match?conversationPath(match[1]):null;
}
export function canonicalKey(key){
  const match=typeof key==='string'&&key.match(/^transcript:(\/[^:]+):(.+)$/);
  const c=match&&conversationPath(match[1]);
  return c?'transcript-v2:'+c.id+':'+match[2]:key;
}
export function groupRecords(records){
  const map=new Map();
  for(const r of records){
    const c=r.conversation||fromLegacyKey(r.key);
    const id=c?.id||'unknown';
    if(!map.has(id))map.set(id,{id,title:c?.title||'',records:[]});
    const g=map.get(id);if(!g.title&&c?.title)g.title=c.title;g.records.push(r);
  }
  return [...map.values()].sort((a,b)=>b.records.length-a.records.length||a.id.localeCompare(b.id));
}

// Current desktop client uses an in-memory router and explicit conversation IDs
// on response content; the address bar alone is not sufficient.
const CHAT_ATTRS=['data-chatgpt-selection-conversation-id','data-response-annotation-conversation','data-chatgpt-conversation-selection-target'];
const COMPOSER_ATTRS=['data-above-composer-conversation-id','data-conversation-id'];
const ROW='[data-app-action-sidebar-thread-id]';
function idFrom(value,kind='chat'){
  if(typeof value!=='string')return null;
  let id=value.trim();
  if(id.startsWith('chatgpt:')){kind='chat';id=id.slice(8)}
  else if(id.startsWith('codex:thread:local:')){kind='local';id=id.slice(19)}
  else if(id.startsWith('chat:')){kind='chat';id=id.slice(5)}
  else if(id.startsWith('local:')){kind='local';id=id.slice(6)}
  if(!/^[a-zA-Z0-9_-]{5,200}$/.test(id)||['home','new','undefined','null','false','true'].includes(id))return null;
  return {id:kind+':'+id,title:''};
}
const selector=attrs=>attrs.map(a=>'['+a+']').join(',');
function candidates(nodes,attrs,kind){
  const map=new Map();
  for(const n of nodes)for(const attr of attrs){
    const c=idFrom(n.getAttribute(attr),kind);
    if(c)map.set(c.id,c);
  }
  return [...map.values()];
}
function rowConversation(row){
  const kind=row.getAttribute('data-app-action-sidebar-thread-kind');
  return idFrom(row.getAttribute('data-app-action-sidebar-thread-id'),kind==='local'?'local':'chat');
}
function titleOf(el){
  return (el?.getAttribute('data-app-action-sidebar-thread-title')||el?.querySelector('[data-thread-title]')?.textContent||el?.getAttribute('title')||el?.textContent||'').trim().replace(/\s+/g,' ').slice(0,300);
}
export function conversationForElement(el,doc,loc){
  if(!el)return null;
  const page=conversationPath(loc.hash?.replace(/^#/,'')||'')||conversationPath(loc.pathname);
  let c=null;
  // Nearest response/selection boundary is definitive, including side chats.
  for(let p=el;p&&p!==doc.body;p=p.parentElement){
    const found=candidates([p],CHAT_ATTRS,'chat');
    if(found.length>1)return null;
    if(found.length===1){c=found[0];break}
  }
  if(!c){
    const found=candidates(el.querySelectorAll(selector(CHAT_ATTRS)),CHAT_ATTRS,'chat');
    if(found.length>1)return null;
    if(found.length===1)c=found[0];
  }
  if(!c)c=page;
  // For local Codex transcript rows without response metadata, only use a
  // composer in their nearest common container. Never guess between two IDs.
  if(!c){
    const kind=el.matches('[data-message-author-role="assistant"]')?'chat':'local';
    for(let p=el;p&&p!==doc.body;p=p.parentElement){
      const found=candidates(p.querySelectorAll(selector(COMPOSER_ATTRS)),COMPOSER_ATTRS,kind);
      if(found.length>1)return null;
      if(found.length===1){c=found[0];break}
    }
  }
  const rows=[...doc.querySelectorAll(ROW)];
  if(!c){
    const active=rows.filter(r=>r.getAttribute('data-app-action-sidebar-thread-active')==='true').map(rowConversation).filter(Boolean);
    const unique=[...new Map(active.map(x=>[x.id,x])).values()];
    if(unique.length===1)c=unique[0];
  }
  if(!c)return null;
  for(const row of rows){
    if(rowConversation(row)?.id===c.id){const title=titleOf(row);if(title)return {...c,title}}
  }
  for(const a of doc.querySelectorAll('a[href]')){
    try{
      const u=new URL(a.getAttribute('href'),loc.href);
      if((conversationPath(u.pathname)||conversationPath(u.hash.replace(/^#/,'')))?.id!==c.id)continue;
      const title=titleOf(a);if(title)return {...c,title};
    }catch{}
  }
  // A generic app/window title is not a conversation name.
  if(page?.id===c.id){
    const title=doc.title?.trim().replace(/\s+-\s+(ChatGPT|Codex)$/i,'').slice(0,300);
    if(title&&!/^(ChatGPT|Codex|OpenAI)$/i.test(title))return {...c,title};
  }
  return c;
}
