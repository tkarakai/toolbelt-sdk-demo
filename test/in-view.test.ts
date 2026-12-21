// The screen in view (`in-view`): ToolBelt tells a plugin that declares the capability which plugin
// and screen the main window shows. The floating window's In view page and the bar's "What’s in
// view?" show it live, with the last changes; without the capability they say the host doesn't tell.
import {expect,test} from 'bun:test';
import {PERSON,type Node} from '@toolbelt/sdk';
import {floating,floatingInView,initialFloating,IN_VIEW_LOG} from '../src/floating';
import {manifest,started} from './host';

type Floating=Extract<Node,{type:'floating'}>;
const tree=(n:Node|undefined)=>n as Floating;
const child=<T extends Node['type']>(n:Node|undefined,type:T)=>tree(n).children.find((c):c is Extract<Node,{type:T}>=>c.type===type);
const meta=(n:Node|undefined)=>tree(n).suggestions?.find(s=>s.id==='floating-page-view')?.meta;
const TASKS={plugin:'ontrack',name:'OnTrack',screen:'tasks',title:'Tasks'};

test('the manifest declares in-view as optional and keeps its minimum ToolBelt',()=>{
 expect(manifest.capabilities.optional).toContain('in-view');
 expect(manifest.capabilities.required).not.toContain('in-view');
 expect(manifest.requires.host).toBe('>=0.20.0');
});

test('the floating window follows the screen in view: the bar’s suggestion, the In view page and its log',async()=>{
 const t=await started();
 try{
  await t.open('floating');
  expect(meta(t.host.tree('floating'))).toBe('Nothing in view');
  expect(t.host.context.inView).toBeNull();
  // The person opens OnTrack's Tasks behind the window: onInView runs and the bar says so at once.
  await t.host.inView(TASKS);
  expect(t.host.context.inView).toEqual(TASKS);
  expect(meta(t.host.tree('floating'))).toBe('OnTrack · Tasks');
  await t.event('floating',PERSON,'floating-page-view');
  const page=t.host.tree('floating');
  expect(tree(page)).toMatchObject({mode:'panel',subtitle:'In view'});
  expect(child(page,'details')!.items).toEqual([{label:'Plugin',value:'OnTrack'},{label:'Plugin id',value:'ontrack',mono:true},{label:'Screen',value:'Tasks'},{label:'Screen id',value:'tasks',mono:true}]);
  expect(child(page,'markdown')!.text).toContain('onInView(inView, ctx)');
  // Its own screen counts like any other; the fake host fills the names from the ids.
  await t.host.inView({plugin:'sdk-demo',screen:'lines'});
  expect(child(t.host.tree('floating'),'details')!.items.map(i=>i.value)).toEqual(['sdk-demo','sdk-demo','lines','lines']);
  // Settings, History or a closed window: nothing in view.
  await t.host.inView(null);
  const none=t.host.tree('floating');
  expect(child(none,'details')).toBeUndefined();
  expect(child(none,'empty')).toMatchObject({title:'Nothing in view'});
  // The same screen again is no change: nothing is logged.
  await t.host.inView(null);
  await t.host.inView(TASKS);
  const log=child(t.host.tree('floating'),'list')!;
  expect(log.items.map(i=>i.title)).toEqual(['OnTrack · Tasks','Nothing in view','sdk-demo · lines','OnTrack · Tasks']);
  expect(log.items[0]).toMatchObject({subtitle:'ontrack · tasks',icon:'eye'});
  expect(log.items[1]!.subtitle).toBeUndefined();
  expect(new Set(log.items.map(i=>i.id)).size).toBe(4);
  expect(log.items.every(i=>typeof i.metaAt==='number')).toBe(true);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('the log keeps the last few changes, newest first',()=>{
 const f=initialFloating();
 for(let i=1;i<=IN_VIEW_LOG+3;i++)floatingInView(f,{...TASKS,screen:`s${i}`,title:`Screen ${i}`});
 expect(f.inView?.screen).toBe(`s${IN_VIEW_LOG+3}`);
 expect(f.inViewLog.map(e=>e.view?.screen)).toEqual(Array.from({length:IN_VIEW_LOG},(_,i)=>`s${IN_VIEW_LOG+3-i}`));
 expect(new Set(f.inViewLog.map(e=>e.seq)).size).toBe(IN_VIEW_LOG);
});

test('without in-view the bar and the page say the host doesn’t tell',async()=>{
 const f=initialFloating();
 expect(meta(floating(f,[]))).toBe('Not offered');
 const t=await started(undefined,undefined,manifest.capabilities.required);
 try{
  await t.open('floating');await t.event('floating',PERSON,'floating-page-view');
  const page=t.host.tree('floating');
  expect(child(page,'empty')).toMatchObject({title:'This ToolBelt doesn’t say what’s in view'});
  expect(child(page,'details')).toBeUndefined();expect(child(page,'list')).toBeUndefined();
  expect(child(page,'markdown')!.text).toContain('`in-view`');
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});
