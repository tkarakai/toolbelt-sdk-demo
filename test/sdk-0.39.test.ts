// SDK 0.39.0 (ToolBelt 0.50.0): segmented selects, the day, weekday and month date styles, folding
// columns, the SDK's date formatters and `ctx.today()`, `reconcile` with `prefs`, list items'
// `subtitleMono` and the `field` event's `currency`. `ui.segmented-field` and `ui.date-styles` are
// optional, and the SDK falls back for hosts without them; the rest needs no capability.
import {expect,test} from 'bun:test';
import {DEFAULT_PREFERENCES,PERSON,formatDate,formatMonthDay,formatWeekdayDate,localToday,type Field,type Node} from '@toolbelt/sdk';
import {validateTree} from '@toolbelt/sdk/validation';
import {ACTIONS,FORMS} from '../src/declarations';
import {BILLS} from '../src/bills';
import {PAYMENT_TITLE} from '../src/keyboard';
import {addDays} from '../src/records';
import {initialState,screen} from '../src/scenarios';
import {find,manifest,selfServices,started,walk,type Page} from './host';

const ALL=[...manifest.capabilities.required,...manifest.capabilities.optional];
const without=(...caps:string[])=>ALL.filter(c=>!caps.includes(c));
const DE={region:'DE',hourCycle:'h23' as const,firstDayOfWeek:1 as const,measurement:'metric' as const,timeZone:'Europe/Berlin',currency:'EUR'};
const formField=(p:Page,form:string,id:string)=>find(p,'form',form).fields.find(f=>f.id===id)!;
const toasts=(t:Awaited<ReturnType<typeof started>>)=>t.host.messages.filter(m=>m.type==='toast').map(m=>(m as {text:string}).text);
const details=(p:Page,card:string)=>Object.fromEntries(find(p,'card',card).children.flatMap(n=>n.type==='details'?n.items.map(i=>[i.label,i.value]):[]));

test('ui.segmented-field and ui.date-styles are optional and the host minimum is kept',()=>{
 expect(manifest.capabilities.optional).toEqual(expect.arrayContaining(['ui.segmented-field','ui.date-styles']));
 expect(manifest.capabilities.required).not.toContain('ui.segmented-field');
 expect(manifest.capabilities.required).not.toContain('ui.date-styles');
 expect(manifest.requires.host).toBe('>=0.20.0');
 for(const id of ['kbd-payment-open','kbd-labels-open'])expect(ACTIONS[id as keyof typeof ACTIONS].effect).toBe('view');
 for(const id of ['kbd-payment-save','kbd-labels-save'])expect(ACTIONS[id as keyof typeof ACTIONS].effect).toBe('write');
 expect(Object.keys(FORMS)).toEqual(expect.arrayContaining(['kbd-payment-form','kbd-labels-form']));
});

test('Size is a segmented select; without ui.segmented-field the SDK sends a dropdown, and Size refuses what it doesn’t offer',async()=>{
 for(const caps of [ALL,without('ui.segmented-field')]){
  const t=await started(undefined,undefined,caps);
  try{
   await t.open('screen:forms');
   const size=formField(t.page('screen:forms'),'preferences','size') as Extract<Field,{type:'select'}>;
   expect(size.options.map(o=>o.label)).toEqual(['Small','Medium','Large']);
   expect(size.options.every(o=>o.description)).toBe(true);
   if(caps===ALL)expect(size.appearance).toBe('segmented');
   else{expect(size.appearance).toBeUndefined();expect(size.description).toContain('lacks ui.segmented-field');}
   expect(await t.event('screen:forms',PERSON,'field',{form:'preferences',field:'size',value:'large'})).toMatchObject({handled:true});
   expect(formField(t.page('screen:forms'),'preferences','size').value).toBe('large');
   expect(await t.event('screen:forms',PERSON,'field',{form:'preferences',field:'size',value:'huge'})).toMatchObject({error:'Size takes Small, Medium, Large'});
   expect(t.state.fields.size).toBe('large');
   expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
  }finally{await t.host.close();}
 }
});

test('the day, weekday and month styles are typed with ui.date-styles, and text by the preferences without it',async()=>{
 for(const caps of [ALL,without('ui.date-styles')]){
  const t=await started(undefined,undefined,caps);
  try{
   await t.open('screen:formats');
   const p=t.page('screen:formats'),items=details(p,'formats-dates');
   const day=items['typed.date(…, "day")'],weekday=items['typed.date(…, "weekday")'],month=items['typed.date(…, "month")'];
   if(caps===ALL){
    expect([day,weekday,month]).toEqual([expect.objectContaining({typed:'date',style:'day'}),expect.objectContaining({typed:'date',style:'weekday'}),expect.objectContaining({typed:'date',style:'month'})]);
    expect(items['typed.dateTime(…, "weekday")']).toMatchObject({typed:'datetime',style:'weekday'});
   }else{
    // The SDK wrote them by ctx.preferences before sending: text, the year left out.
    for(const v of [day,weekday,month])expect(typeof v).toBe('string');
    expect(day).not.toMatch(/\d{4}/);expect(weekday).toMatch(/^[A-Z][a-z]{2}, /);expect(month).toMatch(/^[A-Z][a-z]{2} \d{4}$/);
    expect(JSON.stringify(find(p,'card','formats-dates'))).toContain('lacks ui.date-styles');
   }
   expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
  }finally{await t.host.close();}
 }
});

test('Today uses ctx.today() in the person’s time zone and the SDK’s formatters, by their region',async()=>{
 // Kiritimati is UTC+14: its today is ahead of UTC's for most of the day.
 const t=await started(undefined,undefined,undefined,undefined,{preferences:{timeZone:'Pacific/Kiritimati'}});
 try{
  await t.open('screen:formats');
  let items=details(t.page('screen:formats'),'formats-today');
  const today=localToday({timeZone:'Pacific/Kiritimati'});
  expect(items['Time zone']).toBe('Pacific/Kiritimati');
  expect(items['ctx.today()']).toBe(today);
  expect(items['formatMonthDay(today)']).toBe(formatMonthDay(today,DEFAULT_PREFERENCES));
  expect(items['formatWeekdayDate(today)']).toBe(formatWeekdayDate(today,DEFAULT_PREFERENCES));
  expect(Object.keys(items)).toEqual(expect.arrayContaining(['formatMonth(today)','formatTimeOfDay(9, 30)','formatDay(40 days ago)','formatStamp(earlier today)','formatStamp(two days ago)','formatStamp(40 days ago)']));
  expect(items['formatTimeOfDay(9, 30)']).toBe('9:30 AM');
  await t.host.preferences(DE);
  items=details(t.page('screen:formats'),'formats-today');
  expect(items['ctx.today()']).toBe(localToday({timeZone:'Europe/Berlin'}));
  expect(items['formatTimeOfDay(9, 30)']).toBe('09:30');
  expect(items['formatMonthDay(today)']).toBe(formatMonthDay(localToday({timeZone:'Europe/Berlin'}),DE));
 }finally{await t.host.close();}
});

test('Tables is a screen of only tables; Bills folds Due, totals each long-named group and carries 3–5 stats, one row only stats',async()=>{
 const t=await started();
 try{
  await t.open('screen:table');
  const p=t.page('screen:table');
  expect(p.children.map(n=>n.type)).toEqual(['table','table','table']);
  const bills=find(p,'table','bills'),today=localToday();
  expect(bills.columns.find(c=>c.key==='due')).toMatchObject({fold:true,priority:2});
  // Account drops first, then Due folds; Amount, ranked lowest, stays on a phone.
  expect(bills.columns.map(c=>c.priority)).toEqual([undefined,2,3,0]);
  expect(bills.columns.find(c=>c.key==='amount')?.align).toBe('right');
  for(const g of BILLS){
   const rows=bills.rows.filter(r=>Array.isArray(r.group)&&(r.group[0] as {id:string}).id===g.id);
   expect(rows.length).toBe(g.rows.length);
   const group=(rows[0]!.group as {label:string,summary?:{label:string,value:unknown,column?:string}}[])[0]!;
   expect(group.label.length).toBeGreaterThan(30);
   expect(group.summary).toEqual({label:'Total',value:{typed:'money',minor:g.rows.reduce((a,b)=>a+b.minor,0),currency:'EUR'},column:'amount'});
  }
  const row=(id:string)=>bills.rows.find(r=>r.id===id)!;
  // Mobile phone, overdue, has a drawer (`pane`, SDK 0.40.0) that replaces its stats and details.
  expect(bills.rows.map(r=>r.stats?.length)).toEqual([undefined,3,4,5,3]);
  expect(row('bill-power').cells.due).toEqual({typed:'date',date:addDays(today,2),style:'day'});
  expect(row('bill-water').details).toBeUndefined();
  expect(row('bill-water').stats?.map(s=>s.label)).toEqual(['Amount','Due','Last paid']);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('the Gallery’s ledger is a table in a card with no growing column',()=>{
 const ledger=find(screen('gallery',initialState()),'card','ledger');
 const table=ledger.children[0] as Extract<Node,{type:'table'}>;
 expect(table.columns.some(c=>c.grow)).toBe(false);
 // ToolBelt grows the wordiest left-aligned text column without a set width.
 expect(table.columns.find(c=>c.key==='payee')).not.toHaveProperty('width');
 expect(table.columns.map(c=>c.key)).toEqual(['payee','date','category','amount']);
 // A phone drops Category, then Date, which folds under the payee; Amount stays.
 expect(table.columns.map(c=>c.priority)).toEqual([undefined,2,3,0]);
 expect(table.columns.find(c=>c.key==='date')?.fold).toBe(true);
 expect(table.rows.some(r=>String(r.cells.payee).length>50)).toBe(true);
 expect(()=>validateTree(screen('gallery',initialState()))).not.toThrow();
 expect(()=>validateTree(screen('table',initialState()))).not.toThrow();
});

test('Edit payment… has a long title, a one-line field, free-form and fixed comboboxes, and saves per instance',async()=>{
 const t=await started();
 try{
  await t.open('screen:forms');await t.open('screen:forms','agent:check');
  await t.event('screen:forms',PERSON,'kbd-payment-open');
  let p=t.page('screen:forms');
  expect(p.dialog).toMatchObject({id:'kbd-payment',title:PAYMENT_TITLE});
  expect(PAYMENT_TITLE.length).toBeGreaterThan(50);
  expect(t.page('screen:forms','agent:check').dialog).toBeUndefined();
  const fields=find(p,'form','kbd-payment-form').fields;
  expect(fields.map(f=>[f.id,f.type])).toEqual([['name','text'],['payee','combobox'],['category','combobox'],['note','textarea']]);
  expect(fields[1]).toMatchObject({freeform:true});
  expect(fields[2]).not.toHaveProperty('freeform');
  const fill=(field:string,value:unknown)=>t.event('screen:forms',PERSON,'field',{form:'kbd-payment-form',field,value});
  await fill('name','Power');await fill('payee','My own utility');
  expect(await fill('category','gifts')).toMatchObject({error:expect.stringContaining('Utilities, Housing')});
  await fill('category','housing');
  expect(await t.event('screen:forms',PERSON,'kbd-payment-save')).toMatchObject({handled:true});
  p=t.page('screen:forms');
  expect(p.dialog).toBeUndefined();
  expect(details(p,'keyboard')).toMatchObject({Payment:'Power · My own utility · Housing',Saved:'1 time'});
  expect(toasts(t).at(-1)).toBe('Saved Power (a fixture)');
  // Saving without the dialog open, or with an empty name, is refused.
  expect(await t.event('screen:forms',PERSON,'kbd-payment-save')).toMatchObject({error:'Open Edit payment… first'});
  await t.event('screen:forms',PERSON,'kbd-payment-open');await fill('name','  ');
  expect(await t.event('screen:forms',PERSON,'kbd-payment-save')).toMatchObject({error:'Name the payment first'});
  // Esc closes it without saving.
  await t.event('screen:forms',PERSON,'dialog-close',{dialog:'kbd-payment'});
  expect(t.page('screen:forms').dialog).toBeUndefined();
  expect(t.state.keyboard.payment.name).toBe('Power');
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('Label fixture… focuses its tags field, and a closed instance takes its draft with it',async()=>{
 const t=await started();
 try{
  await t.open('screen:forms','agent:check');
  await t.event('screen:forms','agent:check','kbd-labels-open');
  const fields=find(t.page('screen:forms','agent:check'),'form','kbd-labels-form').fields;
  expect(fields.map(f=>f.type)).toEqual(['text','tags']);
  expect(fields[1]).toMatchObject({id:'labels',autofocus:true});
  expect(fields[0]).not.toHaveProperty('autofocus');
  await t.event('screen:forms','agent:check','field',{form:'kbd-labels-form',field:'labels',value:[{key:'priority',value:'High'}]});
  expect(await t.event('screen:forms','agent:check','field',{form:'kbd-labels-form',field:'labels',value:'High'})).toMatchObject({error:expect.stringContaining('Labels take')});
  await t.event('screen:forms','agent:check','kbd-labels-save');
  expect(t.state.keyboard.labels).toEqual([{key:'priority',value:'High'}]);
  await t.event('screen:forms','agent:check','kbd-labels-open');
  expect(t.state.keyboard.drafts['agent:check']).toBeDefined();
  await t.host.closeInstance('screen:forms','agent:check');
  expect(t.state.keyboard.drafts['agent:check']).toBeUndefined();
 }finally{await t.host.close();}
});

test('subtitleMono sets paths, ids and JSON in monospace, and leaves other subtitles in the body font',()=>{
 const s=initialState();
 const items=walk(screen('gallery',s)).flatMap(n=>n.type==='list'?n.items:[]);
 expect(items.find(i=>i.id==='path')).toMatchObject({subtitleMono:true,subtitle:expect.stringContaining('/')});
 expect(items.find(i=>i.id==='asset')).not.toHaveProperty('subtitleMono');
 s.actions.instances['screen:forms']={person:'person'};
 const instances=walk(screen('actions',s)).flatMap(n=>n.type==='list'&&n.id==='act-instances'?n.items:[]);
 expect(instances.length).toBeGreaterThan(0);
 expect(instances.every(i=>i.subtitleMono)).toBe(true);
});

test('the money field keeps a currency picked beside an empty amount (the field event’s currency)',async()=>{
 const t=await started();
 try{
  await t.open('screen:formats');
  const amount=()=>formField(t.page('screen:formats'),'formats-form','amount') as Extract<Field,{type:'money'}>;
  const fill=(payload:object)=>t.event('screen:formats',PERSON,'field',{form:'formats-form',field:'amount',...payload});
  expect(await fill({value:null,currency:'JPY'})).toMatchObject({data:{amount:null}});
  expect(amount()).toMatchObject({value:null,currency:'JPY'});
  expect(toasts(t).at(-1)).toBe('Amount received: null · empty, JPY kept');
  expect(await fill({value:null,currency:'CHF'})).toMatchObject({error:expect.stringContaining('EUR, USD, GBP, JPY, HUF, KWD')});
  expect(amount().currency).toBe('JPY');
  // An empty amount without a currency keeps the last one; an amount's currency replaces it.
  await fill({value:null});expect(amount().currency).toBe('JPY');
  await fill({value:{minor:500,currency:'GBP'}});expect(amount()).toMatchObject({value:{minor:500,currency:'GBP'},currency:'GBP'});
  await fill({value:null});expect(amount()).toMatchObject({value:null,currency:'GBP'});
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('reconcile gets prefs: the linked item’s reason lines write dates by the person’s region',async()=>{
 // Started in DE: the first reconcile, which writes the due date's line, already has the preferences.
 const t=await started(undefined,undefined,undefined,selfServices,{preferences:DE});
 try{
  await t.open('screen:records');
  await t.event('screen:records',PERSON,'linked-reread',{rowId:'linked'});
  const due=t.state.records.linked.item.due!;
  const line=t.state.records.linked.entries.find(e=>e.kind==='auto')!.text;
  expect(line).toBe(`Due ${formatDate(due,DE)}: 2 days before “Due” of Rent, next month (SDK Explorer)`);
  expect(formatDate(due,DE)).not.toBe(formatDate(due,DEFAULT_PREFERENCES));
 }finally{await t.host.close();}
});
