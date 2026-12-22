import test from 'node:test';
import assert from 'node:assert/strict';
import {isSettingsPath,hasSettingsSections,findSettingsSurface} from '../src/settings-entry.js';
import fs from 'node:fs';
const base='https://local.test/c/123';
test('manifest no longer requests failing settingsSections adapter',()=>{
  const p=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url),'utf8'));
  assert.equal(p.name,'ct-highlighter');assert.equal(p.version,'1.1.3');
  assert.equal(p.codexTweaks.apiVersion,3);
  assert.equal(p.codexTweaks.ui,undefined);
  assert.doesNotMatch(fs.readFileSync(new URL('../src/index.js',import.meta.url),'utf8'),/ui\?\.settingsSections|settingsRegistration/);
});
test('detects settings routes and rejects external or unrelated paths',()=>{
  assert.equal(isSettingsPath('/settings/general-settings',base),true);
  assert.equal(isSettingsPath('/settings',base),true);
  assert.equal(isSettingsPath('#/settings/personalization',base),true);
  assert.equal(isSettingsPath('/local/settings-thread',base),false);
  assert.equal(isSettingsPath('https://other.test/settings',base),false);
});
test('settings navigation labels in English and Chinese',()=>{
  assert.equal(hasSettingsSections(['通用','个性化','外观']),true);
  assert.equal(hasSettingsSections(['General','Data controls']),true);
  assert.equal(hasSettingsSections(['Appearance','Appearance']),false);
  assert.equal(hasSettingsSections(['Copy','Close','Settings']),false);
});
test('route fallback works without private settings module or navigation',()=>{
  const doc={location:{href:'https://local.test/settings/general-settings'},querySelectorAll(){return []}};
  assert.deepEqual(findSettingsSurface(doc),{container:null,dialog:null,mode:'route'});
  doc.location.href='https://local.test/c/123';
  assert.equal(findSettingsSurface(doc),null);
});

test('exact observed navigation attribute wins even with memory router and no links',()=>{
  const previous=globalThis.getComputedStyle;
  globalThis.getComputedStyle=()=>({visibility:'visible',display:'flex'});
  try{
    const nav={isConnected:true,closest:()=>null,getAttribute:()=>null,getBoundingClientRect:()=>({width:230,height:600})};
    const doc={location:{href:'https://local.test/c/123'},querySelectorAll(selector){return selector==='[data-settings-nav-scroll-container]'?[nav]:[]}};
    assert.deepEqual(findSettingsSurface(doc),{container:nav,dialog:null,mode:'native-sidebar'});
  }finally{globalThis.getComputedStyle=previous}
});
