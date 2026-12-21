// Tables for ToolBelt 0.50.0's phone layouts, with typed values (the SDK formats them for hosts
// without `ui.typed-values`, and the newer date styles for hosts without `ui.date-styles`):
// - The Tables tab's Bills table: Due folds onto the row's second line when the table hides it for
//   width (`Column.fold`; older hosts drop it with its column), groups have long labels and a total
//   (on a narrow table ToolBelt puts the total beside or under the label), rows carry three to five
//   `stats`, and the Water row has only stats, which the drawer shows (older hosts say "No details").
//   Mobile phone is overdue: its Due cell is red (`tone: "danger"`), and ToolBelt 0.51.0 keeps the
//   color when Due folds (older hosts draw the folded value uncolored). Its drawer (`Row.pane`) has
//   sections whose buttons carry their labels (`showLabel`, `ui.section-button-label`, optional): Pay
//   now (`primary`, filled) and Remind me (outlined), short enough to stay beside their titles on a
//   phone, and Pay by bank transfer instead, long enough to move under its title there. Older hosts
//   draw the icons alone.
//   No row has an expand arrow, an unread dot or a `Row.dot`, so on a phone ToolBelt 0.51.0 starts the
//   rows at the edge, where the queue above keeps the room for its unread dots.
// - The Gallery's ledger card: a table in a card with no growing column. ToolBelt lets its wordiest
//   text column without a set width (Payee) fill the card; older hosts leave room after the last
//   column. On a phone Category drops and Date folds under the payee, so Amount stays.
import {InvalidInput,localToday,typed,type Action,type Context,type EventResult,type Node,type Row} from '@toolbelt/sdk';
import {addDays} from './records';

type Bill={id:string,name:string,account:string,minor:number,in:number,last:number,plan?:string,year?:number,only?:boolean};
/** The overdue bill, whose drawer has the labelled section buttons. */
export const OVERDUE='bill-phone';
/** Bills, due `in` days from today (negative: overdue); `last` is the last payment, in minor units. */
export const BILLS:{id:string,label:string,rows:Bill[]}[]=[
 {id:'overdue',label:'Overdue, a late fee is added after five days',rows:[
  {id:OVERDUE,name:'Mobile phone',account:'Checking ••4021',minor:3500,in:-3,last:3500},
 ]},
 {id:'week',label:'Due this week, before the next paycheck lands',rows:[
  {id:'bill-power',name:'Electricity',account:'Checking ••4021',minor:8437,in:2,last:9120},
  {id:'bill-net',name:'Internet',account:'Checking ••4021',minor:4999,in:4,last:4999,plan:'Fiber 500'},
 ]},
 {id:'later',label:'Later this month, after the paycheck',rows:[
  {id:'bill-rent',name:'Rent',account:'Savings ••7730',minor:120000,in:12,last:120000,plan:'12-month lease',year:1320000},
  {id:'bill-water',name:'Water',account:'Checking ••4021',minor:3210,in:19,last:2980,only:true},
 ]},
];
const EUR='EUR';
/** A fixture account number for Pay by bank transfer instead; nothing is paid. */
export const IBAN='DE89 3704 0044 0532 0130 00';

/** What the person did to the overdue bill. Fixtures only: nothing is paid or scheduled. */
export type BillsState={paid:boolean,reminded:boolean};
export const initialBills=():BillsState=>({paid:false,reminded:false});

/** A bill's figures: three (Water, Electricity), four with a plan (Internet), five with the year's total (Rent). */
function stats(b:Bill,due:string,late=false):NonNullable<Row['stats']>{
 return [
  {label:'Amount',value:typed.money(b.minor,EUR)},
  {label:'Due',value:typed.date(due,'weekday'),...(late?{tone:'danger' as const}:{})},
  {label:'Last paid',value:typed.money(b.last,EUR)},
  ...(b.plan?[{label:'Plan',value:b.plan}]:[]),
  ...(b.year?[{label:'This year',value:typed.money(b.year,EUR)}]:[]),
 ];
}

/**
 * The overdue bill's drawer: its figures, then sections (cards in a pane) whose buttons write their
 * labels with `ui.section-button-label`. Pay now is Payment's main action (`primary`, a small filled
 * button); Remind me is outlined. Both are short, so they stay beside their titles on a phone; Pay by
 * bank transfer instead is long, so there it moves under its section's title. Every action has an
 * icon: older hosts draw that alone, with the label as a tooltip.
 */
function overduePane(b:Bill,due:string,s:BillsState,capabilities:readonly string[]):Node[]{
 const labelled=capabilities.includes('ui.section-button-label');
 const button=(id:string,label:string,icon:string,extra:Partial<Action>={}):Action=>({id,label,icon,showLabel:true,...extra});
 return [
  {type:'stats',items:stats(b,due,!s.paid).map(x=>({label:x.label,value:x.value,...(x.tone?{tone:x.tone}:{})}))},
  {type:'card',id:'bill-payment',title:'Payment',
   description:s.paid?'Paid today':`${-b.in} days overdue`,descriptionTone:s.paid?'success':'danger',
   actions:[s.paid?button('bill-unpay','Mark unpaid','rotate-ccw'):button('bill-pay','Pay now','credit-card',{primary:true})],
   children:[
    {type:'details',items:[{label:'From',value:b.account,mono:true},{label:'Due',value:typed.date(due,'long')}]},
    {type:'text',tone:'muted',text:labelled
     ?`showLabel writes the label beside the icon (ui.section-button-label, ToolBelt 0.51.0). ${s.paid?'Without primary, Mark unpaid is outlined. Nothing was paid.':'With primary, Pay now is the section’s main action, a small filled button. Nothing is paid.'}`
     :'This ToolBelt lacks ui.section-button-label (0.51.0), so these buttons show their icons alone, with the label as a tooltip.'},
   ]},
  ...(s.paid?[]:[{type:'card' as const,id:'bill-reminder',title:'Reminder',
   description:s.reminded?'Tomorrow':'None set',...(s.reminded?{descriptionTone:'info' as const}:{}),
   actions:[s.reminded?button('bill-remind','Cancel reminder','bell-off'):button('bill-remind','Remind me','bell')],
   children:[{type:'text' as const,tone:'muted' as const,text:'Outlined: showLabel without primary. Nothing is scheduled.'}]}]),
  {type:'card',id:'bill-other',title:'Other ways',
   actions:[button('bill-transfer','Pay by bank transfer instead','landmark')],
   children:[
    {type:'text',tone:'muted',text:'A long label: when the title side would get narrower than 12 rem, as on a phone, the button moves under the title, at the right. It copies a fixture account number.'},
    {type:'text',tone:'muted',text:'This table has no expand arrows or unread dots, so on a phone its rows start at the edge; the queue above keeps room for its unread dots.'},
   ]},
 ];
}

/** The Tables tab's Bills table. `today` dates the fixtures (the person's, `ctx.today()`). */
export function billsTable(today:string=localToday(),s:BillsState=initialBills(),capabilities:readonly string[]=[]):Node{
 const rows:Row[]=BILLS.flatMap(g=>{
  const shown=g.id==='overdue'&&s.paid?'Overdue last week, paid today: nothing left to pay':g.label;
  const total=g.rows.reduce((a,b)=>a+b.minor,0);
  return g.rows.map(b=>{
   const due=addDays(today,b.in),late=b.in<0&&!s.paid;
   // An overdue date is red, and stays red when Due folds under the name (ToolBelt 0.51.0).
   const dueCell=late?{text:typed.date(due,'day'),tone:'danger' as const}:typed.date(due,'day');
   // A late fee is added five days after the due date.
   const sub=b.id===OVERDUE?(s.paid?'Paid today':`Late fee in ${5+b.in} days`):b.only?'Figures only':`${stats(b,due).length} figures`;
   return {id:b.id,group:[{id:g.id,label:shown,summary:{label:'Total',value:typed.money(total,EUR),column:'amount'}}],
    cells:{name:{text:b.name,sub},due:dueCell,account:{text:b.account,mono:true},amount:typed.money(b.minor,EUR)},
    ...(b.id===OVERDUE?{pane:overduePane(b,due,s,capabilities)}
     :{stats:stats(b,due),...(b.only?{}:{details:[{label:'Account',value:b.account,mono:true},{label:'Due',value:typed.date(due,'long')}]})})};
  });
 });
 return {type:'table',id:'bills',
  columns:[
   {key:'name',title:'Bill',grow:true,minWidth:160},
   // Narrow tables drop the highest priority first (a column without one ranks by its position):
   // Account, then Due, which folds under the bill's name in its cell's tone; Amount stays.
   {key:'due',title:'Due',width:110,priority:2,fold:true},
   {key:'account',title:'Account',width:150,priority:3},
   {key:'amount',title:'Amount',align:'right',width:120,priority:0},
  ],
  rows,empty:{title:'No bills',icon:'receipt'}};
}

type Effects=Pick<Context,'toast'|'copy'>;
/** The overdue bill's drawer buttons. Each needs the overdue bill as its row. */
export function billsEvent(s:BillsState,name:string,payload:any,c:Effects):EventResult|'unknown'{
 if(!['bill-pay','bill-unpay','bill-remind','bill-transfer'].includes(name))return 'unknown';
 if(payload?.rowId!==OVERDUE)throw new InvalidInput('Only Mobile phone, the overdue bill, takes these buttons');
 switch(name){
  case'bill-pay':if(s.paid)return false;s.paid=true;s.reminded=false;c.toast('Mobile phone marked paid. A fixture: nothing was paid.','success');return;
  case'bill-unpay':if(!s.paid)return false;s.paid=false;return;
  // Remind me and Cancel reminder: one action that toggles. A paid bill has no reminder.
  case'bill-remind':if(s.paid)return false;s.reminded=!s.reminded;if(s.reminded)c.toast('Reminder set for tomorrow. A fixture: nothing is scheduled.');return;
  case'bill-transfer':c.copy(IBAN);c.toast('Copied a fixture account number. Nothing was paid.');return;
 }
 return 'unknown';
}

type Entry={id:string,/** Days before today. */ago:number,payee:string,category:string,minor:number};
export const LEDGER:Entry[]=[
 {id:'led-1',ago:19,payee:'Northwind Energy Cooperative, December statement',category:'Utilities',minor:-8437},
 {id:'led-2',ago:18,payee:'Salary',category:'Income',minor:320000},
 {id:'led-3',ago:16,payee:'Wide World Groceries',category:'Groceries',minor:-6215},
 {id:'led-4',ago:13,payee:'Tailspin Rentals, January rent for the studio on Elm Street',category:'Housing',minor:-120000},
];
/** A ledger in a card: no column grows, so ToolBelt 0.50.0 grows its wordiest text column without a set width (Payee). */
export function ledgerCard(today:string=localToday()):Node{
 return {type:'card',id:'ledger',title:'A table in a card',
  description:'No column grows: ToolBelt lets the wordiest text column without a set width, Payee, fill the card instead of leaving a gap. On a phone Category drops and Date goes under the payee, so Amount stays.',
  children:[{type:'table',id:'ledger-table',
   // The first column never drops, so Payee leads. A phone drops Category, then Date, which folds
   // under the payee; Payee (grown) and Amount stay.
   columns:[{key:'payee',title:'Payee'},{key:'date',title:'Date',width:90,priority:2,fold:true},{key:'category',title:'Category',width:120,priority:3},{key:'amount',title:'Amount',align:'right',width:120,priority:0}],
   rows:LEDGER.map(e=>({id:e.id,cells:{date:typed.date(addDays(today,-e.ago),'day'),payee:e.payee,category:e.category,amount:e.minor>0?{text:typed.money(e.minor,EUR),tone:'success' as const}:typed.money(e.minor,EUR)}})),
   empty:{title:'No entries',icon:'notebook'}}]};
}
