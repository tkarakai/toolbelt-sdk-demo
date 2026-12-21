// Swipe actions (`Action.swipe`, `ui.row-swipe`): which actions each row's swipe reveals, the
// three-a-side limit, a destructive first action that only reveals, the events, and older hosts.
import {expect,test} from 'bun:test';
import {PERSON} from '@toolbelt/sdk';
import {ACTIONS} from '../src/declarations';
import {initialSwipe,offers,revealed,SWIPE_ACTIONS,SWIPE_PER_SIDE} from '../src/swipe';
import {find,manifest,started,type Page} from './host';

const SCREEN='screen:actions';
const table=(p:Page)=>find(p,'table','swipe-items');
const row=(p:Page,id:string)=>table(p).rows.find(r=>r.id===id)!;
const labels=(ids:string[],side:'leading'|'trailing')=>{const r=revealed(ids,side);return {shown:r.actions.map(a=>a.label),full:r.full?.label??null};};
const item=(id:string)=>initialSwipe().items.find(x=>x.id===id)!;

test('the manifest declares ui.row-swipe optional and every swipe action',()=>{
 expect(manifest.capabilities.optional).toContain('ui.row-swipe');expect(manifest.requires.host).toBe('>=0.20.0');
 for(const a of SWIPE_ACTIONS)expect(ACTIONS[a.id as keyof typeof ACTIONS]).toBeDefined();
 expect(ACTIONS['swipe-delete'].effect).toBe('destructive');
 // Every swipe action has an icon over a short label, and they're on both sides.
 expect(SWIPE_ACTIONS.every(a=>a.icon&&a.label.length<=8&&a.swipe)).toBe(true);
 expect(new Set(SWIPE_ACTIONS.map(a=>a.swipe))).toEqual(new Set(['leading','trailing']));
});

test('each row reveals what it offers, in the table’s order, at most three a side; a destructive first only reveals',()=>{
 // Inbox: four trailing actions offered, so Archive (the fourth) isn't revealed.
 const inbox=offers(item('sw-reply'));
 expect(inbox.filter(id=>SWIPE_ACTIONS.find(a=>a.id===id)?.swipe==='trailing')).toHaveLength(SWIPE_PER_SIDE+1);
 expect(labels(inbox,'leading')).toEqual({shown:['Start','Flag'],full:'Start'});
 expect(labels(inbox,'trailing')).toEqual({shown:['Done','Snooze','Delete'],full:'Done'});
 // A flagged row offers Unflag instead.
 expect(labels(offers(item('sw-review')),'leading').shown).toEqual(['Start','Unflag']);
 expect(labels(offers(item('sw-notes')),'leading')).toEqual({shown:['Flag'],full:'Flag'});
 expect(labels(offers(item('sw-guide')),'trailing')).toEqual({shown:['Done','Delete','Archive'],full:'Done'});
 // Done: Delete comes first and is destructive, so a full swipe runs nothing.
 const done=offers(item('sw-ship'));
 expect(labels(done,'leading')).toEqual({shown:['Reopen'],full:'Reopen'});
 expect(labels(done,'trailing')).toEqual({shown:['Delete','Archive'],full:null});
 // Disabled actions and switches are left out.
 const extra=[{id:'x-off',label:'Off',swipe:'trailing' as const,disabled:true},{id:'x-switch',label:'Switch',swipe:'trailing' as const,checked:false},...SWIPE_ACTIONS];
 expect(revealed(['x-off','x-switch','swipe-done'],'trailing',extra).actions.map(a=>a.id)).toEqual(['swipe-done']);
});

test('the Actions tab draws the swipe table: actions with sides, rows offering theirs, and what a swipe reveals',async()=>{
 const t=await started();
 try{
  await t.open(SCREEN);
  const page=t.page(SCREEN);
  expect(table(page).actions).toEqual([...SWIPE_ACTIONS]);
  expect(table(page).rows.map(r=>r.id)).toEqual(['sw-reply','sw-review','sw-notes','sw-guide','sw-ship']);
  expect(row(page,'sw-reply').cells).toMatchObject({right:'Start (full swipe) · Flag',left:'Done (full swipe) · Snooze · Delete'});
  expect(row(page,'sw-ship').cells).toMatchObject({right:'Reopen (full swipe)',left:'Delete (only reveals) · Archive'});
  expect(row(page,'sw-reply').details?.find(d=>d.label==='Only in the ⋯ menu')?.value).toBe('Archive: past the 3 a side');
  const card=JSON.stringify(find(page,'card','swipe'));
  expect(card).toContain('Touch screens only');expect(card).toContain('a full swipe only reveals it');
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('a swipe sends the row action’s usual event: rows move on, and only offered actions count',async()=>{
 const t=await started();
 try{
  await t.open(SCREEN);
  // Done on an inbox row (a full swipe left) moves it to done, where Delete comes first.
  expect(await t.event(SCREEN,PERSON,'swipe-done',{rowId:'sw-reply'})).toMatchObject({handled:true});
  expect(row(t.page(SCREEN),'sw-reply').cells).toMatchObject({state:{text:'Done'},left:'Delete (only reveals) · Archive'});
  expect(JSON.stringify(find(t.page(SCREEN),'card','swipe'))).toContain('Done on “Reply to the fixture thread”');
  // What a row doesn't offer now isn't run (a stale menu): Snooze on a done row.
  expect(await t.event(SCREEN,PERSON,'swipe-snooze',{rowId:'sw-reply'})).toMatchObject({handled:false});
  await t.event(SCREEN,PERSON,'swipe-flag',{rowId:'sw-notes'});
  expect(row(t.page(SCREEN),'sw-notes').actions).toContain('swipe-unflag');
  await t.event(SCREEN,PERSON,'swipe-reopen',{rowId:'sw-ship'});await t.event(SCREEN,PERSON,'swipe-start',{rowId:'sw-ship'});
  expect(row(t.page(SCREEN),'sw-ship').cells.state).toMatchObject({text:'Working'});
  // Delete and Archive take the row away, with a toast; Restore brings them back.
  const deleted=await t.event(SCREEN,PERSON,'swipe-delete',{rowId:'sw-guide'});
  expect(deleted.toasts[0]?.text).toContain('Deleted the fixture “Read the swipe guide”');
  await t.event(SCREEN,PERSON,'swipe-archive',{rowId:'sw-review'});
  expect(table(t.page(SCREEN)).rows.map(r=>r.id)).toEqual(['sw-reply','sw-notes','sw-ship']);
  await t.event(SCREEN,PERSON,'swipe-restore',{rowId:'swipe'});
  expect(table(t.page(SCREEN)).rows.map(r=>[r.id,r.cells.state])).toEqual(initialSwipe().items.map(x=>[x.id,expect.anything()]));
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('older hosts get the same actions in the row menu and a line saying what swiping needs',async()=>{
 const t=await started(undefined,undefined,manifest.capabilities.required);
 try{
  await t.open(SCREEN);
  const card=find(t.page(SCREEN),'card','swipe');
  expect(card.description).toContain('needs ui.row-swipe, ToolBelt 0.41.0 or newer');
  expect(table(t.page(SCREEN)).actions?.length).toBe(SWIPE_ACTIONS.length);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});
