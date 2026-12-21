// SDK 0.37.0: record facets. No capability of their own: SDK Explorer, as the provider of `records`,
// puts facets on the records it answers with and notifies its consumers when one changes; as a
// consumer of its own `records`, the Linked item card reconciles an item with the record's facets
// (`reconcile`, level-triggered) on every change signal and re-read. Through the fake host: calls
// with `call()`, notifies in `serviceNotifies`, signals with `serviceChange()`.
import {expect,test} from 'bun:test';
import {DEFAULT_PREFERENCES,PERSON,apiServes,facetsProblem,formatDate,formatMoney,isFacets,recordDateOn,type Node,type RecordFacets} from '@toolbelt/sdk';
import {parsePackageManifest} from '@toolbelt/sdk/package';
import {ACTIONS,FORMS} from '../src/declarations';
import {localToday} from '@toolbelt/sdk';
import {RECORD_EVENTS,addDays,initialRecords,type RecordsState} from '../src/records';
import {initialState} from '../src/scenarios';
import {find,manifest,selfServices,started,type Page} from './host';

const SCREEN='screen:records';
const ALL=[...manifest.capabilities.required,...manifest.capabilities.optional];
const SCRATCH={plugin:'scratch-consumer',name:'Scratch consumer',repo:'example/scratch-consumer'};
const TODAY=localToday();
type Answer={id:string,title:string,facets:RecordFacets};

const get=async(t:Awaited<ReturnType<typeof started>>,id:string)=>{const a=await t.host.call('records','get',{id},{caller:SCRATCH});if(!a.ok)throw Error(a.error.message);return a.data as Answer|null;};
const details=(p:Page,card:string)=>Object.fromEntries(find(p,'card',card).children.flatMap(n=>n.type==='details'?n.items.map(i=>[i.label,typeof i.value==='string'?i.value:JSON.stringify(i.value)]):[]));
const timeline=(p:Page)=>find(p,'timeline','linked-timeline').entries;
/** The linked item as SDK Explorer keeps it. */
const item=(s:RecordsState)=>({outcome:s.linked.item.outcome,due:s.linked.item.due,memory:s.linked.memory});
/** Moves a record on the Facets card, then tells SDK Explorer as ToolBelt would: a change signal for its id. */
async function move(t:Awaited<ReturnType<typeof started>>,name:string,id:string,signal=true){
 const r=await t.event(SCREEN,PERSON,name,{rowId:id});
 if(signal)await t.host.serviceChange('records',{ids:[id]});
 return r;
}

test('records is provided and used beside echo, its actions and forms are declared, and the host minimum is kept',()=>{
 const records=manifest.services.provides.find((p:{id:string})=>p.id==='records');
 expect(records).toMatchObject({id:'records',api:'1.0.0',title:'Records (SDK Explorer)'});
 expect(apiServes(records.api,manifest.services.uses.find((u:{id:string})=>u.id==='records').api)).toBe(true);
 expect(manifest.requires.host).toBe('>=0.20.0');
 expect(manifest.screens.find((s:{id:string})=>s.id==='records')).toEqual({id:'records',title:'Records',icon:'link-2',role:'content',shortcut:'r'});
 expect(()=>parsePackageManifest(manifest)).not.toThrow();
 for(const id of RECORD_EVENTS)expect(ACTIONS[id as keyof typeof ACTIONS]).toBeDefined();
 expect(ACTIONS['facet-delete'].effect).toBe('destructive');
 expect(Object.keys(FORMS)).toEqual(expect.arrayContaining(['link-policy','linked-item']));
});

test('records answers each fixture with valid facets of every kind, null once deleted, and refuses bad params',async()=>{
 const t=await started();
 try{
  const rent=(await get(t,'rent'))!;
  expect(rent).toMatchObject({id:'rent',title:'Rent, next month',facets:{status:{state:'open'},dates:[{id:'due',kind:'due',date:addDays(TODAY,12)}]}});
  const passport=(await get(t,'passport'))!.facets;
  expect(passport).toMatchObject({phase:{state:'active',starts:'2021-06-01',ends:'2031-06-01'},dates:[{id:'expires',kind:'expires'}]});
  const birthday=(await get(t,'birthday'))!.facets;
  expect(birthday.dates![0]).toMatchObject({kind:'birthday',date:'1990-03-12',repeats:{freq:'yearly',interval:1}});
  // Summaries are text for people: the provider writes them with the person's preferences.
  expect(birthday.summary).toBe(`Next on ${formatDate(recordDateOn(birthday.dates![0]!,TODAY),DEFAULT_PREFERENCES)}`);
  const car=(await get(t,'car'))!.facets;
  expect(car).toMatchObject({conditions:[{id:'service-due',label:'Service due',on:true}],progress:{value:60450,target:60000,unit:'mi'}});
  expect((await get(t,'lease'))!.facets).toMatchObject({phase:{state:'active'},dates:[{id:'cancel-by',kind:'cancel-by'},{id:'ends',kind:'ends'}]});
  for(const id of ['rent','passport','birthday','car','lease'])expect(facetsProblem((await get(t,id))!.facets)).toBeUndefined();
  // The broken fixture is answered as it is: a consumer checks it before reconciling.
  const broken=(await get(t,'broken'))!.facets;
  expect(isFacets(broken)).toBe(false);
  expect(facetsProblem(broken)).toMatch(/^dates\[0\]\.kind: one of due, /);
  expect(await get(t,'nobody')).toBeNull();
  const bad=await t.host.call('records','get',{id:42},{caller:SCRATCH});
  expect(bad).toMatchObject({ok:false,error:{code:'invalid'}});
  const list=await t.host.call('records','list',{},{caller:SCRATCH});
  expect(list.ok&&(list.data as Answer[]).map(r=>r.id)).toEqual(['rent','passport','birthday','car','lease','broken']);
 }finally{await t.host.close();}
});

test('the Facets card moves records between any two states and notifies records’ consumers with the id',async()=>{
 const t=await started();
 try{
  await t.open(SCREEN);
  // Any status to any status, each with the provider's reason.
  for(const [name,state,reason] of [['facet-succeed','succeeded','paid by bank transfer'],['facet-fail','failed','written off'],['facet-succeed','succeeded','paid by bank transfer'],['facet-open','open','the payment was reversed'],['facet-cancel','canceled','no longer owed'],['facet-open','open','owed again']] as const){
   expect(await move(t,name,'rent',false)).toMatchObject({handled:true,data:{record:'rent'}});
   expect((await get(t,'rent'))!.facets.status).toEqual({state,reason,since:TODAY});
  }
  expect(t.host.serviceNotifies.every(n=>n.service==='records'&&JSON.stringify(n.ids)==='["rent"]')).toBe(true);
  expect(t.host.serviceNotifies).toHaveLength(6);
  // A move a record doesn't offer changes nothing.
  expect(await move(t,'facet-open','rent',false)).toMatchObject({handled:true,unchanged:true});
  // Dates, phases and the condition: unknown leaves progress out, as the provider can't tell it.
  await move(t,'facet-later','rent',false);
  expect((await get(t,'rent'))!.facets.dates![0]!.date).toBe(addDays(TODAY,19));
  await move(t,'facet-ended','passport',false);
  expect((await get(t,'passport'))!.facets).toMatchObject({phase:{state:'ended',reason:'expired'},summary:'Expired on Jun 1, 2031'});
  await move(t,'facet-unknown','car',false);
  const car=(await get(t,'car'))!.facets;
  expect(car.conditions![0]).toMatchObject({on:'unknown',reason:'no odometer reading this month'});
  expect(car.progress).toBeUndefined();
  await move(t,'facet-off','car',false);
  expect((await get(t,'car'))!.facets).toMatchObject({conditions:[{on:false}],progress:{value:48000}});
  // Archive, delete and restore: deleted records answer null.
  await move(t,'facet-archive','lease',false);
  expect((await get(t,'lease'))!.facets.existence).toBe('archived');
  await move(t,'facet-delete','lease',false);
  expect(await get(t,'lease')).toBeNull();
  let p=t.page(SCREEN);
  const row=find(p,'table','facet-records').rows.find(r=>r.id==='lease')!;
  expect(row.actions).toEqual(['facet-restore']);
  await move(t,'facet-restore','lease',false);
  expect((await get(t,'lease'))!.facets.existence).toBeUndefined();
  // Each row offers only what its record can do; the broken one shows its problem in its drawer.
  p=t.page(SCREEN);
  const rows=find(p,'table','facet-records').rows;
  expect(rows.find(r=>r.id==='birthday')!.actions).toEqual(['facet-archive','facet-delete']);
  expect(rows.find(r=>r.id==='car')!.actions).toEqual(['facet-on','facet-unknown','facet-archive','facet-delete']);
  await t.host.panes(SCREEN,{'facet-records':['broken']});
  expect(JSON.stringify(find(t.page(SCREEN),'table','facet-records').rows.find(r=>r.id==='broken')!.pane)).toContain('facetsProblem: dates[0].kind: one of due');
  await t.event(SCREEN,PERSON,'facets-reset',{rowId:'facets'});
  expect(t.host.serviceNotifies.at(-1)).toEqual({service:'records'});
  expect((await get(t,'rent'))!.facets.status!.state).toBe('open');
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('the linked item reconciles on each change signal: due date, settled, reopened, a note for a change by hand, canceled when deleted',async()=>{
 const t=await started(undefined,undefined,undefined,selfServices);
 try{
  await t.open(SCREEN);
  const s=t.state.records,due=addDays(TODAY,10);
  await t.event(SCREEN,PERSON,'linked-reread',{rowId:'linked'});
  expect(s.linked.item).toEqual({outcome:'open',due});
  expect(timeline(t.page(SCREEN))[0]).toMatchObject({title:'Automatic · due date',text:`Due ${formatDate(due,DEFAULT_PREFERENCES)}: 2 days before “Due” of Rent, next month (SDK Explorer)`,author:'link policy'});
  // Reconciling its own result again changes nothing and notes nothing.
  const entries=s.linked.entries.length;
  await t.event(SCREEN,PERSON,'linked-reread',{rowId:'linked'});
  expect(s.linked.entries).toHaveLength(entries);
  expect(s.linked.lastRead?.result).toBe('records.get("rent") · no change');
  // Paid: settled, with the provider's reason. Reopened (mirror) when the payment is reversed.
  await move(t,'facet-succeed','rent');
  expect(s.linked.item.outcome).toBe('succeeded');
  expect(s.linked.entries[0]).toMatchObject({kind:'auto',text:'Settled: Rent, next month is done (SDK Explorer: paid by bank transfer)'});
  expect(s.linked.memory).toMatchObject({wanted:'succeeded',applied:'succeeded',cause:'status'});
  await move(t,'facet-open','rent');
  expect(s.linked.item.outcome).toBe('open');
  expect(s.linked.entries[0]!.text).toBe('Reopened: Rent, next month is open again (SDK Explorer: the payment was reversed)');
  // The due date follows the record while the item keeps the policy's date.
  await move(t,'facet-later','rent');
  expect(s.linked.item.due).toBe(addDays(due,7));
  expect(s.linked.entries[0]!.text).toBe(`Due date moved to ${formatDate(addDays(due,7),DEFAULT_PREFERENCES)}: 2 days before “Due” of Rent, next month (SDK Explorer)`);
  // By hand: the policy leaves it alone and says so once.
  await t.event(SCREEN,PERSON,'field',{form:'linked-item',field:'outcome',value:'failed'});
  await t.event(SCREEN,PERSON,'field',{form:'linked-item',field:'due',value:'2030-01-01'});
  expect(s.linked.manual).toEqual({outcome:true,due:true});
  await move(t,'facet-succeed','rent');
  expect(s.linked.item.outcome).toBe('failed');
  expect(s.linked.entries[0]!.text).toBe('Not changed: Rent, next month is done (SDK Explorer: paid by bank transfer); it was marked failed by hand');
  await t.event(SCREEN,PERSON,'field',{form:'linked-item',field:'outcome',value:'open'});
  await move(t,'facet-open','rent');
  await move(t,'facet-earlier','rent');
  expect(s.linked.item.due).toBe('2030-01-01');
  expect(s.linked.entries[0]!.text).toBe(`Deadline moved to ${formatDate(due,DEFAULT_PREFERENCES)}: 2 days before “Due” of Rent, next month (SDK Explorer); kept ${formatDate('2030-01-01',DEFAULT_PREFERENCES)}, set by hand`);
  // Deleted: records.get answers null, reconciled as { existence: "deleted" }, which the policy cancels on.
  await move(t,'facet-delete','rent');
  expect(s.linked.item.outcome).toBe('canceled');
  expect(s.linked.entries[0]!.text).toBe('Canceled: Rent, next month was deleted (SDK Explorer)');
  // A signal for another record doesn't make it read.
  const reads=s.linked.lastRead;
  await t.host.serviceChange('records',{ids:['car']});
  expect(s.linked.lastRead).toBe(reads);
  // The page shows the item, its timeline and the stored memory; nothing toasts.
  const p=t.page(SCREEN);
  expect(find(p,'card','linked').children.find(n=>n.type==='stats')).toMatchObject({items:[{label:'Outcome',value:'Dropped',hint:'set by the policy (existence)',tone:'muted'},{label:'Due'}]});
  expect((find(p,'card','linked').children.find(n=>n.type==='details') as Extract<Node,{type:'details'}>).items[0]).toEqual({label:'Linked to',value:'Rent, next month · records.get("rent")'});
  expect(details(p,'linked-memory')).toMatchObject({wanted:expect.stringMatching(/^canceled · /),applied:expect.stringMatching(/^canceled · /),cause:expect.stringMatching(/^existence · /)});
  expect(t.host.messages.filter(m=>m.type==='toast')).toEqual([]);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('the policy is editable, refuses what isn’t a policy, and reconciles at once; the car’s condition opens and settles it',async()=>{
 const t=await started(undefined,undefined,undefined,selfServices);
 try{
  await t.open(SCREEN);
  const s=t.state.records,policy=(field:string,value:unknown)=>t.event(SCREEN,PERSON,'field',{form:'link-policy',field,value});
  await policy('days',5);
  expect(s.linked.policy.due).toEqual({date:'due',daysBefore:5});
  expect(s.linked.item.due).toBe(addDays(TODAY,7));
  expect(await policy('days',400)).toMatchObject({error:'Days before takes a whole number from 0 to 366'});
  expect(s.linked.policy.due).toEqual({date:'due',daysBefore:5});
  await policy('outcomes',[{key:'outcome',value:'succeeded'}]);
  expect(s.linked.policy.outcomes).toEqual(['succeeded']);
  await policy('mirror',false);
  expect(s.linked.policy.mirror).toBeUndefined();
  // A new link: the car, open while Service due is on, settled when it turns off, reopened by mirror.
  await policy('record','car');
  expect(s.linked).toMatchObject({record:'car',policy:{condition:'service-due',mirror:true},item:{outcome:'open'}});
  await move(t,'facet-off','car');
  expect(s.linked.item.outcome).toBe('succeeded');
  expect(s.linked.entries[0]!.text).toBe('Settled: Service due no longer applies to Car (SDK Explorer: serviced at 60,450 mi)');
  await move(t,'facet-on','car');
  expect(s.linked.item.outcome).toBe('open');
  // The broken fixture: facetsProblem first, so nothing is reconciled and the card says why.
  await policy('record','broken');
  expect(s.linked.lastRead).toMatchObject({result:expect.stringMatching(/^facetsProblem: dates\[0\]\.kind/),tone:'danger'});
  expect(s.linked.entries[0]).toMatchObject({kind:'read',title:'Not reconciled'});
  expect(s.linked.item.outcome).toBe('open');
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('missed signals: a re-read lands in the same state as following every signal (level-triggered)',async()=>{
 // Paid, moved, reversed, written off, moved again and reversed again. While the item is closed its
 // due date doesn't move; it catches up once it's open, so both end on the record's date now.
 const steps:[string,string][]=[['facet-succeed','rent'],['facet-later','rent'],['facet-open','rent'],['facet-fail','rent'],['facet-later','rent'],['facet-open','rent']];
 const follow=await started(undefined,undefined,undefined,selfServices),miss=await started(undefined,undefined,undefined,selfServices);
 try{
  for(const t of [follow,miss]){await t.open(SCREEN);await t.event(SCREEN,PERSON,'linked-reread',{rowId:'linked'});}
  await miss.event(SCREEN,PERSON,'linked-missed',{rowId:'linked'});
  for(const [name,id] of steps){await move(follow,name,id);await move(miss,name,id);}
  const s=miss.state.records;
  expect(s.linked).toMatchObject({missed:true,missedCount:steps.length,item:{outcome:'open'}});
  expect(details(miss.page(SCREEN),'linked')['Missed signals']).toMatch(/^6 ignored since the last read/);
  expect(item(follow.state.records)).toMatchObject({outcome:'open',due:addDays(TODAY,24)});
  expect(follow.state.records.linked.entries.filter(e=>e.kind==='auto').map(e=>e.text.split(':')[0]!.replace(/ (to )?[A-Z][a-z]{2} \d{1,2}, \d{4}$/,''))).toEqual(['Due date moved','Reopened','Failed','Due date moved','Reopened','Settled','Due']);
  await miss.event(SCREEN,PERSON,'linked-reread',{rowId:'linked'});
  expect(item(s)).toEqual(item(follow.state.records));
  expect(s.linked.missedCount).toBe(0);
 }finally{await follow.host.close();await miss.host.close();}
});

test('without services the card reads the fixtures directly, says why, and reconciles the same',async()=>{
 const state=initialState();
 const t=await started(state,undefined,ALL.filter(c=>c!=='services'&&c!=='services.changes'));
 try{
  await t.open(SCREEN);
  const p=t.page(SCREEN);
  expect(JSON.stringify(find(p,'card','records-about'))).toContain('Services need ToolBelt 0.41.0 or newer');
  await t.event(SCREEN,PERSON,'facet-succeed',{rowId:'rent'});
  expect(state.records.lastSignal).toEqual({id:'rent',sent:false});
  expect(JSON.stringify(find(t.page(SCREEN),'card','facets'))).toContain('not sent: change signals need ToolBelt 0.47.0; press Re-read below');
  await t.event(SCREEN,PERSON,'linked-reread',{rowId:'linked'});
  expect(state.records.linked.item.outcome).toBe('succeeded');
  expect(state.records.linked.lastRead?.result).toMatch(/^the fixtures directly \(no services on this host\) · changed the outcome/);
  expect(state.records.linked.entries.find(e=>e.kind==='auto')?.text).toBe('Settled: Rent, next month is done (SDK Explorer: paid by bank transfer)');
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('summaries follow the person’s region, and a change of preferences redraws them',async()=>{
 const t=await started(undefined,undefined,undefined,undefined,{preferences:{region:'DE'}});
 try{
  await t.open(SCREEN);
  expect((await get(t,'passport'))!.facets.summary).toBe('Valid until 1 Jun 2031');
  expect((await get(t,'rent'))!.facets.summary).toBe(`${formatMoney({minor:120000,currency:'EUR'},{region:'DE'})} due ${formatDate(addDays(TODAY,12),{region:'DE',hourCycle:'h23'})}`);
  await t.host.preferences({region:'US'});
  expect((await get(t,'passport'))!.facets.summary).toBe('Valid until Jun 1, 2031');
  expect(JSON.stringify(t.page(SCREEN))).toContain('Valid until Jun 1, 2031');
 }finally{await t.host.close();}
});

test('fixtures are dated from today; a new link starts with the record’s default policy and an empty memory',()=>{
 const s=initialRecords('2027-01-30');
 expect(s.fixtures.find(f=>f.id==='rent')?.date).toBe('2027-02-11');
 expect(addDays('2028-02-28',1)).toBe('2028-02-29');
 expect(s.linked).toMatchObject({record:'rent',memory:{},item:{outcome:'open'},policy:{outcomes:['succeeded','failed','canceled'],cancelWhen:['archived','deleted'],due:{date:'due',daysBefore:2},mirror:true}});
});
