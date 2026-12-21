import {asset,HUES,PERSON,InvalidInput,describeRecurrence,leastUsedHue,localToday,occurrences,recurrenceProblem,type Recurrence,type TagCatalog,type Node,type Action,type Field,type Dialog,type Row,type Context,type EventInfo,type EventResult,type OptionItem,type TimelineEntry,type View} from '@toolbelt/sdk';
import {defaultView,editLabels,viewsPage,type LabelKind} from './views';
import {actionsEvent,actionsPage,initialActions,type ActionsState} from './actions';
import {initialFloating,type FloatingState} from './floating';
import {initialLines,linesEvent,linesPage,type LinesState} from './lines';
import {initialSwipe,swipeCard,swipeEvent,type SwipeState} from './swipe';
import {initialServices,servicesPage,type ServicesState} from './services';
import {askCard,askEvent,initialAsk,type AskState} from './ask';
import {initialRecords,recordsPage,type RecordsState} from './records';
import {formatsPage,initialFormats,type FormatsState} from './formats';
import {initialKeyboard,keyboardCard,keyboardEvent,type KeyboardState} from './keyboard';
import {billsEvent,billsTable,initialBills,ledgerCard,type BillsState} from './bills';
export const COVERAGE={stack:'gallery',page:'all',table:'table (column-bound and trailing summaries; queue sections, unread, drag, document appearance, shaded tags; bills: a folding column, an overdue row whose red Due stays red when folded and whose drawer has labelled section buttons, long group labels with totals, 3–5 row stats, a stats-only row and no leading slot on a phone); gallery (a table in a card with no growing column); actions (swipe actions)',list:'gallery (subtitleMono on a path)',stats:'gallery',form:'forms (a segmented select; dialogs and the keyboard)',empty:'gallery/dialog',text:'gallery',card:'gallery/lifecycle',details:'gallery',log:'output',terminal:'output',conversation:'output',timeline:'output (notes)',composer:'output (notes)',segmented:'forms/table toolbar',choice:'views toolbar (Due)',progress:'gallery/lifecycle',markdown:'gallery/dialog',floating:'floating window (bar and panel)',history:'actions (each fixture item’s drawer, ui.history)'} satisfies Record<Node['type'],string>;
export type State={hostCapabilities:string[],/** ToolBelt runs this plugin in sandbox mode (`ctx.sandbox`, from TOOLBELT_SANDBOX=1). */sandbox?:boolean,/** Rewrites of the snapshot-excluded cache since start. */cache?:{writes:number,at:number},packageFixture?:string,packagePath?:string,count:number,fields:Record<string,unknown>,dialogs:Record<string,Dialog>,labelKinds:LabelKind[],defer:boolean,events:string[],output:string[],queue:QueueItem[],options:OptionItem[],optionKey:number,notes:TimelineEntry[],floating:FloatingState,actions:ActionsState,lines:LinesState,
 /** Actions, Swipe actions card (`ui.row-swipe`): its fixtures and the last action. */
 swipe:SwipeState,
 /** Actions, Dialogs that ask card: the fixture project and each instance's Delete dialog. */
 ask:AskState,
 /** Services tab (`services`): states, calls, and what echo keeps per caller. */
 services:ServicesState,
 /** Records tab (record facets): the `records` service's fixtures and the linked item. */
 records:RecordsState,
 /** Formats tab (Language & region): the preferences, the formatted line and the form's values. */
 formats:FormatsState,
 /** Forms tab, Dialogs and the keyboard card: each instance's dialog and what was saved. */
 keyboard:KeyboardState,
 /** Tables › Bills: whether the overdue bill was marked paid or a reminder set (fixtures). */
 bills:BillsState,
 /** Views tab: while locked, `onView` refuses every change there. */
 viewLock:boolean,
 /** The latest refused view changes, newest first. */
 refusals:string[],
 /** Tables queue (`ui.section-more`): how many older done fixtures each instance shows. */
 olderShown:Record<string,number>};
export type QueueItem={id:string,name:string,section:'pinned'|'inbox'|'working'|'snoozed'|'done',unread?:boolean,/** Its effort, drawn as a shaded tag (`Tag.shade`). */effort?:Effort};
/** An order of values, drawn as five steps of one color's intensity (`Tag.shade`, 0 lightest to 1 the full color). */
export const EFFORTS={Huge:1,Large:0.75,Medium:0.5,Small:0.25,Tiny:0} as const;
export type Effort=keyof typeof EFFORTS;
export function initialState():State{return{hostCapabilities:['ui.core'],count:0,dialogs:{},labelKinds:['area'],fields:{name:'Ada',secret:'demo-only',theme:'system',size:'medium',enabled:true,environment:[{key:'DEMO',value:'safe fixture',selected:true,secret:false},{key:'TOKEN',value:'fake-secret',selected:false,secret:true}],mode:'overview',notes:'# Notes\n\nStyled **as you type**, with `code` and [links](https://github.com/tkarakai/toolbelt).',due:'2026-11-20T14:30',accent:'teal',owner:'ada',labels:[{key:'priority',value:'High'},{key:'flag'}],type:[{key:'type',value:'Feature'}],links:[{key:'relates',value:'f2'}],repeat:{freq:'weekly',interval:1,byDay:[{day:'mo'}]} satisfies Recurrence},defer:false,queue:[{id:'q1',name:'Pinned fixture',section:'pinned',effort:'Huge'},{id:'q2',name:'Unread fixture',section:'inbox',unread:true,effort:'Large'},{id:'q3',name:'Inbox fixture',section:'inbox',effort:'Medium'},{id:'q4',name:'Working fixture',section:'working',effort:'Small'},{id:'q5',name:'Snoozed fixture',section:'snoozed',effort:'Tiny'},{id:'q6',name:'Done fixture',section:'done',effort:'Medium'}],options:[{key:'o1',text:'High',color:'red',count:3},{key:'o2',text:'Medium',color:'amber',count:1},{key:'o3',text:'Low',color:'sky',count:0}],optionKey:3,notes:[{id:'n2',at:Date.now()-3600000,text:'**Shipped** the fixture. Nothing real changed.'},{id:'n1',at:Date.now()-86400000,text:'Started the demo notes.'}],floating:initialFloating(),actions:initialActions(),lines:initialLines(),swipe:initialSwipe(),ask:initialAsk(),services:initialServices(),records:initialRecords(),formats:initialFormats(),keyboard:initialKeyboard(),bills:initialBills(),viewLock:false,refusals:[],events:[],output:['\x1b[36mSDK Explorer\x1b[0m — fixture output','No shell is executed.'],olderShown:{}};}
/** Fixture times count from plugin start: unchanged trees stay identical, so the SDK doesn't resend them to every instance. */
const START=Date.now();
const action=(id:string,label:string,extra:Partial<Action>={}):Action=>({id,label,...extra});
const toolbar:Action[]=[action('increment','Count event',{icon:'plus',primary:true,key:'i'}),action('open-dialog','Open dialog',{icon:'panel-top',key:'d'}),action('copy','Copy fixture',{icon:'copy'}),action('toast','Toast with action',{icon:'bell'})];
export function rows():Row[]{return[{id:'parent',open:true,group:[{id:'examples',label:'Examples',strong:'Examples',icon:'boxes',sub:'feature/sdk',tag:'demo',summary:{label:'Total',value:'2 rows',description:'Informational aggregate',column:'value'}},{label:'Decorated cells',muted:false,summary:{label:'Nested total',value:'2 rows'}}],cells:{name:{text:'Declarative interface',sub:'Select to inspect every detail',strong:'interface',icon:asset('badge'),dot:{color:'green',label:'Ready',pulse:true},tags:[{text:'Public SDK',color:'violet',icon:'blocks',tooltip:'A decorated tag'}],marks:[{icon:'bookmark',tooltip:'A mark',color:'amber'}],chips:['asset','fixture']},value:{text:'42',mono:true,spark:[1,3,2,5,8],tone:'success'},when:{text:'',at:START-60000}},actions:['inspect','choose-target','destructive'],details:[{label:'Fixture',value:'Safe example',section:'Identity',copy:true,mono:true,tone:'info',dot:{color:'sky',dim:true,label:'Idle'},actions:[action('inspect','Inspect',{icon:'search'})],actionRow:'child'},{label:'Named icon',value:'Lucide icon name',section:'Assets'}],stats:[{label:'Samples',value:'42',spark:[1,2,4,3],tone:'success'}],targets:{'choose-target':[{id:'parent',label:'Parent fixture',sub:'One option',icon:'box'},{id:'child',label:'Child fixture',sub:'Another option',icon:'file'}]},children:[{id:'child',cells:{name:{text:'Nested fixture',badge:true,icon:'file-text'},value:3,when:null}}]},{id:'plain',group:['Plain group'],cells:{name:'Plain string',value:7,when:{text:'',at:START+3600000}}}];}
function sortValue(row:Row,key:string):string|number{const cell=row.cells[key];return typeof cell==='object'&&cell!==null&&!('typed'in cell)?(cell.at??(typeof cell.text==='string'?cell.text:'')):typeof cell==='object'&&cell!==null?'':cell??'';}
export function table(view:View):Node{const query=view.search.toLowerCase(),filter=view.filters.fixtures??[],sort=view.sort['capability-table']??null;return{type:'table',id:'capability-table',columns:[{key:'name',title:'Name',grow:true,minWidth:220,sortable:true},{key:'value',title:'Value',align:'right',mono:true,priority:1,sortable:true,sortDesc:true},{key:'when',title:'When',optional:true,priority:2}],rows:rows().filter(r=>(!query||JSON.stringify(r).toLowerCase().includes(query))&&(!filter.length||filter.includes(r.id))).sort((a,b)=>{if(!sort)return 0;const av=sortValue(a,sort.key),bv=sortValue(b,sort.key);const order=Number.isFinite(Number(av))&&Number.isFinite(Number(bv))?Number(av)-Number(bv):String(av).localeCompare(String(bv));return sort.desc?-order:order;}),...(sort?{sort}:{}),actions:[action('inspect','Inspect',{inline:true,key:'p',icon:'search',group:'inspect'}),action('choose-target','Choose target',{key:'t',group:'inspect'}),action('destructive','Reset fixture',{tone:'destructive',confirm:'Reset this example? No real files are affected.',group:'reset'}),action('disabled','Unavailable action',{disabled:true})],bulkActions:[action('bulk','Report selected',{icon:'check-check'})],empty:{title:'No fixtures match',description:'Clear search or filters to restore examples.',icon:'search'}};}
const QUEUE_SECTIONS=[{id:'pinned',label:'Pinned',icon:'pin',dropLabel:'Pin',dropIcon:'pin'},{id:'inbox',label:'Inbox',icon:'inbox',empty:'Nothing waiting'},{id:'working',label:'Working',icon:'play',empty:'Nothing in progress',dropLabel:'Start',dropIcon:'play'},{id:'snoozed',label:'Snoozed',icon:'alarm-clock',empty:'Nothing snoozed',order:false as const},{id:'done',label:'Done',icon:'check',collapsed:true,order:'fixed' as const,dropLabel:'Mark done',dropIcon:'check'}];
/** Done fixtures older than the queue's own, which the Done section leaves out until asked (`ui.section-more`). Read-only. */
export const OLDER:QueueItem[]=Array.from({length:12},(_,i)=>({id:`old${i+1}`,name:`Older done fixture ${i+1}`,section:'done'}));
/** How many more older fixtures Show older adds. */
export const OLDER_STEP=4;
/**
 * The Done section's older fixtures this instance shows. With `ui.section-more`, the section sends
 * only those its button asked for and offers the rest; hosts without it get them all.
 */
function older(s:State,instance:string):{rows:QueueItem[],more?:Action}{
 if(!s.hostCapabilities.includes('ui.section-more'))return{rows:OLDER};
 const shown=Math.min(s.olderShown[instance]??0,OLDER.length),left=OLDER.length-shown;
 return{rows:OLDER.slice(0,shown),...(left?{more:action('queue-more',`Show ${Math.min(OLDER_STEP,left)} older`,{icon:'history'})}:{})};
}
/**
 * ui.row-reorder / ui.row-select / ui.modifier-keys: sections, unread rows, drag and ⌥↑/⌥↓. Drawn as a document
 * (`appearance: "document"`: no row lines or tinted section headers, rounded hovered and selected rows), with each
 * fixture's effort as a shaded tag. Older hosts ignore both and draw the grid and the usual tint. Fixture items only.
 */
export function queue(s:State,instance:string=PERSON):Node{const old=older(s,instance);return{type:'table',id:'queue',appearance:'document',sections:QUEUE_SECTIONS.map(x=>x.id==='done'&&old.more?{...x,more:old.more}:x),reorder:true,selectEvents:true,columns:[{key:'name',title:'Queue fixture',grow:true},{key:'section',title:'Section',width:110}],rows:[...s.queue,...old.rows].map(q=>({id:q.id,group:q.section,...(q.unread?{unread:true}:{}),cells:{name:{text:q.name,...(q.unread?{sub:'Unread until selected'}:{}),...(q.effort?{tags:[{text:q.effort,color:'orange' as const,shade:EFFORTS[q.effort],tooltip:`Effort: ${q.effort} (shade ${EFFORTS[q.effort]})`}]}:{})},section:q.section},details:[{label:'Section',value:q.section},...(q.effort?[{label:'Effort',value:`${q.effort} · Tag.shade ${EFFORTS[q.effort]}`}]:[]),...(q.id.startsWith('old')?[{label:'Older fixture',value:'Read-only; sent when Show older asks for it'}]:[])]})),actions:[action('queue-up','Move up',{icon:'arrow-up',key:'alt+up'}),action('queue-down','Move down',{icon:'arrow-down',key:'alt+down'}),action('queue-unread','Mark unread',{icon:'mail',key:'shift+u'})]};}
function moveQueue(s:State,id:string,section:QueueItem['section'],before:string|null){const item=s.queue.find(q=>q.id===id);if(!item||section==='snoozed')return;s.queue=s.queue.filter(q=>q!==item);item.section=section;let at=before?s.queue.findIndex(q=>q.id===before):-1;if(at<0){const last=s.queue.map(q=>q.section).lastIndexOf(section);at=last<0?s.queue.length:last+1;}s.queue.splice(at,0,item);}
function stepQueue(s:State,id:string,by:-1|1){const i=s.queue.findIndex(q=>q.id===id);const j=i+by;if(i<0||j<0||j>=s.queue.length||s.queue[j]!.section!==s.queue[i]!.section)return;[s.queue[i],s.queue[j]]=[s.queue[j]!,s.queue[i]!];}
export function fields(s:State):Field[]{return[{type:'text',id:'name',label:'Name',value:String(s.fields.name),placeholder:'Type a name',description:'Typing remains local until the host reports a field event.'},{type:'text',id:'secret',label:'Sensitive fixture',value:String(s.fields.secret),sensitive:true,description:'A fake secret for reveal controls.'},{type:'select',id:'theme',label:'Preference',value:String(s.fields.theme),options:[{value:'system',label:'System'},{value:'light',label:'Light'},{value:'dark',label:'Dark'}],description:'Demonstrates select fields; host theme is configured separately.'},segmentedField(s),{type:'switch',id:'enabled',label:'Enabled fixture',value:Boolean(s.fields.enabled),description:'A switch field.'},{type:'environment',id:'environment',label:'Environment fixture',value:s.fields.environment as Extract<Field,{type:'environment'}>['value'],description:'Editable, selected and sensitive entries; never applied to a real process.'},
 {type:'textarea',id:'notes',label:'Markdown notes',value:String(s.fields.notes),markdown:true,rows:5,description:'ui.rich-fields: Markdown styled as it is typed; sent on blur or ⌘↵.'},
 {type:'datetime',id:'due',label:'Due',value:String(s.fields.due),description:'A local date with an optional time, clearable.'},
 {type:'color',id:'accent',label:'Accent color',value:s.fields.accent as Extract<Field,{type:'color'}>['value']},
 {type:'combobox',id:'owner',label:'Owner',value:String(s.fields.owner),freeform:true,placeholder:'Choose or type a name',options:[{value:'ada',label:'Ada Lovelace',sub:'fixture'},{value:'grace',label:'Grace Hopper',sub:'fixture'}]},
 {type:'tags',id:'labels',label:'Labels',value:s.fields.labels as Extract<Field,{type:'tags'}>['value'],keys:[{key:'priority',label:'Priority',color:'orange',values:['High','Medium','Low'],shades:{High:1,Medium:0.5,Low:0}},{key:'area',label:'Area',color:'blue',values:['Docs'],freeform:true},{key:'flag',label:'Flagged',color:'rose',flag:true},{key:'status',label:'Status',values:['Todo','Doing','Done'],colors:{Todo:'sky',Doing:'violet',Done:'emerald'}}],description:'Key/value pills, one per key. Priority’s values are steps of one color (TagKey.shades: High darkest, Low lightest). Status colors each value (TagKey.colors), so its key shows a rainbow dot.'},
 typeField(s),
 linksField(s),
 repeatField(s),
 optionsField(s)];}
/** The Size field's options: three short, exclusive choices. */
export const SIZES=[{value:'small',label:'Small',description:'Up to 1 kg'},{value:'medium',label:'Medium',description:'1 to 5 kg'},{value:'large',label:'Large',description:'Over 5 kg'}];
/**
 * A `select` drawn as a segmented control (`appearance: "segmented"`, ui.segmented-field, ToolBelt
 * 0.50.0): a radio group the arrow keys move through; each option's description is its tooltip. For
 * hosts without the capability the SDK drops the appearance before sending, so they draw a dropdown.
 */
export function segmentedField(s:State):Field{
 const on=s.hostCapabilities.includes('ui.segmented-field');
 return {type:'select',id:'size',label:'Size',value:String(s.fields.size),appearance:'segmented',options:SIZES,
  description:on?'appearance: "segmented" (ui.segmented-field): ←/→ move the pick and wrap, Home and End go to the ends. On a phone the segments wrap.':'A dropdown: this ToolBelt lacks ui.segmented-field (0.50.0), so the SDK sent the field without its segmented appearance.'};
}
/** The Size field's change: one of SIZES. */
function setSize(s:State,value:unknown){
 if(!SIZES.some(o=>o.value===value))throw new InvalidInput(`Size takes ${SIZES.map(o=>o.label).join(', ')}`);
 s.fields.size=value;
}
/** The Type field's values. */
export const TYPES=['Bug','Feature','Chore'];
/**
 * A required tags field (ToolBelt 0.46.0): it always holds a type, so its one pill has no × and is
 * changed by clicking it. Older hosts ignore `required` and show the ×; `setType` refuses the empty list.
 */
export function typeField(s:State):Field{
 return {type:'tags',id:'type',label:'Type',value:s.fields.type as Extract<Field,{type:'tags'}>['value'],keys:[{key:'type',label:'Type',color:'violet',values:TYPES}],required:true,
  description:'required: true (ToolBelt 0.46.0): a type is always set, so its pill has no ×: click it to pick another. Older hosts show the ×, and SDK Explorer refuses an empty Type.'};
}
/** The Type field's change: one of TYPES. Refuses the empty list an older host sends when its × is clicked. */
function setType(s:State,value:unknown){
 if(!Array.isArray(value)||!value.length)throw new InvalidInput('Type always holds a value: pick another type instead of removing it');
 const v=value[0] as {key?:unknown;value?:unknown}|null;
 if(value.length!==1||v?.key!=='type'||!TYPES.includes(String(v.value)))throw new InvalidInput(`Type takes one of ${TYPES.join(', ')}`);
 s.fields.type=[{key:'type',value:String(v.value)}];
}
/** The fixtures the Links field picks from, as rich picker rows: one catalog the page carries once. */
export const LINK_FIXTURES=Array.from({length:12},(_,i)=>`f${i+1}`);
export const LINK_CATALOG:TagCatalog={groups:[{id:'open',label:'Open'},{id:'done',label:'Done'}],details:Object.fromEntries(LINK_FIXTURES.map((v,i)=>[v,{title:['Draft the outline','Review the sample','Ship the fixture','Write the notes','Check the links','Tidy the table','Rename the files','Sort the queue','Pick a color','Clear the cache','Archive the logs','Plan the next one'][i]!,prefix:{text:`F-${i+1}`},icon:i<8?'circle':'circle-check',iconTone:i<8?undefined:'success',sub:'A fixture; nothing is linked for real',group:i<8?'open':'done',search:'fixture'}]))};
/**
 * Two keys over the same values, as a task's relations would be. With `ui.rich-tag-picker` both name
 * the page's one catalog, and with `ui.catalog-values` they leave `values` out: each takes every value
 * the catalog details. The SDK lists the values for hosts without `ui.catalog-values`; hosts without
 * `ui.rich-tag-picker` get plain keys with their values.
 */
export function linksField(s:State):Field{
 const rich=s.hostCapabilities.includes('ui.rich-tag-picker');
 const key=(k:string,label:string,color:'red'|'blue')=>rich?{key:k,label,color,catalog:'links',multiple:true}:{key:k,label,color,values:LINK_FIXTURES,multiple:true};
 return{type:'tags',id:'links',label:'Links',value:s.fields.links as Extract<Field,{type:'tags'}>['value'],keys:[
  {...key('blocks','Blocks','red'),...(rich?{suggested:[{value:'f3',reason:'Named in the sample note'}],unavailable:{f12:'Would block itself'}}:{})},
  key('relates','Related','blue')],
  description:rich?`ui.rich-tag-picker and ui.catalog-values: both keys pick from one catalog on the page and list no values of their own. Blocks suggests F-3 and can’t take F-12.${s.hostCapabilities.includes('ui.tag-search')?' ui.tag-search: type “tidy up” and pause for Related fixtures; “offline” shows its note.':''}`:'Rich pickers need ui.rich-tag-picker: plain keys listing their values.'};
}
/** The repeat field's answer that isn't a rule (`ui.recurrence-choices`). */
export const SETTLED={value:'settled',label:'As soon as I settle it',description:'No dates: the next one is made each time you settle the last.'};
/**
 * ui.recurrence-field: a repeat rule, counted from the Due field's date, with presets and "Doesn't
 * repeat". With ui.recurrence-choices it also offers As soon as I settle it, an answer that isn't a
 * rule. Older hosts get a plain-text fallback.
 */
export function repeatField(s:State):Field{
 const choices=s.hostCapabilities.includes('ui.recurrence-choices'),v=s.fields.repeat as Recurrence|string|null,anchor=String(s.fields.due);
 const value=typeof v==='string'&&!choices?null:v;
 const said=value===null?'Doesn’t repeat':typeof value==='string'?`${SETTLED.label}: ${SETTLED.description}`:`${describeRecurrence(value)}. Next: ${occurrences(value,anchor,{after:localToday(),limit:3}).map(d=>d.slice(0,10)).join(', ')}`;
 if(!s.hostCapabilities.includes('ui.recurrence-field'))return {type:'text',id:'repeat-fallback',label:'Repeats',value:said,description:'The repeat field needs ui.recurrence-field. Plain-text fallback; edits are not applied.'};
 return {type:'recurrence',id:'repeat',label:'Repeats',value,anchor,none:'Doesn’t repeat',presets:[{value:{freq:'daily',interval:1}},{label:'Every weekday',value:{freq:'weekly',interval:1,byDay:['mo','tu','we','th','fr'].map(day=>({day:day as 'mo'}))}},{value:{freq:'monthly',interval:1,byDay:[{day:'tu',nth:2}]}}],...(choices?{choices:[SETTLED]}:{}),
  description:`ui.recurrence-field: counted from Due. ${said}.${choices?' ui.recurrence-choices: its Repeats menu also offers As soon as I settle it.':''}`};
}
/** A repeat field's change: a rule, none, or (with `ui.recurrence-choices`) a choice's value. */
function setRepeat(s:State,value:unknown){
 if(value===null||(value===SETTLED.value&&s.hostCapabilities.includes('ui.recurrence-choices'))){s.fields.repeat=value;return;}
 const problem=recurrenceProblem(value);if(problem)throw new InvalidInput(`Repeats takes a rule, none or ${SETTLED.label}: ${problem}`);
 s.fields.repeat=value;
}
/** ui.options-field: an editable, colored, reorderable list; older hosts get a plain-text fallback. */
export function optionsField(s:State):Field{return s.hostCapabilities.includes('ui.options-field')?{type:'options',id:'options',label:'Option list',value:s.options,colors:true,reorder:true,placeholder:'Add option',description:'ui.options-field: rename in place, add from the last row (paste adds one per line), drag or ⌥↑ ⌥↓ to reorder, × to remove; a dot picks a color. Counts are fixtures.'}:{type:'text',id:'options-fallback',label:'Option list',value:s.options.map(o=>o.text).join(', '),description:'Option list unavailable on this host (needs ui.options-field). Plain-text fallback; edits are not applied.'};}
/** Keys the plugin's own items (`o<n>`), keeps counts by key, and colors items that came back without one. */
export function applyOptions(s:State,items:OptionItem[]){const before=new Map(s.options.map(o=>[o.key,o]));const next:OptionItem[]=[];for(const item of items){const key=item.key??`o${++s.optionKey}`;next.push({key,text:item.text,color:item.color??leastUsedHue(next.map(o=>o.color!).filter(Boolean)),count:before.get(key)?.count??0});}s.options=next;}
export function gallery(s:State,today:string=localToday()):Node[]{return[{type:'card',id:'welcome',title:'Build with the public SDK',description:'Explore the host’s real components, then remove this plugin whenever you like.',tone:'info',actions:toolbar,children:[{type:'markdown',text:'# One language, every surface\n\nScreens and the floating window use the same declarative nodes. **No browser code** is injected.\n\n- Navigate with tab shortcuts\n- Press **I** to count an event and **D** to open the dialog: page toolbar keys, shown on their buttons\n- Resize and zoom\n- Switch host themes and reduced motion\n\n[SDK source](https://github.com/tkarakai/toolbelt)'},{type:'details',items:[{label:'Events counted',value:String(s.count),mono:true},{label:'Execution',value:'User-level plugin process',tone:'warning'}]}]},{type:'stats',items:[{label:'Counter',value:String(s.count),hint:'Click Count event',tone:'success'},{label:'Recent event',value:'now',at:START-30000,hint:'Relative time updates in the renderer'},{label:'Next example',value:'soon',at:START+60000}]},{type:'stack',direction:'row',gap:12,children:[{type:'progress',label:'Determinate progress',value:0.65,tone:'success',at:START-5000},{type:'progress',label:'Indeterminate fixture',tone:'info'}]},{type:'list',id:'icon-pathways',items:[{id:'asset',title:'Packaged asset',subtitle:'Namespaced SVG',icon:asset('badge'),dot:'violet',meta:'Declared asset',actions:[action('inspect','Inspect')]},{id:'app',title:'Named icon',icon:'app-window',dot:{color:'green',label:'Available'},metaAt:START-60000},{id:'file',title:'Another named icon',icon:'file-text',meta:'Lucide name'},{id:'path',title:'A path as its subtitle',subtitle:'~/Library/Application Support/ToolBelt/plugins/sdk-demo',subtitleMono:true,icon:'folder',meta:'subtitleMono'}],empty:{title:'No icon examples',description:'Fixture empty state',icon:'image'}},ledgerCard(today),{type:'card',title:'Semantic tones',children:(['default','muted','success','warning','danger','info'] as const).map(tone=>({type:'text',text:tone,tone,mono:true}))},{type:'list',id:'hues',items:[...HUES.map(hue=>({id:hue,title:hue,dot:{color:hue,label:`${hue} hue`,dim:hue==='slate'},meta:'Color identity'})),...(s.hostCapabilities.includes('ui.options-field')?[{id:'rainbow',title:'rainbow',dot:{color:'rainbow' as const,label:'Parts with colors of their own'},meta:'Multicolored dot'}]:[])]},{type:'empty',title:'An intentional empty state',description:'This is an SDK node, not a plugin error.',icon:'inbox'}];}
/** A screen as `view` shows it; tests and callers without a view get the declared defaults. */
/** What a screen needs from the render's context: today's date in the person's time zone (`ctx.today()`). */
export type ScreenContext=Pick<Context,'today'>;
export function screen(id:string,s:State,view:View=defaultView(s,id),ctx?:ScreenContext):Node{let children:Node[];let dialog=s.dialogs[view.instance];const today=ctx?.today()??localToday();
 // Views leaves the toolbar to its filters and Due control; its own card holds its actions.
 if(id==='views')return{type:'page',highlight:view.search?[view.search]:[],...viewsPage(s,view,action),...(dialog?{dialog}:{})};
 // Actions has its own cards and dialog: its search highlights and filters the fixture items.
 // The Swipe actions card (`ui.row-swipe`) follows the fixture items: more row actions, drawn for touch screens.
 // Dialogs that ask follows Approval previews: a dialog with a question, and an approval summary showing the answer.
 if(id==='actions'){const page=actionsPage(s.actions,view,s.hostCapabilities),ask=askCard(s.ask,view.instance,s.hostCapabilities),at=page.children.findIndex(n=>n.type==='card'&&n.id==='items')+1;
  const children=[...page.children.slice(0,at),swipeCard(s.swipe,s.hostCapabilities),...page.children.slice(at)],after=children.findIndex(n=>n.type==='card'&&n.id==='previews')+1;
  const shown=page.dialog??ask.dialog??dialog;
  return{type:'page',search:{placeholder:'Search fixture items'},highlight:view.search?[view.search]:[],...page,children:[...children.slice(0,after),ask.card,...children.slice(after)],...(shown?{dialog:shown}:{})};}
 // Lines has its own card, table and Review dialog (opened by a line's `leaves` button or a row).
 if(id==='lines'){const page=linesPage(s.lines,view,s.hostCapabilities);return{type:'page',search:{placeholder:'Highlight text on this screen'},highlight:view.search?[view.search]:[],...page,...(!page.dialog&&dialog?{dialog}:{})};}
 // Services has its own cards: echo, a missing service, errors, calls and what echo keeps.
 if(id==='services')return{type:'page',search:{placeholder:'Highlight text on this screen'},highlight:view.search?[view.search]:[],...servicesPage(s.services,s.hostCapabilities),...(dialog?{dialog}:{})};
 // Records has its own cards: the records service's facets, the linked item, its history and memory.
 if(id==='records')return{type:'page',search:{placeholder:'Highlight text on this screen'},highlight:view.search?[view.search]:[],...recordsPage(s.records,s.hostCapabilities),...(dialog?{dialog}:{})};
 // Formats has its own cards: preferences, typed values, money and number fields, the older-host fallback.
 if(id==='formats')return{type:'page',search:{placeholder:'Highlight text on this screen'},highlight:view.search?[view.search]:[],...formatsPage(s.formats,s.hostCapabilities,today),...(dialog?{dialog}:{})};
 switch(id){case'table':children=[table(view),queue(s,view.instance),billsTable(today,s.bills,s.hostCapabilities)];break;case'forms':children=[{type:'form',id:'preferences',title:'Every field type',description:'All values are disposable fixtures.',fields:fields(s)},{type:'segmented',id:'mode',value:String(s.fields.mode),options:[{value:'overview',label:'Overview',icon:'layout-grid'},{value:'detail',label:'Detail',icon:'list'}]}];{const k=keyboardCard(s.keyboard,view.instance);children.push(k.card);dialog=k.dialog??dialog;}break;
 case'output':children=[notes(s),{type:'card',title:'Recorded fixture output',actions:[action('append','Append output',{icon:'plus'})],children:[{type:'log',id:'log',follow:true,empty:'No log output',lines:s.events.map((text,i)=>({text,at:Date.now()-i*1000,tone:i%2?'muted':'info'}))},{type:'terminal',id:'terminal',lines:s.output,follow:true,empty:'No terminal output'}]},...(s.hostCapabilities.includes('ui.conversation')?[{type:'conversation',id:'conversation',empty:'No messages',messages:[{role:'system',author:'SDK Explorer',text:'Static fixture conversation',at:START-100000},{role:'user',author:'You',text:'Show **Markdown**, `code` and a list.\n\n- First\n- Second',at:START-90000},{role:'assistant',author:'Demo',text:'The renderer supports all message roles.'},{role:'tool',author:'Fixture',text:'Read a disposable example',tool:{name:'fixture.read',detail:'Input: demo.json\nOutput: {"safe": true}'}}]} as Node]:[{type:'text',text:'Conversation capability unavailable on this host. Plain-text fallback: User asks for an example; Demo replies safely.',tone:'muted'} as Node])];break;
 case'lifecycle':children=[{type:'card',id:'lifecycle',title:'Lifecycle handshake',description:'Ready follows startup. Preparation can defer upgrades; stop releases plugin resources.',actions:[action('handoff-count',s.hostCapabilities.includes('native.handoff')?'Count with native handoff':'Count (handoff unavailable)',{icon:'arrow-up-right'}),action('defer','Defer upgrade preparation',{checked:s.defer,icon:'pause'}),action('clear-badge','Clear badge'),action('string-badge','String badge')],children:[{type:'details',items:[{label:'Preparation',value:s.defer?'Deferred — turn off to allow upgrade':'Ready',tone:s.defer?'warning':'success'},{label:'Data schema',value:'1 · same-schema no-op'},{label:'Agent access',value:'Read and act (manifest agent.access: act) · AI agents may read these screens and act on them in copies of their own, asking you before changes as each action’s effect requires; the Forms token stays masked and Restore samples is yours only'},{label:'Sandbox mode',value:s.sandbox?'On · ToolBelt is testing this plugin (TOOLBELT_SANDBOX=1): plugins use fakes. SDK Explorer only uses fixtures anyway':'Off · TOOLBELT_SANDBOX isn’t set',tone:s.sandbox?'info':'muted'},{label:'Managed data',value:'Only this profile’s demo settings'},{label:'History snapshots',value:`Leave out cache/ (history: { exclude: ["cache"] }). SDK Explorer rewrites cache/summary.json from its state after every change${s.cache?` (${s.cache.writes}× since start)`:''}, so snapshots don’t need it: changes there don’t count as changes, and restoring a snapshot leaves the folder as it is.`},{label:'Opaque payload',value:s.packageFixture??'Fixture loaded during startup'},{label:'Package root',value:s.packagePath??'Immutable installed directory',mono:true}]},{type:'progress',label:s.defer?'Simulated unsafe operation':'Idle',...(s.defer?{}:{value:1}),tone:s.defer?'warning':'success'}]},{type:'log',id:'lifecycle-log',lines:s.events.map(text=>({text})),follow:true,empty:'Interact to inspect reported events.'}];break;
 default:children=gallery(s,today);}
 return{...toolbarControls(view,id),type:'page',search:{placeholder:id==='table'?'Filter table fixtures':'Highlight text on this screen'},summary:`${s.count} events · ${id}`,highlight:view.search?[view.search]:[],actions:toolbar,...(id==='forms'&&s.hostCapabilities.includes('ui.rich-tag-picker')?{tagCatalogs:{links:s.hostCapabilities.includes('ui.tag-search')?{...LINK_CATALOG,search:true}:LINK_CATALOG}}:{}),filters:id==='table'?[{id:'fixtures',label:'Fixtures',icon:'filter',selected:view.filters.fixtures??[],options:[{value:'parent',label:'Decorated',dot:'violet',count:1},{value:'plain',label:'Plain',dot:'slate',count:1}]}]:[],children,...(dialog?{dialog}:{})};}
/** ui.timeline / ui.composer: dated Markdown notes, edited in place, and a box that adds one. Fallback: plain text. */
export function notes(s:State):Node{const timeline=s.hostCapabilities.includes('ui.timeline'),composer=s.hostCapabilities.includes('ui.composer');return{type:'card',id:'notes',title:'Notes fixture',description:'Dated Markdown notes in memory only.',children:[...(composer?[{type:'composer' as const,id:'note-composer',action:action('add-note','Add note'),placeholder:'Write a note… (⌘↵ adds it)'}]:[]),timeline?{type:'timeline',id:'notes-timeline',entries:s.notes,actions:[action('delete-note','Delete',{icon:'trash-2',key:'x',tone:'destructive'})],...(composer?{edit:action('edit-note','Edit',{icon:'pencil',key:'e'})}:{}),empty:{title:'No notes',description:'Add one above.',icon:'notebook-pen'}}:{type:'text',text:`Timeline unavailable on this host (needs ui.timeline). Plain-text fallback: ${s.notes.map(n=>n.text).join(' · ')||'no notes'}`,tone:'muted'}]};}
export type Effects=Pick<Context,'invalidate'|'badge'|'toast'|'copy'|'declare'|'navigate'|'recorded'>;
const log=(s:State,line:string)=>{s.events.unshift(line);s.events=s.events.slice(0,50);};
/** Logs an event handled outside `event()` (the Services tab's calls, which wait for their answer). */
export const logEvent=(s:State,name:string,payload:unknown,info:Pick<EventInfo,'instance'|'origin'|'agent'>)=>log(s,`${name}${by(info.instance)}${via(info)}: ${JSON.stringify(payload??{})}`);
const by=(instance:string)=>instance===PERSON?'':` @${instance}`;
const via=(info:Pick<EventInfo,'origin'|'agent'>)=>info.origin==='agent'?` (agent${info.agent?` ${info.agent}`:''})`:'';
/**
 * `onView`: a view event, the host setting a view, or an instance opening with one. While the Views tab
 * is locked, changes there are refused (`false`): the instance keeps its view and the host is told.
 */
export function viewChanged(s:State,surface:string,view:View):void|false{const {instance:_,...rest}=view;
 if(surface==='screen:views'&&s.viewLock){s.refusals=[`${view.instance}: ${JSON.stringify(rest)}`,...s.refusals].slice(0,5);log(s,`view refused ${surface}${by(view.instance)}: ${JSON.stringify(rest)}`);return false;}
 log(s,`view ${surface}${by(view.instance)}: ${JSON.stringify(rest)}`);}
/**
 * Events the SDK doesn't apply itself: actions, form fields, dialogs, queue moves. `info` says which
 * instance sent it and whether the person or an agent did; the result goes back to the sender.
 */
export function event(s:State,name:string,payload:any,c:Effects,info:Pick<EventInfo,'instance'|'origin'|'agent'>={instance:PERSON,origin:'person'}):EventResult{const {instance}=info;log(s,`${name}${by(instance)}${via(info)}: ${JSON.stringify(payload??{})}`);
 const acted=actionsEvent(s.actions,name,payload,c,info);if(acted!=='unknown'){c.invalidate();return acted;}
 const lined=linesEvent(s.lines,name,payload,c,info);if(lined!=='unknown'){c.invalidate();return lined;}
 const swiped=swipeEvent(s.swipe,name,payload,c);if(swiped!=='unknown'){c.invalidate();return swiped;}
 const asked=askEvent(s.ask,name,payload,c,info,s.hostCapabilities);if(asked!=='unknown'){c.invalidate();return asked;}
 const keyed=keyboardEvent(s.keyboard,name,payload,c,info);if(keyed!=='unknown'){c.invalidate();return keyed;}
 const billed=billsEvent(s.bills,name,payload,c);if(billed!=='unknown'){c.invalidate();return billed;}
 let result:EventResult;switch(name){case'handoff-count':s.count++;c.badge(s.count);c.toast(s.hostCapabilities.includes('native.handoff')?'Counted after native handoff':'Counted without native handoff support');break;case'increment':s.count++;c.badge(s.count);break;case'clear-badge':c.badge(null);break;case'string-badge':c.badge('demo');break;case'add-label':case'remove-label':if(editLabels(s,name))c.declare();else result=false;break;case'lock-view':s.viewLock=!s.viewLock;if(!s.viewLock)s.refusals=[];break;case'field':if(payload?.field==='options'&&Array.isArray(payload.value))applyOptions(s,payload.value);else if(payload?.form==='preferences'&&payload?.field==='repeat')setRepeat(s,payload.value);else if(payload?.form==='preferences'&&payload?.field==='type')setType(s,payload.value);else if(payload?.form==='preferences'&&payload?.field==='size')setSize(s,payload.value);else s.fields[String(payload?.field)]=payload?.value;break;case'add-note':{const text=String(payload?.text??'').trim();if(text)s.notes.unshift({id:`n${Date.now()}`,at:Date.now(),text});break;}case'edit-note':{const n=s.notes.find(x=>x.id===payload?.entryId);const text=String(payload?.text??'').trim();if(n&&text&&text!==n.text){n.text=text;n.edited=Date.now();}break;}case'delete-note':s.notes=s.notes.filter(x=>x.id!==payload?.entryId);break;case'copy':c.copy('SDK Explorer fixture');break;case'toast':c.toast('A disposable notification','success',{id:'undo',label:'Undo',payload:{count:s.count}});break;case'undo':s.count=Number(payload?.count??0);c.badge(s.count);break;case'defer':s.defer=!s.defer;break;case'append':s.output.push(`\x1b[32mFixture ${s.output.length}\x1b[0m`);break;case'open-dialog':s.dialogs[instance]={id:'fixture-dialog',title:'A real host dialog',description:'Resizable and wide, with harmless fixture actions.',wide:true,resizable:true,children:[{type:'markdown',text:'## Review example\n\nA **Markdown** dialog with [documentation](https://github.com/tkarakai/toolbelt).'},{type:'form',id:'dialog-form',fields:[{type:'text',id:'dialog-note',label:'Note',value:''}]}],actions:[action('save-dialog','Save fixture',{primary:true})]};break;case'save-dialog':case'dialog-close':delete s.dialogs[instance];break;case'destructive':c.toast('Fixture reset; no real resource changed.');break;case'reorder':moveQueue(s,String(payload?.rowId),payload?.section,payload?.before??null);break;case'select':{const q=s.queue.find(x=>x.id===payload?.rowId);if(q)q.unread=false;break;}case'queue-up':case'queue-down':stepQueue(s,String(payload?.rowId),name==='queue-up'?-1:1);break;case'queue-more':{if(payload?.section!=='done'){result=false;break;}s.olderShown[instance]=Math.min((s.olderShown[instance]??0)+OLDER_STEP,OLDER.length);break;}case'queue-unread':{const q=s.queue.find(x=>x.id===payload?.rowId);if(q)q.unread=true;break;}case'inspect':case'choose-target':c.toast(`${name==='inspect'?'Inspected':'Chose'} ${String(payload?.target??payload?.rowId??'a fixture')}`);break;case'bulk':c.toast(`Reported ${Array.isArray(payload?.rowIds)?payload.rowIds.length:0} selected fixtures`);break;default:result=false;}
 c.invalidate();return result;}

/** The Tables toolbar's segmented control; its value is the view's (`controls['fixture-scope']`). */
export function toolbarControls(view: View, id: string): Pick<Extract<Node, {type: "page"}>, "controls"> {
 return id === 'table' ? {controls:[{type:'segmented' as const,id:'fixture-scope',label:'Fixture scope',value:view.controls['fixture-scope'] ?? 'focused',options:[{value:'focused',label:'Focused',tooltip:'A focused fixture scope; no real resources are affected.'},{value:'expanded',label:'Expanded',tooltip:'A broader fixture scope demonstrating toolbar selection and explanations.'}]}]} : {};
}
