// The Actions tab's Dialogs that ask card: a dialog that asks a question with no default before it
// deletes a fixture project, and the approval that shows what was picked.
// - `list` with `appearance: "subject"` (`ui.list-subject`): what the dialog is about, on a soft panel.
// - `select` with `appearance: "cards"` (`ui.choice-cards`): each option a card with a `description`,
//   the one that deletes more toned `danger`. It starts with nothing picked (`ui.select-unpicked`,
//   value ""), and Delete stays disabled until something is; SDK Explorer checks again on submit.
// - `card` with `boxed: true` (`ui.card-boxed`): a tinted frame in the dialog, not one of its sections.
// - Delete project is declared `preview: true`: its approval preview has a structured `summary`
//   (`agent.preview-summary`) whose `choices` (`agent.summary-choices`) say what was picked and the
//   items it reaches, nested by `depth`. Without the capabilities the SDK sends prose, or leaves the
//   choices out.
// Fallbacks: without each capability the dialog leaves its property out (a plain list, a dropdown
// with "Keep them" picked, a card drawn as the dialog's box). Everything is an in-memory fixture.
import {InvalidInput,type Action,type Context,type Dialog,type EventInfo,type EventResult,type Node,type PreviewResult,type SummaryChoice} from '@toolbelt/sdk';

export type Under='keep'|'delete';
export type ProjectItem={ref:string,title:string,/** 0: directly under the project. */depth:number};
export type AskState={
 /** The fixture project, or null once deleted. */
 project:{ref:string,title:string}|null,
 /** The items under the project, in order; after "Keep them" they stay without it. */
 items:ProjectItem[],
 /** Each instance's open dialog and what it picked so far ("" for nothing yet). */
 drafts:Record<string,{under:Under|''}>,
 /** What the last Delete did, for the card. */
 last?:string,
};
const PROJECT={ref:'#P1',title:'Kitchen fixture'};
const ITEMS:ProjectItem[]=[{ref:'#P2',title:'Pick the tiles',depth:0},{ref:'#P3',title:'Order tile samples',depth:1},{ref:'#P4',title:'Book the fitter',depth:0}];
export const initialAsk=():AskState=>({project:{...PROJECT},items:ITEMS.map(i=>({...i})),drafts:{}});

const action=(id:string,label:string,extra:Partial<Action>={}):Action=>({id,label,...extra});
const has=(caps:readonly string[],cap:string)=>caps.includes(cap);
/** "#P2 Pick the tiles": the number before the name. */
const named=(i:{ref:string,title:string})=>`${i.ref} ${i.title}`;
const QUESTION=(n:number)=>`What happens to the ${n} item${n===1?'':'s'} under it?`;
const OPTIONS=(a:AskState)=>[
 {value:'keep' as const,label:'Keep them',description:'They stay, one level up, without the project.'},
 {value:'delete' as const,label:'Delete them too',description:`${a.items.map(i=>i.ref).join(', ')} go with it. Restore fixture brings everything back.`,tone:'danger' as const},
];

/** The Delete project dialog for one instance. */
function dialog(a:AskState,under:Under|'',caps:readonly string[]):Dialog{
 const p=a.project!;
 const cards=has(caps,'ui.choice-cards');
 // Without ui.select-unpicked a select always shows an option picked: start at Keep them, the one that deletes less.
 const value=under||(has(caps,'ui.select-unpicked')?'':'keep');
 return {id:'ask-delete',title:`Delete ${named(p)}?`,description:'The dialog asks a question with no default: Delete stays disabled until you pick an answer.',
  children:[
   {type:'list',id:'ask-subject',...(has(caps,'ui.list-subject')?{appearance:'subject' as const}:{}),items:[{id:'project',title:named(p),subtitle:`A fixture project with ${a.items.length} item${a.items.length===1?'':'s'} under it`,icon:'folder-kanban',meta:'Fixture'}]},
   {type:'form',id:'ask-form',fields:[{type:'select',id:'under',label:QUESTION(a.items.length),value,
    // Descriptions and tones are sent to hosts that draw them (cards); older hosts get a plain dropdown.
    options:OPTIONS(a).map(o=>cards?o:{value:o.value,label:o.label}),...(cards?{appearance:'cards' as const}:{})}]},
   {type:'card',id:'ask-note',title:'Nothing real is deleted',tone:'warning',...(has(caps,'ui.card-boxed')?{boxed:true}:{}),children:[{type:'text',text:'The project and its items are in-memory fixtures. An agent’s Delete always asks you first, and the approval shows what was picked here.'}]},
  ],
  actions:[action('ask-confirm','Delete project',{primary:true,tone:'destructive',disabled:!value})]};
}

/** The card on the Actions tab, and the dialog of `instance` when it has one open. */
export function askCard(a:AskState,instance:string,caps:readonly string[]):{card:Node,dialog?:Dialog}{
 const draft=a.drafts[instance];
 const items=[...(a.project?[{id:'project',title:named(a.project),subtitle:'The fixture project',icon:'folder-kanban'}]:[]),
  ...a.items.map(i=>({id:i.ref,title:named(i),subtitle:a.project?`${i.depth?'Under #P2':'Under #P1'}`:'Kept without the project',icon:'circle'}))];
 const card:Node={type:'card',id:'ask',title:'Dialogs that ask',description:'Delete project… opens a dialog about one thing (a subject list) that asks a question with no default (choice cards, nothing picked yet) and frames a warning (a boxed card). As an agent, the approval’s summary shows the answer picked and the items it reaches.',
  actions:[action('ask-open','Delete project…',{icon:'trash-2',disabled:!a.project}),action('ask-restore','Restore fixture',{icon:'rotate-ccw'})],
  children:[
   {type:'list',id:'ask-project',items,empty:{title:'Nothing left',description:'Restore fixture brings the project back.',icon:'folder-x'}},
   {type:'details',items:[
    {label:'Subject list',value:has(caps,'ui.list-subject')?'appearance: "subject" (ui.list-subject)':'a plain list: this host lacks ui.list-subject',mono:true},
    {label:'Choice cards',value:has(caps,'ui.choice-cards')?'appearance: "cards", options with description and tone (ui.choice-cards)':'a dropdown: this host lacks ui.choice-cards',mono:true},
    {label:'Nothing picked',value:has(caps,'ui.select-unpicked')?'value "" (ui.select-unpicked): Delete stays disabled until you pick':'Keep them starts picked: this host lacks ui.select-unpicked',mono:true},
    {label:'Boxed card',value:has(caps,'ui.card-boxed')?'boxed: true, tone warning (ui.card-boxed)':'drawn as the dialog’s box: this host lacks ui.card-boxed',mono:true},
    {label:'Approval summary',value:`${has(caps,'agent.preview-summary')?'summary (agent.preview-summary)':'prose: this host lacks agent.preview-summary'}${has(caps,'agent.summary-choices')?', with what was picked (agent.summary-choices)':''}`,mono:true},
    {label:'Last delete',value:a.last??'none yet',mono:true},
   ]},
  ]};
 return {card,...(draft&&a.project?{dialog:dialog(a,draft.under,caps)}:{})};
}

/** The picked answer of `instance`'s dialog, or a reason it can't be deleted yet. */
function picked(a:AskState,instance:string):Under|string{
 if(!a.project)return 'The project is gone already; Restore fixture brings it back.';
 const draft=a.drafts[instance];
 if(!draft)return 'Open Delete project… first.';
 return draft.under||`Pick an answer first: ${QUESTION(a.items.length)} (Keep them or Delete them too)`;
}
const isUnder=(v:unknown):v is Under=>v==='keep'||v==='delete';

/** Events of the Dialogs that ask card; `'unknown'` for others. */
export function askEvent(a:AskState,name:string,payload:any,c:Pick<Context,'toast'>,{instance}:Pick<EventInfo,'instance'>,caps:readonly string[]):EventResult|'unknown'{
 switch(name){
  case'ask-open':if(!a.project)return false;a.drafts[instance]={under:has(caps,'ui.select-unpicked')?'':'keep'};return;
  case'ask-restore':{const same=JSON.stringify([a.project,a.items])===JSON.stringify([PROJECT,ITEMS]);Object.assign(a,initialAsk(),{last:a.last});
   // Already as it started: say so (`event.unchanged`) rather than report a change.
   return same?{unchanged:true}:undefined;}
  case'ask-confirm':{
   const under=picked(a,instance);if(!isUnder(under))throw new InvalidInput(under);
   const p=a.project!,n=a.items.length;
   if(under==='delete')a.items=[];else a.items=a.items.map(i=>({...i,depth:Math.max(0,i.depth-1)}));
   a.project=null;delete a.drafts[instance];
   a.last=`${named(p)} deleted · ${under==='delete'?`${n} items with it`:`${n} items kept`}`;
   c.toast(`Deleted ${named(p)} (a fixture)`,'success');return;
  }
  case'dialog-close':if(payload?.dialog!=='ask-delete')return 'unknown';delete a.drafts[instance];return;
  case'field':if(payload?.form!=='ask-form')return 'unknown';{const d=a.drafts[instance];if(!d||payload.field!=='under')return false;if(!isUnder(payload.value)&&payload.value!=='')throw new InvalidInput('Pick Keep them or Delete them too');d.under=payload.value;return;}
  default:return 'unknown';
 }
}

/** A closed instance takes its dialog with it. */
export const askClosed=(a:AskState,instance:string)=>{delete a.drafts[instance];};

/**
 * `onPreview` for Delete project: a summary (the project, the facts it's known by) whose choice says
 * what the dialog picked and lists the items it reaches, nested by depth. The SDK turns it into prose
 * for hosts without `agent.preview-summary` and leaves `choices` out without `agent.summary-choices`.
 * Reads only.
 */
export function askPreview(a:AskState,instance:string):PreviewResult{
 const under=picked(a,instance);if(!isUnder(under))return {unavailable:under};
 const p=a.project!,o=OPTIONS(a).find(x=>x.value===under)!;
 const choice:SummaryChoice={question:QUESTION(a.items.length),answer:o.label,description:o.description,tone:under==='delete'?'danger':'change',items:a.items.map(i=>({title:i.title,ref:i.ref,depth:i.depth}))};
 return {summary:{verb:'Delete',icon:'trash-2',tone:'danger',item:'project',
  subjects:[{title:p.title,ref:p.ref,context:[{text:`${a.items.length} items under it`,icon:'list-tree'},{text:'Fixture',icon:'flask-conical',muted:true}]}],
  changes:[],choices:[choice],
  scope:under==='delete'?'Its items go too. Restore fixture brings everything back.':'Its items stay, one level up. Restore fixture brings the project back.'}};
}
