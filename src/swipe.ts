// Swipe actions (`Action.swipe`, capability `ui.row-swipe`, ToolBelt 0.41.0): on a touch screen a
// sideways swipe on a table row uncovers the row actions marked `"leading"` (swiped right) or
// `"trailing"` (swiped left). The Actions tab's Swipe actions card has fixture rows whose actions show every
// rule: a row reveals the swipe actions it offers, in the table's order, at most three a side; the
// first on a side runs on a full swipe unless it's destructive. A revealed button sends the row
// action's usual `{ rowId }` event, so nothing here knows whether it came from a swipe or the ⋯ menu.
// Older hosts ignore `swipe`: the same actions stay in each row's menu. Every item is a fixture.
import type {Action,EventResult,Node,Row} from '@toolbelt/sdk';

export type SwipeItemState='inbox'|'working'|'snoozed'|'done'|'archived'|'deleted';
export type SwipeItem={id:string,title:string,state:SwipeItemState,flagged?:boolean};
export type SwipeState={
 items:SwipeItem[],
 /** The last swipe action handled, for the card: which action, on which item. */
 last:{label:string,title:string,at:number}|null,
};
type Effects={toast:(text:string)=>void};

/** At most this many swipe actions are revealed on each side of a row. */
export const SWIPE_PER_SIDE=3;
const FIXTURES:readonly SwipeItem[]=[
 {id:'sw-reply',title:'Reply to the fixture thread',state:'inbox'},
 {id:'sw-review',title:'Review the sample patch',state:'inbox',flagged:true},
 {id:'sw-notes',title:'Draft the fixture notes',state:'working'},
 {id:'sw-guide',title:'Read the swipe guide',state:'snoozed'},
 {id:'sw-ship',title:'Ship the demo build',state:'done'},
];
export const initialSwipe=():SwipeState=>({items:FIXTURES.map(x=>({...x})),last:null});

const action=(id:string,label:string,extra:Partial<Action>={}):Action=>({id,label,...extra});
/**
 * The table's row actions, in the order ToolBelt reveals them (nearest the edge first). Leading:
 * the next step. Trailing: finishing or putting it off, with Delete (destructive, asks first) third
 * and Archive fourth, past the three a side.
 */
export const SWIPE_ACTIONS:readonly Action[]=[
 action('swipe-start','Start',{icon:'play',swipe:'leading',group:'step'}),
 action('swipe-reopen','Reopen',{icon:'rotate-ccw',swipe:'leading',group:'step'}),
 action('swipe-flag','Flag',{icon:'flag',swipe:'leading',group:'step'}),
 action('swipe-unflag','Unflag',{icon:'flag-off',swipe:'leading',group:'step'}),
 action('swipe-done','Done',{icon:'check',swipe:'trailing',inline:true,group:'finish'}),
 action('swipe-snooze','Snooze',{icon:'alarm-clock',swipe:'trailing',group:'finish'}),
 action('swipe-delete','Delete',{icon:'trash-2',swipe:'trailing',tone:'destructive',confirm:'Delete this fixture? Restore fixtures brings it back.',group:'remove'}),
 action('swipe-archive','Archive',{icon:'archive',swipe:'trailing',group:'remove'}),
];
const STATE_TEXT:Record<SwipeItemState,string>={inbox:'Inbox',working:'Working',snoozed:'Snoozed',done:'Done',archived:'Archived',deleted:'Deleted'};
const DOT:Record<SwipeItemState,'sky'|'violet'|'amber'|'emerald'|'slate'>={inbox:'sky',working:'violet',snoozed:'amber',done:'emerald',archived:'slate',deleted:'slate'};

/** The action ids a fixture offers in its state (its row's `actions`). */
export function offers(x:SwipeItem):string[]{
 const ids:string[]=[];
 if(x.state==='inbox'||x.state==='snoozed')ids.push('swipe-start');
 if(x.state==='done')ids.push('swipe-reopen');
 else ids.push(x.flagged?'swipe-unflag':'swipe-flag','swipe-done');
 if(x.state==='inbox'||x.state==='working')ids.push('swipe-snooze');
 ids.push('swipe-delete','swipe-archive');
 return ids;
}

export type Revealed={actions:Action[],/** Runs when the row is swiped all the way: the first, unless destructive. */full:Action|null};
/**
 * What a swipe uncovers on one side of a row offering `ids`, by ToolBelt's rules: the swipe actions
 * it offers, in the table's order, enabled and not switches, at most three.
 */
export function revealed(ids:readonly string[],side:'leading'|'trailing',actions:readonly Action[]=SWIPE_ACTIONS):Revealed{
 const shown=actions.filter(a=>a.swipe===side&&ids.includes(a.id)&&!a.disabled&&a.checked===undefined).slice(0,SWIPE_PER_SIDE);
 const first=shown[0];
 return {actions:shown,full:first&&first.tone!=='destructive'?first:null};
}
/** One side as the table's cell reads it: "Done (full swipe) · Snooze · Delete". */
const sideText=(r:Revealed)=>r.actions.map(a=>`${a.label}${a===r.full?' (full swipe)':a.tone==='destructive'&&a===r.actions[0]?' (only reveals)':''}`).join(' · ')||'nothing';
/** The swipe actions a row offers that a swipe leaves out (past the three a side): its ⋯ menu has them. */
function menuOnly(ids:readonly string[]):Action[]{
 const shown=new Set([...revealed(ids,'leading').actions,...revealed(ids,'trailing').actions]);
 return SWIPE_ACTIONS.filter(a=>a.swipe&&ids.includes(a.id)&&!shown.has(a));
}

/** The Actions tab's Swipe actions card, holding its fixture table. */
export function swipeCard(s:SwipeState,capabilities:readonly string[]):Node{
 const has=capabilities.includes('ui.row-swipe');
 const shown=s.items.filter(x=>x.state!=='archived'&&x.state!=='deleted');
 const rows:Row[]=shown.map(x=>{
  const ids=offers(x),lead=revealed(ids,'leading'),trail=revealed(ids,'trailing'),hidden=menuOnly(ids);
  return {id:x.id,
   cells:{title:{text:x.title,...(x.flagged?{marks:[{icon:'flag',tooltip:'Flagged',color:'amber' as const}]}:{})},state:{text:STATE_TEXT[x.state],dot:DOT[x.state]},right:sideText(lead),left:sideText(trail)},
   actions:ids,
   details:[{label:'Fixture',value:x.title},{label:'State',value:STATE_TEXT[x.state]},{label:'Swipe right',value:sideText(lead)},{label:'Swipe left',value:sideText(trail)},
    {label:'Only in the ⋯ menu',value:hidden.length?`${hidden.map(a=>a.label).join(', ')}: past the ${SWIPE_PER_SIDE} a side`:'nothing'}]};
 });
 return {type:'card',id:'swipe',title:'Swipe actions',
  description:has
   ?'Touch screens only: on ToolBelt on a phone or tablet, swipe a row sideways. Right uncovers its next step, left finishing or putting it off. With a mouse, trackpad or keyboard nothing changes: every action is in the row’s ⋯ menu.'
   :'This ToolBelt doesn’t reveal swipe actions (Action.swipe needs ui.row-swipe, ToolBelt 0.41.0 or newer). The same actions are in each row’s ⋯ menu; the columns say what a swipe would reveal on a touch screen.',
  ...(has?{tone:'info' as const}:{}),
  actions:[action('swipe-restore','Restore fixtures',{icon:'rotate-ccw'})],
  children:[
   {type:'details',items:[
    {label:'Up to three a side',value:`A row reveals the swipe actions it offers, in the table’s order, at most ${SWIPE_PER_SIDE} a side. Inbox and Working rows offer four when swiped left, so Archive isn’t revealed: it stays in the ⋯ menu.`},
    {label:'Full swipe',value:'Pulling a row all the way runs the side’s first action, drawn in the primary color: Start, Reopen or Flag when swiped right, Done when swiped left.'},
    {label:'Destructive',value:'On a done row Delete comes first when swiped left. It’s destructive, so a full swipe only reveals it (in red), and pressing it asks first.',tone:'warning'},
    {label:'Same event',value:'A revealed button sends the row action’s usual { rowId } event, so a swipe and the ⋯ menu are one action to SDK Explorer.'},
    {label:'Last action',value:s.last?`${s.last.label} on “${s.last.title}”`:'None yet'},
   ]},
   {type:'table',id:'swipe-items',
    columns:[{key:'title',title:'Fixture',grow:true,minWidth:180},{key:'state',title:'State',width:100},{key:'right',title:'Swipe right',width:170,optional:true,priority:1},{key:'left',title:'Swipe left',width:250,optional:true,priority:2}],
    rows,actions:[...SWIPE_ACTIONS],
    empty:{title:'No fixtures',description:'Restore fixtures brings them back.',icon:'list-todo'}},
  ]};
}

/** The Swipe actions card's events (a row's action, from a swipe or its menu, or Restore). 'unknown' when not its own. */
export function swipeEvent(s:SwipeState,name:string,payload:any,c:Effects):EventResult|'unknown'{
 if(name==='swipe-restore'){s.items=initialSwipe().items;s.last=null;return;}
 const def=SWIPE_ACTIONS.find(a=>a.id===name);
 if(!def)return 'unknown';
 const x=s.items.find(i=>i.id===payload?.rowId);
 // Only what the row offers now: a stale menu or a second swipe changes nothing.
 if(!x||!offers(x).includes(name))return false;
 switch(name){
  case'swipe-start':x.state='working';break;
  case'swipe-reopen':x.state='inbox';break;
  case'swipe-flag':x.flagged=true;break;
  case'swipe-unflag':x.flagged=false;break;
  case'swipe-done':x.state='done';break;
  case'swipe-snooze':x.state='snoozed';break;
  case'swipe-delete':x.state='deleted';c.toast(`Deleted the fixture “${x.title}”. Restore fixtures brings it back.`);break;
  case'swipe-archive':x.state='archived';c.toast(`Archived the fixture “${x.title}”.`);break;
 }
 s.last={label:def.label,title:x.title,at:Date.now()};
}
