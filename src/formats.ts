// The Formats tab: Language & region (SDK 0.38.0, ToolBelt 0.49.0). ToolBelt owns the person's
// language and region preferences and formats amounts, dates, numbers and quantities in one place.
//
// With `ui.typed-values` (optional) the screen puts typed values where it shows text: money in
// several currencies (a negative amount, yen without decimals, the dinar's three), dates in each
// style, date-times, numbers with fixed decimals, quantities converted to the person's measurement
// system or `fixed`, and one composite `typed.text`. ToolBelt formats them and redraws every screen
// when a preference changes, without asking SDK Explorer. Without the capability the SDK formats
// them by `ctx.preferences` before sending, so the same screen arrives as text.
//
// With `preferences` (optional) SDK Explorer reads `ctx.preferences` and hears changes in
// `onPreferences`: the screen shows them, and the formatted line it sends (when asked) is written
// with `formatMoney` and `formatDateTime`, so it is sent again with the new preferences. Without it,
// `ctx.preferences` is US English at the process's time zone and `onPreferences` never runs.
//
// The form has a money field (with other currencies to pick) and a number field (decimals, unit,
// min, max); a toast says what SDK Explorer received. Older hosts get text fields it reads itself
// with `parseMoney` and `parseNumber` by `ctx.preferences`.
import {DEFAULT_PREFERENCES,InvalidInput,currencyOf,formatDateTime,formatDay,formatMoney,formatMonth,formatMonthDay,formatNumber,formatStamp,formatTimeOfDay,formatTree,formatWeekdayDate,localDateParts,parseMoney,parseNumber,plainTyped,regionOf,typed,type Context,type EventResult,type Field,type Line,type Money,type Node,type Preferences,type Row,type TypedValue} from '@toolbelt/sdk';
import {jsonLines} from './records';

/** The ToolBelt that ships preferences, typed values and money and number fields. */
export const FORMATS_HOST='0.49.0';
/** The money field's currency and the others it offers. */
export const FIELD_CURRENCY='EUR',FIELD_CURRENCIES=['EUR','USD','GBP','JPY','HUF','KWD'];
/** The number field's bounds. */
export const DISTANCE={decimals:1,unit:'km',min:0,max:1000};
/** How many received values the form lists. */
export const RECEIVED_LOG=4;

export type Received={seq:number,at:number,field:string,value:unknown,shown:string};
export type FormatsState={
 /** What `ctx.preferences` said last (start, then each `onPreferences`). */
 prefs:Preferences,
 /** How many times `onPreferences` ran. */
 told:number,
 /** Whether the formatted line is out, and what it said last. */
 lineOn:boolean,
 line?:{text:string,at:number,sends:number},
 amount:Money|null,
 /** The money field's currency, kept beside an empty amount (the `field` event's `currency`, ToolBelt 0.50.0). */
 currency:string,
 distance:number|null,
 received:Received[],
 seq:number,
};
export const initialFormats=():FormatsState=>({prefs:{...DEFAULT_PREFERENCES},told:0,lineOn:false,amount:{minor:120000,currency:FIELD_CURRENCY},currency:FIELD_CURRENCY,distance:42.2,received:[],seq:0});

/** Fixed fixture moments and dates, so every tree is the same until something changes. */
const DAY=86_400_000,START=Date.now();
export const FIXTURE_DATE='2027-03-05',FIXTURE_AT=Date.UTC(2027,2,5,14,5);
/** The formatted line's rent and due time: three days after plugin start. */
export const RENT:Money={minor:120000,currency:'EUR'},RENT_DUE=START+3*DAY;

/** The formatted line (`ui.lines`), written by SDK Explorer with the SDK's format functions and the preferences now. */
export function formatLine(prefs:Preferences):Line{
 return {id:'fmt-rent',title:`Rent ${formatMoney(RENT,prefs)}`,reason:`Due ${formatDateTime(RENT_DUE,prefs)}`,urgency:'soon',at:RENT_DUE,tag:'Formats',screen:'formats',
  detail:{note:'Written by SDK Explorer with formatMoney and formatDateTime: lines are plain text, so onPreferences sends it again when your region changes.'}};
}
export const formatLines=(f:FormatsState):Line[]=>f.lineOn?[formatLine(f.prefs)]:[];

/** `onPreferences`: keeps the preferences for the screen and says whether the line has to go again. */
export function preferencesChanged(f:FormatsState,prefs:Preferences):boolean{f.prefs=prefs;f.told++;return f.lineOn;}
/** The line was (re)sent: what it said. */
export function lineSent(f:FormatsState){if(f.lineOn){const l=formatLine(f.prefs);f.line={text:`${l.title} · ${l.reason}`,at:Date.now(),sends:(f.line?.sends??0)+1};}}

type Effects=Pick<Context,'toast'|'preferences'>;
const isMoney=(v:unknown):v is Money=>!!v&&typeof v==='object'&&Number.isInteger((v as Money).minor)&&typeof (v as Money).currency==='string';
const received=(f:FormatsState,field:string,value:unknown,shown:string)=>{f.received=[{seq:++f.seq,at:Date.now(),field,value,shown},...f.received].slice(0,RECEIVED_LOG);};

/** The tab's events: the line switch and the form's fields. 'unknown' when the event isn't the tab's. */
export function formatsEvent(f:FormatsState,name:string,payload:any,c:Effects,capabilities:readonly string[]):EventResult|'unknown'{
 if(name==='formats-line'){
  if(!capabilities.includes('ui.lines'))throw new InvalidInput('Lines need ToolBelt 0.20.0 or newer (ui.lines)');
  f.lineOn=!f.lineOn;if(!f.lineOn)delete f.line;return;
 }
 if(name!=='field'||payload?.form!=='formats-form')return 'unknown';
 const {field,value}=payload,typedValues=capabilities.includes('ui.typed-values'),prefs=c.preferences;
 if(field==='amount'){
  let amount:Money|null;
  if(value===null||value===''){
   amount=null;
   // ToolBelt 0.50.0 sends the currency picked beside an empty amount: render it back to keep the pick.
   if(payload.currency!==undefined){
    if(typeof payload.currency!=='string'||!FIELD_CURRENCIES.includes(payload.currency))throw new InvalidInput(`Amount’s currency is one of ${FIELD_CURRENCIES.join(', ')}`);
    f.currency=payload.currency;
   }
  }
  else if(typedValues){
   // ToolBelt sends an exact value it already checked; the plugin checks it anyway, as untrusted input.
   if(!isMoney(value)||!FIELD_CURRENCIES.includes(value.currency))throw new InvalidInput(`Amount takes { minor, currency } in ${FIELD_CURRENCIES.join(', ')}`);
   amount={minor:value.minor,currency:value.currency};
  }else{
   // A plain-text field on an older host: SDK Explorer reads it by its own preferences.
   const minor=parseMoney(String(value),FIELD_CURRENCY,prefs);
   if(minor===null)throw new InvalidInput(`Can’t read “${value}” as an amount in ${FIELD_CURRENCY} (region ${prefs.region})`);
   amount={minor,currency:FIELD_CURRENCY};
  }
  f.amount=amount;if(amount)f.currency=amount.currency;
  const shown=amount?formatMoney(amount,prefs):`empty, ${f.currency} kept`;
  received(f,'Amount',amount,shown);
  c.toast(`Amount received: ${JSON.stringify(amount)} · ${shown}`);
  return {data:{amount}};
 }
 if(field==='distance'){
  let n:number|null;
  if(value===null||value==='')n=null;
  else if(typedValues){
   if(typeof value!=='number'||!Number.isFinite(value))throw new InvalidInput('Distance takes a number');
   n=value;
  }else{
   n=parseNumber(String(value),prefs,DISTANCE.decimals);
   if(n===null)throw new InvalidInput(`Can’t read “${value}” as a number (region ${prefs.region})`);
  }
  if(n!==null&&(n<DISTANCE.min||n>DISTANCE.max))throw new InvalidInput(`Distance takes ${DISTANCE.min} to ${DISTANCE.max} ${DISTANCE.unit}`);
  f.distance=n;
  const shown=n===null?'empty':`${formatNumber(n,prefs,DISTANCE.decimals)} ${DISTANCE.unit}`;
  received(f,'Distance',n,shown);
  c.toast(`Distance received: ${JSON.stringify(n)} · ${shown}`);
  return {data:{distance:n}};
 }
 return false;
}

// ── the page ────────────────────────────────────────────────────────────

type Payment={id:string,title:string,minor:number,currency:string,due:string,paid:number,note:string};
/** The typed values table's fixtures: euros, then other currencies (yen has no decimals, the dinar three). */
export const PAYMENTS:{group:string,rows:Payment[]}[]=[
 {group:'In euros',rows:[
  {id:'pay-rent',title:'Rent',minor:120000,currency:'EUR',due:'2027-03-01',paid:Date.UTC(2027,1,27,9,30),note:'A thousands separator and two decimals'},
  {id:'pay-power',title:'Electricity',minor:8437,currency:'EUR',due:'2027-03-12',paid:Date.UTC(2027,2,11,18,45),note:'Cents'},
  {id:'pay-refund',title:'Refund',minor:-4599,currency:'EUR',due:'2027-03-15',paid:Date.UTC(2027,2,15,7,5),note:'A negative amount'},
 ]},
 {group:'Other currencies',rows:[
  {id:'pay-train',title:'Train ticket',minor:12800,currency:'JPY',due:'2027-04-02',paid:Date.UTC(2027,3,1,23,50),note:'Yen has no minor unit: 12800 is ¥12,800'},
  {id:'pay-fee',title:'Exchange fee',minor:1250,currency:'KWD',due:'2027-04-09',paid:Date.UTC(2027,3,9,12,0),note:'The dinar has three decimals: 1250 is 1.250'},
  {id:'pay-groceries',title:'Groceries',minor:1834550,currency:'HUF',due:'2027-04-20',paid:Date.UTC(2027,3,20,16,20),note:'A code or symbol after the number in Hungary'},
  {id:'pay-salary',title:'Salary',minor:320000,currency:'GBP',due:'2027-04-28',paid:Date.UTC(2027,3,28,8,0),note:'Income'},
  {id:'pay-app',title:'App subscription',minor:999,currency:'USD',due:'2027-05-01',paid:Date.UTC(2027,4,1,0,15),note:'“$” at home, “US$” abroad'},
 ]},
];
const moneyOf=(p:Payment)=>typed.money(p.minor,p.currency);

function paymentsTable():Node{
 const rows:Row[]=PAYMENTS.flatMap(({group,rows})=>{
  const sum=rows.every(r=>r.currency==='EUR')?rows.reduce((a,r)=>a+r.minor,0):undefined;
  // A total where the currencies agree; elsewhere the last due date, as amounts in several currencies don't add up.
  const summary=sum!==undefined?{label:'Total',value:typed.money(sum,'EUR'),column:'amount'}:{label:'Last due',value:typed.date(rows.at(-1)!.due),column:'due'};
  return rows.map(p=>({id:p.id,group:[{id:group,label:group,summary}],
   cells:{
    item:{text:p.title,sub:typed.text`due ${typed.date(p.due,'short')}`},
    amount:{text:moneyOf(p),tone:p.minor<0?'success' as const:undefined},
    due:typed.date(p.due),
    paid:typed.dateTime(p.paid,'short'),
    plain:{text:plainTyped(moneyOf(p)),mono:true},
   },
   stats:[{label:'Amount',value:moneyOf(p)},{label:'Minor units',value:typed.number(p.minor,0)},{label:'Paid',value:typed.dateTime(p.paid,'short')}],
   details:[
    {label:'Amount',value:moneyOf(p)},
    {label:'Currency',value:`${p.currency} · ${currencyOf(p.currency)?.name} · ${currencyOf(p.currency)?.decimals} decimals`},
    {label:'Sent as',value:JSON.stringify(moneyOf(p)),mono:true},
    {label:'Due',value:typed.date(p.due,'long')},
    {label:'Paid',value:typed.dateTime(p.paid,'long')},
    {label:'Agents read',value:plainTyped(moneyOf(p)),mono:true},
    {label:'Why it’s here',value:p.note},
   ]}));
 });
 return {type:'table',id:'typed-payments',
  columns:[{key:'item',title:'Payment',grow:true,minWidth:170},{key:'amount',title:'Amount',align:'right',width:140},{key:'due',title:'Due',width:130,optional:true,priority:1},{key:'paid',title:'Paid',width:170,optional:true,priority:3},{key:'plain',title:'Plain form',width:130,optional:true,priority:2}],
  rows,
  empty:{title:'No payments',icon:'wallet'},
 };
}

const WEEKDAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const MEASUREMENT={metric:'Metric',us:'US (miles, °F)',uk:'UK (metric, with miles)'};

/** The examples the older-host card formats with `formatTree`, as the SDK does for such a host. */
const SAMPLES:{label:string,value:TypedValue}[]=[
 {label:'typed.money(120000, "EUR")',value:typed.money(120000,'EUR')},
 {label:'typed.date("2027-03-05", "long")',value:typed.date(FIXTURE_DATE,'long')},
 {label:'typed.quantity(5, "km")',value:typed.quantity(5,'km')},
];

function formFields(f:FormatsState,typedValues:boolean,prefs:Preferences):Field[]{
 if(typedValues)return [
  {type:'money',id:'amount',label:'Amount',value:f.amount,currency:f.amount?.currency??f.currency,currencies:FIELD_CURRENCIES,placeholder:'0.00',
   description:`A money field: type it as your region writes it, “(${formatNumber(1234.5,prefs,2)})” for a negative. ToolBelt sends { minor, currency } on leaving it or ↵. Pick another currency beside the amount, even an empty one: SDK Explorer keeps it (the field event’s currency).`},
  {type:'number',id:'distance',label:'Distance',value:f.distance,...DISTANCE,placeholder:'0.0',
   description:`A number field: one decimal, in ${DISTANCE.unit}, from ${DISTANCE.min} to ${DISTANCE.max}. Esc puts the value back; emptying it sends null.`},
 ];
 return [
  {type:'text',id:'amount',label:'Amount (EUR)',value:f.amount?formatMoney(f.amount,prefs):'',placeholder:'1,234.50',description:`Money fields need ui.typed-values (ToolBelt ${FORMATS_HOST}). A plain-text field SDK Explorer reads with parseMoney by region ${prefs.region}.`},
  {type:'text',id:'distance',label:'Distance (km)',value:f.distance===null?'':formatNumber(f.distance,prefs,DISTANCE.decimals),placeholder:'42.2',description:`Number fields need ui.typed-values. Read with parseNumber by region ${prefs.region}, ${DISTANCE.min} to ${DISTANCE.max}.`},
 ];
}

/** Moments the stamp examples show: earlier today, two days ago and 40 days ago, counted from plugin start. */
const STAMPS=[{label:'Earlier today',at:START-5*60_000},{label:'Two days ago',at:START-2*DAY},{label:'40 days ago',at:START-40*DAY}];
/**
 * Today in the person's time zone (`ctx.today()`, `preferences.timeZone`) and the SDK's date
 * formatters for text a plugin writes itself (lines, toasts, files). On screens, typed values are
 * better: ToolBelt formats those.
 */
function todayCard(today:string,p:Preferences):Node{
 const parts=localDateParts(today);
 return {type:'card',id:'formats-today',title:'Today, in your time zone',
  description:'ctx.today() counts today in the time zone you picked in Settings → Language & region, not the Mac’s. The SDK’s formatters write dates for text SDK Explorer sends itself.',
  children:[{type:'details',items:[
   {label:'Time zone',value:p.timeZone,mono:true},
   {label:'ctx.today()',value:today,mono:true},
   {label:'formatMonthDay(today)',value:formatMonthDay(today,p)},
   {label:'formatWeekdayDate(today)',value:formatWeekdayDate(today,p)},
   {label:'formatWeekdayDate(today, true)',value:formatWeekdayDate(today,p,true)},
   {label:'formatMonth(today)',value:parts?formatMonth(parts):today},
   {label:'formatTimeOfDay(9, 30)',value:formatTimeOfDay(9,30,p)},
   {label:'formatDay(40 days ago)',value:formatDay(START-40*DAY,p)},
   ...STAMPS.map(x=>({label:`formatStamp(${x.label.toLowerCase()})`,value:formatStamp(x.at,p)})),
  ]}]};
}

/** The Formats screen's content; `screen()` adds the shared page parts. */
export function formatsPage(f:FormatsState,capabilities:readonly string[],today:string):Pick<Extract<Node,{type:'page'}>,'summary'|'children'>{
 const typedValues=capabilities.includes('ui.typed-values'),dateStyles=capabilities.includes('ui.date-styles'),told=capabilities.includes('preferences'),lines=capabilities.includes('ui.lines'),p=f.prefs;
 return {
  summary:typed.text`Rent ${typed.money(RENT.minor,RENT.currency)} due ${typed.date(FIXTURE_DATE)}`,
  children:[
   {type:'card',id:'formats-about',title:'Formatted the way you read them',tone:'info',
    description:'ToolBelt formats amounts, dates, numbers and quantities by your Settings → Language & region. The region decides how numbers and dates look; a currency brings only its symbol and decimals. Change your region and watch this screen redraw.',
    children:[{type:'text',text:typed.text`Paid ${typed.money(1250,'USD')} for a ${typed.quantity(12,'km')} ride on ${typed.dateTime(FIXTURE_AT)}.`}]},
   {type:'card',id:'formats-prefs',title:'Your preferences',
    description:told?'ctx.preferences, from hello and each onPreferences (capability preferences).':`This ToolBelt doesn’t tell preferences (capability preferences, ToolBelt ${FORMATS_HOST}): ctx.preferences is DEFAULT_PREFERENCES, US English, at this process’s time zone, and onPreferences never runs.`,
    actions:[{id:'formats-line',label:'Send a formatted line',checked:f.lineOn,disabled:!lines}],
    children:[
     {type:'stats',items:[
      {label:'Region',value:regionOf(p.region).name,hint:p.region},
      {label:'Currency',value:p.currency,hint:currencyOf(p.currency)?.name??'unknown'},
     ]},
     {type:'details',items:[
      {label:'Clock',value:`${p.hourCycle==='h12'?'12-hour':'24-hour'} · ${p.timeZone}`},
      {label:'Week starts',value:WEEKDAYS[p.firstDayOfWeek]!},
      {label:'Units',value:MEASUREMENT[p.measurement]!},
      {label:'formatMoney',value:formatMoney(RENT,p),mono:true},
      {label:'formatDateTime',value:formatDateTime(RENT_DUE,p),mono:true},
      {label:'onPreferences',value:told?f.told?`ran ${f.told} time${f.told===1?'':'s'}`:'hasn’t run yet: change a preference in Settings → Language & region':'never runs on this ToolBelt'},
      {label:'Formatted line',value:!lines?'Lines need ToolBelt 0.20.0 or newer (ui.lines).':f.line?`${f.line.text} · sent ${f.line.sends} time${f.line.sends===1?'':'s'}${told?'; onPreferences sends it again':''}`:'Off: turn on Send a formatted line to put it in the menu bar popover.'},
     ]},
     {type:'text',text:jsonLines('ctx.preferences',p),mono:true,tone:'muted'},
    ]},
   todayCard(today,p),
   {type:'card',id:'formats-money',title:'Money',
    description:'typed.money(minor, currency): whole minor units of an ISO 4217 currency. Select a row for its details and figures; the Plain form column is what agents read beside it.',
    children:[paymentsTable()]},
   {type:'card',id:'formats-dates',title:'Dates, times and numbers',
    description:dateStyles?'Day and weekday leave the year out; month shows the month and year alone (ui.date-styles, ToolBelt 0.50.0).':`This ToolBelt lacks ui.date-styles (ToolBelt 0.50.0): the SDK wrote the day, weekday and month styles as text by your preferences before sending them.`,
    children:[{type:'details',items:[
     {label:'typed.date(…, "short")',value:typed.date(FIXTURE_DATE,'short')},
     {label:'typed.date(…) (medium)',value:typed.date(FIXTURE_DATE)},
     {label:'typed.date(…, "long")',value:typed.date(FIXTURE_DATE,'long')},
     {label:'typed.date(…, "day")',value:typed.date(FIXTURE_DATE,'day')},
     {label:'typed.date(…, "weekday")',value:typed.date(FIXTURE_DATE,'weekday')},
     {label:'typed.date(…, "month")',value:typed.date(FIXTURE_DATE,'month')},
     {label:'A date and local time',value:typed.date(`${FIXTURE_DATE}T09:30`)},
     {label:'typed.dateTime(…, "short")',value:typed.dateTime(FIXTURE_AT,'short')},
     {label:'typed.dateTime(…) (medium)',value:typed.dateTime(FIXTURE_AT)},
     {label:'typed.dateTime(…, "long")',value:typed.dateTime(FIXTURE_AT,'long')},
     {label:'typed.dateTime(…, "weekday")',value:typed.dateTime(FIXTURE_AT,'weekday')},
     {label:'typed.number(1234567.891)',value:typed.number(1234567.891)},
     {label:'typed.number(1234.5, 2)',value:typed.number(1234.5,2)},
     {label:'typed.number(0.5, 3)',value:typed.number(0.5,3)},
    ]}]},
   {type:'card',id:'formats-quantities',title:'Quantities',
    description:'typed.quantity(value, unit): converted to your measurement system, unless fixed.',
    children:[
     {type:'stats',items:[
      {label:'Marathon',value:typed.quantity(42.195,'km',{decimals:1}),hint:'42.195 km'},
      {label:'Outside',value:typed.quantity(21.5,'°C'),hint:'21.5 °C'},
     ]},
     {type:'stats',items:[
      {label:'Speed limit',value:typed.quantity(100,'km/h',{decimals:0}),hint:'100 km/h'},
      {label:'A 5 km race',value:typed.quantity(5,'km',{fixed:true}),hint:'fixed: never converted'},
     ]},
     {type:'list',id:'formats-upcoming',items:[
      {id:'up-rent',title:'Rent',icon:'house',subtitle:typed.money(120000,'EUR'),meta:typed.date('2027-03-01')},
      {id:'up-train',title:'Train to Kyoto',icon:'train-front',subtitle:typed.money(12800,'JPY'),meta:typed.date('2027-04-02')},
      {id:'up-run',title:'Long run',icon:'footprints',subtitle:typed.text`${typed.quantity(18,'km')} at ${typed.quantity(11,'km/h')}`,meta:typed.date('2027-03-07')},
     ]},
    ]},
   {type:'card',id:'formats-fields',title:'Money and number fields',
    description:typedValues?'ToolBelt reads what you type by your region and sends SDK Explorer an exact value; a toast says what it received.':`On this ToolBelt the fields are plain text, read by SDK Explorer itself. Money and number fields need ToolBelt ${FORMATS_HOST} (ui.typed-values).`,
    children:[
     {type:'form',id:'formats-form',fields:formFields(f,typedValues,p)},
     f.received.length
      ?{type:'list',id:'formats-received',items:f.received.map(r=>({id:`got-${r.seq}`,title:`${r.field}: ${r.shown}`,subtitle:JSON.stringify(r.value),subtitleMono:true,icon:'inbox',metaAt:r.at}))}
      :{type:'text',text:'Nothing received yet: change Amount or Distance and leave the field.',tone:'muted'},
    ]},
   {type:'card',id:'formats-fallback',title:'On an older ToolBelt',
    description:typedValues?'This ToolBelt formats typed values itself (ui.typed-values). A host without it refuses trees holding them, so the SDK formats them by ctx.preferences first and they arrive as text:':`This ToolBelt doesn’t format typed values: the SDK formatted everything on this screen by SDK Explorer’s preferences (region ${p.region}) before sending it, like these:`,
    tone:typedValues?undefined:'warning',
    children:[{type:'details',items:SAMPLES.map(s=>({label:s.label,value:`“${formatTree(s.value,p)}”`,mono:true}))}]},
  ],
 };
}
