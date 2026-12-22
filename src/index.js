import {anchor,resolve,overlap} from './anchors.js';
import {openStore,backupText,parseBackup,mergeRecords} from './storage.js';
import {mergeLineRects,paddedRect} from './geometry.js';
import {conversationForElement,canonicalKey,groupRecords} from './conversations.js';
import {installSettingsEntry} from './settings-entry.js';

const PREFIX='ct-highlighter-';
const ROLE='[data-message-author-role="assistant"][data-message-id]';
const TRANS='[data-transcript-key]';
const MARK='[data-markdown-text-style="assistant-message"],[data-orbit-message-text-part]';
const EXCLUDE='button,input,textarea,select,script,style,svg,[aria-hidden="true"],[contenteditable]:not([contenteditable="false"]),[data-user-message-bubble],[data-message-author-role="user"],[data-codex-tweaks-highlighter]';
const COLORS=[
  ['蓝色','--color-chat-accent-blue','#3574ca'],
  ['绿色','--color-chat-accent-green','#4caf50'],
  ['黄色','--color-chat-accent-yellow','#f5c545'],
  ['粉色','--color-chat-accent-pink','#ed78b0'],
  ['橙色','--color-chat-accent-orange','#ef8138'],
  ['紫色','--color-chat-accent-purple','#8555dc'],
  ['黑色','--color-chat-accent-black','#171717']
];
const CJK=/^zh/i.test(navigator.language);
const tr=(z,e)=>CJK?z:e;
const labelEN=['Blue','Green','Yellow','Pink','Orange','Purple','Black'];
const route=()=>location.pathname+location.search;
const asElement=n=>n?.nodeType===1?n:n?.parentElement;
function rootFor(n){
  const el=asElement(n);
  if(!el||el.closest(EXCLUDE))return null;
  const role=el.closest(ROLE);
  if(role)return role;
  const row=el.closest(TRANS);
  if(row&&(el.closest(MARK)||row.matches('[data-local-conversation-final-assistant="true"]')))return row;
  return null;
}
function conversationFor(el){
  return conversationForElement(el,document,location);
}
function keyFor(el){
  if(el.matches(ROLE))return 'message:'+el.dataset.messageId;
  const key=el.dataset.transcriptKey;
  if(!key)return null;
  const c=conversationFor(el);
  return c?'transcript-v2:'+c.id+':'+key:'transcript:'+route()+':'+key;
}
function aliasesFor(el){
  const key=keyFor(el),old=el.matches(ROLE)?key:'transcript:'+route()+':'+el.dataset.transcriptKey;
  return [...new Set([key,old,canonicalKey(old)].filter(Boolean))];
}
function indexText(el){
  const nodes=[];let text='';
  const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,{acceptNode(node){
    const p=node.parentElement;
    if(!p||p.closest(EXCLUDE)||!node.data.length)return NodeFilter.FILTER_REJECT;
    return NodeFilter.FILTER_ACCEPT;
  }});
  for(let n=w.nextNode();n;n=w.nextNode()){
    nodes.push({node:n,start:text.length,end:text.length+n.length}); text+=n.data;
  }
  return {text,nodes};
}
function position(idx,container,offset,end=false){
  const direct=idx.nodes.find(n=>n.node===container);
  if(direct)return direct.start+offset;
  const point=document.createRange();point.setStart(container,offset);point.collapse(true);
  for(const n of idx.nodes){
    const r=document.createRange();r.selectNodeContents(n.node);
    if(point.compareBoundaryPoints(Range.START_TO_START,r)<=0)return n.start;
    r.collapse(false);
    if(point.compareBoundaryPoints(Range.START_TO_START,r)<0)return end?n.end:n.start;
  }
  return idx.text.length;
}
function rangeFor(idx,start,end){
  const first=idx.nodes.find(n=>n.start<=start&&start<n.end);
  const last=idx.nodes.find(n=>n.start<end&&end<=n.end);
  if(!first||!last||start>=end)return null;
  const r=document.createRange();r.setStart(first.node,start-first.start);r.setEnd(last.node,end-last.start);return r;
}
function rgb(el, value){
  // Resolve CSS variables / modern color syntax through the browser's canvas.
  if(!value||!CSS.supports('color',value))return null;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
  const c=canvas.getContext('2d',{willReadFrequently:true});if(!c)return null;
  c.fillStyle=value;c.fillRect(0,0,1,1);
  const [r,g,b,a]=c.getImageData(0,0,1,1).data;
  return a>0?'#'+[r,g,b].map(x=>x.toString(16).padStart(2,'0')).join(''):null;
}
function colorFor(el, vars, fallback){
  for(const v of vars){
    const raw=getComputedStyle(el).getPropertyValue(v).trim();
    const rootRaw=getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    const c=rgb(el,raw)||rgb(el,rootRaw);if(c)return c;
  }
  return fallback;
}
function paletteFor(el){
  const accent=colorFor(el,['--codex-base-accent','--codex-theme-accent-color','--conversation-accent','--color-accent'],'#3574ca');
  const choices=[{hex:accent,name:tr('当前强调色','Current accent'),accent:true}];
  // Match the native preset hue, even when light/dark token variants differ slightly.
  const distance=(a,b)=>[1,3,5].reduce((s,i)=>s+(parseInt(a.slice(i,i+2),16)-parseInt(b.slice(i,i+2),16))**2,0);
  for(let i=0;i<COLORS.length;i++){
    const [zh,v,fallback]=COLORS[i], hex=colorFor(el,[v],fallback);
    if(choices.some(c=>distance(c.hex,hex)<400))continue;
    choices.push({hex,name:tr(zh,labelEN[i])});
  }
  return choices;
}
function uuid(){return crypto.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2)}
export function activate({root,onCleanup}){
  if(!globalThis.CSS?.highlights||!globalThis.Highlight)throw new Error('CSS Highlight API is unavailable in this client.');
  let records=[], painted=[], active=null, raf=0, paintRAF=0, timer=0, disposed=false, currentRoute=route(), pendingMutation=0;
  let store=null, ready=false, saving=false, storageError='', modal=null, settingsCleanup=null, indexedRecords=null, byKey=new Map();
  const channel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('ct-highlighter-db-v2'):null;
  const names=new Set(), listeners=[];
  const style=document.createElement('style');
  style.setAttribute('data-codex-tweaks-highlighter','');
  document.head.append(style);
  const ink=document.createElement('canvas');
  ink.setAttribute('data-codex-tweaks-highlighter','');ink.setAttribute('aria-hidden','true');
  ink.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483644;';
  document.body.append(ink);
  const ctx=ink.getContext('2d');
  if(!ctx)throw new Error('Canvas unavailable');
  const bar=document.createElement('div');
  bar.setAttribute('data-codex-tweaks-highlighter','');
  bar.setAttribute('role','toolbar');bar.setAttribute('aria-label',tr('荧光笔颜色','Highlight colors'));
  // Use an owned fixed layer; styling is isolated from Codex's own floating selection menu.
  bar.style.cssText='position:fixed;inset:auto;display:none;align-items:center;gap:5px;padding:6px 8px;border-radius:13px;border:1px solid rgba(128,128,128,.23);background:var(--app-color-background-card, Canvas);color:var(--app-color-text-primary,CanvasText);box-shadow:0 5px 24px #0002;z-index:2147483646;pointer-events:auto;width:max-content;max-width:calc(100vw - 16px);flex-wrap:wrap;box-sizing:border-box;user-select:none;-webkit-user-select:none;';
  root.append(bar);
  const add=(target,type,fn,opts)=>{target.addEventListener(type,fn,opts);listeners.push(()=>target.removeEventListener(type,fn,opts))};
  function hide(){bar.style.display='none';active=null;bar.replaceChildren()}
  function flash(message){
    bar.replaceChildren();const p=document.createElement('span');p.textContent=message;p.style.cssText='font-size:12px;padding:4px 6px';bar.append(p);bar.style.display='flex';
    clearTimeout(timer);timer=setTimeout(hide,1800);
  }
  async function save(next){
    if(!ready||!store||saving){flash(storageError||tr('标记库正在加载，请稍候','Highlight library is loading'));return false}
    saving=true;
    try{
      await store.write(records,next);
      records=await store.read();channel?.postMessage('changed');schedule();return true;
    }catch(e){flash(tr('保存失败：本地存储不可用','Unable to save locally'));return false}
    finally{saving=false}
  }
  function visibleClip(el){
    let clip={left:0,top:0,right:innerWidth,bottom:innerHeight};
    for(let p=el.parentElement;p&&p!==document.documentElement;p=p.parentElement){
      const cs=getComputedStyle(p),r=p.getBoundingClientRect();
      if(/auto|scroll|hidden|clip/.test(cs.overflowX)){clip.left=Math.max(clip.left,r.left+p.clientLeft);clip.right=Math.min(clip.right,r.left+p.clientLeft+p.clientWidth)}
      if(/auto|scroll|hidden|clip/.test(cs.overflowY)){clip.top=Math.max(clip.top,r.top+p.clientTop);clip.bottom=Math.min(clip.bottom,r.top+p.clientTop+p.clientHeight)}
    }
    return clip;
  }
  function paint(){
    if(disposed)return;
    const dpr=Math.min(devicePixelRatio||1,3),w=Math.round(innerWidth*dpr),h=Math.round(innerHeight*dpr);
    if(ink.width!==w||ink.height!==h){ink.width=w;ink.height=h}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,innerWidth,innerHeight);if(modal)return;
    const cache=new Map();let blendSet=false;
    for(const p of painted){
      if(p.rec.mode==='underline'||!p.el.isConnected)continue;
      let m=cache.get(p.el);
      if(!m){
        const r=p.el.getBoundingClientRect(),c=visibleClip(p.el),cs=getComputedStyle(p.el);
        const rgb=cs.color.match(/[\d.]+/g)?.map(Number)||[0,0,0];
        const dark=(rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722)>150;
        m={clip:c,visible:r.bottom>c.top&&r.top<c.bottom&&r.right>c.left&&r.left<c.right,dark};
        cache.set(p.el,m);
      }
      if(!m.visible)continue;
      if(!blendSet){ink.style.mixBlendMode=m.dark?'screen':'multiply';blendSet=true}
      // Build only text-node rects, avoiding oversized inline wrapper rectangles.
      const rects=[];
      for(const n of p.nodes){
        if(!n.node.isConnected||n.node.length!==n.end-n.start)continue;
        const r=document.createRange();
        r.setStart(n.node,Math.max(0,p.start-n.start));r.setEnd(n.node,Math.min(n.node.length,p.end-n.start));
        rects.push(...Array.from(r.getClientRects()));
      }
      const cs=getComputedStyle(p.range.startContainer.parentElement||p.el);
      let lh=parseFloat(cs.lineHeight);if(!Number.isFinite(lh))lh=parseFloat(cs.fontSize)*1.45;
      const hex=m.dark&&[1,3,5].every(i=>parseInt(p.rec.hex.slice(i,i+2),16)<48)?'#a1a1a1':p.rec.hex;
      ctx.fillStyle=hex+(m.dark?'45':'38'); // ~27% dark / 22% light (v1 was 44%)
      for(const r of mergeLineRects(rects)){
        const b=paddedRect(r,m.clip,lh);
        if(b)ctx.fillRect(b.left,b.top,b.width,b.height);
      }
    }
  }
  function schedulePaint(){if(!paintRAF)paintRAF=requestAnimationFrame(()=>{paintRAF=0;paint()})}
  function redraw(){
    if(disposed)return;
    if(route()!==currentRoute){currentRoute=route();hide()}
    for(const name of names)CSS.highlights.delete(name);
    names.clear();painted=[];
    const enriched=new Map();
    if(indexedRecords!==records){indexedRecords=records;byKey=new Map();for(const rec of records){const k=canonicalKey(rec.key);if(!byKey.has(k))byKey.set(k,[]);byKey.get(k).push(rec)}}
    const byColor=new Map();
    if(byKey.size)for(const el of document.querySelectorAll(ROLE+','+TRANS)){
      const aliases=aliasesFor(el), matching=[...new Set(aliases.flatMap(k=>byKey.get(k)||[]))];if(!matching.length||!el.isConnected)continue;
      const idx=indexText(el);const convo=conversationFor(el);
      for(const rec of matching){
        const found=resolve(idx.text,rec.anchor);if(!found)continue;
        if(convo&&rec.conversation&&convo.id!==rec.conversation.id)continue;
        if(convo&&(!rec.conversation||(rec.conversation.id===convo.id&&convo.title&&rec.conversation.title!==convo.title)))enriched.set(rec.id,{...rec,conversation:convo});
        const r=rangeFor(idx,found.start,found.end);if(!r)continue;
        const name=PREFIX+rec.hex.slice(1)+(rec.mode==='underline'?'-u':'');
        if(!byColor.has(name))byColor.set(name,[]);
        byColor.get(name).push(r);
        painted.push({rec,range:r,el,start:found.start,end:found.end,nodes:idx.nodes.filter(n=>n.start<found.end&&n.end>found.start)});
      }
    }
    const css=[];
    for(const [name,ranges] of byColor){
      names.add(name);CSS.highlights.set(name,new Highlight(...ranges));
      if(name.endsWith('-u'))css.push('::highlight('+name+'){background-color:transparent;text-decoration-line:underline;text-decoration-color:#'+name.slice(PREFIX.length,-2)+';text-decoration-style:solid;text-decoration-thickness:2px;}');
    }
    const rules=css.join('\n');if(style.textContent!==rules)style.textContent=rules;schedulePaint();
    if(enriched.size&&ready&&!saving)void save(records.map(r=>enriched.get(r.id)||r));
  }
  function schedule(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;redraw()})}
  function getSelectionInfo(){
    const s=window.getSelection();if(!s||s.isCollapsed||s.rangeCount!==1)return null;
    const r=s.getRangeAt(0),el=rootFor(r.startContainer);
    if(!el||rootFor(r.endContainer)!==el)return null;
    const key=keyFor(el);if(!key)return null;
    const idx=indexText(el),start=position(idx,r.startContainer,r.startOffset),end=position(idx,r.endContainer,r.endOffset,true);
    if(end<=start||end-start>24000||!idx.text.slice(start,end).trim())return null;
    return {el,key,start,end,conversation:conversationFor(el),anchor:anchor(idx.text,start,end),range:r.cloneRange()};
  }
  function button(name,hex,action,accent=false,glyph="×"){
    const b=document.createElement('button');b.type='button';b.title=name;b.setAttribute('aria-label',name);
    b.style.cssText='display:grid;place-items:center;flex:none;width:28px;height:28px;box-sizing:border-box;border:0;border-radius:8px;cursor:pointer;background:transparent;color:inherit;padding:0;';
    if(hex){
      const dot=document.createElement('span');dot.style.cssText='display:grid;place-items:center;width:19px;height:19px;border:1px solid #8885;border-radius:50%;background:'+hex+';';
      if(accent){dot.style.outline='2px solid '+hex;dot.style.outlineOffset='2px';}
      b.append(dot);
    }else{
      b.textContent=glyph;b.style.fontSize=glyph==='×'?'22px':'17px';if(glyph==='U')b.style.textDecoration='underline';
    }
    b.addEventListener('pointerdown',e=>e.preventDefault());
    b.addEventListener('click',action);
    b.addEventListener('pointerenter',()=>b.style.backgroundColor='#8882');
    b.addEventListener('pointerleave',()=>b.style.backgroundColor='transparent');
    return b;
  }
  function place(rect){
    bar.style.display='flex';
    const w=bar.getBoundingClientRect().width,h=bar.getBoundingClientRect().height;
    const x=Math.max(8,Math.min(innerWidth-w-8,rect.left+rect.width/2-w/2));
    // Native "Add to chat" usually sits above the selection; prefer below.
    const y=rect.bottom+h+12<innerHeight?rect.bottom+9:Math.max(8,rect.top-h-9);
    bar.style.left=x+'px';bar.style.top=y+'px';
  }
  function show(info){
    if(!info?.el.isConnected)return hide();
    active=info;bar.replaceChildren();clearTimeout(timer);
    const choices=paletteFor(info.el);
    const matching=painted.filter(p=>p.el===info.el&&overlap(p,info));
    const current=matching.find(p=>p.start<=info.start&&p.end>=info.end)?.rec;
    async function apply(hex,mode){
      if(!info.el.isConnected)return hide();
      const idx=indexText(info.el),found=resolve(idx.text,info.anchor);
      if(!found)return hide();
      const matchKeys=aliasesFor(info.el);
      const activeConvo=conversationFor(info.el)||info.conversation;
      const overlaps=records.filter(p=>matchKeys.includes(canonicalKey(p.key))&&(!activeConvo||!p.conversation||p.conversation.id===activeConvo.id)&&(()=>{const pos=resolve(idx.text,p.anchor);return pos&&overlap(pos,found)})());
      const exact=overlaps.find(p=>{const pos=resolve(idx.text,p.anchor);return pos.start===found.start&&pos.end===found.end});
      const convo=activeConvo||current?.conversation;
      const rec={id:exact?.id||uuid(),key:keyFor(info.el)||info.key,hex,mode,...(convo?{conversation:convo}:{}),anchor:anchor(idx.text,found.start,found.end)};
      const next=records.filter(p=>!overlaps.includes(p));
      for(const p of overlaps){const q=resolve(idx.text,p.anchor);
        if(q.start<found.start)next.push({...p,id:uuid(),anchor:anchor(idx.text,q.start,found.start)});
        if(q.end>found.end)next.push({...p,id:uuid(),anchor:anchor(idx.text,found.end,q.end)});
      }
      if(await save([...next,rec])){window.getSelection()?.removeAllRanges();hide();redraw()}
    }
    const separator=()=>{const sep=document.createElement('span');sep.style.cssText='height:19px;width:1px;background:#8884;margin:0 2px';bar.append(sep)};
    for(const c of choices){
      bar.append(button(c.name+' '+c.hex,c.hex,()=>apply(c.hex,current?.mode||'highlight'),c.accent));
    }
    separator();
    const u=button(current?.mode==='underline'?tr('转换为荧光高亮','Convert to highlight'):tr('添加或转换为下划线','Underline'),null,
      ()=>apply(current?.hex||choices[0].hex,current?.mode==='underline'?'highlight':'underline'),false,'U');
    if(current?.mode==='underline')u.style.backgroundColor='#8883';
    bar.append(u);
    bar.append(button(tr('标记备份及迁移','Backup and migration'),null,()=>openManager(),false,'⇅'));
    if(matching.length){
      const sep=document.createElement('span');sep.style.cssText='height:19px;width:1px;background:#8884;margin:0 2px';bar.append(sep);
      bar.append(button(tr('移除标记','Remove mark'),null,async()=>{
        if(await save(records.filter(r=>!matching.some(p=>p.rec.id===r.id)))){window.getSelection()?.removeAllRanges();hide();redraw()}
      }));
    }
    const rects=info.range.getClientRects();const rect=rects.length?rects[rects.length-1]:info.range.getBoundingClientRect();
    if(rect.width||rect.height)place(rect);else hide();
  }
  function element(tag,text,css){
    const e=document.createElement(tag);if(text!==null)e.textContent=text;if(css)e.style.cssText=css;return e;
  }
  function mountManager(container){
    const host=element('div',null,'display:flex;flex-direction:column;gap:14px;max-width:620px;padding:16px;');
    host.setAttribute('data-codex-tweaks-highlighter','');
    container.append(host);
    const title=element('h2',tr('荧光笔 · 标记库','Highlighter · Library'),'font-size:20px;font-weight:600;margin:0;');
    const stats=element('div',tr('正在加载标记库…','Loading marks…'),'font-size:14px;color:inherit;');
    const desc=element('p',tr('导出文件包含已选中的文字、少量上下文以及标记位置、颜色和类型。数据只保存在本机，不随账号自动同步。','Backups include the selected text, short context, position, color and style. Data stays on this device; account sync is not automatic.'),'font-size:13px;line-height:1.6;opacity:.75;margin:0;');
    const actions=element('div',null,'display:flex;gap:8px;flex-wrap:wrap;align-items:center;');
    const status=element('div','', 'font-size:13px;line-height:1.5;min-height:18px;');status.setAttribute('role','status');
    const area=element('textarea',null,'display:none;width:100%;min-height:110px;box-sizing:border-box;border:1px solid #8886;border-radius:8px;background:Canvas;color:CanvasText;padding:9px;resize:vertical;font:12px monospace;');
    area.placeholder=tr('粘贴备份 JSON','Paste JSON backup');
    function report(t){status.textContent=t}
    const groupsPanel=element('div',null,'display:flex;flex-direction:column;gap:8px;max-height:48vh;overflow:auto;');
    let selectedGroup=null,renderedRecords=null,renderedSelection=null,statsRecords=null;
    const groupLabel=g=>g.id==='unknown'?tr('尚未归档的旧标记','Unassigned legacy marks'):(g.title||tr('会话 ','Conversation ')+g.id.split(':').slice(1).join(':'));
    function exportSet(recs,scope='all',markdown=false){
      const value=markdown?groupRecords(recs).map(g=>'## '+groupLabel(g)+'\n\n'+g.records.map(r=>'- '+(r.mode==='underline'?tr('[下划线]','[Underline]'):tr('[高亮]','[Highlight]'))+' '+r.hex+'\n'+r.anchor.quote.split('\n').map(l=>'> '+l).join('\n')).join('\n\n')).join('\n\n'):backupText(recs),url=URL.createObjectURL(new Blob([value],{type:markdown?'text/markdown':'application/json'}));
      const a=element('a',null,'display:none');a.href=url;a.download='codex-highlighter-'+scope+'-'+new Date().toISOString().slice(0,10)+(markdown?'.md':'.json');host.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      report(tr('已请求保存；若未出现下载，请使用复制 JSON。','Download requested. If it does not appear, use Copy JSON.'));
    }
    async function copySet(recs){
      const value=backupText(recs);
      try{await navigator.clipboard.writeText(value);report(tr('已复制备份 JSON','Backup JSON copied'))}
      catch{area.style.display='block';area.value=value;area.focus();area.select();report(tr('请用 ⌘C 复制选中的备份','Select and copy the backup manually'))}
    }
    function renderGroups(){
      if(renderedRecords===records&&renderedSelection===selectedGroup)return;
      renderedRecords=records;renderedSelection=selectedGroup;groupsPanel.replaceChildren();
      const groups=groupRecords(records);
      const group=groups.find(g=>g.id===selectedGroup);
      if(!group){
        selectedGroup=null;
        groupsPanel.append(element('h3',tr('会话','Conversations')+' · '+groups.filter(g=>g.id!=='unknown').length,'font-size:15px;font-weight:600;margin:4px 0;'));
        if(!groups.length)groupsPanel.append(element('p',tr('尚无标记','No marks yet'),'font-size:13px;opacity:.7;'));
        for(const g of groups){
          const row=control(groupLabel(g)+'  ·  '+g.records.length,()=>{selectedGroup=g.id;renderGroups()});
          row.textContent='› '+row.textContent;row.style.textAlign='left';row.style.whiteSpace='normal';row.style.overflowWrap='anywhere';groupsPanel.append(row);
        }
        return;
      }
      const header=element('div',null,'display:flex;gap:8px;flex-wrap:wrap;align-items:center;');
      header.append(control(tr('‹ 全部会话','‹ All conversations'),()=>{selectedGroup=null;renderGroups()}),
        control(tr('导出本会话 JSON','Export conversation JSON'),()=>exportSet(group.records,'conversation')),
        control(tr('导出 Markdown','Export Markdown'),()=>exportSet(group.records,'conversation',true)),
        control(tr('复制本会话 JSON','Copy conversation JSON'),()=>copySet(group.records)));
      groupsPanel.append(header,element('h3',groupLabel(group)+' · '+group.records.length,'font-size:15px;font-weight:600;margin:6px 0;overflow-wrap:anywhere;'));
      if(group.id==='unknown')groupsPanel.append(element('p',tr('旧标记未保存会话 ID。打开原会话并滚动到标记所在回答，匹配后会自动归档；不会凭文字猜测归属。','Old marks lack a conversation ID. Open the original conversation and scroll to the marked response to assign exact matches automatically.'),'font-size:12px;opacity:.7;'));
      for(const rec of group.records){
        const item=element('div',null,'display:flex;gap:10px;align-items:flex-start;border:1px solid #8883;border-radius:9px;padding:9px;');
        const swatch=element('span',null,'width:4px;min-height:22px;align-self:stretch;flex:none;border-radius:4px;background:'+rec.hex+';');
        const content=element('div',null,'flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;');
        const quote=element('div',rec.anchor.quote,'font-size:14px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;max-height:110px;overflow:auto;');
        const kind=element('div',rec.mode==='underline'?tr('下划线','Underline'):tr('荧光高亮','Highlight'),'font-size:11px;opacity:.65;');
        content.append(quote,kind);
        let armed=false;
        const del=control(tr('删除','Delete'),async()=>{
          if(!armed){armed=true;del.textContent=tr('确认删除','Confirm delete');return}
          if(await save(records.filter(r=>r.id!==rec.id))){refresh();report(tr('已删除标记','Mark deleted'))}
        });del.style.flex='none';
        item.append(swatch,content,del);groupsPanel.append(item);
      }
    }
    function refresh(){
      if(!ready){stats.textContent=storageError||tr('正在加载标记库…','Loading marks…');return}
      if(statsRecords!==records){statsRecords=records;const bytes=new TextEncoder().encode(backupText(records)).length;
      stats.textContent=tr('标记数：','Marks: ')+records.length+' · '+tr('备份大小：','Backup size: ')+(bytes/1024).toFixed(1)+' KB · IndexedDB';}renderGroups();
    }
    function control(t,fn){
      const b=element('button',t,'font:inherit;font-size:13px;padding:8px 13px;border-radius:9px;border:1px solid #8885;background:var(--app-color-background-card,Canvas);color:inherit;cursor:pointer;');
      b.type='button';b.addEventListener('click',fn);return b;
    }
    function available(){if(!ready){report(storageError||tr('标记库尚未加载','Library not ready'));return false}return true}
    const file=element('input',null,'display:none');file.type='file';file.accept='.json,application/json';
    async function importText(text){
      if(!available())return;
      try{
        const incoming=parseBackup(text);
        const fresh=await store.read();
        const merged=mergeRecords(fresh,incoming);
        if(!merged.added){records=fresh;refresh();report(tr('没有新增标记，已有记录已跳过。','No new marks; existing records skipped.'));return}
        if(saving){report(tr('请稍后重试','Please retry in a moment'));return}
        saving=true;
        try{await store.write(fresh,merged.records);records=merged.records;channel?.postMessage('changed');schedule()}
        finally{saving=false}
        refresh();report(tr('已导入 ','Imported ')+merged.added+tr(' 条；跳过 ','; skipped ')+merged.skipped+tr(' 条已有记录。',' existing records.'));
      }catch(e){report(tr('导入失败：格式无效或存储失败，未覆盖已有数据。','Import failed: invalid format or storage error. Existing records were not overwritten.'))}
    }
    file.addEventListener('change',async()=>{
      const f=file.files?.[0];if(!f)return;
      try{if(f.size>80*1024*1024)throw Error('too large');await importText(await f.text())}
      catch{report(tr('无法读取备份文件','Could not read backup file'))}
      file.value='';
    });
    actions.append(
      control(tr('导出全部','Export all'),()=>{if(available())exportSet(records)}),
      control(tr('导入 JSON','Import JSON'),()=>{if(available())file.click()}),
      control(tr('复制全部 JSON','Copy all JSON'),()=>{if(available())copySet(records)}),
      control(tr('粘贴导入','Paste import'),()=>{
        area.style.display='block';paste.style.display='block';area.value='';area.focus();report(tr('粘贴备份后点击下方导入','Paste the backup, then click Import pasted JSON'));
      })
    );
    const paste=control(tr('导入粘贴的 JSON','Import pasted JSON'),()=>importText(area.value));paste.style.display='none';
    host.append(title,stats,desc,actions,file,area,paste,status,groupsPanel);refresh();
    const interval=setInterval(refresh,1500);
    return ()=>{clearInterval(interval);host.remove()};
  }
  function openManager(settingsDialog=null){
    if(modal)return;redraw();hide();window.getSelection()?.removeAllRanges();
    modal=element('div',null,'position:fixed;inset:0;background:rgba(0,0,0,.25);display:grid;place-items:center;padding:16px;z-index:2147483647;pointer-events:auto;');
    modal.setAttribute('data-codex-tweaks-highlighter','');modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label',tr('标记库','Highlight library'));
    const panel=element('div',null,'position:relative;width:min(550px,100%);max-height:90vh;overflow:auto;border-radius:17px;background:Canvas;color:CanvasText;box-shadow:0 12px 50px #0003;padding:12px;box-sizing:border-box;');
    const close=element('button','×','position:absolute;right:10px;top:10px;background:transparent;color:inherit;border:0;font-size:25px;cursor:pointer;z-index:1;');close.setAttribute('aria-label',tr('关闭','Close'));
    panel.append(close);modal.append(panel);
    if(settingsDialog?.isConnected){modal.style.position='absolute';(settingsDialog).append(modal)}else root.append(modal);schedulePaint();
    const cleanup=mountManager(panel);settingsCleanup=cleanup;
    function dismiss(){cleanup();modal?.remove();modal=null;settingsCleanup=null;schedulePaint()}
    close.addEventListener('click',dismiss);
    modal.addEventListener('pointerdown',e=>{if(e.target===modal)dismiss()});
    modal.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();dismiss()}});
    close.focus();
  }
  const removeSettingsEntry=installSettingsEntry({document,root,open:openManager});
  function selected(){
    clearTimeout(timer);timer=setTimeout(()=>{const info=getSelectionInfo();if(info)show(info);else hide()},100);
  }
  function hit(x,y,target){
    const el=rootFor(target);if(!el)return null;
    return painted.find(p=>p.el===el&&Array.from(p.range.getClientRects()).some(r=>x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom));
  }
  add(document,'pointerup',e=>{if(!e.composedPath().includes(bar)&&!modal&&!asElement(e.target)?.closest('[data-codex-tweaks-highlighter]')&&e.button===0)selected()},true);
  add(document,'keyup',e=>{if(e.key==='Escape')hide();else if(!modal&&!asElement(e.target)?.closest('[data-codex-tweaks-highlighter]')&&(e.shiftKey||e.key==='Shift'))selected()},true);
  add(document,'pointerdown',e=>{if(!e.composedPath().includes(bar))hide()},true);
  add(document,'contextmenu',e=>{
    const selection=getSelectionInfo();if(selection)return;
    const p=hit(e.clientX,e.clientY,e.target);if(!p)return;
    e.preventDefault();e.stopPropagation();
    const idx=indexText(p.el);
    show({...p,key:p.rec.key,conversation:p.rec.conversation||conversationFor(p.el),anchor:anchor(idx.text,p.start,p.end)});
  },true);
  add(window,'resize',()=>{hide();schedulePaint()});
  add(document,'scroll',()=>{hide();schedulePaint()},true);
  add(window,'popstate',()=>{hide();schedule()});
  add(window,'hashchange',()=>{hide();schedule()});
  if(channel)channel.onmessage=async()=>{if(!disposed&&store&&!saving){try{records=await store.read();schedule()}catch{}}};
  openStore().then(async db=>{
    if(disposed){db.close();return}store=db;records=await store.read();if(disposed)return;ready=true;schedule();
  }).catch(e=>{storageError=tr('标记库打开失败：旧版数据未删除','Could not open mark database; old data has not been deleted');console.error('[ct-highlighter]',e)});

  const observer=new MutationObserver(mutations=>{
    if(modal&&!modal.isConnected){settingsCleanup?.();settingsCleanup=null;modal=null;schedulePaint()}
    if(mutations.every(m=>m.target===style||m.target===ink||asElement(m.target)?.closest('[data-codex-tweaks-highlighter]')||bar.contains(m.target)))return;
    if(mutations.every(m=>m.type==='attributes'&&(m.attributeName==='style'||m.attributeName==='class'))){schedulePaint();return}
    clearTimeout(pendingMutation);pendingMutation=setTimeout(schedule,120);
  });
  observer.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['data-message-id','data-transcript-key','data-message-author-role','data-chatgpt-selection-conversation-id','data-response-annotation-conversation','data-chatgpt-conversation-selection-target','data-above-composer-conversation-id','data-conversation-id','data-app-action-sidebar-thread-active','data-app-action-sidebar-thread-id','data-app-action-sidebar-thread-title','href','class','style']});
  schedule();
  const cleanup=()=>{
    if(disposed)return;disposed=true;
    observer.disconnect();listeners.forEach(fn=>fn());clearTimeout(timer);clearTimeout(pendingMutation);cancelAnimationFrame(raf);cancelAnimationFrame(paintRAF);channel?.close();store?.close();settingsCleanup?.();removeSettingsEntry();modal?.remove();ink.remove();
    for(const n of names)CSS.highlights.delete(n);
    style.remove();bar.remove();
  };
  onCleanup(cleanup);
  return cleanup;
}
