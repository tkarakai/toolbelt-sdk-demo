// SDK 0.34.0 (ToolBelt 0.46.0): screen roles in the manifest, navigation to another plugin's screen
// (`navigate.plugins`, optional, with its fallback) and a required tags field, through the production
// SDK and its fake host.
import {expect,test} from 'bun:test';
import {PERSON,SCREEN_ROLES,validatePackage} from '@toolbelt/sdk';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {ACTIONS,FORMS} from '../src/declarations';
import {MISSING_PLUGIN,NAVIGATE_PLUGINS_HOST,PLUGIN_ID} from '../src/actions';
import {TYPES} from '../src/scenarios';
import {find,manifest,started,type Page} from './host';

const ALL=[...manifest.capabilities.required,...manifest.capabilities.optional];
const without=(...caps:string[])=>ALL.filter(c=>!caps.includes(c));
const results=(p:Page)=>find(p,'card','results');
const button=(p:Page,id:string)=>results(p).actions?.find(a=>a.id===id);

test('every screen is a tab (role content): none is a settings page, and packaging accepts the manifest',()=>{
 expect(SCREEN_ROLES).toContain('content');
 for(const s of manifest.screens)expect(s.role).toBe('content');
 // Only content screens can be the default or have a shortcut; SDK Explorer keeps both.
 expect(manifest.screens.filter((s:{default?:boolean})=>s.default).map((s:{id:string})=>s.id)).toEqual(['gallery']);
 // validatePackage refuses a screen without a role; give it the files the manifest names.
 const root=mkdtempSync(join(tmpdir(),'sdk-demo-roles-'));
 try{
  writeFileSync(join(root,'toolbelt.json'),JSON.stringify(manifest));
  for(const file of [manifest.entry,manifest.migration.entry,...Object.values(manifest.assets) as string[]]){mkdirSync(join(root,dirname(file)),{recursive:true});writeFileSync(join(root,file),'');}
  expect(()=>validatePackage(root)).not.toThrow();
  writeFileSync(join(root,'toolbelt.json'),JSON.stringify({...manifest,screens:manifest.screens.map(({role:_,...s}:{role:string})=>s)}));
  expect(()=>validatePackage(root)).toThrow('every screen needs a "role"');
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('navigate.plugins is optional and its actions are declared view actions; the host minimum is kept',()=>{
 expect(manifest.capabilities.optional).toContain('navigate.plugins');expect(manifest.capabilities.required).not.toContain('navigate.plugins');
 expect(manifest.requires.host).toBe('>=0.20.0');
 expect(PLUGIN_ID).toBe(manifest.id);
 for(const id of ['go-views','go-views-plugin','go-missing-plugin'] as const)expect(ACTIONS[id].effect).toBe('view');
});

test('with navigate.plugins: Show on Views by plugin id names SDK Explorer, and a missing plugin is asked for and logged by ToolBelt',async()=>{
 const t=await started();
 try{
  await t.open('screen:actions');
  const p=t.page('screen:actions');
  expect(button(p,'go-views-plugin')?.disabled).toBeFalsy();expect(button(p,'go-missing-plugin')?.disabled).toBeFalsy();
  expect(JSON.stringify(results(p))).toContain(`plugin: \\"${PLUGIN_ID}\\"`);
  const own=await t.event('screen:actions',PERSON,'go-views-plugin',{});
  expect(own).toMatchObject({handled:true});expect(own.navigations).toEqual([{screen:'views',select:'t2',plugin:PLUGIN_ID}]);expect(own.toasts).toEqual([]);
  const missing=await t.event('screen:actions',PERSON,'go-missing-plugin',{});
  expect(missing).toMatchObject({handled:true});expect(missing.navigations).toEqual([{screen:'main',plugin:MISSING_PLUGIN}]);
  expect(missing.toasts.map(x=>x.text)).toEqual([expect.stringContaining('ToolBelt logs why and nothing moves')]);
  // An agent's copy navigates the same way, tagged with its own event.
  const agent=await t.event('screen:actions','agent:s1:actions','go-views-plugin',{});
  expect(agent.navigations).toEqual([{screen:'views',select:'t2',plugin:PLUGIN_ID}]);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('without navigate.plugins: the actions are disabled, say what they need, send nothing and toast the fallback',async()=>{
 const t=await started(undefined,undefined,without('navigate.plugins'));
 try{
  await t.open('screen:actions');
  const p=t.page('screen:actions');
  expect(button(p,'go-views-plugin')?.disabled).toBe(true);expect(button(p,'go-missing-plugin')?.disabled).toBe(true);
  expect(button(p,'go-views')).not.toHaveProperty('disabled');
  expect(JSON.stringify(results(p))).toContain(`needs ToolBelt ${NAVIGATE_PLUGINS_HOST} (navigate.plugins)`);
  for(const name of ['go-views-plugin','go-missing-plugin']){
   const r=await t.event('screen:actions',PERSON,name,{});
   expect(r.handled).toBe(false);expect(r.navigations).toEqual([]);
   expect(r.toasts.map(x=>x.text)).toEqual([`Opening another plugin’s screen needs ToolBelt ${NAVIGATE_PLUGINS_HOST} or newer`]);
  }
  expect(t.host.messages.filter(m=>m.type==='navigate')).toEqual([]);
  // Navigating within SDK Explorer needs only `navigate`.
  expect((await t.event('screen:actions',PERSON,'go-views',{})).navigations).toEqual([{screen:'views',select:'t2'}]);
 }finally{await t.host.close();}
});

const typeField=(t:Awaited<ReturnType<typeof started>>)=>{const f=find(t.page('screen:forms'),'form','preferences').fields.find(x=>x.id==='type');if(f?.type!=='tags')throw Error('Missing the Type field');return f;};

test('Forms › Type is a required tags field: a type is always set, changed by picking another, and an empty list is refused',async()=>{
 const t=await started();
 try{
  await t.open('screen:forms');
  expect(typeField(t)).toMatchObject({required:true,value:[{key:'type',value:'Feature'}],keys:[{key:'type',values:TYPES}]});
  expect(FORMS.preferences.fields.type.describe).toContain('Bug, Feature or Chore');
  await t.event('screen:forms',PERSON,'field',{form:'preferences',field:'type',value:[{key:'type',value:'Bug'}]});
  expect(typeField(t).value).toEqual([{key:'type',value:'Bug'}]);
  // An older host shows the × and sends the empty list: SDK Explorer refuses it (InvalidInput) and keeps Bug.
  const empty=await t.event('screen:forms',PERSON,'field',{form:'preferences',field:'type',value:[]});
  expect(empty.error).toContain('Type always holds a value');
  const other=await t.event('screen:forms',PERSON,'field',{form:'preferences',field:'type',value:[{key:'type',value:'Epic'}]});
  expect(other.error).toContain('Type takes one of Bug, Feature, Chore');
  expect(typeField(t).value).toEqual([{key:'type',value:'Bug'}]);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});
