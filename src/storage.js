import {fromLegacyKey,canonicalKey} from './conversations.js';
// Local-only records. Migrate v1 once, leaving its snapshot untouched for rollback.
export const LEGACY='ct-highlighter.records.v1';
export const DB_NAME='ct-highlighter';
const FORMAT='codex-highlighter-backup';
export function normalize(r){
  if(!r||typeof r.id!=='string'||!r.id||r.id.length>256||
     typeof r.key!=='string'||!r.key||r.key.length>4096||!/^#[0-9a-f]{6}$/i.test(r.hex))return null;
  const a=r.anchor;
  if(!a||typeof a.quote!=='string'||!a.quote.trim()||a.quote.length>24000||
     typeof a.before!=='string'||typeof a.after!=='string'||
     a.before.length>48||a.after.length>48||
     !Number.isSafeInteger(a.start)||a.start<0||a.end!==a.start+a.quote.length)return null;
  if(r.mode!==undefined&&!['highlight','underline'].includes(r.mode))return null;
  const c=r.conversation;
  if(c!==undefined&&c!==null&&(!c||typeof c.id!=='string'||!c.id||c.id.length>260||typeof c.title!=='string'||c.title.length>300))return null;
  const conversation=c?{id:c.id,title:c.title}:fromLegacyKey(r.key);
  return {id:r.id,key:r.key,hex:r.hex.toLowerCase(),mode:r.mode||'highlight',
    anchor:{start:a.start,end:a.end,quote:a.quote,before:a.before,after:a.after},...(conversation?{conversation}:{})};
}
export function validatedRecords(raw){
  if(!Array.isArray(raw)||raw.length>200000)throw Error('Invalid record array');
  return raw.map(x=>{const r=normalize(x);if(!r)throw Error('Invalid highlight record');return r});
}
export function backupText(records){
  return JSON.stringify({format:FORMAT,version:2,exportedAt:new Date().toISOString(),records});
}
export function parseBackup(text){
  if(typeof text!=='string'||text.length>80*1024*1024)throw Error('Backup is too large');
  const raw=JSON.parse(text);
  if(Array.isArray(raw))return validatedRecords(raw);
  if(raw?.format!==FORMAT||![1,2].includes(raw.version))throw Error('Unrecognized backup');
  return validatedRecords(raw.records);
}
function identity(r){return JSON.stringify([canonicalKey(r.key),r.anchor.start,r.anchor.end,r.anchor.quote,r.anchor.before,r.anchor.after])}
export function mergeRecords(existing,incoming){
  const ids=new Set(existing.map(r=>r.id)), anchors=new Set(existing.map(identity));
  const added=[];
  for(const r of incoming){
    const a=identity(r);
    if(ids.has(r.id)||anchors.has(a))continue;
    added.push(r);ids.add(r.id);anchors.add(a);
  }
  return {records:[...existing,...added],added:added.length,skipped:incoming.length-added.length};
}
function request(r){return new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function done(tx){return new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Transaction aborted'))})}
function legacy(){
  const raw=localStorage.getItem(LEGACY);
  if(!raw)return [];
  return validatedRecords(JSON.parse(raw));
}
export async function openStore(){
  const open=indexedDB.open(DB_NAME,1);
  open.onupgradeneeded=()=>{const db=open.result;db.createObjectStore('records',{keyPath:'id'});db.createObjectStore('meta')};
  const db=await request(open);
  try{
    const tx=db.transaction(['records','meta'],'readwrite'), complete=done(tx), meta=tx.objectStore('meta');
    const migrated=await request(meta.get('v1Migrated'));
    if(!migrated){
      let old;
      try{old=legacy()}catch(e){tx.abort();await complete.catch(()=>{});throw e}
      const records=tx.objectStore('records');
      for(const r of old)records.put(r);
      meta.put(true,'v1Migrated');
    }
    await complete;
    return {
      async read(){return validatedRecords(await request(db.transaction('records','readonly').objectStore('records').getAll()))},
      async write(previous,next){
        const old=new Map(previous.map(r=>[r.id,r])), incoming=new Map(next.map(r=>[r.id,r]));
        const tx=db.transaction('records','readwrite'), complete=done(tx), store=tx.objectStore('records');
        for(const [id] of old)if(!incoming.has(id))store.delete(id);
        for(const [id,r] of incoming)if(old.get(id)!==r)store.put(r);
        await complete;
      },
      close(){db.close()}, label:'IndexedDB'
    };
  }catch(e){db.close();throw e}
}
