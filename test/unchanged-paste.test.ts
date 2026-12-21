// Already so (event.unchanged) and a one-line composer that takes a pasted list (ui.composer-lines),
// through the production SDK and its fake host, with each fallback.
import {expect,test} from 'bun:test';
import {PERSON} from '@toolbelt/sdk';
import {find,manifest,started} from './host';

const ALL=[...manifest.capabilities.required,...manifest.capabilities.optional];
const without=(...caps:string[])=>ALL.filter(c=>!caps.includes(c));

test('Mark done on items already done answers unchanged, records nothing, and the Results card says so',async()=>{
 const t=await started();
 try{
  await t.open('screen:actions');
  // i3 is done already.
  const one=await t.event('screen:actions',PERSON,'item-done',{rowId:'i3'});
  expect(one).toMatchObject({handled:true,unchanged:true});expect(one.records).toEqual([]);
  const bulk=await t.event('screen:actions',PERSON,'items-done',{rowIds:['i3']});
  expect(bulk).toMatchObject({handled:true,unchanged:true});expect(bulk.data).toBeUndefined();
  // A change still reports what it did.
  const real=await t.event('screen:actions',PERSON,'items-done',{rowIds:['i1','i3']});
  expect(real.unchanged).toBeUndefined();expect(real.data).toEqual({done:1});expect(real.records.length).toBe(1);
  expect(JSON.stringify(find(t.page('screen:actions'),'card','results'))).toContain('unchanged (already so)');
 }finally{await t.host.close();}
 // Hosts without event.unchanged read it as plain handled.
 const u=await started(undefined,undefined,without('event.unchanged'));
 try{const r=await u.event('screen:actions',PERSON,'item-done',{rowId:'i3'});expect(r.handled).toBe(true);expect(r).not.toHaveProperty('unchanged');}
 finally{await u.host.close();}
});

test('a pasted list adds an item per line, keeping indents; older hosts get a one-line composer',async()=>{
 const t=await started();
 try{
  await t.open('screen:actions');
  expect(find(t.page('screen:actions'),'composer','items-paste')).toMatchObject({single:true,lines:true,action:{id:'add-lines'}});
  const r=await t.event('screen:actions',PERSON,'add-lines',{composer:'items-paste',text:'Buy milk\n  Two litres\n\nCall the fitter'});
  expect(r.handled).toBe(true);expect(r.data).toEqual({ids:['i4','i5','i6']});
  expect(t.state.actions.items.slice(3).map(i=>[i.title,i.note])).toEqual([['Buy milk',''],['Two litres','Indented 2 in the paste: the event keeps each line’s indent.'],['Call the fitter','']]);
  expect(r.records.map(x=>x.kind)).toEqual(['add','add','add']);
  const empty=await t.event('screen:actions',PERSON,'add-lines',{composer:'items-paste',text:' \n '});
  expect(empty.error).toContain('paste a list');
  // At most 20 items from one paste.
  await t.event('screen:actions',PERSON,'add-lines',{composer:'items-paste',text:Array.from({length:30},(_,i)=>`Line ${i}`).join('\n')});
  expect(t.state.actions.items.length).toBe(6+20);
 }finally{await t.host.close();}
 const u=await started(undefined,undefined,without('ui.composer-lines'));
 try{await u.open('screen:actions');const c=find(u.page('screen:actions'),'composer','items-paste');expect(c.single).toBe(true);expect(c).not.toHaveProperty('lines');}
 finally{await u.host.close();}
 const v=await started(undefined,undefined,without('ui.composer','ui.composer-lines'));
 try{await v.open('screen:actions');expect(JSON.stringify(v.page('screen:actions'))).not.toContain('items-paste');}
 finally{await v.host.close();}
});
