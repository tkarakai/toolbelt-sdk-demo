// SDK 0.35.0 (ToolBelt 0.47.0): change signals (`services.changes`, optional). SDK Explorer, as echo's
// provider, tells echo's consumers that ids changed (`ctx.services.notify`), and, as echo's consumer,
// hears them (`onServiceChange`). The fake host records notifies in `serviceNotifies`, with
// `answering` when sent from a method answering one of its calls, and tells a consumer with
// `serviceChange()`.
import {expect,test} from 'bun:test';
import {LIMITS,PERSON} from '@toolbelt/sdk';
import {parsePackageManifest} from '@toolbelt/sdk/package';
import {ACTIONS} from '../src/declarations';
import {CHANGES_HOST,FIXTURE_IDS,HEARD_LOG,NOTIFY_EVENTS} from '../src/services';
import {find,manifest,SELF,selfServices,started,type Page} from './host';

const SCREEN='screen:services';
const ALL=[...manifest.capabilities.required,...manifest.capabilities.optional];
const SCRATCH={plugin:'scratch-consumer',name:'Scratch consumer',repo:'example/scratch-consumer'};
const card=(p:Page)=>find(p,'card','services-changes');
const button=(p:Page,id:string)=>card(p).actions?.find(a=>a.id===id);
const details=(p:Page)=>Object.fromEntries(card(p).children.flatMap(n=>n.type==='details'?n.items.map(i=>[i.label,i.value]):[]));
const heard=(p:Page)=>find(p,'list','service-changes-heard').items;

test('services.changes is optional beside services, its actions are declared, and the host minimum is kept',()=>{
 expect(manifest.capabilities.optional).toEqual(expect.arrayContaining(['services','services.changes']));
 expect(manifest.capabilities.required).not.toContain('services.changes');
 expect(manifest.requires.host).toBe('>=0.20.0');
 // Starting to notify is a minor API bump of echo; its own use (1.0) is still served.
 expect(manifest.services.provides[0].api).toBe('1.1.0');
 expect(()=>parsePackageManifest(manifest)).not.toThrow();
 // Not toMatchObject on ACTIONS: Bun's would change the shared declarations.
 for(const id of NOTIFY_EVENTS){const d=ACTIONS[id as keyof typeof ACTIONS] as {effect:string,describe?:string};expect(d.effect).toBe('write');expect(typeof d.describe).toBe('string');}
});

test('the buttons notify echo’s consumers with fixture ids, none, or twice at once, outside any call',async()=>{
 const t=await started();
 try{
  await t.open(SCREEN);
  let p=t.page(SCREEN);
  for(const id of NOTIFY_EVENTS)expect(button(p,id)?.disabled).toBe(false);
  expect(JSON.stringify(card(p))).toContain(`within ${LIMITS.serviceChangeMs} ms`);
  expect(await t.event(SCREEN,PERSON,'services-notify',{rowId:'services-changes'})).toMatchObject({handled:true,data:{sent:true}});
  expect(t.host.serviceNotifies).toEqual([{service:'echo',ids:[...FIXTURE_IDS]}]);
  expect(details(t.page(SCREEN))['Last sent']).toBe('Send a change signal: fixture-1, fixture-2 · sent');
  await t.event(SCREEN,PERSON,'services-notify-all',{rowId:'services-changes'});
  expect(t.host.serviceNotifies.at(-1)).toEqual({service:'echo'});
  // Two signals at once: ToolBelt merges them for each consumer; the fake host records both.
  await t.event(SCREEN,PERSON,'services-notify-twice',{rowId:'services-changes'});
  expect(t.host.serviceNotifies.slice(-2)).toEqual([{service:'echo',ids:['fixture-1']},{service:'echo',ids:['fixture-3']}]);
  p=t.page(SCREEN);
  expect(details(p)['Last sent']).toBe('Send two quickly: fixture-1 then fixture-3 · sent');
  // Sent from an event, not a call: nobody hears these as theirs.
  expect(t.host.serviceNotifies.some(n=>n.answering)).toBe(false);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('echo tells only its caller that its record changed, from inside the method, so it is marked answering',async()=>{
 const t=await started();
 try{
  await t.open(SCREEN);
  await t.host.call('echo','echo',{text:'Hi'},{caller:SCRATCH});
  expect(t.host.serviceNotifies).toEqual([{service:'echo',ids:[`${SCRATCH.repo}/${SCRATCH.plugin}`],caller:{plugin:SCRATCH.plugin,repo:SCRATCH.repo},answering:SCRATCH}]);
  // A refused call changes nothing, so it notifies nothing.
  await t.host.call('echo','echo',{text:42},{caller:SCRATCH});
  expect(t.host.serviceNotifies).toHaveLength(1);
 }finally{await t.host.close();}
});

test('Call echo makes a change SDK Explorer hears as yours; the tab lists what it hears, newest first',async()=>{
 const t=await started(undefined,undefined,undefined,selfServices);
 try{
  await t.open(SCREEN);
  expect(heard(t.page(SCREEN))).toEqual([]);
  await t.event(SCREEN,PERSON,'services-echo',{rowId:'services-echo'});
  const own=`${SELF.repo}/${SELF.plugin}`;
  // ToolBelt passed SDK Explorer's call back to its own echo, which notified while answering it.
  expect(t.host.serviceNotifies).toEqual([{service:'echo',ids:[own],caller:{plugin:SELF.plugin,repo:SELF.repo},answering:SELF}]);
  // ToolBelt then tells SDK Explorer, as echo's consumer, with yours (the fake host doesn't relay it itself).
  await t.host.serviceChange('echo',{ids:[own],yours:true});
  let items=heard(t.page(SCREEN));
  expect(items).toEqual([expect.objectContaining({title:`ids: ${own}`,subtitle:expect.stringMatching(/^yours · /),dot:{color:'blue',label:'yours'}})]);
  // Two quick signals arrive merged: one change with the union of their ids; and a change with no ids is all.
  await t.host.serviceChange('echo',{ids:['fixture-1','fixture-3']});
  await t.host.serviceChange('echo',{all:true});
  items=heard(t.page(SCREEN));
  expect(items.map(i=>[i.title,i.dot])).toEqual([
   ['Anything may have changed (all)',{color:'green',label:'heard'}],
   ['ids: fixture-1, fixture-3',{color:'green',label:'heard'}],
   [`ids: ${own}`,{color:'blue',label:'yours'}]]);
  expect(items[1]!.subtitle).toMatch(/^not yours · /);
  // Another service's change isn't echo's; the list keeps the last few.
  await t.host.serviceChange('explorer-missing',{all:true});
  expect(heard(t.page(SCREEN))).toHaveLength(3);
  for(let i=0;i<HEARD_LOG;i++)await t.host.serviceChange('echo',{ids:[`n${i}`]});
  expect(heard(t.page(SCREEN)).map(i=>i.title)).toEqual(Array.from({length:HEARD_LOG},(_,i)=>`ids: n${HEARD_LOG-1-i}`));
  // Hearing a change isn't an event: no toast, no navigation.
  expect(t.host.messages.filter(m=>m.type==='toast'||m.type==='navigate')).toEqual([]);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('without services.changes the buttons are disabled and say what they need; notify sends nothing and echo still answers',async()=>{
 const t=await started(undefined,undefined,ALL.filter(c=>c!=='services.changes'),selfServices);
 try{
  await t.open(SCREEN);
  let p=t.page(SCREEN);
  for(const id of NOTIFY_EVENTS)expect(button(p,id)?.disabled).toBe(true);
  expect(JSON.stringify(card(p))).toContain(`Change signals need ToolBelt ${CHANGES_HOST} or newer (capability services.changes)`);
  expect(CHANGES_HOST).toBe('0.47.0');
  expect(find(p,'list','service-changes-heard').empty?.description).toBe(`Needs ToolBelt ${CHANGES_HOST} or newer.`);
  // An event that still arrives finds notify answering false: it's handled and the tab says so.
  for(const id of NOTIFY_EVENTS)expect(await t.event(SCREEN,PERSON,id,{rowId:'services-changes'})).toMatchObject({handled:true,data:{sent:false}});
  expect(details(t.page(SCREEN))['Last sent']).toBe('Send two quickly: fixture-1 then fixture-3 · not sent: notify returned false');
  // Echo answers as before; its notify returns false.
  expect(await t.event(SCREEN,PERSON,'services-echo',{rowId:'services-echo'})).toMatchObject({handled:true,data:{answer:{caller:SELF,calls:1}}});
  expect(t.host.serviceNotifies).toEqual([]);
  p=t.page(SCREEN);
  expect(heard(p)).toEqual([]);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});
