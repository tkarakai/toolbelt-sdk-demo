// A catalog the plugin searches (`ui.tag-search`, SDK 0.33.0): Forms › Links' pickers ask SDK
// Explorer for fixtures by topic; without the capability the catalog says nothing of it.
import {expect,test} from 'bun:test';
import {LINK_SEARCH_LABEL,linkSearch} from '../src/tag-search';
import {initialState} from '../src/scenarios';
import {manifest,started} from './host';

const ALL=[...manifest.capabilities.required,...manifest.capabilities.optional];

test('ui.tag-search is optional',()=>{expect(manifest.capabilities.optional).toContain('ui.tag-search');expect(manifest.capabilities.required).not.toContain('ui.tag-search');});

test('Links’ catalog says it searches, and the picker’s search finds fixtures by topic, the most shared first',async()=>{
 const t=await started(initialState());
 try{
  await t.open('screen:forms');
  expect((t.page('screen:forms').tagCatalogs as any).links.search).toBe(true);
  // "tidy up" names no fixture: Tidy the table and Sort the queue share both topics, then the rest.
  expect(await t.host.tagSearch('links','tidy up')).toEqual({values:['f6','f8','f7','f10'],label:LINK_SEARCH_LABEL});
  expect(await t.host.tagSearch('links','offline')).toMatchObject({values:[],note:expect.stringContaining('offline')});
  expect(await t.host.tagSearch('links','zebra')).toBeNull();
  // Too short to ask, or another catalog: nothing.
  expect(await t.host.tagSearch('links','up')).toBeNull();
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('without ui.tag-search the catalog is as before and nothing is asked',async()=>{
 const t=await started(initialState(),undefined,ALL.filter((c:string)=>c!=='ui.tag-search'));
 try{
  await t.open('screen:forms');
  expect((t.page('screen:forms').tagCatalogs as any).links.search).toBeUndefined();
  expect(await t.host.tagSearch('links','tidy up')).toBeNull();
 }finally{await t.host.close();}
});

test('the topics rank each fixture once',()=>{
 expect(linkSearch('plan writing')!.values).toEqual(['f1','f4','f12']);
 expect(linkSearch('CLEAN')!.values).toEqual(['f6','f7','f10','f11']);
});
