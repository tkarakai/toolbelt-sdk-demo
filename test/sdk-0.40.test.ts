// SDK 0.40.0 (ToolBelt 0.51.0): labelled drawer section buttons (`Action.showLabel`,
// `ui.section-button-label`, optional), folded values that keep their cell's tone, tables a phone
// draws at full width when no row needs the leading slot, and the fake host's `close()`, which
// stops the plugin and resolves after its `stop`.
import {expect,test} from 'bun:test';
import {PERSON,type Action,type Node,type Row} from '@toolbelt/sdk';
import {fakeHost} from '@toolbelt/sdk/testing';
import {validateTree} from '@toolbelt/sdk/validation';
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {BILLS,IBAN,OVERDUE} from '../src/bills';
import {sdkExplorer} from '../src/plugin';
import {initialState} from '../src/scenarios';
import {find,manifest,started,type Page,type Table} from './host';

const ALL=[...manifest.capabilities.required,...manifest.capabilities.optional];
const without=(...caps:string[])=>ALL.filter(c=>!caps.includes(c));
type Card=Extract<Node,{type:'card'}>;
const bills=(p:Page)=>find(p,'table','bills');
const row=(p:Page,id:string)=>bills(p).rows.find(r=>r.id===id)!;
const section=(p:Page,id:string)=>row(p,OVERDUE).pane!.find((n):n is Card=>n.type==='card'&&n.id===id)!;
const labels=(c:Card)=>(c.actions??[]).map(a=>a.label);
/** What ToolBelt 0.51.0 checks before giving a phone table's rows the leading slot (renderer `usesRowSlot`). */
const usesRowSlot=(rows:readonly Row[]):boolean=>rows.some(r=>!!r.unread||!!r.dot||!!r.children?.length||(r.children?usesRowSlot(r.children):false));

test('ui.section-button-label is optional and the host minimum is kept',()=>{
 expect(manifest.capabilities.optional).toContain('ui.section-button-label');
 expect(manifest.capabilities.required).not.toContain('ui.section-button-label');
 expect(manifest.requires.host).toBe('>=0.20.0');
});

test('the overdue bill’s drawer has a filled and an outlined labelled button, and a long label; every one has an icon',async()=>{
 for(const caps of [ALL,without('ui.section-button-label')]){
  const t=await started(undefined,undefined,caps);
  try{
   await t.open('screen:table');
   const p=t.page('screen:table');
   expect(()=>validateTree(p)).not.toThrow();
   const pane=row(p,OVERDUE).pane!;
   // The pane replaces the row's stats and details: its figures come first, then three sections.
   expect(pane.map(n=>n.type)).toEqual(['stats','card','card','card']);
   const payment=section(p,'bill-payment'),reminder=section(p,'bill-reminder'),other=section(p,'bill-other');
   expect(payment).toMatchObject({title:'Payment',description:'3 days overdue',descriptionTone:'danger'});
   expect(payment.actions).toEqual([{id:'bill-pay',label:'Pay now',icon:'credit-card',primary:true,showLabel:true}]);
   // Outlined: showLabel without primary.
   expect(reminder.actions).toEqual([{id:'bill-remind',label:'Remind me',icon:'bell',showLabel:true}]);
   // Long enough that the title side would get narrower than 12 rem on a phone: the button moves under "Other ways".
   const [transfer]=other.actions as Action[];
   expect(transfer).toMatchObject({id:'bill-transfer',icon:'landmark',showLabel:true});
   expect(transfer!.label.length).toBeGreaterThan(24);
   for(const c of [payment,reminder])expect(c.actions!.every(a=>a.label.length<=10)).toBe(true);
   // The SDK sends showLabel to every host (older ones ignore it); the section says which this host does.
   const note=JSON.stringify(payment.children);
   if(caps===ALL)expect(note).toContain('ui.section-button-label, ToolBelt 0.51.0');
   else expect(note).toContain('lacks ui.section-button-label');
   expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
  }finally{await t.host.close();}
 }
});

test('Pay now, Remind me, Mark unpaid and Pay by bank transfer instead act on the overdue bill only',async()=>{
 const t=await started();
 try{
  await t.open('screen:table');
  const remind=await t.event('screen:table',PERSON,'bill-remind',{rowId:OVERDUE});
  expect(remind.toasts.map(x=>x.text)).toEqual(['Reminder set for tomorrow. A fixture: nothing is scheduled.']);
  let p=t.page('screen:table');
  expect(section(p,'bill-reminder')).toMatchObject({description:'Tomorrow',actions:[{id:'bill-remind',label:'Cancel reminder',icon:'bell-off',showLabel:true}]});
  // The same action cancels it, without a toast.
  expect((await t.event('screen:table',PERSON,'bill-remind',{rowId:OVERDUE})).toasts).toEqual([]);
  expect(section(t.page('screen:table'),'bill-reminder')).toMatchObject({description:'None set',actions:[{label:'Remind me'}]});
  await t.event('screen:table',PERSON,'bill-remind',{rowId:OVERDUE});
  expect((row(t.page('screen:table'),OVERDUE).cells.name as {sub:string}).sub).toBe('Late fee in 2 days');

  expect((await t.event('screen:table',PERSON,'bill-transfer',{rowId:OVERDUE})).clipboard).toEqual([IBAN]);
  expect(await t.event('screen:table',PERSON,'bill-pay',{rowId:'bill-rent'})).toMatchObject({error:'Only Mobile phone, the overdue bill, takes these buttons'});

  await t.event('screen:table',PERSON,'bill-pay',{rowId:OVERDUE});
  p=t.page('screen:table');
  expect(t.state.bills).toEqual({paid:true,reminded:false});
  expect(row(p,OVERDUE).cells.due).toMatchObject({typed:'date',style:'day'});
  expect((row(p,OVERDUE).cells.name as {sub:string}).sub).toBe('Paid today');
  expect((row(p,OVERDUE).group as {label:string}[])[0]!.label).toBe('Overdue last week, paid today: nothing left to pay');
  expect(section(p,'bill-payment')).toMatchObject({description:'Paid today',descriptionTone:'success'});
  expect(labels(section(p,'bill-payment'))).toEqual(['Mark unpaid']);
  // A paid bill has no reminder: the section goes, and so does the reminder set before.
  expect(section(p,'bill-reminder')).toBeUndefined();
  expect(await t.event('screen:table',PERSON,'bill-pay',{rowId:OVERDUE})).toMatchObject({handled:false});
  expect(await t.event('screen:table',PERSON,'bill-remind',{rowId:OVERDUE})).toMatchObject({handled:false});

  await t.event('screen:table',PERSON,'bill-unpay',{rowId:OVERDUE});
  p=t.page('screen:table');
  expect(labels(section(p,'bill-payment'))).toEqual(['Pay now']);
  expect(section(p,'bill-reminder').description).toBe('None set');
  expect(row(p,OVERDUE).cells.due).toMatchObject({tone:'danger'});
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('the overdue Due folds in red: the cell keeps its tone, typed or formatted by the SDK',async()=>{
 for(const caps of [ALL,without('ui.typed-values')]){
  const t=await started(undefined,undefined,caps);
  try{
   await t.open('screen:table');
   const p=t.page('screen:table'),table=bills(p);
   expect(table.columns.find(c=>c.key==='due')).toMatchObject({fold:true,priority:2});
   const due=row(p,OVERDUE).cells.due as {text:unknown,tone?:string};
   expect(due.tone).toBe('danger');
   if(caps===ALL)expect(due.text).toMatchObject({typed:'date',style:'day'});
   else expect(typeof due.text).toBe('string');
   // Bills due later are plain: only the overdue one is red.
   for(const r of table.rows.filter(r=>r.id!==OVERDUE))expect(JSON.stringify(r.cells.due)).not.toContain('"tone"');
   expect(BILLS[0]!.rows.map(b=>b.in)).toEqual([-3]);
   expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
  }finally{await t.host.close();}
 }
});

test('Bills needs no leading slot, so a phone draws it at full width, beside a queue with unread dots that keeps it',async()=>{
 const t=await started();
 try{
  await t.open('screen:table');await t.open('screen:gallery');
  const p=t.page('screen:table');
  expect(usesRowSlot(bills(p).rows)).toBe(false);
  expect(usesRowSlot(find(p,'table','queue').rows)).toBe(true);
  expect(find(p,'table','queue').rows.some(r=>r.unread)).toBe(true);
  // The capability table has expand arrows and dots; the Gallery's ledger needs no slot either.
  expect(usesRowSlot(find(p,'table','capability-table').rows)).toBe(true);
  expect(usesRowSlot((find(t.page('screen:gallery'),'table','ledger-table') as Table).rows)).toBe(false);
 }finally{await t.host.close();}
});

test('the fake host’s close() stops SDK Explorer after the events already sent, and resolves after stop',async()=>{
 const data=mkdtempSync(join(tmpdir(),'sdk-demo-close-'));process.env.TOOLBELT_DATA_DIR=data;
 try{
  const state=initialState(),def=sdkExplorer(state),order:string[]=[];
  const stop=def.stop!,onEvent=def.onEvent!;
  def.stop=async c=>{await stop(c);order.push('stop');};
  def.onEvent=async(...a)=>{const r=await onEvent(...a);order.push(`event ${a[1]}`);return r;};
  const host=fakeHost(def);
  await host.hello(ALL);
  const file=join(data,'demo.json');
  expect(existsSync(file)).toBe(false);
  // Sent, not awaited: close() comes after it, so stop sees its count. Then a change no event saves.
  const counted=host.event('screen:gallery','increment');
  const closing=host.close();
  expect(host.close()).toBe(closing);
  state.count+=6;
  await closing;order.push('closed');
  expect(await counted).toMatchObject({handled:true});
  expect(order).toEqual(['event increment','stop','closed']);
  // stop saved the counter as it stood when it ran: the event's 1 plus the 6 no event saved.
  expect(JSON.parse(readFileSync(file,'utf8')).count).toBe(7);
 }finally{rmSync(data,{recursive:true,force:true});}
});

test('started()’s close() returns one promise and removes the data folder only after stop saved into it',async()=>{
 const t=await started();
 const writes=t.state.cache!.writes;
 const closing=t.host.close();
 expect(t.host.close()).toBe(closing);
 expect(existsSync(t.data)).toBe(true);
 await closing;
 // stop's save rebuilt the cache once more, then the folder went.
 expect(t.state.cache!.writes).toBe(writes+1);
 expect(existsSync(t.data)).toBe(false);
});
