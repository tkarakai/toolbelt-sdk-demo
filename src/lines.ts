// The Lines tab (`ui.lines`, ToolBelt 0.20.0): what a plugin has for the person right now, shown with
// every other plugin's lines in the menu bar popover, under "For you" on paired devices and, read-only,
// to agents. Send sample lines pushes one fixture line of every kind with `ctx.lines`; the table lists
// the same fixtures as rows with the same ids, so a line's link and `navigate(..., { select })` select
// its row. Buttons: Done answers in place with a toast and Undo, Snooze answers in place without a
// toast, Review… `leaves` (it shows this tab, selects the row and opens a dialog), and Delete backup is
// declared `destructive`, so ToolBelt drops it from the line. Nothing is sent until the person asks,
// and nothing is kept: a restart clears the lines. Every item is an in-memory fixture.
import type {Action,Context,Dialog,EventInfo,EventResult,Line,LineAction,LineUrgency,Node,Row,View} from '@toolbelt/sdk';

/** A fixture's state: only `open` ones are sent as lines; `deleted` ones leave the table until Restore. */
export type LineItemState='open'|'done'|'snoozed'|'deleted';
/** A fixture line. `offset` is its `at` in ms from the moment the lines are sent (absent: no `at`). */
export type LineSample={id:string,title:string,reason?:string,urgency:LineUrgency,offset?:number,tag?:string,note?:string,facts?:{label:string,value:string}[],buttons?:LineAction[]};
export type LinesState={
 /** Fixtures that aren't `open`, by id. */
 states:Record<string,LineItemState>,
 /** Whether the sample lines are out (Send sample lines / Clear lines). */
 sent:boolean,
 /** When they were last sent: the lines' `at` count from it. */
 sentAt:number|null,
 /** Each instance's open Review dialog: the fixture it shows. */
 dialogs:Record<string,string>,
};
type Effects=Pick<Context,'toast'|'navigate'>;

const MINUTE=60_000,DAY=86_400_000;
/** How long after sending the `soon` line with a time is due: ToolBelt shows it as late from then on. */
export const SOON_MS=90_000;
const DONE:LineAction={id:'line-done',label:'Done'},SNOOZE:LineAction={id:'line-snooze',label:'Snooze'},REVIEW:LineAction={id:'line-review',label:'Review…',leaves:true};
export const LINE_SAMPLES:readonly LineSample[]=[
 {id:'ln-deploy',title:'Approve the fixture deploy',reason:'Waiting for your go-ahead',urgency:'waiting',offset:-12*MINUTE,tag:'Deploy',note:'A line with a tag, a note, two facts and three buttons. Nothing is deployed: Approve marks the fixture done.',facts:[{label:'Target',value:'fixture-staging'},{label:'Changes',value:'3 files'}],buttons:[{...DONE,label:'Approve'},SNOOZE,REVIEW]},
 {id:'ln-password',title:'Fixture update needs an answer',reason:'Stopped until you answer',urgency:'waiting',buttons:[{...REVIEW,label:'Answer…'}]},
 {id:'ln-cert',title:'Renew the fixture certificate',reason:'Due yesterday',urgency:'late',offset:-DAY,tag:'Release',facts:[{label:'Estimate',value:'20 min'}],buttons:[DONE,REVIEW]},
 {id:'ln-backup',title:'Fixture backup is failing',reason:'Three runs failed',urgency:'late',note:'Sent with two buttons. Delete backup is declared destructive, so ToolBelt drops it and shows Snooze only.',buttons:[SNOOZE,{id:'line-delete',label:'Delete backup'}]},
 {id:'ln-review',title:'Fixture review starts',reason:'Shown as late once its time passes',urgency:'soon',offset:SOON_MS,buttons:[DONE]},
 {id:'ln-plan',title:'Plan next week’s fixtures',reason:'Coming up',urgency:'soon'},
 {id:'ln-shelf',title:'Tidy the fixture shelf',reason:'When you have a minute',urgency:'later',offset:-3*DAY,tag:'Chores',buttons:[DONE]},
 {id:'ln-guide',title:'Read the lines guide',urgency:'later',note:'Only a title and a note: no reason, time, tag or buttons.'},
];
export const initialLines=():LinesState=>({states:{},sent:false,sentAt:null,dialogs:{}});
const stateOf=(l:LinesState,id:string):LineItemState=>l.states[id]??'open';
const sample=(id:unknown)=>LINE_SAMPLES.find(x=>x.id===id);

/** The lines to push: none until they're sent, then one per open fixture, with the id its row has on the Lines tab. */
export function sampleLines(l:LinesState):Line[]{
 if(!l.sent)return[];
 const base=l.sentAt??Date.now();
 return LINE_SAMPLES.filter(x=>stateOf(l,x.id)==='open').map(x=>({id:x.id,title:x.title,...(x.reason?{reason:x.reason}:{}),urgency:x.urgency,...(x.offset!==undefined?{at:base+x.offset}:{}),...(x.tag?{tag:x.tag}:{}),
  ...(x.note||x.facts?{detail:{...(x.note?{note:x.note}:{}),...(x.facts?{facts:x.facts}:{})}}:{}),...(x.buttons?{actions:[...x.buttons]}:{}),screen:'lines'}));
}

const action=(id:string,label:string,extra:Partial<Action>={}):Action=>({id,label,...extra});
const URGENCY:Record<LineUrgency,{label:string,dot:'violet'|'red'|'amber'|'slate'}>={waiting:{label:'Waiting',dot:'violet'},late:{label:'Late',dot:'red'},soon:{label:'Soon',dot:'amber'},later:{label:'Later',dot:'slate'}};
const span=(ms:number)=>{const m=Math.abs(ms);return m>=DAY?`${Math.round(m/DAY)} d`:m>=MINUTE*2?`${Math.round(m/MINUTE)} min`:`${Math.round(m/1000)} s`;};
/** A fixture's time before the lines are sent: where its `at` will be from that moment. */
const planned=(offset:number|undefined)=>offset===undefined?'no time':offset<0?`${span(offset)} before sending`:`${span(offset)} after sending`;
const buttons=(x:LineSample)=>x.buttons?.map(b=>`${b.label}${b.leaves?' ↗':''}${b.id==='line-delete'?' (dropped)':''}`).join(' · ')||'none';
const STATE_TEXT:Record<LineItemState,string>={open:'Open',done:'Done',snoozed:'Snoozed',deleted:'Deleted'};

/** The Review dialog a `leaves` button opens for the instance that pressed it. */
function reviewDialog(l:LinesState,x:LineSample):Dialog{
 const open=stateOf(l,x.id)==='open';
 return {id:'line-review',title:x.title,description:'A leaves button finishes here: SDK Explorer showed this tab, selected the row and opened this dialog, as if you had pressed Review… on the row.',
  children:[{type:'details',items:[{label:'Line id',value:x.id,mono:true},{label:'Urgency',value:URGENCY[x.urgency].label},{label:'Reason',value:x.reason??'none'},...(x.note?[{label:'Note',value:x.note}]:[]),...(x.facts??[]),{label:'State',value:STATE_TEXT[stateOf(l,x.id)]}]}],
  actions:open?[action('line-done','Mark done',{primary:true}),action('line-snooze','Snooze')]:[]};
}

/** The Lines screen's content and dialog; `screen()` adds the shared page parts. */
export function linesPage(l:LinesState,view:View,capabilities:readonly string[]):Pick<Extract<Node,{type:'page'}>,'summary'|'children'|'dialog'>{
 const has=capabilities.includes('ui.lines'),out=sampleLines(l),shown=LINE_SAMPLES.filter(x=>stateOf(l,x.id)!=='deleted');
 const rows:Row[]=shown.map(x=>{const state=stateOf(l,x.id);return{
  id:x.id,
  cells:{title:{text:x.title,sub:x.reason,style:state==='open'?undefined:{color:'muted'}},urgency:{text:URGENCY[x.urgency].label,dot:URGENCY[x.urgency].dot},
   // Sent: the line's own `at`, kept current by the renderer. Before that: where it will be.
   when:l.sent&&l.sentAt!==null&&x.offset!==undefined?{text:'',at:l.sentAt+x.offset}:planned(x.offset),tag:x.tag??'',buttons:buttons(x),
   state:state!=='open'?STATE_TEXT[state]:l.sent&&has?{text:'In lines',tone:'success'}:'Open'},
  actions:state==='open'?['line-done','line-snooze','line-review','line-delete']:['line-review'],
  details:[{label:'Line id',value:x.id,mono:true,copy:true},{label:'Urgency',value:URGENCY[x.urgency].label},{label:'Reason',value:x.reason??'none'},{label:'Time (at)',value:planned(x.offset)},{label:'Tag',value:x.tag??'none'},{label:'Note',value:x.note??'none'},...(x.facts??[]).map(f=>({label:`Fact: ${f.label}`,value:f.value})),{label:'Buttons',value:buttons(x)}],
 };});
 const dialogFor=sample(l.dialogs[view.instance]);
 return {
  summary:has?(l.sent?`${out.length} lines sent`:'No lines sent'):'Lines unavailable on this host',
  children:[
   {type:'card',id:'lines-about',title:'Lines: what a plugin has for you right now',description:'A plugin pushes its lines with ctx.lines(...); each call replaces its whole set. ToolBelt shows every plugin’s lines in one list in the menu bar popover, counts the waiting ones beside the menu bar icon, lists them under “For you” on paired devices and gives them to agents read-only.',tone:'info',
    actions:[action('lines-send',l.sent?'Send again':'Send sample lines',{icon:'send',primary:true,disabled:!has}),action('lines-clear','Clear lines',{icon:'eraser',disabled:!has||!l.sent}),action('lines-restore','Restore fixtures',{icon:'rotate-ccw'})],
    children:[
     ...(has?[]:[{type:'text' as const,text:'Lines unavailable on this host (needs ui.lines, ToolBelt 0.20.0 or newer). Plain-text fallback: the rows below are the lines SDK Explorer would send; ctx.lines returns false and nothing reaches the popover.',tone:'muted' as const}]),
     {type:'details',items:[
      {label:'Sent',value:!has?'Nothing: this host has no ui.lines.':l.sent?`${out.length} lines, one per open row below. Open the menu bar popover to see them. Clear lines sends an empty list.`:'Nothing. SDK Explorer sends no lines until you press Send sample lines, and a restart clears them.',tone:has&&l.sent?'success':undefined},
      {label:'Urgency',value:'waiting (stopped until you act), late (already a problem), soon (coming up) and later (when you have a minute), each once with a time and once without.'},
      {label:'Turning late',value:`“Fixture review starts” is soon and due ${span(SOON_MS)} after sending: ToolBelt shows it as late once that time passes, without another message. Send again restarts the clock.`},
      {label:'Buttons',value:'Up to three, shown once a line is opened. Done answers in place with a toast, which the line shows with its Undo. Snooze answers in place with no toast, so the line shows the button’s label. Review… and Answer… leave (↗): they show this tab, select the row and open a dialog.'},
      {label:'Dropped button',value:'“Fixture backup is failing” is sent with Snooze and Delete backup. Delete backup’s action is declared destructive, so ToolBelt drops the button: nothing that deletes runs from a line. The row’s Delete here asks first.',tone:'warning'},
      {label:'Same ids',value:'Each line has its row’s id and screen: "lines", so a line’s link opens this tab with that row selected.'},
     ]}]},
   {type:'table',id:'line-items',
    columns:[{key:'title',title:'Line',grow:true,minWidth:220},{key:'urgency',title:'Urgency',width:100},{key:'when',title:'Time',width:150},{key:'tag',title:'Tag',width:90,optional:true},{key:'buttons',title:'Buttons',width:210,optional:true,priority:2},{key:'state',title:'State',width:90}],
    rows,
    actions:[action('line-done','Done',{icon:'check',inline:true,group:'state'}),action('line-snooze','Snooze',{icon:'alarm-clock',group:'state'}),action('line-review','Review…',{icon:'panel-top',group:'state'}),action('line-delete','Delete',{icon:'trash-2',tone:'destructive',confirm:'Delete this fixture? Restore fixtures brings it back.',group:'delete'})],
    empty:{title:'No fixtures',description:'Restore fixtures brings them back.',icon:'list-todo'}},
  ],
  ...(dialogFor?{dialog:reviewDialog(l,dialogFor)}:{}),
 };
}

/**
 * The Lines tab's events, from its rows, its dialog, a line's button (surface "lines", `{ rowId }`:
 * the line's id) or a toast's Undo. Handled the same wherever they come from; the caller pushes the
 * lines again when they changed. 'unknown' when the event isn't this tab's.
 */
export function linesEvent(l:LinesState,name:string,payload:any,c:Effects,{instance}:Pick<EventInfo,'instance'>):EventResult|'unknown'{
 // A row or a line names its fixture; the Review dialog's buttons act on the one it shows.
 const item=sample(payload?.rowId)??sample(l.dialogs[instance]);
 const settle=(x:LineSample,state:LineItemState)=>{l.states[x.id]=state;for(const [who,id] of Object.entries(l.dialogs))if(id===x.id)delete l.dialogs[who];};
 const open=item&&stateOf(l,item.id)==='open';
 switch(name){
  case'lines-send':l.sent=true;l.sentAt=Date.now();return {data:{lines:sampleLines(l).map(x=>x.id)}};
  case'lines-clear':if(!l.sent)return false;l.sent=false;l.sentAt=null;return;
  case'lines-restore':l.states={};if(l.sent)l.sentAt=Date.now();return;
  // In place, answered with a toast: the popover shows its text on the handled line, with Undo.
  case'line-done':if(!item||!open)return false;settle(item,'done');c.toast(`Done: ${item.title}`,'success',{id:'line-undo',label:'Undo',payload:{id:item.id}});return;
  // In place, no toast: the popover shows the button's label on the handled line.
  case'line-snooze':if(!item||!open)return false;settle(item,'snoozed');return;
  case'line-undo':{const x=sample(payload?.id);if(!x||stateOf(l,x.id)!=='done')return false;delete l.states[x.id];return;}
  // `leaves`: finishes on the Lines tab, with the row selected and the dialog open in the sender's instance.
  case'line-review':if(!item)return false;c.navigate('lines',{select:item.id});l.dialogs[instance]=item.id;return;
  // Declared destructive: only the row offers it (with a confirmation); ToolBelt drops it from a line.
  case'line-delete':if(!item||!open)return false;settle(item,'deleted');c.toast(`Deleted the fixture “${item.title}”. Restore fixtures brings it back.`);return;
  case'dialog-close':if(payload?.dialog!=='line-review')return 'unknown';delete l.dialogs[instance];return;
  default:return 'unknown';
 }
}
