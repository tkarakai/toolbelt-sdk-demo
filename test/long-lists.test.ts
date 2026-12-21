// Long lists (SDK 0.18.0): drawers sent only when asked (`ui.lazy-panes`), a section's button for
// rows it leaves out (`ui.section-more`) and keys that take their values from a catalog
// (`ui.catalog-values`), each with its fallback on a host without the capability.
import {expect,test} from 'bun:test';
import {PERSON,type Field} from '@toolbelt/sdk';
import {initialState,LINK_FIXTURES,OLDER,OLDER_STEP} from '../src/scenarios';
import {find,manifest,started,type Page} from './host';

const AGENT='agent:s1:table';
const ALL=[...manifest.capabilities.required,...manifest.capabilities.optional];
const without=(...caps:string[])=>ALL.filter((c:string)=>!caps.includes(c));
const links=(p:Page)=>(find(p,'form','preferences').fields.find(f=>f.id==='links') as Extract<Field,{type:'tags'}>);
const doneSection=(p:Page)=>find(p,'table','queue').sections!.find(s=>s.id==='done')!;
const olderRows=(p:Page)=>find(p,'table','queue').rows.filter(r=>r.id.startsWith('old')).map(r=>r.id);

test('the new capabilities are optional',()=>{
 for(const cap of ['ui.lazy-panes','ui.section-more','ui.rich-tag-picker','ui.catalog-values']){
  expect(manifest.capabilities.optional).toContain(cap);expect(manifest.capabilities.required).not.toContain(cap);
 }
});

test('items’ drawers are sent only for the rows ToolBelt asks for',async()=>{
 const t=await started();
 try{
  await t.open('screen:actions');
  const before=find(t.page('screen:actions'),'table','act-items').rows;
  expect(before.every(r=>r.lazyPane===true&&r.pane===undefined)).toBe(true);
  await t.host.panes('screen:actions',{'act-items':['i2']});
  const after=find(t.page('screen:actions'),'table','act-items').rows;
  expect(after.filter(r=>r.pane).map(r=>r.id)).toEqual(['i2']);
  expect(after.find(r=>r.id==='i2')!.pane![0]).toMatchObject({type:'form',id:'item-pane'});
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('without ui.lazy-panes every item’s drawer is sent, as before',async()=>{
 const t=await started(initialState(),undefined,without('ui.lazy-panes'));
 try{
  await t.open('screen:actions');
  const rows=find(t.page('screen:actions'),'table','act-items').rows;
  expect(rows.every(r=>r.lazyPane===undefined&&r.pane?.[0]?.type==='form')).toBe(true);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('Done offers its older fixtures a few at a time, in the copy that asked',async()=>{
 const t=await started();
 try{
  await t.open('screen:table');await t.open('screen:table',AGENT);
  expect(olderRows(t.page('screen:table'))).toEqual([]);
  expect(doneSection(t.page('screen:table')).more).toMatchObject({id:'queue-more',label:`Show ${OLDER_STEP} older`});
  expect(await t.event('screen:table',PERSON,'queue-more',{table:'queue',section:'done'})).toMatchObject({handled:true});
  expect(olderRows(t.page('screen:table'))).toEqual(OLDER.slice(0,OLDER_STEP).map(o=>o.id));
  expect(olderRows(t.page('screen:table',AGENT))).toEqual([]);
  for(let i=OLDER_STEP;i<OLDER.length;i+=OLDER_STEP)await t.event('screen:table',PERSON,'queue-more',{table:'queue',section:'done'});
  expect(olderRows(t.page('screen:table'))).toHaveLength(OLDER.length);
  expect(doneSection(t.page('screen:table')).more).toBeUndefined();
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('without ui.section-more Done lists every older fixture and has no button',async()=>{
 const t=await started(initialState(),undefined,without('ui.section-more'));
 try{
  await t.open('screen:table');
  expect(olderRows(t.page('screen:table'))).toHaveLength(OLDER.length);
  expect(doneSection(t.page('screen:table')).more).toBeUndefined();
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('Links’ keys share one catalog and list no values of their own',async()=>{
 const t=await started();
 try{
  await t.open('screen:forms');
  const p=t.page('screen:forms');
  expect(Object.keys(p.tagCatalogs?.links?.details??{})).toEqual(LINK_FIXTURES);
  for(const k of links(p).keys){expect(k.catalog).toBe('links');expect(k.values).toBeUndefined();}
  expect(links(p).keys[0]).toMatchObject({suggested:[{value:'f3'}],unavailable:{f12:'Would block itself'}});
  // The catalog goes only where a key names it.
  await t.open('screen:gallery');expect(t.page('screen:gallery').tagCatalogs).toBeUndefined();
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('without ui.catalog-values the SDK lists the catalog’s values on each key',async()=>{
 const t=await started(initialState(),undefined,without('ui.catalog-values'));
 try{
  await t.open('screen:forms');
  for(const k of links(t.page('screen:forms')).keys){expect(k.catalog).toBe('links');expect(k.values).toEqual(LINK_FIXTURES);}
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('without ui.rich-tag-picker Links is a plain picker with its values',async()=>{
 const t=await started(initialState(),undefined,without('ui.rich-tag-picker','ui.catalog-values'));
 try{
  await t.open('screen:forms');
  const p=t.page('screen:forms');
  expect(p.tagCatalogs).toBeUndefined();
  for(const k of links(p).keys){expect(k.catalog).toBeUndefined();expect(k.values).toEqual(LINK_FIXTURES);}
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});
