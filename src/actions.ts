// The Actions tab (protocol 3): an action of every effect, a split button, an action that asks for
// text (`input`), a draft dialog (a `view` form) and rows edited in their pane (a `write` form), results
// (`data`, an error, not handled), navigation from an action (within SDK Explorer, and by plugin id with
// `navigate.plugins`: to its own Views, and to a plugin nobody has), and panels showing the last events
// (id, origin, instance, outcome) and the open instances (`onOpen`/`onClose` for each one).
// Approval previews: row actions whose `onPreview` marks a pane field as a change, an addition or
// a removal, or the whole row; Add three's marks point at rows not on screen yet (listed under the
// text); and a card of actions that decline, answer too late (the 2 s timeout) or return null.
// The pane's Priority field is the person's (`agent: false`): agents use Raise priority.
// Per-record history: item actions report what they changed (`ctx.recorded`), field by field with
// display text, whole rows added or removed, and the share code as `sensitive`. Those declared
// `revertible: true` are put back by `actionsRevert` (`onRevert`), which refuses a row that moved on since
// or is gone, and always refuses Rename, on purpose. The drawer's fields are a `write` form, so
// ToolBelt records and reverts them itself. Each row's drawer ends with its `history` node (`ui.history`).
// Every item is an in-memory fixture: nothing leaves the plugin.
import {InvalidInput,PERSON,lazyPane,type Action,type Context,type EventInfo,type EventResult,type Node,type Origin,type PreviewResult,type RevertRecord,type Row,type View} from '@toolbelt/sdk';

export type Priority='low'|'normal'|'high';
export type Item={id:string,title:string,note:string,priority:Priority,done:boolean,added:number,/** A fixture share code: sensitive, so history masks it. */code:string};
export type Draft={title:string,priority:Priority};
/** One event as `onEvent` saw it, and what it answered. */
export type EventRecord={id:string,surface:string,name:string,instance:string,origin:Origin,agent?:string,outcome:string};
export type ActionsState={
 items:Item[],nextItem:number,
 /** Items Clear removed, until its toast's Undo puts them back. */
 cleared:Item[]|null,
 /** Each instance's New item draft while its dialog is open. */
 drafts:Record<string,Draft>,
 /** Instances showing the tip (a `view` action changes only the instance that sent it). */
 tips:string[],
 /** Newest first, at most `EVENT_LOG`. */
 eventLog:EventRecord[],
 /** Surface → open instance → who opened it, kept by `onOpen`/`onClose`. */
 instances:Record<string,Record<string,Origin>>,
 opened:number,closed:number,
 /** Runs of the Approval previews card's actions, by id (what they change: this count only). */
 previewRuns:Record<string,number>,
 /** How long Describe slowly takes to answer (ToolBelt waits 2 s). */
 slowPreviewMs:number,
 /** Share codes handed out so far: the next one derives from it. */
 codes:number,
 /** The reverts ToolBelt asked for and what SDK Explorer answered, newest first, at most `REVERT_LOG`. */
 reverts:RevertLog[],
};
export type RevertLog={at:number,name:string,row:string,outcome:string};
type Effects=Pick<Context,'invalidate'|'toast'|'copy'|'navigate'|'recorded'>;

export const EVENT_LOG=8;
/** The most items one paste adds. */
export const PASTE_MAX=20;
export const REVERT_LOG=5;
/** SDK Explorer's manifest id: Show on Views by plugin id names it as the `plugin` to navigate to. */
export const PLUGIN_ID='sdk-demo';
/** A plugin id no plugin has: ToolBelt ignores a navigation to it, and logs why. */
export const MISSING_PLUGIN='sdk-demo-nobody-has';
/** The ToolBelt release that opens another plugin's screen (`navigate.plugins`). */
export const NAVIGATE_PLUGINS_HOST='0.46.0';
export const GUIDE='https://github.com/tkarakai/toolbelt/blob/main/docs/plugins.md#actions-forms-and-events';
const PRIORITIES:{value:Priority,label:string,dot:'slate'|'sky'|'red'}[]=[{value:'low',label:'Low',dot:'slate'},{value:'normal',label:'Normal',dot:'sky'},{value:'high',label:'High',dot:'red'}];
const START=Date.now();
const MINUTE=60_000;
const SAMPLES:Omit<Item,'added'>[]=[
 {id:'i1',title:'Water the fixture plant',note:'Every other day.',priority:'normal',done:false,code:'FX-4821'},
 {id:'i2',title:'Label the demo boxes',note:'',priority:'high',done:false,code:'FX-1907'},
 {id:'i3',title:'Archive last week’s fixtures',note:'Nothing real is archived.',priority:'low',done:true,code:'FX-3360'},
];
const samples=():Item[]=>SAMPLES.map((x,i)=>({...x,added:START-(SAMPLES.length-i)*7*MINUTE}));
export const initialActions=():ActionsState=>({items:samples(),nextItem:SAMPLES.length+1,cleared:null,drafts:{},tips:[],eventLog:[],instances:{},opened:0,closed:0,previewRuns:{},slowPreviewMs:3000,codes:0,reverts:[]});
/** The note Add note writes, so its preview can say exactly what it adds. */
export const FIXTURE_NOTE='A fixture note.';
const label=(p:Priority)=>PRIORITIES.find(x=>x.value===p)!.label;
const higher=(p:Priority):Priority|null=>p==='low'?'normal':p==='normal'?'high':null;
/** A fixture share code, different each time. */
const nextCode=(a:ActionsState)=>`FX-${1000+((++a.codes*7919+4821)%9000)}`;

/** The item fields actions change, by the label the drawer shows them with. */
export type ItemField='priority'|'done'|'note'|'code';
export const FIELD_LABELS:Record<ItemField,string>={priority:'Priority',done:'State',note:'Note',code:'Share code'};
/** A field's value as the person reads it: option labels, Open/Done, — for an empty note. */
const shown=(f:ItemField,v:unknown):string=>f==='priority'?label(v as Priority):f==='done'?(v?'Done':'Open'):String(v)||'—';
const validValue=(f:ItemField,v:unknown):boolean=>f==='priority'?PRIORITIES.some(p=>p.value===v):f==='done'?typeof v==='boolean':typeof v==='string';
/** What a record's `revert` holds: set a field back while it still holds `now`, put a removed item back, or remove an added one. */
export type Revert={op:'set',field:ItemField,value:unknown,now:unknown}|{op:'restore',item:Item}|{op:'remove',id:string}|{op:'rename',title:string};
/**
 * Sets an item's field and reports it (`ctx.recorded`): the field's label, display text before and
 * after (the share code `sensitive`, so ToolBelt shows it masked) and how to put it back. Returns
 * false when the field already holds the value: nothing changed, nothing is recorded.
 */
function setField(c:Pick<Context,'recorded'>,i:Item,f:ItemField,value:Item[ItemField]):boolean{
 const before=i[f];if(before===value)return false;
 (i as Record<ItemField,unknown>)[f]=value;
 c.recorded({row:i.id,field:FIELD_LABELS[f],from:shown(f,before),to:shown(f,value),...(f==='code'?{sensitive:true}:{}),revert:{op:'set',field:f,value:before,now:value} satisfies Revert});
 return true;
}
/** Reports a whole row added (no `revert`: delete it instead) or removed (`revert` puts it back). */
const added=(c:Pick<Context,'recorded'>,i:Item)=>c.recorded({row:i.id,kind:'add',to:i.title});
const removed=(c:Pick<Context,'recorded'>,i:Item)=>c.recorded({row:i.id,kind:'remove',from:i.title,revert:{op:'restore',item:{...i}} satisfies Revert});

const action=(id:string,label:string,extra:Partial<Action>={}):Action=>({id,label,...extra});
const priority=(v:unknown):Priority=>PRIORITIES.some(p=>p.value===v)?v as Priority:'normal';
const by=(r:Pick<EventRecord,'origin'|'agent'>)=>r.origin==='agent'?`agent${r.agent?` (${r.agent})`:''}`:'person';

/** The items the view lets through, in its sort order (unsorted: the order they were added). */
export function visibleItems(a:ActionsState,view:View):Item[]{
 const q=view.search.trim().toLowerCase();
 const rows=a.items.filter(i=>!q||`${i.title} ${i.note}`.toLowerCase().includes(q));
 const sort=view.sort['act-items'];
 if(!sort)return rows;
 const key=(i:Item):string|number=>sort.key==='priority'?PRIORITIES.findIndex(p=>p.value===i.priority):sort.key==='added'?i.added:sort.key==='state'?Number(i.done):i.title;
 return [...rows].sort((x,y)=>{const a=key(x),b=key(y);const o=typeof a==='number'&&typeof b==='number'?a-b:String(a).localeCompare(String(b));return sort.desc?-o:o;});
}

/**
 * A row's pane, built only when ToolBelt asks for it (`lazyPane`, capability `ui.lazy-panes`): for the
 * selected row and those beside it, and the rows an agent reads or acts on. Hosts without the
 * capability get every row's pane, as before. The pane is an inline property sheet (`item-pane`, a `write` form) that saves each field, then
 * the row's history: the `history` node where the host offers `ui.history`, a note where it doesn't.
 */
const pane=(i:Item,history:boolean):Node[]=>[
 {type:'form',id:'item-pane',appearance:'inline',fields:[
  {type:'text',id:'title',label:'Title',value:i.title,heading:true,placeholder:'Untitled item'},
  {type:'select',id:'priority',label:'Priority',value:i.priority,options:PRIORITIES.map(({value,label})=>({value,label}))},
  {type:'text',id:'note',label:'Note',value:i.note,placeholder:'Add a note'},
  {type:'text',id:'code',label:'Share code',value:i.code,sensitive:true,placeholder:'No code'},
 ]},
 {type:'text',text:`${i.id} · ${i.done?'done':'open'} · sent only while ToolBelt asks for it (ui.lazy-panes) · each field saves as it changes: a write form, journaled, and an agent filling it asks you first unless you granted changes. ToolBelt marks each field an agent fills in View details. Priority is yours: agents use Raise priority.`,tone:'muted'},
 history
  // ToolBelt fills the node with this row's records; whatever else it carries is replaced.
  ?{type:'card',id:`history-${i.id}`,title:'History',description:'Filled by ToolBelt. Revert asks you first.',children:[{type:'history',row:i.id,empty:'No changes recorded yet. Raise its priority, mark it done or edit a field above.'}]}
  :{type:'text',text:'Row history needs a host with ui.history (ToolBelt 0.14.0 or newer). SDK Explorer still reports what each change did; a host with per-record history shows it here and on its History screen, and older hosts ignore it.',tone:'muted'},
];

function itemsTable(a:ActionsState,view:View,composer:boolean,history:boolean):Node{
 const rows:Row[]=visibleItems(a,view).map(i=>({
  id:i.id,
  cells:{title:{text:i.title,sub:i.note||undefined,style:i.done?{color:'muted'}:undefined},priority:{text:PRIORITIES.find(p=>p.value===i.priority)!.label,dot:PRIORITIES.find(p=>p.value===i.priority)!.dot},state:i.done?{text:'Done',tone:'success'}:'Open',added:{text:'',at:i.added}},
  actions:[i.done?'item-reopen':'item-done',...(higher(i.priority)?['item-raise']:[]),i.note?'item-clear-note':'item-add-note',...(composer?['item-rename']:[]),'item-new-code','item-copy','item-delete'],
  pane:lazyPane(()=>pane(i,history)),
 }));
 return {type:'table',id:'act-items',
  columns:[{key:'title',title:'Item',grow:true,minWidth:200,sortable:true},{key:'priority',title:'Priority',width:110,sortable:true},{key:'state',title:'State',width:90,sortable:true},{key:'added',title:'Added',width:110,optional:true,sortable:true,sortDesc:true}],
  rows,
  actions:[
   action('item-done','Mark done',{icon:'check',inline:true,key:'d',group:'state'}),
   action('item-reopen','Reopen',{icon:'rotate-ccw',inline:true,key:'d',group:'state'}),
   // Previews: a change, an addition and a removal on the pane's fields; Delete marks the whole row.
   action('item-raise','Raise priority',{icon:'arrow-up',key:'p',group:'edit'}),
   action('item-add-note','Add note',{icon:'sticky-note',key:'n',group:'edit'}),
   action('item-clear-note','Clear note',{icon:'eraser',key:'n',group:'edit'}),
   // Asks for the new title (`input`, ui.composer); without it, rename in the drawer.
   ...(composer?[action('item-rename','Rename…',{icon:'pencil',key:'r',group:'edit',input:{placeholder:'New title'}})]:[]),
   // A sensitive record: history shows the code masked.
   action('item-new-code','New share code',{icon:'key-round',group:'edit'}),
   // Alternatives (`menu`): indented under the action in the row menu.
   action('item-copy','Copy title',{icon:'copy',group:'edit',menu:[action('item-copy-id','Copy id',{icon:'hash'})]}),
   action('item-delete','Delete',{icon:'trash-2',tone:'destructive',key:'x',confirm:'Delete this fixture item? It lives only in memory.',group:'delete'}),
  ],
  bulkActions:[action('items-done','Mark done',{icon:'check-check'})],
  empty:{title:'No fixture items',description:a.items.length?'Clear the search to see them.':'Add one, or Undo the clear from its toast.',icon:'list-todo'},
 };
}

function lastEvent(log:EventRecord[]):Node{
 const e=log[0];
 if(!e)return {type:'text',text:'No events yet. Press any action on any screen: its id, origin, instance and outcome show here.',tone:'muted'};
 return {type:'details',items:[
  {label:'Event',value:`${e.id} · ${e.name}`,mono:true},
  {label:'Surface',value:e.surface,mono:true},
  {label:'Origin',value:by(e),tone:e.origin==='agent'?'info':undefined},
  {label:'Instance',value:e.instance,mono:true},
  {label:'Outcome',value:e.outcome,mono:true,tone:e.outcome.startsWith('error')?'danger':e.outcome==='not handled'?'warning':'success'},
 ]};
}

function eventsTable(log:EventRecord[]):Node{
 return {type:'table',id:'act-events',
  columns:[{key:'name',title:'Event',grow:true,minWidth:160},{key:'origin',title:'Origin',width:120},{key:'instance',title:'Instance',width:150,optional:true,mono:true},{key:'outcome',title:'Outcome',width:180,mono:true}],
  rows:log.map(e=>({id:e.id,cells:{name:{text:e.name,sub:`${e.id} · ${e.surface}`},origin:by(e),instance:e.instance,outcome:{text:e.outcome,tone:e.outcome.startsWith('error')?'danger':e.outcome==='not handled'?'warning':undefined}}})),
  empty:{title:'No events yet',description:'Events show here, newest first.',icon:'activity'},
 };
}

function instancesList(a:ActionsState):Node{
 const items=Object.entries(a.instances).flatMap(([surface,of])=>Object.entries(of).map(([instance,origin])=>({id:`${surface} ${instance}`,title:surface,subtitle:instance,subtitleMono:true,icon:origin==='agent'?'bot':'user',meta:origin})));
 return {type:'list',id:'act-instances',items,empty:{title:'Nothing open',description:'Instances appear as they open.',icon:'app-window'}};
}

/** The Approval previews card: how an approval describes an agent's change, and every way it can't. */
function previewsCard(a:ActionsState):Node{
 const runs=(id:string)=>a.previewRuns[id]??0;
 return {type:'card',id:'previews',title:'Approval previews',description:'Before you allow an agent’s change, ToolBelt asks the plugin to describe it (actions declared preview: true, onPreview). The text shows under “SDK Explorer says”, and View details marks what changes. Describing changes nothing. Try these as an agent: every one asks you first.',
  actions:[
   action('preview-decline','Decline to describe',{icon:'circle-slash'}),
   action('preview-slow','Describe slowly',{icon:'hourglass'}),
   action('preview-none','Describe nothing',{icon:'circle-dashed'}),
  ],
  children:[{type:'details',items:[
   {label:'Raise priority',value:'a change on the pane’s Priority field, Normal → High',mono:true},
   {label:'Add note',value:'an addition on the pane’s Note field',mono:true},
   {label:'Clear note',value:'a removal on the pane’s Note field',mono:true},
   {label:'Delete',value:'a removal of the whole row',mono:true},
   {label:'Add three',value:'marks on rows not on screen yet: listed under the text',mono:true},
   {label:'Decline to describe',value:`{ unavailable: reason }: ToolBelt says it couldn’t, with the reason · ran ${runs('preview-decline')}×`,mono:true},
   {label:'Describe slowly',value:`answers after ${a.slowPreviewMs/1000} s; ToolBelt waits 2 s, then shows describe · ran ${runs('preview-slow')}×`,mono:true},
   {label:'Describe nothing',value:`returns null: no preview, so ToolBelt shows describe · ran ${runs('preview-none')}×`,mono:true},
   {label:'Priority field',value:'person only (agent: false): agents read it with its describe and can’t fill it',mono:true},
   {label:'Title and Note fields',value:'agents fill them; ToolBelt marks each filled field itself',mono:true},
  ]}]};
}

/** The Per-record history card: what each item action records, which can be reverted, and the reverts answered. */
function historyCard(a:ActionsState,history:boolean):Node{
 const revert=(r:RevertLog)=>({label:`${r.name} · ${r.row}`,value:r.outcome,mono:true,tone:r.outcome==='put back'?'success' as const:r.outcome.startsWith('refused')?'warning' as const:'danger' as const});
 return {type:'card',id:'history',title:'Per-record history',description:`Each item action reports what it changed, row by row (ctx.recorded): the field as the drawer labels it and from → to as you read it. Actions declared revertible: true can be reverted later with onRevert, a change at a time. ${history?'Select an item: its drawer ends with its history (the history node, ui.history), filled by ToolBelt: newest first, who and when, the field and from → to, the share code masked. Revert asks you first, then puts the change back or shows why SDK Explorer refused. ToolBelt’s History screen lists every change.':'This host doesn’t offer ui.history, so the drawers show no history; a host with per-record history lists the changes on its History screen.'}`,
  children:[
   {type:'details',items:[
    {label:'Raise priority',value:'Priority, Normal → High · Revert puts it back unless Priority changed since',mono:true},
    {label:'Mark done, Reopen',value:'State, Open → Done · revertible; bulk Mark done records each item, reverted as a whole',mono:true},
    {label:'Add note, Clear note',value:'Note, — → A fixture note. · revertible while the note is unchanged',mono:true},
    {label:'New share code',value:'Share code, sensitive: true · shown as ••••••, only the revert payload keeps the code',mono:true},
    {label:'Delete, Clear items',value:'kind: remove · Revert puts the item back, unless it’s back already',mono:true},
    {label:'Add item, Add three, Save, Undo',value:'kind: add · no revert payload, so no Revert: delete the item instead',mono:true},
    {label:'Rename…',value:'declared revertible: true, but onRevert always refuses, with a message',mono:true},
    {label:'Drawer fields',value:'Title, Priority, Note and Share code: a write form, so ToolBelt records them itself (an edit shows once its 10 s journal window closes) and reverts them unless the field changed since',mono:true},
    {label:'Forms tab',value:'its write form’s fields are recorded by ToolBelt too, with no row',mono:true},
    {label:'Snapshots',value:'history: { exclude: ["cache"] } · see Lifecycle',mono:true},
   ]},
   a.reverts.length
    ?{type:'details',items:a.reverts.map(revert)}
    :{type:'text',text:'No reverts yet. Revert a change from an item’s history or the History screen: what SDK Explorer answered shows here.',tone:'muted'},
  ]};
}

/**
 * A one-line composer (`single`) that adds an item. With `ui.composer-lines` it takes a pasted list
 * (`lines: true`): the paste is one event, its text keeping the line breaks and indents. Older hosts
 * run the lines together into the box.
 */
const pasteComposer=(lines:boolean):Node=>({type:'composer',id:'items-paste',action:action('add-lines','Add items'),single:true,...(lines?{lines:true}:{}),
 placeholder:lines?'Add an item (↵), or paste a list: one item per line':'Add an item (↵)'});

/** The New item dialog: a draft form (`view`) and Save, which writes. */
function draftDialog(d:Draft):NonNullable<Extract<Node,{type:'page'}>['dialog']>{
 return {id:'new-item',title:'New item',description:'A draft in this instance only: typing changes nothing until Save. An agent fills it in its own copy without asking; Save asks.',
  children:[{type:'form',id:'item-draft',fields:[
   {type:'text',id:'title',label:'Title',value:d.title,placeholder:'What to do'},
   {type:'select',id:'priority',label:'Priority',value:d.priority,options:PRIORITIES.map(({value,label})=>({value,label}))},
  ]}],
  actions:[action('save-item','Save',{primary:true,disabled:!d.title.trim()})]};
}

/** The Actions tab; `screen()` adds the page's search placeholder and highlight. */
export function actionsPage(a:ActionsState,view:View,capabilities:readonly string[]):Pick<Extract<Node,{type:'page'}>,'summary'|'children'|'dialog'>{
 const tip=a.tips.includes(view.instance);
 const draft=a.drafts[view.instance];
 const open=a.items.filter(i=>!i.done).length;
 // The person's screen shows everyone's events and every open instance. An agent's copy shows only its
 // own events: other instances opening or acting don't change its tree, so many agent copies don't
 // multiply renders (ToolBelt allows a plugin `LIMITS.rendersPerSecond` across all its instances).
 const person=view.instance===PERSON;
 const log=person?a.eventLog:a.eventLog.filter(e=>e.instance===view.instance);
 const plugins=capabilities.includes('navigate.plugins');
 return {
  summary:`${open} open of ${a.items.length} items · ${view.instance}`,
  children:[
   {type:'card',id:'effects',title:'One action of every effect',description:'Each action id declares what it does. View changes only the instance that sent it, write changes the plugin’s data, external reaches outside it and destructive can’t be undone. An agent at Read and act runs view actions freely, asks before writes (unless you granted changes) and asks every time for external, destructive and confirmed actions.',
    actions:[
     action('toggle-tip',tip?'Hide tip':'Show tip',{icon:'lightbulb'}),
     action('add-item','Add item',{icon:'plus',primary:true,menu:[action('add-three','Add three',{icon:'list-plus'}),action('new-item','New item…',{icon:'square-pen'})]}),
     action('open-guide','Open the SDK guide',{icon:'external-link',confirm:'Open the SDK guide? SDK Explorer only says which page it would open: nothing leaves the plugin.'}),
     action('clear-items','Clear items',{icon:'trash-2',tone:'destructive',disabled:!a.items.length,confirm:'Remove every fixture item? Undo in the toast brings them back.'}),
     action('restore-samples','Restore samples',{icon:'rotate-ccw'}),
    ],
    children:[
     {type:'details',items:[
      {label:'Show tip',value:'view · this instance only, never asks',mono:true},
      {label:'Add item ▾',value:'write · split button: Add three (write), New item… (view, a draft dialog)',mono:true},
      {label:'Open the SDK guide',value:'external · confirm · says what it would open',mono:true},
      {label:'Clear items',value:'destructive · confirm · toast with Undo',mono:true},
      {label:'Restore samples',value:'write · agent: false (only you see it)',mono:true},
     ]},
     ...(tip?[{type:'text' as const,text:`Tip for ${view.instance}: only this instance shows it. Another person’s screen or an agent’s copy doesn’t, because Show tip is a view action.`,tone:'info' as const}]:[]),
    ]},
   {type:'card',id:'items',title:'Fixture items',description:`A sortable table in a card: the SDK keeps its sort in the view, and agents can return it to unsorted (sort: { "act-items": null }) to see the order items were added. Select a row to edit it in the drawer${capabilities.includes('ui.composer')?'; Rename asks for the new title':''}.`,
    children:[...(capabilities.includes('ui.composer')?[pasteComposer(capabilities.includes('ui.composer-lines'))]:[]),itemsTable(a,view,capabilities.includes('ui.composer'),capabilities.includes('ui.history'))]},
   previewsCard(a),
   historyCard(a,capabilities.includes('ui.history')),
   {type:'card',id:'results',title:'Results and navigation',description:'onEvent answers each event: nothing (handled), false (not handled) or { data }. A thrown error is the event’s error. Toasts, clipboard text and navigation sent while it runs carry the event’s id, so ToolBelt sends them to whoever acted: an agent gets them in its result.',
    actions:[action('go-views','Show on Views',{icon:'arrow-right'}),action('go-views-plugin','Show on Views by plugin id',{icon:'arrow-up-right',disabled:!plugins}),action('go-missing-plugin','Show a missing plugin',{icon:'circle-help',disabled:!plugins}),action('fail-on-purpose','Fail on purpose',{icon:'circle-x'}),action('decline','Decline',{icon:'circle-slash'})],
    children:[{type:'details',items:[
      {label:'Show on Views',value:'navigate("views", { select: "t2" }): this plugin’s Views tab with an overdue task selected',mono:true},
      {label:'Show on Views by plugin id',value:plugins?`navigate("views", { plugin: "${PLUGIN_ID}", select: "t2" }) (navigate.plugins): the same, naming the plugin as another plugin would`:`needs ToolBelt ${NAVIGATE_PLUGINS_HOST} (navigate.plugins): this host can open only SDK Explorer’s own screens`,mono:true},
      {label:'Show a missing plugin',value:plugins?`navigate("main", { plugin: "${MISSING_PLUGIN}" }): no plugin has that id, so ToolBelt logs why and nothing moves`:`needs ToolBelt ${NAVIGATE_PLUGINS_HOST} (navigate.plugins)`,mono:true},
     ]},{type:'text',text:'Already so: Mark done on items that are all done already answers { unchanged: true } (event.unchanged): handled, nothing changed, nothing recorded, and ToolBelt tells an agent “Already so”. Restore fixture on Dialogs that ask does the same when nothing moved.',tone:'muted'},lastEvent(log),eventsTable(log)]},
   person
    ?{type:'card',id:'instances',title:`Open instances · ${a.opened} opened, ${a.closed} closed`,description:'onOpen and onClose fire for every instance of every surface: every person’s screen shares “person”, and each agent acts in a copy of its own.',children:[instancesList(a)]}
    :{type:'card',id:'instances',title:'Your acting copy',description:`onOpen fired when ${view.instance} opened. The person’s screen lists every open instance and everyone’s events; this copy shows only its own.`,children:[]},
  ],
  ...(draft?{dialog:draftDialog(draft)}:{}),
 };
}

/** Adds an item and reports the row as added. */
const addItem=(a:ActionsState,c:Pick<Context,'recorded'>,title:string,p:Priority='normal'):Item=>{const item:Item={id:`i${a.nextItem++}`,title,note:'',priority:p,done:false,added:Date.now(),code:nextCode(a)};a.items.push(item);added(c,item);return item;};
const find=(a:ActionsState,id:unknown)=>a.items.find(i=>i.id===id);

/**
 * Events of the Actions tab. Returns the event's result, or undefined for names it doesn't know.
 * Agents' events are handled as the person's: same checks, same outcome.
 */
export function actionsEvent(a:ActionsState,name:string,payload:any,c:Effects,{instance}:Pick<EventInfo,'instance'>):EventResult|'unknown'{
 switch(name){
  case'toggle-tip':a.tips=a.tips.includes(instance)?a.tips.filter(x=>x!==instance):[...a.tips,instance];return;
  case'add-item':{const item=addItem(a,c,`Fixture item ${a.nextItem}`);return {data:{id:item.id}};}
  case'add-three':return {data:{ids:[0,1,2].map(()=>addItem(a,c,`Fixture item ${a.nextItem}`).id)}};
  case'new-item':a.drafts[instance]={title:'',priority:'normal'};return;
  case'save-item':{const d=a.drafts[instance];if(!d)throw Error('No New item draft is open');const title=d.title.trim();if(!title)throw Error('The item needs a title');const item=addItem(a,c,title,d.priority);delete a.drafts[instance];c.toast(`Added “${item.title}”`,'success');return {data:{id:item.id}};}
  case'dialog-close':if(payload?.dialog!=='new-item')return 'unknown';delete a.drafts[instance];return;
  case'open-guide':c.toast(`Would open ${GUIDE}. SDK Explorer opens nothing.`);return {data:{url:GUIDE,opened:false}};
  case'clear-items':{if(!a.items.length)return false;a.cleared=a.items;a.items=[];a.cleared.forEach(i=>removed(c,i));c.toast(`Cleared ${a.cleared.length} fixture items`,'default',{id:'undo-clear',label:'Undo',key:'cmd+z'});return;}
  case'undo-clear':{if(!a.cleared)return false;const ids=new Set(a.items.map(i=>i.id));const back=a.cleared.filter(i=>!ids.has(i.id));back.forEach(i=>added(c,i));a.items=[...back,...a.items];a.cleared=null;return;}
  case'restore-samples':a.items=samples();a.cleared=null;return;
  // Already so (`event.unchanged`): handled, nothing changed, nothing recorded. ToolBelt tells an agent “Already so”.
  case'item-done':case'item-reopen':{const i=find(a,payload?.rowId);if(!i)throw Error('That item is gone');return setField(c,i,'done',name==='item-done')?undefined:{unchanged:true};}
  case'item-raise':{const i=find(a,payload?.rowId);if(!i)throw Error('That item is gone');const to=higher(i.priority);if(!to)return false;setField(c,i,'priority',to);return;}
  case'item-add-note':{const i=find(a,payload?.rowId);if(!i)throw Error('That item is gone');if(i.note)return false;setField(c,i,'note',FIXTURE_NOTE);return;}
  case'item-clear-note':{const i=find(a,payload?.rowId);if(!i)throw Error('That item is gone');if(!i.note)return false;setField(c,i,'note','');return;}
  case'item-new-code':{const i=find(a,payload?.rowId);if(!i)throw Error('That item is gone');setField(c,i,'code',nextCode(a));return;}
  case'preview-decline':case'preview-slow':case'preview-none':a.previewRuns[name]=(a.previewRuns[name]??0)+1;return {data:{runs:a.previewRuns[name]}};
  case'item-rename':{const i=find(a,payload?.rowId);if(!i)throw Error('That item is gone');const text=String(payload?.text??'').trim();if(!text)throw Error('A title can’t be empty');if(text===i.title)return;
   // Revertible-looking (declared `revertible: true`, with a payload), but `actionsRevert` always refuses it.
   c.recorded({row:i.id,field:'Title',from:i.title,to:text,revert:{op:'rename',title:i.title} satisfies Revert});i.title=text;return;}
  case'item-copy':case'item-copy-id':{const i=find(a,payload?.rowId);if(!i)throw Error('That item is gone');c.copy(name==='item-copy'?i.title:i.id);return;}
  case'item-delete':{const i=find(a,payload?.rowId);if(!i)return false;a.items=a.items.filter(x=>x!==i);removed(c,i);return;}
  case'items-done':{const ids:string[]=Array.isArray(payload?.rowIds)?payload.rowIds:[];let done=0;for(const id of ids){const i=find(a,id);if(i&&setField(c,i,'done',true))done++;}return done?{data:{done}}:{unchanged:true};}
  // A one-line composer that takes a pasted list (`ui.composer-lines`): each line becomes an item.
  case'add-lines':{
   const lines=String(payload?.text??'').split('\n').filter(l=>l.trim()).slice(0,PASTE_MAX);
   if(!lines.length)throw new InvalidInput('Write a title, or paste a list: one item per line');
   const ids=lines.map(l=>{const item=addItem(a,c,l.trim());const indent=l.length-l.trimStart().length;if(indent)item.note=`Indented ${indent} in the paste: the event keeps each line’s indent.`;return item.id;});
   return {data:{ids}};
  }
  case'go-views':c.navigate('views',{select:'t2'});return;
  // Another plugin's screen (`navigate.plugins`): ToolBelt honors it only for an installed, enabled plugin
  // that declares the screen, else it logs why. Without the capability the SDK sends nothing and answers false.
  case'go-views-plugin':case'go-missing-plugin':{
   const sent=name==='go-views-plugin'?c.navigate('views',{plugin:PLUGIN_ID,select:'t2'}):c.navigate('main',{plugin:MISSING_PLUGIN});
   if(!sent){c.toast(`Opening another plugin’s screen needs ToolBelt ${NAVIGATE_PLUGINS_HOST} or newer`);return false;}
   if(name==='go-missing-plugin')c.toast(`Asked for ${MISSING_PLUGIN}, which no plugin is: ToolBelt logs why and nothing moves`);
   return;
  }
  case'fail-on-purpose':throw Error('A fixture failure: nothing changed');
  case'decline':return false;
  // Fields of `item-pane` (a write form) report nothing: ToolBelt records and reverts them itself.
  case'field':{
   if(payload?.form==='item-draft'){const d=a.drafts[instance];if(!d)return false;if(payload.field==='title')d.title=String(payload.value??'');else if(payload.field==='priority')d.priority=priority(payload.value);else return false;return;}
   if(payload?.form==='item-pane'){const i=find(a,payload.rowId);if(!i)return false;if(payload.field==='title'){const t=String(payload.value??'').trim();if(!t)throw Error('A title can’t be empty');i.title=t;}else if(payload.field==='note')i.note=String(payload.value??'');else if(payload.field==='priority')i.priority=priority(payload.value);else if(payload.field==='code')i.code=String(payload.value??'').trim();else return false;return;}
   return 'unknown';
  }
  default:return 'unknown';
 }
}

/** A record's item as the person reads it in a refusal. */
const named=(i:Item|undefined,row:string)=>i?`“${i.title}”`:`Item ${row}`;
const toItem=(x:any):Item|null=>x&&typeof x.id==='string'&&typeof x.title==='string'?{id:x.id,title:x.title,note:String(x.note??''),priority:priority(x.priority),done:x.done===true,added:Number(x.added)||Date.now(),code:String(x.code??'')}:null;

/**
 * `onRevert` for the Actions tab: puts back one record the person reverts, and reports what it put
 * back (a revert is a change of its own, which can be reverted too: its records keep the action's
 * name and a `revert` of the same shape). Throws `InvalidInput` to refuse, with the message the person
 * reads: the item moved on since or is gone, or the record is a Rename, which SDK Explorer always
 * refuses on purpose. Any other error is a failed revert.
 */
export function actionsRevert(a:ActionsState,r:Pick<RevertRecord,'row'|'name'|'revert'>,c:Pick<Context,'recorded'>):void{
 const i=find(a,r.row);
 if(r.name==='item-rename')throw new InvalidInput(`SDK Explorer never reverts Rename, on purpose, to show a refusal. Rename ${named(i,r.row)} again from its menu, or revert a change to the drawer’s Title, which ToolBelt reverts itself.`);
 const rev=r.revert as Revert|undefined;
 switch(rev?.op){
  case'set':{
   const f=rev.field;
   if(!(f in FIELD_LABELS)||!validValue(f,rev.value))throw Error(`SDK Explorer can’t put back ${JSON.stringify(f)}`);
   if(!i)throw new InvalidInput(`${named(i,r.row)} is gone: it was deleted since, so its ${FIELD_LABELS[f]} can’t go back.`);
   // Moved on since: the field no longer holds what the change left.
   if(i[f]!==rev.now)throw new InvalidInput(f==='code'?`${named(i,r.row)}’s Share code changed since, so SDK Explorer leaves it.`:`${named(i,r.row)} moved on since: its ${FIELD_LABELS[f]} is ${shown(f,i[f])} now, not ${shown(f,rev.now)}. SDK Explorer leaves it.`);
   setField(c,i,f,rev.value as Item[ItemField]);return;
  }
  case'restore':{
   const item=toItem(rev.item);if(!item)throw Error('SDK Explorer can’t put back that item: its record is incomplete');
   if(find(a,item.id))throw new InvalidInput(`${named(find(a,item.id),item.id)} is back already.`);
   a.items.push(item);
   // The item comes back: reverting this puts it away again.
   c.recorded({row:item.id,kind:'add',to:item.title,revert:{op:'remove',id:item.id} satisfies Revert});return;
  }
  case'remove':{
   if(!i)throw new InvalidInput(`${named(i,r.row)} is gone already.`);
   a.items=a.items.filter(x=>x!==i);removed(c,i);return;
  }
  default:throw Error(`SDK Explorer can’t revert ${r.name}`);
 }
}
/** Remembers what SDK Explorer answered a revert, for the Per-record history card. */
export function revertAnswered(a:ActionsState,r:Pick<RevertRecord,'row'|'name'>,outcome:string){
 a.reverts=[{at:Date.now(),name:r.name,row:r.row,outcome},...a.reverts].slice(0,REVERT_LOG);
}

/**
 * `onPreview` for the Actions tab: what an agent's run would do, without doing it. Returns
 * `'unknown'` for actions it doesn't describe. Reads only: no field of `a` changes here. `history`: the
 * host offers per-record history (`ui.history`), so a cleared note or a deleted item can be reverted.
 */
export async function actionsPreview(a:ActionsState,name:string,payload:any,history=false):Promise<PreviewResult|'unknown'>{
 const i=find(a,payload?.rowId);
 const gone={unavailable:'That item is gone; read the screen again.'};
 switch(name){
  case'item-raise':{
   if(!i)return gone;const to=higher(i.priority);
   if(!to)return {unavailable:`“${i.title}” is already High priority.`};
   return {text:`Raises **${md(i.title)}** from *${label(i.priority)}* to *${label(to)}* priority. Only this in-memory fixture changes.`,marks:[{kind:'change',row:i.id,form:'item-pane',field:'priority',from:label(i.priority),to:label(to)}]};
  }
  case'item-add-note':
   if(!i)return gone;if(i.note)return {unavailable:`“${i.title}” already has a note.`};
   return {text:`Adds the note *${FIXTURE_NOTE}* to **${md(i.title)}**.`,marks:[{kind:'add',row:i.id,form:'item-pane',field:'note',to:FIXTURE_NOTE}]};
  case'item-clear-note':
   if(!i)return gone;if(!i.note)return {unavailable:`“${i.title}” has no note to clear.`};
   return {text:`Clears the note of **${md(i.title)}**. ${history?'Revert in its history puts it back.':'Nothing keeps a copy.'}`,marks:[{kind:'remove',row:i.id,form:'item-pane',field:'note',from:i.note.slice(0,200)}]};
  case'item-delete':
   if(!i)return gone;
   return {text:`Deletes **${md(i.title)}** (${label(i.priority)} priority, ${i.done?'done':'open'}). It lives only in memory${history?': Revert in ToolBelt’s History screen puts it back':', and there’s no Undo'}.`,marks:[{kind:'remove',row:i.id}]};
  case'add-three':{
   const ids=[0,1,2].map(k=>a.nextItem+k);
   return {text:`Adds three fixture items:\n\n${ids.map(n=>`- **Fixture item ${n}**`).join('\n')}\n\nThey’re new, so View details has no row to mark: the marks are listed here.`,marks:ids.map(n=>({kind:'add' as const,row:`i${n}`,to:`Fixture item ${n}`,note:'a new row'}))};
  }
  case'preview-decline':return {unavailable:'SDK Explorer declines to describe this one on purpose, to show the fallback.'};
  case'preview-slow':await Bun.sleep(a.slowPreviewMs);return {text:'This arrived too late: ToolBelt waits 2 s, then shows the action’s describe instead.'};
  case'preview-none':return null;
  default:return 'unknown';
 }
}
/** Text that Markdown shows as written. */
const md=(s:string)=>s.replace(/([\\`*_[\]<>#])/g,'\\$1');

/** What an event answered, as the events panel shows it. */
export function outcome(result:EventResult|undefined,error?:unknown):string{
 if(error!==undefined)return `error: ${String((error as Error)?.message??error)}`;
 if(result===false)return 'not handled';
 if(result&&typeof result==='object'&&result.unchanged)return 'unchanged (already so)';
 if(result&&typeof result==='object'&&'data'in result&&result.data!==undefined)return `data ${JSON.stringify(result.data)}`;
 return 'handled';
}
export function recordEvent(a:ActionsState,surface:string,name:string,info:Pick<EventInfo,'id'|'instance'|'origin'|'agent'>,result:string){
 a.eventLog=[{id:info.id,surface,name,instance:info.instance,origin:info.origin,...(info.agent?{agent:info.agent}:{}),outcome:result},...a.eventLog].slice(0,EVENT_LOG);
}
/** `onOpen`/`onClose`: every instance, the person's and each agent's. */
export function instanceOpened(a:ActionsState,surface:string,instance:string,origin:Origin){(a.instances[surface]??={})[instance]=origin;a.opened++;}
export function instanceClosed(a:ActionsState,surface:string,instance:string){const of=a.instances[surface];if(!of||!(instance in of))return;delete of[instance];if(!Object.keys(of).length)delete a.instances[surface];a.closed++;
 // A closed Actions instance takes its draft and tip with it (the person's instance is shared by every screen).
 if(surface==='screen:actions'){delete a.drafts[instance];a.tips=a.tips.filter(x=>x!==instance);}}
