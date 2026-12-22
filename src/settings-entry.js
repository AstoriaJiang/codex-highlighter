// Public DOM only. No native settings module/route registration or private UI API.
const OWNER='[data-codex-tweaks-highlighter]';
const exactSetting=/^(?:settings|设置|設定|環境設定)$/i;
const sectionNames=/^(?:general(?: settings)?|personalization|appearance|notifications|data controls|security|keyboard shortcuts|plugins|integrations|account|常规(?:设置)?|通用(?:设置)?|个性化|外观|通知|数据控制|安全|键盘快捷键|快捷键|插件|集成|账户|帐号|账号|一般|個人化|外觀|通知|資料控制|安全性|鍵盤快速鍵|外掛|帳戶)$/i;
export function isSettingsPath(value,base='https://example.invalid/'){
  try {
    const u=new URL(value,base),origin=new URL(base).origin;
    if(u.origin!==origin)return false;
    return /^\/settings(?:\/|$)/.test(u.pathname)||/^#\/?settings(?:\/|$)/.test(u.hash);
  }catch{return false}
}
export function hasSettingsSections(labels){
  return new Set(labels.map(s=>String(s||'').replace(/\s+/g,' ').trim().toLowerCase()).filter(s=>sectionNames.test(s))).size>=2;
}
function visible(el){
  if(!el?.isConnected||el.closest(OWNER)||el.getAttribute('aria-hidden')==='true')return false;
  const r=el.getBoundingClientRect();const cs=getComputedStyle(el);
  return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none';
}
function settingsLinks(el){
  return [...el.querySelectorAll('a[href]')].filter(a=>visible(a)&&isSettingsPath(a.getAttribute('href'),location.href));
}
function dialogTitle(dialog){
  const byId=dialog.getAttribute('aria-labelledby')?.split(/\s+/).map(id=>dialog.ownerDocument.getElementById(id)?.textContent||'').join(' ');
  return (dialog.getAttribute('aria-label')||byId||dialog.querySelector('h1,h2,[role=heading]')?.textContent||'').trim();
}
function labels(el){
  return [...el.querySelectorAll('button,[role=tab],[role=menuitem],a[href]')].filter(visible).map(x=>(x.getAttribute('aria-label')||x.textContent||'').trim());
}
// Returns an actual visible settings navigation/dialog or a route-confirmed fallback.
export function findSettingsSurface(doc){
  // Codex 26.1215.61830 actually exposes this stable attribute in its
  // settings navigation component. It works with modal/memory-router settings
  // and with button-based settings navigation (no href required).
  const exact=[...doc.querySelectorAll('[data-settings-nav-scroll-container]')].filter(visible).at(-1);
  if(exact){
    const dialog=exact.closest('dialog,[role=dialog],[aria-modal=true]');
    return {container:exact,dialog:dialog&&visible(dialog)?dialog:null,mode:'native-sidebar'};
  }
  const route=isSettingsPath(doc.location.href,doc.location.href);
  const dialogs=[...doc.querySelectorAll('dialog,[role=dialog],[aria-modal=true]')].filter(visible).reverse();
  for(const dialog of dialogs){
    const links=settingsLinks(dialog);
    const title=dialogTitle(dialog);
    if(links.length<2&&!(exactSetting.test(title)&&hasSettingsSections(labels(dialog))))continue;
    const candidates=[...dialog.querySelectorAll('nav,[role=navigation],[role=tablist]')].filter(visible);
    const nav=candidates.find(n=>settingsLinks(n).length>=2||hasSettingsSections(labels(n)));
    return {container:nav||dialog,dialog,mode:nav?'navigation':'dialog'};
  }
  if(!route)return null;
  const nav=[...doc.querySelectorAll('nav,[role=navigation],[role=tablist]')].filter(visible)
    .find(n=>settingsLinks(n).length>=2||hasSettingsSections(labels(n)));
  return {container:nav||null,dialog:null,mode:nav?'navigation':'route'};
}
export function installSettingsEntry({document:doc,root,open,label='荧光笔 · Highlighter'}){
  const button=doc.createElement('button');
  button.type='button';button.textContent=label;button.setAttribute('data-codex-tweaks-highlighter','settings-entry');
  button.title='Open highlight library (Ctrl+Option+H)';
  let current=null,disposed=false;
  function sync(){
    if(disposed)return;
    const surface=findSettingsSurface(doc);
    if(!surface){current=null;button.remove();return}
    const parent=surface.container||root;
    if(button.parentNode!==parent||surface.mode!==current?.mode){
      current=surface;
      const base='font:inherit;font-size:13px;font-weight:500;border:1px solid rgba(128,128,128,.28);border-radius:8px;padding:8px 12px;cursor:pointer;background:Canvas;color:CanvasText;white-space:nowrap;box-sizing:border-box;pointer-events:auto;';
      button.style.cssText=base+(surface.mode==='native-sidebar'
        ?'position:sticky;top:0;z-index:3;display:flex;align-items:center;width:100%;flex-shrink:0;min-height:34px;margin:0 0 4px;text-align:left;background:var(--app-color-background-card,Canvas);'
        :surface.mode==='navigation'
        ?'display:block;max-width:100%;margin:6px 4px;text-align:left;'
        :surface.mode==='dialog'?'position:absolute;left:12px;bottom:12px;z-index:99;':'position:fixed;left:18px;bottom:18px;z-index:2147483646;box-shadow:0 4px 18px #0002;');
      if(surface.mode==='native-sidebar')parent.prepend(button);else parent.append(button);
    }else {current=surface;if(surface.mode==='native-sidebar'&&parent.firstElementChild!==button)parent.prepend(button)}
  }
  const click=e=>{e.preventDefault();e.stopPropagation();open(current?.dialog||null)};
  const key=e=>{
    if(e.code==='KeyH'&&e.ctrlKey&&e.altKey&&!e.metaKey&&!e.shiftKey&&!e.repeat){
      e.preventDefault();e.stopPropagation();open(findSettingsSurface(doc)?.dialog||null);
    }
  };
  button.addEventListener('click',click);
  doc.addEventListener('keydown',key,true);
  let timer=0;
  const observer=new MutationObserver(()=>{if(!timer)timer=setTimeout(()=>{timer=0;sync()},150)});
  observer.observe(doc.body,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-hidden','aria-modal','aria-label','hidden','href']});
  const interval=setInterval(sync,1200);
  sync();
  return ()=>{if(disposed)return;disposed=true;clearTimeout(timer);clearInterval(interval);observer.disconnect();doc.removeEventListener('keydown',key,true);button.remove()};
}
