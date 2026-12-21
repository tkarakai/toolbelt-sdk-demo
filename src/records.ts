// The Records tab: record facets (SDK 0.37.0). Facets need no capability of their own: they are a
// shape in a service's answers, checked by `facetsProblem`, and `reconcile` is a pure SDK function.
//
// As a provider, SDK Explorer serves `records` (manifest services.provides, 1.0.0): `get({ id })`
// answers `{ id, title, facets }`, or null once the record is deleted, and `list()` every record
// still there. Facets are computed when answering, from each fixture's state now: a payment's
// status and due date, a passport's phase and expiry, a yearly birthday, a car's "Service due"
// condition and odometer progress, a lease that can be archived, and one fixture whose facets are
// deliberately broken. The Facets card moves each between states and notifies records' consumers
// (`services.changes`) with the record's id once the change is made.
//
// As a consumer (services.uses, records 1.0: its own, so no permission), the Linked item card keeps
// an item of its own linked to one record, with an editable `LinkPolicy` and the `LinkMemory`
// beside it. On every change signal for that record (`onServiceChange`), each Re-read, a policy
// change and records becoming available it reads the record again and calls `reconcile`, applying
// the outcome and due date it returns with their reason lines, listing its notes and storing the
// memory. Missed signals ignores signals until the next Re-read, which lands in the same state:
// reconciling is level-triggered. Without services the card reads the fixtures directly.
import {DEFAULT_PREFERENCES,formatDate,formatMoney,type Preferences,CLOSED_OUTCOMES,CANCEL_WHEN,InvalidInput,ServiceCallError,facetsProblem,linkPolicyProblem,reconcile,recordDateOn,typed,type Action,type CancelWhen,type ClosedOutcome,type Context,type EventResult,type ItemOutcome,type LinkMemory,type LinkPolicy,type Node,type RecordFacets,type RecordPhase,type RecordStatus,type Row,type ServiceChange,type ServiceDefinition,type ServiceState,type TimelineEntry,lazyPane} from '@toolbelt/sdk';

/** The service SDK Explorer provides with facets on its records, and uses itself. */
export const RECORDS='records';
/** The ToolBelt versions behind services and change signals. */
export const SERVICES_HOST='0.41.0',CHANGES_HOST='0.47.0';
/** How many reason lines and notes the Linked item card keeps. */
export const ENTRY_LOG=30;
/** The provider's name in reason lines when it can't be read from `ctx.services.state` (reading the fixtures directly). */
export const SOURCE='SDK Explorer';

export type Kind='payment'|'passport'|'birthday'|'car'|'lease'|'broken';
export type Fixture={
 id:string,title:string,kind:Kind,
 status?:{state:RecordStatus,reason?:string,since?:string},
 phase?:{state:RecordPhase,reason?:string},
 /** The payment's due date or the lease's cancel-by date (`YYYY-MM-DD`). */
 date?:string,
 condition?:{on:boolean|'unknown',reason?:string,since?:string},
 existence:'active'|'archived'|'deleted',
};
/** One line of the linked item's timeline: an automatic change with its reason line, a note, a change by hand, or a read that couldn't reconcile. */
export type Entry={seq:number,at:number,kind:'auto'|'note'|'hand'|'read',title:string,text:string};
export type LinkedState={
 record:string,policy:LinkPolicy,memory:LinkMemory,
 item:{outcome:ItemOutcome,due?:string},
 /** What was last set by hand, until the policy sets it again (`LinkedItem.manual`). */
 manual:{outcome?:boolean,due?:boolean},
 entries:Entry[],
 /** Missed signals: change signals are ignored (counted) until the next Re-read. */
 missed:boolean,missedCount:number,
 lastRead?:{at:number,how:string,result:string,tone?:'success'|'warning'|'danger'},
};
export type RecordsState={/** The person's preferences: the provider writes summaries, text for people, with them. */prefs:Preferences,today:string,fixtures:Fixture[],linked:LinkedState,lastSignal?:{id:string,sent:boolean},seq:number};
type Effects=Pick<Context,'services'|'invalidate'>;

const pad=(n:number)=>String(n).padStart(2,'0');
/** Today as a local date. */
export const localToday=()=>{const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;};
/** A local date `n` days from `date`. */
export const addDays=(date:string,n:number)=>{const [y,m,d]=date.split('-').map(Number);const t=new Date(Date.UTC(y!,m!-1,d!+n));return `${t.getUTCFullYear()}-${pad(t.getUTCMonth()+1)}-${pad(t.getUTCDate())}`;};

/** The fixtures as they start, dated from `today`. */
export function initialFixtures(today:string):Fixture[]{
 return [
  {id:'rent',title:'Rent, next month',kind:'payment',status:{state:'open'},date:addDays(today,12),existence:'active'},
  {id:'passport',title:'Passport',kind:'passport',phase:{state:'active'},existence:'active'},
  {id:'birthday',title:'Ada’s birthday',kind:'birthday',existence:'active'},
  {id:'car',title:'Car',kind:'car',condition:{on:true,reason:'odometer passed 60,000 mi',since:addDays(today,-2)},existence:'active'},
  {id:'lease',title:'Studio lease',kind:'lease',phase:{state:'active'},date:addDays(today,20),existence:'active'},
  {id:'broken',title:'Broken fixture',kind:'broken',existence:'active'},
 ];
}
/** What the link starts with for each kind of record: the consumer's item and a policy that fits it. */
export const LINKS:Record<Kind,{item:string,policy:LinkPolicy}>={
 payment:{item:'Pay the rent',policy:{outcomes:['succeeded','failed','canceled'],cancelWhen:['archived','deleted'],due:{date:'due',daysBefore:2},mirror:true}},
 passport:{item:'Renew the passport',policy:{cancelWhen:['deleted'],due:{date:'expires',daysBefore:180}}},
 birthday:{item:'Get Ada a present',policy:{cancelWhen:['deleted'],due:{date:'birthday',daysBefore:7}}},
 car:{item:'Book the car service',policy:{condition:'service-due',cancelWhen:['deleted'],mirror:true}},
 lease:{item:'Decide on the lease',policy:{cancelWhen:['archived','ended'],due:{date:'cancel-by'},mirror:true}},
 broken:{item:'Check the broken fixture',policy:{outcomes:['succeeded']}},
};
const PASSPORT={starts:'2021-06-01',ends:'2031-06-01'},BIRTH='1990-03-12';

export function newLink(record:string,fixtures:Fixture[],seq=0):LinkedState{
 const f=fixtures.find(x=>x.id===record)??fixtures[0]!;
 return {record:f.id,policy:structuredClone(LINKS[f.kind].policy),memory:{},item:{outcome:'open'},manual:{},entries:[{seq,at:Date.now(),kind:'read',title:'Linked',text:`Linked “${LINKS[f.kind].item}” to ${f.title} (records.get("${f.id}"))`}],missed:false,missedCount:0};
}
export function initialRecords(today=localToday()):RecordsState{const fixtures=initialFixtures(today);return {prefs:{...DEFAULT_PREFERENCES},today,fixtures,linked:newLink('rent',fixtures),seq:1};}

/**
 * A record's facets now, computed from its fixture (`today` places the birthday's next occurrence
 * in the summary). The broken fixture's are deliberately invalid: a date of an unknown kind.
 */
export function facetsOf(f:Fixture,today:string,prefs:Preferences=DEFAULT_PREFERENCES):unknown{
 const day=(d:string)=>formatDate(d,prefs),existence=f.existence==='active'?{}:{existence:f.existence};
 switch(f.kind){
  case 'payment':{
   const st=f.status!;
   const summary=st.state==='succeeded'?`Paid${st.since?` on ${day(st.since)}`:''}`:st.state==='failed'?'Written off':st.state==='canceled'?'No longer owed':`${formatMoney({minor:120000,currency:'EUR'},prefs)} due ${day(f.date!)}`;
   return {summary,status:{...st},dates:[{id:'due',label:'Due',date:f.date!,kind:'due'}],...existence} satisfies RecordFacets;
  }
  case 'passport':{
   const ph=f.phase!;
   const summary=ph.state==='active'?`Valid until ${day(PASSPORT.ends)}`:ph.state==='ended'?`Expired on ${day(PASSPORT.ends)}`:`Valid from ${day(PASSPORT.starts)}`;
   return {summary,phase:{...ph,...PASSPORT},dates:[{id:'expires',label:'Expires',date:PASSPORT.ends,kind:'expires'}],...existence} satisfies RecordFacets;
  }
  case 'birthday':{
   const date={id:'birthday',label:'Birthday',date:BIRTH,kind:'birthday' as const,repeats:{freq:'yearly' as const,interval:1}};
   return {summary:`Next on ${day(recordDateOn(date,today))}`,dates:[date],...existence} satisfies RecordFacets;
  }
  case 'car':{
   const c=f.condition!;
   const progress=c.on==='unknown'?{}:{progress:c.on?{value:60450,target:60000,unit:'mi',text:'60,450 of 60,000 mi: past the next service'}:{value:48000,target:60000,unit:'mi',text:'48,000 of 60,000 mi to the next service'}};
   return {summary:c.on===true?'Service due':c.on===false?'Serviced':'Odometer not read',conditions:[{id:'service-due',label:'Service due',...c}],...progress,...existence} satisfies RecordFacets;
  }
  case 'lease':{
   const ph=f.phase!,ends=addDays(today,40);
   return {summary:ph.state==='ended'?'Ended, not renewed':`Cancel by ${day(f.date!)} or it renews`,phase:{...ph,starts:'2025-01-01',ends},dates:[{id:'cancel-by',label:'Cancel by',date:f.date!,kind:'cancel-by'},{id:'ends',label:'Ends',date:ends,kind:'ends'}],...existence} satisfies RecordFacets;
  }
  case 'broken':return {summary:'A date of a kind facets don’t have',dates:[{id:'payday',label:'Payday',date:addDays(today,5),kind:'payday'}],...existence};
 }
}
/** What `records.get` answers for a record: null for a deleted or unknown one. */
export function recordAnswer(s:RecordsState,id:string):{id:string,title:string,facets:unknown}|null{
 const f=s.fixtures.find(x=>x.id===id);
 return f&&f.existence!=='deleted'?{id:f.id,title:f.title,facets:facetsOf(f,s.today,s.prefs)}:null;
}

/** `records` as SDK Explorer provides it. Params are untrusted: `get` takes `{ id: string }`. */
export function recordsService(s:RecordsState):ServiceDefinition{
 return {methods:{
  get(params){
   const p=params as {id?:unknown}|null;
   if(!p||typeof p!=='object'||Array.isArray(p)||typeof p.id!=='string')throw new InvalidInput('get takes { id: string }');
   return recordAnswer(s,p.id);
  },
  list(){return s.fixtures.filter(f=>f.existence!=='deleted').map(f=>recordAnswer(s,f.id));},
 }};
}

// ── the Facets card's moves ─────────────────────────────────────────────

const STATUS_REASON:Record<RecordStatus,string>={open:'the payment was reversed',succeeded:'paid by bank transfer',failed:'written off',canceled:'no longer owed'};
const PHASE_REASON:Record<Kind,Partial<Record<RecordPhase,string>>>={passport:{upcoming:'not valid yet',active:'renewed',ended:'expired'},lease:{upcoming:'signed, starts later',active:'in force',ended:'not renewed'},payment:{},birthday:{},car:{},broken:{}};
const CONDITION:Record<'on'|'off'|'unknown',{on:boolean|'unknown',reason:string}>={on:{on:true,reason:'odometer passed 60,000 mi'},off:{on:false,reason:'serviced at 60,450 mi'},unknown:{on:'unknown',reason:'no odometer reading this month'}};
/** Each row action: what it does to a fixture, and which fixtures offer it. */
const MOVES:Record<string,{label:string,icon:string,group:string,offers:(f:Fixture)=>boolean,apply:(f:Fixture,today:string)=>void,extra?:Partial<Action>}>={
 'facet-open':{label:'Mark open',icon:'circle',group:'status',offers:f=>!!f.status&&f.status.state!=='open',apply:(f,t)=>{f.status={state:'open',reason:f.status?.state==='succeeded'?STATUS_REASON.open:'owed again',since:t};}},
 'facet-succeed':{label:'Mark succeeded',icon:'circle-check',group:'status',offers:f=>!!f.status&&f.status.state!=='succeeded',apply:(f,t)=>{f.status={state:'succeeded',reason:STATUS_REASON.succeeded,since:t};}},
 'facet-fail':{label:'Mark failed',icon:'circle-x',group:'status',offers:f=>!!f.status&&f.status.state!=='failed',apply:(f,t)=>{f.status={state:'failed',reason:STATUS_REASON.failed,since:t};}},
 'facet-cancel':{label:'Mark canceled',icon:'circle-slash',group:'status',offers:f=>!!f.status&&f.status.state!=='canceled',apply:(f,t)=>{f.status={state:'canceled',reason:STATUS_REASON.canceled,since:t};}},
 'facet-upcoming':{label:'Move to upcoming',icon:'clock',group:'phase',offers:f=>!!f.phase&&f.phase.state!=='upcoming',apply:f=>{f.phase={state:'upcoming',reason:PHASE_REASON[f.kind].upcoming!};}},
 'facet-active':{label:'Move to active',icon:'play',group:'phase',offers:f=>!!f.phase&&f.phase.state!=='active',apply:f=>{f.phase={state:'active',reason:PHASE_REASON[f.kind].active!};}},
 'facet-ended':{label:'Move to ended',icon:'square',group:'phase',offers:f=>!!f.phase&&f.phase.state!=='ended',apply:f=>{f.phase={state:'ended',reason:PHASE_REASON[f.kind].ended!};}},
 'facet-on':{label:'Turn Service due on',icon:'toggle-right',group:'condition',offers:f=>!!f.condition&&f.condition.on!==true,apply:(f,t)=>{f.condition={...CONDITION.on,since:t};}},
 'facet-off':{label:'Turn Service due off',icon:'toggle-left',group:'condition',offers:f=>!!f.condition&&f.condition.on!==false,apply:(f,t)=>{f.condition={...CONDITION.off,since:t};}},
 'facet-unknown':{label:'Make Service due unknown',icon:'circle-help',group:'condition',offers:f=>!!f.condition&&f.condition.on!=='unknown',apply:(f,t)=>{f.condition={...CONDITION.unknown,since:t};}},
 'facet-later':{label:'Move date a week later',icon:'calendar-plus',group:'date',offers:f=>!!f.date,apply:f=>{f.date=addDays(f.date!,7);}},
 'facet-earlier':{label:'Move date a week earlier',icon:'calendar-minus',group:'date',offers:f=>!!f.date,apply:f=>{f.date=addDays(f.date!,-7);}},
 'facet-archive':{label:'Archive',icon:'archive',group:'existence',offers:f=>f.existence==='active',apply:f=>{f.existence='archived';}},
 'facet-unarchive':{label:'Unarchive',icon:'archive-restore',group:'existence',offers:f=>f.existence==='archived',apply:f=>{f.existence='active';}},
 'facet-delete':{label:'Delete',icon:'trash-2',group:'delete',offers:f=>f.existence!=='deleted',apply:f=>{f.existence='deleted';},extra:{tone:'destructive',confirm:'Delete this fixture record? records.get answers null for it until you restore it.'}},
 'facet-restore':{label:'Restore',icon:'undo-2',group:'existence',offers:f=>f.existence==='deleted',apply:f=>{f.existence='active';}},
};
/** The Facets card's row actions, and every event the tab handles. */
export const FACET_MOVES=Object.keys(MOVES);
/** The moves a record offers now: a deleted one only comes back. */
const offered=(f:Fixture,id:string)=>f.existence==='deleted'?id==='facet-restore':MOVES[id]!.offers(f);
export const RECORD_EVENTS=[...FACET_MOVES,'facets-reset','linked-reread','linked-missed','linked-reset'];

/** A record changed: tell records' consumers its id (false without services.changes: the card says to Re-read). */
function notify(s:RecordsState,id:string,c:Effects){s.lastSignal={id,sent:c.services.notify(RECORDS,{ids:[id]})};}

// ── the consumer: reading and reconciling ───────────────────────────────

export const OUTCOME_LABEL:Record<ItemOutcome,string>={open:'To do',succeeded:'Done',failed:'Failed',canceled:'Dropped'};
const OUTCOME_TONE:Record<ItemOutcome,'default'|'success'|'danger'|'muted'>={open:'default',succeeded:'success',failed:'danger',canceled:'muted'};
const log=(l:LinkedState,s:RecordsState,kind:Entry['kind'],title:string,text:string)=>{l.entries=[{seq:++s.seq,at:Date.now(),kind,title,text},...l.entries].slice(0,ENTRY_LOG);};

/**
 * Reads the linked record again and reconciles the item with it. Through the service when the host
 * has services (an unavailable, refused or failing call says nothing about the record, so nothing
 * changes); directly from the fixtures on a host without them. `how` says what asked.
 */
export async function reread(s:RecordsState,c:Effects,capabilities:readonly string[],how:string):Promise<void>{
 const l=s.linked,f=s.fixtures.find(x=>x.id===l.record)!;
 let answer:{title?:string,facets?:unknown}|null,source=SOURCE,via:string;
 if(capabilities.includes('services')){
  const state=c.services.state(RECORDS);
  if(state.state==='available')source=state.provider.name;
  try{answer=await c.services.call(RECORDS,'get',{id:l.record}) as typeof answer;via=`records.get("${l.record}")`;}
  catch(error){
   if(!(error instanceof ServiceCallError))throw error;
   l.lastRead={at:Date.now(),how,result:`${error.code}: ${error.message} · nothing reconciled`,tone:'warning'};
   return;
  }
 }else{answer=recordAnswer(s,l.record);via='the fixtures directly (no services on this host)';}
 // Only a record the provider says doesn't exist is deleted.
 const facets=answer?answer.facets:{existence:'deleted'};
 const problem=facetsProblem(facets);
 if(problem){
  if(l.lastRead?.result!==`facetsProblem: ${problem}`)log(l,s,'read','Not reconciled',`${f.title}’s facets are invalid (${problem}); the item is left as it is`);
  l.lastRead={at:Date.now(),how,result:`facetsProblem: ${problem}`,tone:'danger'};
  return;
 }
 const r=reconcile(facets as RecordFacets,l.policy,l.memory,{outcome:l.item.outcome,...(l.item.due?{due:l.item.due}:{}),manual:l.manual},{title:answer?.title??f.title,source,today:s.today});
 // Changes the policy makes are the plugin's: recorded as automatic, never toasted.
 if(r.outcome){l.item.outcome=r.outcome.to;l.manual.outcome=false;log(l,s,'auto',`Automatic · ${OUTCOME_LABEL[r.outcome.to]} (${r.outcome.rule})`,r.outcome.reason);}
 if(r.due){l.item.due=r.due.to;l.manual.due=false;log(l,s,'auto','Automatic · due date',r.due.reason);}
 for(const note of r.notes)log(l,s,'note','Note',note);
 l.memory=r.memory;
 const changed=[r.outcome&&'outcome',r.due&&'due date'].filter(Boolean),noted=r.notes.length?` · ${r.notes.length} note${r.notes.length===1?'':'s'}`:'';
 l.lastRead={at:Date.now(),how,result:`${via} · ${changed.length?`changed the ${changed.join(' and ')}`:'no change'}${noted}`,tone:changed.length?'success':undefined};
}

/** A change signal for records: reconcile when it may be about the linked record, unless signals are being missed. */
export async function recordsChanged(s:RecordsState,change:ServiceChange,c:Effects,capabilities:readonly string[]):Promise<boolean>{
 const l=s.linked;
 if(!change.all&&!change.ids?.includes(l.record))return false;
 if(l.missed){l.missedCount++;return true;}
 await reread(s,c,capabilities,`change signal (${change.all?'all':change.ids!.join(', ')})`);
 return true;
}
/** Records became available: anything may have changed while SDK Explorer couldn't hear (signals aren't kept). */
export async function recordsState(s:RecordsState,status:ServiceState,c:Effects,capabilities:readonly string[]):Promise<boolean>{
 if(status.state!=='available'||s.linked.missed)return false;
 await reread(s,c,capabilities,'records became available');
 return true;
}

/** The policy's selects say "no rule" with this value: an empty one would read as nothing picked yet (`ui.select-unpicked`). */
export const NONE='none';
const tagValues=(v:unknown,key:string):string[]=>Array.isArray(v)?v.filter(t=>t&&typeof t==='object'&&(t as {key?:unknown}).key===key).map(t=>String((t as {value?:unknown}).value)):[];
const LOCAL_DATE=/^\d{4}-\d{2}-\d{2}$/;

/** The tab's events: the Facets card's moves, the policy and the item by hand, Re-read and Missed signals. 'unknown' when the event isn't the tab's. */
export async function recordsEvent(s:RecordsState,name:string,payload:any,c:Effects,capabilities:readonly string[]):Promise<EventResult|'unknown'>{
 const l=s.linked;
 const move=MOVES[name];
 if(move){
  const f=s.fixtures.find(x=>x.id===payload?.rowId);
  if(!f)throw new InvalidInput(`No fixture record ${JSON.stringify(payload?.rowId)}`);
  if(!offered(f,name))return {unchanged:true};
  move.apply(f,s.today);notify(s,f.id,c);
  return {data:{record:f.id,answer:recordAnswer(s,f.id)}};
 }
 switch(name){
  case 'facets-reset':{s.fixtures=initialFixtures(s.today);s.lastSignal={id:'all',sent:c.services.notify(RECORDS)};return;}
  case 'linked-reread':{l.missedCount=0;await reread(s,c,capabilities,'Re-read');return;}
  case 'linked-missed':{l.missed=!l.missed;if(!l.missed&&l.missedCount){l.missedCount=0;await reread(s,c,capabilities,'Missed signals off');}return;}
  case 'linked-reset':{s.linked=newLink(l.record,s.fixtures,++s.seq);await reread(s,c,capabilities,'Start over');return;}
 }
 if(name!=='field')return 'unknown';
 const {form,field,value}=payload??{};
 if(form==='link-policy'){
  const p:LinkPolicy={...l.policy};
  switch(field){
   case 'record':{
    if(!s.fixtures.some(f=>f.id===value))throw new InvalidInput(`Link to one of ${s.fixtures.map(f=>f.id).join(', ')}`);
    if(value===l.record)return {unchanged:true};
    s.linked=newLink(String(value),s.fixtures,++s.seq);await reread(s,c,capabilities,'new link');return;
   }
   case 'outcomes':{const v=tagValues(value,'outcome') as ClosedOutcome[];if(v.length)p.outcomes=v;else delete p.outcomes;break;}
   case 'cancel':{const v=tagValues(value,'when') as CancelWhen[];if(v.length)p.cancelWhen=v;else delete p.cancelWhen;break;}
   case 'due':{if(!value||value===NONE)delete p.due;else p.due={date:String(value),...(p.due?.daysBefore!==undefined?{daysBefore:p.due.daysBefore}:{})};break;}
   case 'days':{
    const n=typeof value==='number'?value:value===null||value===''?0:Number(String(value).trim());
    if(!Number.isInteger(n)||n<0||n>366)throw new InvalidInput('Days before takes a whole number from 0 to 366');
    if(!p.due)throw new InvalidInput('Pick a date for Due from first');
    p.due={date:p.due.date,...(n?{daysBefore:n}:{})};break;
   }
   case 'condition':{if(value&&value!==NONE)p.condition=String(value);else delete p.condition;break;}
   case 'mirror':{if(value===true)p.mirror=true;else delete p.mirror;break;}
   default:return false;
  }
  const problem=linkPolicyProblem(p);
  if(problem)throw new InvalidInput(`Link policy: ${problem}`);
  l.policy=p;
  // Changing the policy is the person's choice: reconcile at once with the new rules.
  await reread(s,c,capabilities,'policy changed');
  return;
 }
 if(form==='linked-item'){
  if(field==='outcome'){
   if(!(['open',...CLOSED_OUTCOMES] as string[]).includes(value))throw new InvalidInput('Outcome takes open, succeeded, failed or canceled');
   if(value===l.item.outcome)return {unchanged:true};
   l.item.outcome=value;l.manual.outcome=true;log(l,s,'hand','By hand',`Set to ${OUTCOME_LABEL[value as ItemOutcome]}`);return;
  }
  if(field==='due'){
   const v=value===null?'':String(value).slice(0,10);
   if(v&&!LOCAL_DATE.test(v))throw new InvalidInput('Due takes a date, YYYY-MM-DD');
   if(v===(l.item.due??''))return {unchanged:true};
   if(v)l.item.due=v;else delete l.item.due;
   l.manual.due=true;log(l,s,'hand','By hand',v?`Due date set to ${v}`:'Due date cleared');return;
  }
  return false;
 }
 return 'unknown';
}

// ── the page ────────────────────────────────────────────────────────────

const action=(id:string,label:string,extra:Partial<Action>={}):Action=>({id,label,...extra});
type DetailItem=Extract<Node,{type:'details'}>['items'][number];
const STATE_TONE:Record<string,'success'|'danger'|'muted'|'warning'|'info'|undefined>={open:'info',succeeded:'success',failed:'danger',canceled:'muted',upcoming:'info',active:'success',ended:'muted'};
/** The State column: status, phase or condition, as a tag. */
function stateCell(f:Fixture,facets:unknown):Row['cells'][string]{
 if(f.kind==='broken')return {text:'invalid facets',tone:'danger',dot:'red'};
 const x=facets as RecordFacets;
 if(x.status)return {text:x.status.state,dot:{color:STATE_TONE[x.status.state]==='muted'?'slate':STATE_TONE[x.status.state]??'muted',label:'status'},sub:x.status.reason};
 if(x.phase)return {text:x.phase.state,dot:{color:STATE_TONE[x.phase.state]==='muted'?'slate':STATE_TONE[x.phase.state]??'muted',label:'phase'},sub:x.phase.reason};
 const cond=x.conditions?.[0];
 if(cond)return {text:`${cond.label}: ${cond.on===true?'on':cond.on===false?'off':'unknown'}`,dot:{color:cond.on===true?'warning':cond.on===false?'success':'slate',label:'condition'},sub:cond.reason};
 return {text:'dates only',tone:'muted'};
}
/** The Date column: the record's first date, typed (`ui.typed-values` formats it by the person's region), and what kind it is. */
function dateCell(facets:unknown,today:string):Row['cells'][string]{
 const d=(facets as RecordFacets).dates?.[0];
 if(!d||facetsProblem(facets))return null;
 return {text:typed.date(d.repeats?recordDateOn(d,today):d.date),sub:d.repeats?`${d.label} · yearly`:d.label};
}
const json=(v:unknown)=>`\`\`\`json\n${JSON.stringify(v,null,1)}\n\`\`\``;
function facetDetails(f:Fixture,facets:unknown,today:string):DetailItem[]{
 const x=facets as RecordFacets,items:DetailItem[]=[];
 if(x.summary)items.push({label:'summary',value:x.summary});
 if(x.status)items.push({label:'status',value:`${x.status.state}${x.status.reason?` · ${x.status.reason}`:''}${x.status.since?` · since ${x.status.since}`:''}`,tone:STATE_TONE[x.status.state]});
 if(x.phase)items.push({label:'phase',value:`${x.phase.state} · ${x.phase.starts??'?'} → ${x.phase.ends??'?'}${x.phase.reason?` · ${x.phase.reason}`:''}`,tone:STATE_TONE[x.phase.state]});
 for(const d of x.dates??[])items.push({label:`dates · ${d.id}`,value:d.repeats?typed.text`${d.label} (${d.kind}), yearly from ${typed.date(d.date)}: next ${typed.date(recordDateOn(d,today))}`:typed.text`${d.label} (${d.kind}): ${typed.date(d.date)}`});
 for(const c of x.conditions??[])items.push({label:`conditions · ${c.id}`,value:`${c.label}: ${c.on}${c.reason?` · ${c.reason}`:''}`,tone:c.on===true?'warning':undefined});
 if(x.progress)items.push({label:'progress',value:x.progress.text??`${x.progress.value} of ${x.progress.target}`});
 items.push({label:'existence',value:f.existence==='deleted'?'deleted · records.get answers null':x.existence??'active (left out)',tone:f.existence==='active'?undefined:'warning'});
 return items;
}
function facetPane(s:RecordsState,f:Fixture):Node[]{
 const answer=recordAnswer(s,f.id),facets=facetsOf(f,s.today,s.prefs),problem=facetsProblem(facets);
 return [
  {type:'card',id:`facet-card-${f.id}`,title:f.title,description:`records.get({ id: "${f.id}" })`,children:[
   ...(problem?[{type:'text' as const,text:`facetsProblem: ${problem}`,tone:'danger' as const,mono:true},{type:'text' as const,text:'A consumer checks facets before reconciling and skips a record whose facets are invalid: link the Linked item to this record to see it.',tone:'muted' as const}]:[{type:'details' as const,items:facetDetails(f,facets,s.today)}]),
   {type:'markdown',text:answer?json(answer):'`null`: deleted records aren’t there. A consumer reconciles this as `{ existence: "deleted" }`.'},
  ]},
 ];
}
function facetsTable(s:RecordsState):Node{
 const rows:Row[]=s.fixtures.map(f=>{
  const facets=facetsOf(f,s.today,s.prefs),deleted=f.existence==='deleted';
  return {id:f.id,
   cells:{
    record:{text:f.title,sub:deleted?'Deleted: records.get answers null':(facets as RecordFacets).summary,style:deleted||f.existence==='archived'?{color:'muted'}:undefined,...(deleted?{tags:[{text:'deleted',color:'danger' as const}]}:f.existence==='archived'?{tags:[{text:'archived',color:'slate' as const}]}:{})},
    state:deleted?null:stateCell(f,facets),
    date:deleted?null:dateCell(facets,s.today),
   },
   actions:FACET_MOVES.filter(id=>offered(f,id)),
   pane:lazyPane(()=>facetPane(s,f)),
  };
 });
 return {type:'table',id:'facet-records',
  columns:[{key:'record',title:'Record',grow:true,minWidth:180},{key:'state',title:'State',width:170,priority:1},{key:'date',title:'Date',width:130,priority:2}],
  rows,
  actions:FACET_MOVES.map(id=>{const m=MOVES[id]!;return action(id,m.label,{icon:m.icon,group:m.group,...m.extra});}),
  empty:{title:'No records',description:'Restore fixtures puts them back.',icon:'database'},
 };
}

const select=(id:string,label:string,value:string,options:{value:string,label:string}[],description?:string)=>({type:'select' as const,id,label,value,options,...(description?{description}:{})});
function policyForm(s:RecordsState,typedValues:boolean):Node{
 const l=s.linked,facets=facetsOf(s.fixtures.find(f=>f.id===l.record)!,s.today,s.prefs) as RecordFacets;
 const dates=facetsProblem(facets)?[]:facets.dates??[],conditions=facetsProblem(facets)?[]:facets.conditions??[];
 const p=l.policy,days=p.due?.daysBefore??0;
 // A due rule or condition the record doesn't have (anymore) still shows, so the policy reads as it is.
 const dateOptions=[{value:NONE,label:'No due date'},...dates.map(d=>({value:d.id,label:d.label.toLowerCase()===d.id?d.label:`${d.label} (${d.id})`})),...(p.due&&!dates.some(d=>d.id===p.due!.date)?[{value:p.due.date,label:`${p.due.date} (not on this record)`}]:[])];
 const condOptions=[{value:NONE,label:'None'},...conditions.map(c=>({value:c.id,label:c.label})),...(p.condition&&!conditions.some(c=>c.id===p.condition)?[{value:p.condition,label:`${p.condition} (not on this record)`}]:[])];
 return {type:'form',id:'link-policy',fields:[
  select('record','Linked record',l.record,s.fixtures.map(f=>({value:f.id,label:f.title})),'Linking another record starts a new link: a fresh item, its policy and an empty LinkMemory.'),
  {type:'tags',id:'outcomes',label:'Follow outcomes',value:(p.outcomes??[]).map(v=>({key:'outcome',value:v})),keys:[{key:'outcome',label:'Outcome',color:'green',values:[...CLOSED_OUTCOMES],multiple:true}],description:'outcomes: when the record’s status is one of these, the item takes the same outcome.'},
  {type:'tags',id:'cancel',label:'Cancel when',value:(p.cancelWhen??[]).map(v=>({key:'when',value:v})),keys:[{key:'when',label:'When',color:'slate',values:[...CANCEL_WHEN],multiple:true}],description:'cancelWhen: drop the item when the record is archived, deleted or its phase ended.'},
  select('due','Due from',p.due?.date??NONE,dateOptions,'due.date: the item’s due date follows this date of the record, while nobody changes it by hand.'),
  typedValues
   ?{type:'number',id:'days',label:'Days before',value:days,decimals:0,unit:'days',min:0,max:366,description:'due.daysBefore: 0 to 366 days earlier than the record’s date.'}
   :{type:'text',id:'days',label:'Days before',value:String(days),placeholder:'0 to 366',description:'due.daysBefore: 0 to 366. A plain-text field: number fields need ui.typed-values (ToolBelt 0.49.0).'},
  select('condition','Open while',p.condition??NONE,condOptions,'condition: the item is open while this condition is on and is done when it turns off.'),
  {type:'switch',id:'mirror',label:'Reopen when it opens again (mirror)',value:!!p.mirror,description:'mirror: when what closed the item goes away, reopen it, if the policy closed it and nobody changed it since.'},
 ]};
}
function itemForm(l:LinkedState):Node{
 return {type:'form',id:'linked-item',title:'Change it by hand',description:'A change here is the person’s: the policy leaves it alone and says so in a note where it would have acted.',fields:[
  select('outcome','Outcome',l.item.outcome,(['open',...CLOSED_OUTCOMES] as ItemOutcome[]).map(o=>({value:o,label:OUTCOME_LABEL[o]}))),
  {type:'datetime',id:'due',label:'Due',value:l.item.due??'',placeholder:'No due date'},
 ]};
}
const ENTRY_ICON:Record<Entry['kind'],string>={auto:'sparkles',note:'info',hand:'hand',read:'link-2'};
function timeline(l:LinkedState,capabilities:readonly string[]):Node{
 const empty={title:'Nothing yet',description:'Move the linked record on the Facets card above, or change the item by hand.',icon:'history'};
 if(capabilities.includes('ui.timeline'))return {type:'timeline',id:'linked-timeline',entries:l.entries.map((e):TimelineEntry=>({id:`entry-${e.seq}`,at:e.at,title:e.title,text:e.text,author:e.kind==='hand'?'you':e.kind==='read'?undefined:'link policy'})),empty};
 return {type:'list',id:'linked-timeline',items:l.entries.map(e=>({id:`entry-${e.seq}`,title:e.text,subtitle:e.title,icon:ENTRY_ICON[e.kind],metaAt:e.at})),empty};
}
function memoryDetails(m:LinkMemory):Node[]{
 const keys:(keyof LinkMemory)[]=['wanted','applied','cause','dueRule','due','deadline'];
 const explain:Record<keyof LinkMemory,string>={wanted:'what the record and policy asked for when last reconciled',applied:'the outcome the policy gave the item, while it still has it',cause:'the rule that asked for it',dueRule:'the due rule the dates belong to',due:'the due date the policy gave the item, while it still has it',deadline:'the record’s date less the days before, when last read'};
 const set=keys.filter(k=>m[k]!==undefined);
 return [
  set.length?{type:'details',items:set.map(k=>({label:k,value:`${String(m[k])} · ${explain[k]}`,mono:true}))}:{type:'text',text:'Empty ({}): the policy hasn’t done or seen anything yet.',tone:'muted'},
  {type:'text',text:jsonLines('memory',m),mono:true,tone:'muted'},
 ];
}

/** A flat object as `name = {` and one key per line, so a narrow screen wraps it between keys rather than cutting it off. */
export function jsonLines(name:string,o:object):string{
 const e=Object.entries(o);
 return e.length?`${name} = {\n${e.map(([k,v],i)=>`  ${JSON.stringify(k)}: ${JSON.stringify(v)}${i<e.length-1?',':''}`).join('\n')}\n}`:`${name} = {}`;
}

/** The Records screen's content; `screen()` adds the shared page parts. */
export function recordsPage(s:RecordsState,capabilities:readonly string[]):Pick<Extract<Node,{type:'page'}>,'summary'|'children'>{
 const services=capabilities.includes('services'),changes=services&&capabilities.includes('services.changes'),typedValues=capabilities.includes('ui.typed-values');
 const l=s.linked,f=s.fixtures.find(x=>x.id===l.record)!;
 const due=l.item.due;
 const itemStats:Extract<Node,{type:'stats'}>['items']=[
  {label:'Outcome',value:OUTCOME_LABEL[l.item.outcome],hint:l.manual.outcome?'set by hand':l.memory.applied?`set by the policy (${l.memory.cause})`:l.item.outcome,tone:OUTCOME_TONE[l.item.outcome]==='default'?undefined:OUTCOME_TONE[l.item.outcome]},
  {label:'Due',value:due?typed.date(due):'None',hint:due?(l.manual.due?'set by hand':l.item.outcome!=='open'&&l.policy.due?'kept while it’s closed':l.memory.due===due?'follows the record':'kept'):l.policy.due?'none from the record':'no due rule',tone:due&&due<s.today&&l.item.outcome==='open'?'danger':undefined},
 ];
 const itemDetails:DetailItem[]=[
  {label:'Linked to',value:`${f.title} · records.get("${f.id}")`},
  {label:'Item',value:LINKS[f.kind].item},
  {label:'Last read',value:l.lastRead?`${l.lastRead.how}: ${l.lastRead.result}`:'Not read yet: press Re-read.',tone:l.lastRead?.tone},
  ...(l.missed?[{label:'Missed signals',value:`${l.missedCount} ignored since the last read. Re-read reconciles with the record as it is now, so it lands where following every signal would have.`,tone:'warning' as const}]:[]),
 ];
 const signal=s.lastSignal;
 return {
  summary:`${LINKS[f.kind].item}: ${OUTCOME_LABEL[l.item.outcome]}`,
  children:[
   {type:'card',id:'records-about',title:'Record facets: one vocabulary for the state of records',tone:'info',
    description:'A provider puts facets on the records its service answers with (status, phase, dates, conditions, progress, existence, summary), so another plugin can react without knowing it. A consumer keeps a link policy on its own link to a record and runs the SDK’s pure reconcile to decide what its item becomes.',
    children:[{type:'details',items:[
     {label:'Provides',value:'records 1.0.0 · get({ id }) answers { id, title, facets }, or null once deleted; list() every record still there'},
     {label:'Uses',value:'records 1.0, its own (no permission needed), in the Linked item card'},
     {label:'Capability',value:'None of their own: facets are a shape in service answers and reconcile works on any host. Change signals (services.changes) tell the consumer when to read again.'},
    ]},
    ...(services?[]:[{type:'text' as const,text:`Services need ToolBelt ${SERVICES_HOST} or newer. On this ToolBelt the Linked item card reads the fixtures directly; reconcile works the same.`,tone:'muted' as const}])]},
   {type:'card',id:'facets',title:'Facets',
    description:'What records.get answers, computed from each record now. Each row’s menu moves the record between states (any status to any status), and SDK Explorer notifies records’ consumers with its id. Select a row for its facets and the whole answer.',
    actions:[action('facets-reset','Restore fixtures',{icon:'rotate-ccw'})],
    children:[
     facetsTable(s),
     {type:'text',text:signal?`Last change signal: records { ids: [${signal.id==='all'?'':`"${signal.id}"`}] }${signal.id==='all'?' (anything changed)':''} · ${signal.sent?'sent':`not sent: change signals need ToolBelt ${CHANGES_HOST}; press Re-read below`}`:changes?'Each move notifies records’ consumers (ctx.services.notify) with the record’s id.':`Change signals need ToolBelt ${CHANGES_HOST} or newer: after a move, press Re-read below.`,tone:signal&&!signal.sent?'warning':'muted'},
    ]},
   {type:'card',id:'linked',title:'Linked item',
    description:'SDK Explorer’s own item, linked to one record as a task would be to a payment. On every change signal for the record, each Re-read and each policy change it reads the record and calls reconcile(facets, policy, memory, item), applying what it returns.',
    actions:[action('linked-reread','Re-read',{icon:'refresh-cw',primary:true}),action('linked-missed','Missed signals',{checked:l.missed}),action('linked-reset','Start over',{icon:'rotate-ccw'})],
    children:[
     {type:'stats',items:itemStats},
     {type:'details',items:itemDetails},
     itemForm(l),
    ]},
   {type:'card',id:'linked-history',title:'Reason lines and notes',
    description:'Every automatic change carries a reason line naming the change, the record, the provider and its reason. Notes say what the policy didn’t do and why: once per new state of the record. Newest first.',
    children:[timeline(l,capabilities)]},
   {type:'card',id:'link-policy-card',title:'Link policy',
    description:'Held on the link and yours to edit. Every rule is optional; an empty policy does nothing. The item reconciles at once with a changed policy.',
    children:[policyForm(s,typedValues)]},
   {type:'card',id:'linked-memory',title:'Stored LinkMemory',
    description:'Kept beside the link and passed back to the next reconcile unchanged: it is how the policy only undoes what it did itself.',
    children:memoryDetails(l.memory)},
  ],
 };
}
