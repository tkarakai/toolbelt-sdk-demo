// Tables for ToolBelt 0.50.0's phone layouts, with typed values (the SDK formats them for hosts
// without `ui.typed-values`, and the newer date styles for hosts without `ui.date-styles`):
// - The Tables tab's Bills table: Due folds onto the row's second line when the table hides it for
//   width (`Column.fold`; older hosts drop it with its column), groups have long labels and a total
//   (on a narrow table ToolBelt puts the total beside or under the label), rows carry three to five
//   `stats`, and the Water row has only stats, which the drawer shows (older hosts say "No details").
// - The Gallery's ledger card: a table in a card with no growing column. ToolBelt lets its wordiest
//   text column without a set width (Payee) fill the card; older hosts leave room after the last
//   column. On a phone Category drops and Date folds under the payee, so Amount stays.
import {localToday,typed,type Node,type Row} from '@toolbelt/sdk';
import {addDays} from './records';

type Bill={id:string,name:string,account:string,minor:number,in:number,last:number,plan?:string,year?:number,only?:boolean};
/** Bills, due `in` days from today; `last` is the last payment, in minor units. */
export const BILLS:{id:string,label:string,rows:Bill[]}[]=[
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

/** A bill's figures: three (Water, Electricity), four with a plan (Internet), five with the year's total (Rent). */
function stats(b:Bill,due:string):NonNullable<Row['stats']>{
 return [
  {label:'Amount',value:typed.money(b.minor,EUR)},
  {label:'Due',value:typed.date(due,'weekday')},
  {label:'Last paid',value:typed.money(b.last,EUR)},
  ...(b.plan?[{label:'Plan',value:b.plan}]:[]),
  ...(b.year?[{label:'This year',value:typed.money(b.year,EUR)}]:[]),
 ];
}

/** The Tables tab's Bills table. `today` dates the fixtures (the person's, `ctx.today()`). */
export function billsTable(today:string=localToday()):Node{
 const rows:Row[]=BILLS.flatMap(g=>{
  const total=g.rows.reduce((a,b)=>a+b.minor,0);
  return g.rows.map(b=>{
   const due=addDays(today,b.in);
   return {id:b.id,group:[{id:g.id,label:g.label,summary:{label:'Total',value:typed.money(total,EUR),column:'amount'}}],
    cells:{name:{text:b.name,sub:b.only?'Figures only':`${stats(b,due).length} figures`},due:typed.date(due,'day'),account:{text:b.account,mono:true},amount:typed.money(b.minor,EUR)},
    stats:stats(b,due),
    ...(b.only?{}:{details:[{label:'Account',value:b.account,mono:true},{label:'Due',value:typed.date(due,'long')}]})};
  });
 });
 return {type:'table',id:'bills',
  columns:[
   {key:'name',title:'Bill',grow:true,minWidth:160},
   // Narrow tables drop the highest priority first (a column without one ranks by its position):
   // Account, then Due, which folds under the bill's name; Amount stays.
   {key:'due',title:'Due',width:110,priority:2,fold:true},
   {key:'account',title:'Account',width:150,priority:3},
   {key:'amount',title:'Amount',align:'right',width:120,priority:0},
  ],
  rows,empty:{title:'No bills',icon:'receipt'}};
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
