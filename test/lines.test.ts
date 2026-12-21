// Lines (`ui.lines`): which lines SDK Explorer sends, what each button does, and the fallback.
import {expect,test} from 'bun:test';
import {LINE_LIMITS,LINE_URGENCIES,PERSON,type PluginMessage} from '@toolbelt/sdk';
import {ACTIONS} from '../src/declarations';
import {LINE_SAMPLES,SOON_MS} from '../src/lines';
import {find,manifest,started,type Page} from './host';

const SCREEN='screen:lines';
const rows=(p:Page)=>find(p,'table','line-items').rows;
const ids=(lines:readonly {id:string}[])=>lines.map(l=>l.id);
const about=(p:Page)=>find(p,'card','lines-about');
/** The latest `lines` message, as the plugin sent it (before the host drops anything). */
const lastSent=(messages:PluginMessage[])=>messages.filter((m):m is Extract<PluginMessage,{type:'lines'}>=>m.type==='lines').at(-1);

test('the manifest declares ui.lines optional, a Lines screen and no quick view',()=>{
 expect(manifest.capabilities.optional).toContain('ui.lines');expect(manifest.capabilities.required).toContain('navigate');
 expect(manifest.quickView).toBeUndefined();expect(manifest.requires.host).toBe('>=0.20.0');
 expect(manifest.screens.map((s:{id:string})=>s.id)).toContain('lines');
});

test('no lines until the person sends them; then one line of every kind, with its row’s id',async()=>{
 const t=await started();
 try{
  await t.open(SCREEN);
  // Start pushes an empty set once, and no `quick` render exists.
  expect(t.host.messages.filter(m=>m.type==='lines')).toEqual([{type:'lines',lines:[]}]);expect(t.host.lines).toEqual([]);
  const before=Date.now();
  const sent=await t.event(SCREEN,PERSON,'lines-send',{rowId:'lines-about'});
  expect(sent.data).toEqual({lines:ids(LINE_SAMPLES)});
  const lines=t.host.lines;
  // The same ids as the table's rows, each pointing at the Lines screen.
  expect(ids(lines)).toEqual(ids(rows(t.page(SCREEN))));expect(lines.length).toBeLessThanOrEqual(LINE_LIMITS.lines);
  expect(lines.every(l=>l.screen==='lines')).toBe(true);
  // Every urgency, once with a time and once without.
  for(const urgency of LINE_URGENCIES)expect(lines.filter(l=>l.urgency===urgency).map(l=>l.at!==undefined).sort()).toEqual([false,true]);
  // The soon line with a time is due a minute or two after sending.
  const due=lines.find(l=>l.id==='ln-review')!;expect(due.urgency).toBe('soon');expect(due.at!-before).toBeGreaterThanOrEqual(SOON_MS);expect(due.at!-before).toBeLessThan(SOON_MS+5000);expect(SOON_MS).toBeGreaterThanOrEqual(60_000);expect(SOON_MS).toBeLessThanOrEqual(120_000);
  // A tag, a note, facts; one, two and three buttons; a line with nothing but a title and a note.
  const deploy=lines.find(l=>l.id==='ln-deploy')!;
  expect(deploy).toMatchObject({urgency:'waiting',tag:'Deploy',detail:{facts:[{label:'Target',value:'fixture-staging'},{label:'Changes',value:'3 files'}]}});expect(deploy.detail?.note).toContain('three buttons');
  expect(deploy.actions).toEqual([{id:'line-done',label:'Approve'},{id:'line-snooze',label:'Snooze'},{id:'line-review',label:'Review…',leaves:true}]);
  expect(lines.find(l=>l.id==='ln-cert')!.actions?.map(a=>a.id)).toEqual(['line-done','line-review']);
  expect(lines.find(l=>l.id==='ln-password')!.actions).toEqual([{id:'line-review',label:'Answer…',leaves:true}]);
  expect(lines.find(l=>l.id==='ln-guide')).toEqual({id:'ln-guide',title:'Read the lines guide',urgency:'later',detail:{note:'Only a title and a note: no reason, time, tag or buttons.'},screen:'lines'});
  // Sent with Snooze and Delete backup; the host drops the button whose action is declared destructive.
  const raw=lastSent(t.host.messages);if(!raw)throw Error('No lines message');
  expect(raw.lines.find(l=>l.id==='ln-backup')!.actions?.map(a=>a.id)).toEqual(['line-snooze','line-delete']);
  expect(ACTIONS['line-delete'].effect).toBe('destructive');
  expect(lines.find(l=>l.id==='ln-backup')!.actions).toEqual([{id:'line-snooze',label:'Snooze'}]);
  await expect(t.host.line('ln-backup','line-delete')).rejects.toThrow('no line');
  // The screen says so, and what was sent.
  const card=JSON.stringify(about(t.page(SCREEN)));expect(card).toContain('declared destructive, so ToolBelt drops the button');expect(card).toContain('8 lines, one per open row');
  expect(rows(t.page(SCREEN)).find(r=>r.id==='ln-deploy')!.cells.state).toEqual({text:'In lines',tone:'success'});
  expect(t.host.invalid).toEqual([]);expect(t.host.rejected).toEqual([]);
 }finally{await t.host.close();}
});

test('Done answers in place with a toast whose Undo reopens the line; Snooze answers without a toast',async()=>{
 const t=await started();
 try{
  await t.open(SCREEN);await t.event(SCREEN,PERSON,'lines-send');
  const done=await t.host.line('ln-cert','line-done');
  expect(done.handled).toBe(true);expect(done.navigations).toEqual([]);
  expect(done.toasts.map(x=>({text:x.text,tone:x.tone,action:x.action}))).toEqual([{text:'Done: Renew the fixture certificate',tone:'success',action:{id:'line-undo',label:'Undo',payload:{id:'ln-cert'}}}]);
  expect(ids(t.host.lines)).not.toContain('ln-cert');expect(rows(t.page(SCREEN)).find(r=>r.id==='ln-cert')!.cells.state).toBe('Done');
  // The event came from the popover: the Actions tab's log shows its surface.
  expect(t.state.actions.eventLog[0]).toMatchObject({surface:'lines',name:'line-done',instance:PERSON});
  // The toast's Undo (surface "toast") puts the line back.
  const undo=await t.host.event('toast','line-undo',done.toasts[0]!.action!.payload);
  expect(undo.handled).toBe(true);expect(ids(t.host.lines)).toEqual(ids(LINE_SAMPLES));
  expect((await t.host.event('toast','line-undo',{id:'ln-cert'})).handled).toBe(false);
  // Snooze: in place, no toast.
  const snooze=await t.host.line('ln-deploy','line-snooze');
  expect(snooze.handled).toBe(true);expect(snooze.toasts).toEqual([]);expect(snooze.navigations).toEqual([]);
  expect(ids(t.host.lines)).not.toContain('ln-deploy');expect(rows(t.page(SCREEN)).find(r=>r.id==='ln-deploy')!.cells.state).toBe('Snoozed');
  expect(t.host.invalid).toEqual([]);expect(t.host.rejected).toEqual([]);
 }finally{await t.host.close();}
});

test('a leaves button shows the Lines tab, selects the row and opens the Review dialog for the person',async()=>{
 const t=await started();
 try{
  await t.open(SCREEN);await t.open(SCREEN,'agent:check');await t.event(SCREEN,PERSON,'lines-send');
  const review=await t.host.line('ln-deploy','line-review');
  expect(review.handled).toBe(true);expect(review.navigations).toEqual([{screen:'lines',select:'ln-deploy'}]);expect(review.toasts).toEqual([]);
  const dialog=t.page(SCREEN).dialog!;
  expect(dialog).toMatchObject({id:'line-review',title:'Approve the fixture deploy'});expect(dialog.actions?.map(a=>a.id)).toEqual(['line-done','line-snooze']);
  // The line stays until the plugin drops it, and only the person's instance has the dialog.
  expect(ids(t.host.lines)).toContain('ln-deploy');expect(t.page(SCREEN,'agent:check').dialog).toBeUndefined();
  // The dialog's Mark done acts on the fixture it shows, closes it and ends the line.
  const done=await t.event(SCREEN,PERSON,'line-done');
  expect(done.toasts[0]?.text).toBe('Done: Approve the fixture deploy');expect(t.page(SCREEN).dialog).toBeUndefined();expect(ids(t.host.lines)).not.toContain('ln-deploy');
  // Cancel closes it without changing anything.
  await t.host.line('ln-password','line-review');expect(t.page(SCREEN).dialog?.title).toBe('Fixture update needs an answer');
  await t.event(SCREEN,PERSON,'dialog-close',{dialog:'line-review'});expect(t.page(SCREEN).dialog).toBeUndefined();expect(ids(t.host.lines)).toContain('ln-password');
  expect(t.host.invalid).toEqual([]);expect(t.host.rejected).toEqual([]);
 }finally{await t.host.close();}
});

test('rows act like lines; Delete is the row’s only; Clear and Restore replace the set',async()=>{
 const t=await started();
 try{
  await t.open(SCREEN);await t.event(SCREEN,PERSON,'lines-send');
  expect(rows(t.page(SCREEN)).find(r=>r.id==='ln-backup')!.actions).toEqual(['line-done','line-snooze','line-review','line-delete']);
  const deleted=await t.event(SCREEN,PERSON,'line-delete',{rowId:'ln-backup'});
  expect(deleted.toasts[0]?.text).toContain('Deleted the fixture');expect(ids(rows(t.page(SCREEN)))).not.toContain('ln-backup');expect(ids(t.host.lines)).not.toContain('ln-backup');
  await t.event(SCREEN,PERSON,'line-done',{rowId:'ln-shelf'});expect(ids(t.host.lines)).toEqual(['ln-deploy','ln-password','ln-cert','ln-review','ln-plan','ln-guide']);
  // A fixture that isn't open refuses, and unknown rows aren't handled.
  expect((await t.event(SCREEN,PERSON,'line-done',{rowId:'ln-shelf'})).handled).toBe(false);expect((await t.event(SCREEN,PERSON,'line-snooze',{rowId:'nope'})).handled).toBe(false);
  // Restore reopens everything and sends the full set again; Clear sends an empty one.
  await t.event(SCREEN,PERSON,'lines-restore');expect(ids(t.host.lines)).toEqual(ids(LINE_SAMPLES));expect(ids(rows(t.page(SCREEN)))).toEqual(ids(LINE_SAMPLES));
  await t.event(SCREEN,PERSON,'lines-clear');expect(t.host.lines).toEqual([]);expect(lastSent(t.host.messages)).toEqual({type:'lines',lines:[]});
  expect((await t.event(SCREEN,PERSON,'lines-clear')).handled).toBe(false);
  // Cleared: changing a fixture sends nothing more.
  const count=t.host.messages.filter(m=>m.type==='lines').length;await t.event(SCREEN,PERSON,'line-snooze',{rowId:'ln-plan'});expect(t.host.messages.filter(m=>m.type==='lines').length).toBe(count);
  expect(t.host.invalid).toEqual([]);expect(t.host.rejected).toEqual([]);
 }finally{await t.host.close();}
});

test('without ui.lines the tab explains the fallback and sends nothing',async()=>{
 const t=await started(undefined,undefined,[...manifest.capabilities.required,...manifest.capabilities.optional.filter((c:string)=>c!=='ui.lines')]);
 try{
  await t.open(SCREEN);
  const card=about(t.page(SCREEN));
  expect(JSON.stringify(card)).toContain('Lines unavailable on this host (needs ui.lines');expect(card.actions?.filter(a=>a.disabled).map(a=>a.id)).toEqual(['lines-send','lines-clear']);
  expect(ids(rows(t.page(SCREEN)))).toEqual(ids(LINE_SAMPLES));
  // Rows still work; no `lines` message is ever sent.
  await t.event(SCREEN,PERSON,'lines-send');const done=await t.event(SCREEN,PERSON,'line-done',{rowId:'ln-cert'});expect(done.toasts.length).toBe(1);
  expect(t.host.messages.some(m=>m.type==='lines')).toBe(false);expect(t.host.lines).toEqual([]);
  expect(t.host.invalid).toEqual([]);expect(t.host.rejected).toEqual([]);
 }finally{await t.host.close();}
});
