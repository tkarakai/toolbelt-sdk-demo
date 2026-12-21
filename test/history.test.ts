// Per-record history through the production SDK: records from item actions (a field change with
// display text, rows added and removed, a sensitive share code), reverts that put a change back,
// refusals (moved on since, gone, Rename always), the drawer's `history` node only with `ui.history`,
// and the snapshot exclusion with a cache that is really written.
import {expect,test} from 'bun:test';
import {PERSON,type RecordChange} from '@toolbelt/sdk';
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ACTIONS} from '../src/declarations';
import {find,manifest,started,walk,type Page} from './host';

const AGENT='agent:s1:actions';
const S='screen:actions';
type Started=Awaited<ReturnType<typeof started>>;
const act=(t:Started,name:string,payload?:unknown,instance=PERSON)=>t.event(S,instance,name,payload);
const historyNodes=(p:Page)=>walk(p).filter(n=>n.type==='history');
/** A record as ToolBelt hands it back to `onRevert`: the reported fields, the action's name and its `revert`. */
const back=(t:Started,name:string,r:RecordChange)=>t.host.revert({row:r.row,name,revert:r.revert,kind:r.kind??'change',...(r.field?{field:r.field}:{}),...(r.sensitive?{}:{from:r.from,to:r.to}),surface:S});

test('item actions report what they changed, as the drawer labels it, and only revertible ones carry revert',async()=>{
 const t=await started();
 try{
  await t.open(S);
  const raise=await act(t,'item-raise',{rowId:'i1'});
  expect(raise.records).toEqual([{row:'i1',field:'Priority',from:'Normal',to:'High',revert:{op:'set',field:'priority',value:'normal',now:'high'}}]);
  expect((await act(t,'item-done',{rowId:'i1'})).records).toEqual([{row:'i1',field:'State',from:'Open',to:'Done',revert:{op:'set',field:'done',value:false,now:true}}]);
  expect((await act(t,'item-add-note',{rowId:'i2'})).records).toEqual([{row:'i2',field:'Note',from:'—',to:'A fixture note.',revert:{op:'set',field:'note',value:'',now:'A fixture note.'}}]);
  expect((await act(t,'item-clear-note',{rowId:'i2'})).records[0]).toMatchObject({field:'Note',from:'A fixture note.',to:'—'});
  // Rows added: no revert payload, so no Revert.
  expect((await act(t,'add-item',{rowId:'effects'})).records).toEqual([{row:'i4',kind:'add',to:'Fixture item 4'}]);
  expect((await act(t,'add-three',{rowId:'effects'})).records.map(r=>[r.row,r.kind,r.revert])).toEqual([['i5','add',undefined],['i6','add',undefined],['i7','add',undefined]]);
  // A row removed carries the whole item, to put it back.
  const del=await act(t,'item-delete',{rowId:'i3'});
  expect(del.records).toEqual([{row:'i3',kind:'remove',from:'Archive last week’s fixtures',revert:{op:'restore',item:expect.objectContaining({id:'i3',title:'Archive last week’s fixtures',priority:'low',done:true})}}]);
  // Bulk Mark done: one record per item it changed (i1 is done already), reverted as a whole.
  expect((await act(t,'items-done',{rowIds:['i1','i2','i4']})).records.map(r=>r.row)).toEqual(['i2','i4']);
  // Nothing changes, nothing is recorded; refusals and view actions record nothing either.
  expect((await act(t,'item-done',{rowId:'i1'})).records).toEqual([]);
  expect((await act(t,'item-raise',{rowId:'i1'})).records).toEqual([]);
  expect((await act(t,'toggle-tip',{rowId:'effects'})).records).toEqual([]);
  expect(t.host.invalid).toEqual([]);expect(t.host.rejected).toEqual([]);
 }finally{await t.host.close();}
});

test('the share code is recorded as sensitive, and only its revert payload keeps the code',async()=>{
 const t=await started();
 try{
  await t.open(S);
  const before=t.state.actions.items[0]!.code;
  const r=await act(t,'item-new-code',{rowId:'i1'});
  const now=t.state.actions.items[0]!.code;
  expect(now).not.toBe(before);
  expect(r.records).toEqual([{row:'i1',field:'Share code',from:before,to:now,sensitive:true,revert:{op:'set',field:'code',value:before,now}}]);
  // ToolBelt sends a sensitive record back without from and to; the revert payload is enough.
  const undone=await back(t,'item-new-code',r.records[0]!);
  expect(undone).toMatchObject({handled:true});
  expect(t.state.actions.items[0]!.code).toBe(before);
  expect(undone.records).toEqual([{row:'i1',field:'Share code',from:now,to:before,sensitive:true,revert:{op:'set',field:'code',value:now,now:before}}]);
  // A code that changed since is left, and the refusal doesn't say what it is.
  await act(t,'item-new-code',{rowId:'i1'});
  const refused=await back(t,'item-new-code',undone.records[0]!);
  expect(refused).toMatchObject({handled:false,error:'“Water the fixture plant”’s Share code changed since, so SDK Explorer leaves it.'});
  expect(refused.error).not.toContain(t.state.actions.items[0]!.code);
 }finally{await t.host.close();}
});

test('the drawer’s fields report nothing: ToolBelt records write-form fields itself',async()=>{
 const t=await started();
 try{
  await t.open(S);await t.drawers();
  for(const [field,value] of [['title','Water the plants'],['priority','low'],['note','Weekly'],['code','FX-0000']] as const){
   const r=await act(t,'field',{form:'item-pane',field,value,rowId:'i1'});
   expect(r).toMatchObject({handled:true});expect(r.records).toEqual([]);
  }
  expect(t.state.actions.items[0]).toMatchObject({title:'Water the plants',priority:'low',note:'Weekly',code:'FX-0000'});
  // The heading field has a label, so ToolBelt's record names it "Title".
  const form=find(t.page(S),'form','item-pane');
  expect(form.fields.map(f=>[f.id,f.label])).toEqual([['title','Title'],['priority','Priority'],['note','Note'],['code','Share code']]);
  expect(form.fields.find(f=>f.id==='code')).toMatchObject({type:'text',sensitive:true});
 }finally{await t.host.close();}
});

test('revert puts a change back, reports it, and can itself be reverted',async()=>{
 const t=await started();
 try{
  await t.open(S);
  for(const id of ['item-raise','item-done','item-reopen','items-done','item-add-note','item-clear-note','item-new-code','item-delete','clear-items','item-rename'])expect(t.host.revertible(id)).toBe(true);
  for(const id of ['add-item','add-three','save-item','undo-clear','restore-samples','preview-decline'])expect(t.host.revertible(id)).toBe(false);
  const raise=(await act(t,'item-raise',{rowId:'i1'})).records[0]!;
  const undone=await back(t,'item-raise',raise);
  expect(undone).toMatchObject({handled:true});expect(undone.error).toBeUndefined();
  expect(t.state.actions.items[0]!.priority).toBe('normal');
  expect(undone.records).toEqual([{row:'i1',field:'Priority',from:'High',to:'Normal',revert:{op:'set',field:'priority',value:'high',now:'normal'}}]);
  // A revert's records keep the action's name, so reverting the revert raises it again.
  expect(await back(t,'item-raise',undone.records[0]!)).toMatchObject({handled:true});
  expect(t.state.actions.items[0]!.priority).toBe('high');
  // A deleted item comes back, and reverting that puts it away again.
  const del=(await act(t,'item-delete',{rowId:'i3'})).records[0]!;
  const restored=await back(t,'item-delete',del);
  expect(restored.records).toEqual([{row:'i3',kind:'add',to:'Archive last week’s fixtures',revert:{op:'remove',id:'i3'}}]);
  expect(t.state.actions.items.find(i=>i.id==='i3')).toMatchObject({title:'Archive last week’s fixtures',priority:'low',done:true});
  expect((await back(t,'item-delete',restored.records[0]!)).records[0]).toMatchObject({row:'i3',kind:'remove'});
  expect(t.state.actions.items.some(i=>i.id==='i3')).toBe(false);
  // The card lists what SDK Explorer answered.
  expect(JSON.stringify(find(t.page(S),'card','history'))).toContain('item-delete · i3');
  expect(t.state.actions.reverts.map(r=>r.outcome)).toEqual(['put back','put back','put back','put back']);
 }finally{await t.host.close();}
});

test('revert refuses a row that moved on since or is gone, and always refuses Rename',async()=>{
 const t=await started();
 try{
  await t.open(S);
  const raise=(await act(t,'item-raise',{rowId:'i1'})).records[0]!;
  // The person set Priority in the drawer since: Raise priority's change is no longer there.
  await act(t,'field',{form:'item-pane',field:'priority',value:'low',rowId:'i1'});
  expect(await back(t,'item-raise',raise)).toMatchObject({handled:false,error:'“Water the fixture plant” moved on since: its Priority is Low now, not High. SDK Explorer leaves it.',records:[]});
  expect(t.state.actions.items[0]!.priority).toBe('low');
  // Gone: deleted since.
  const done=(await act(t,'item-done',{rowId:'i2'})).records[0]!;
  await act(t,'item-delete',{rowId:'i2'});
  expect(await back(t,'item-done',done)).toMatchObject({handled:false,error:'Item i2 is gone: it was deleted since, so its State can’t go back.'});
  // Clear items, then its toast's Undo: reverting the clear finds every item back already.
  const clear=(await act(t,'clear-items',{rowId:'effects'})).records;
  expect(clear.map(r=>[r.row,r.kind])).toEqual([['i1','remove'],['i3','remove']]);
  await t.host.event('toast','undo-clear',undefined);
  expect(await back(t,'clear-items',clear[0]!)).toMatchObject({handled:false,error:'“Water the fixture plant” is back already.'});
  // Rename is declared revertible, so its records offer Revert, which SDK Explorer always refuses.
  const rename=await act(t,'item-rename',{rowId:'i1',text:'Water the plants'});
  expect(rename.records).toEqual([{row:'i1',field:'Title',from:'Water the fixture plant',to:'Water the plants',revert:{op:'rename',title:'Water the fixture plant'}}]);
  const refused=await back(t,'item-rename',rename.records[0]!);
  expect(refused).toMatchObject({handled:false});
  expect(refused.error).toStartWith('SDK Explorer never reverts Rename, on purpose, to show a refusal. Rename “Water the plants” again');
  expect(t.state.actions.items[0]!.title).toBe('Water the plants');
  // A payload SDK Explorer doesn't know is a failed revert, not a refusal.
  expect(await t.host.revert({row:'i1',name:'item-raise',revert:{op:'teleport'}})).toMatchObject({handled:true,error:'SDK Explorer can’t revert item-raise'});
  const outcomes=t.state.actions.reverts.map(r=>r.outcome.split(':')[0]);
  expect(outcomes).toEqual(['failed','refused','refused','refused','refused']);
  const card=JSON.stringify(find(t.page(S),'card','history'));
  expect(card).toContain('refused: SDK Explorer never reverts Rename');expect(card).toContain('moved on since');
 }finally{await t.host.close();}
});

test('each drawer ends with its history node only where the host offers ui.history',async()=>{
 expect(manifest.capabilities.optional).toContain('ui.history');
 expect(manifest.capabilities.required).not.toContain('ui.history');
 const t=await started();
 try{
  await t.open(S);await t.open(S,AGENT);await t.drawers();await t.drawers(AGENT);
  for(const instance of [PERSON,AGENT]){
   const table=find(t.page(S,instance),'table','act-items');
   for(const row of table.rows){
    const card=row.pane?.at(-1);
    expect(card).toMatchObject({type:'card',title:'History',children:[{type:'history',row:row.id}]});
   }
  }
  expect(historyNodes(t.page(S))).toHaveLength(3);
  const card=JSON.stringify(find(t.page(S),'card','history'));
  expect(card).toContain('its drawer ends with its history');
  expect(t.host.rejected).toEqual([]);
 }finally{await t.host.close();}
 // An older host: no node (it would reject one), a note in each drawer, and the card says so.
 const old=await started(undefined,undefined,manifest.capabilities.required);
 try{
  await old.open(S);
  expect(old.host.context.capabilities.has('ui.history')).toBe(false);
  expect(historyNodes(old.page(S))).toEqual([]);
  const pane=JSON.stringify(find(old.page(S),'table','act-items').rows[0]!.pane);
  expect(pane).toContain('Row history needs a host with ui.history');
  expect(JSON.stringify(find(old.page(S),'card','history'))).toContain('This host doesn’t offer ui.history');
  // Records still go with each change; such a host ignores them.
  expect((await old.event(S,PERSON,'item-raise',{rowId:'i1'})).records).toHaveLength(1);
  // Previews don't promise a revert that host can't do.
  expect((await old.host.preview(S,'item-clear-note',{rowId:'i1'},{instance:AGENT}))).toMatchObject({text:expect.stringContaining('Nothing keeps a copy.')});
  expect(old.host.rejected).toEqual([]);expect(old.host.invalid).toEqual([]);
 }finally{await old.host.close();}
});

test('snapshots leave out cache/, where SDK Explorer really writes a rebuildable summary',async()=>{
 const t=await started();
 try{
  expect(t.host.history).toEqual({exclude:['cache']});
  const hello=t.host.messages.find(m=>m.type==='hello');if(hello?.type!=='hello')throw Error('No hello');
  expect(hello.declarations.history).toEqual({exclude:['cache']});
  const summary=join(t.data,'cache','summary.json');
  // Rebuilt at start, and after every change.
  expect(existsSync(summary)).toBe(true);
  expect(JSON.parse(readFileSync(summary,'utf8'))).toMatchObject({count:0,items:3,open:2});
  await act(t,'add-item',{rowId:'effects'});
  expect(JSON.parse(readFileSync(summary,'utf8'))).toMatchObject({items:4,open:3});
  expect(existsSync(`${summary}.tmp`)).toBe(false);
  // A revert rewrites it too.
  const r=(await act(t,'item-done',{rowId:'i1'})).records[0]!;
  await back(t,'item-done',r);
  expect(JSON.parse(readFileSync(summary,'utf8'))).toMatchObject({open:3});
  await t.open('screen:lifecycle');
  const lifecycle=JSON.stringify(t.host.tree('screen:lifecycle'));
  expect(lifecycle).toContain('History snapshots');expect(lifecycle).toContain('Leave out cache/');
  expect(lifecycle).toMatch(/\(\d+× since start\)/);
 }finally{await t.host.close();}
});

test('every declared revertible action is one whose records the Actions tab explains',()=>{
 const revertible=Object.entries(ACTIONS).filter(([,a])=>'revertible'in a&&a.revertible===true).map(([id])=>id).sort();
 expect(revertible).toEqual(['clear-items','item-add-note','item-clear-note','item-delete','item-done','item-new-code','item-raise','item-rename','item-reopen','items-done']);
});
