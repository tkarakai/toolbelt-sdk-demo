// SDK 0.38.0 (ToolBelt 0.49.0): Language & region. `preferences` and `ui.typed-values` are optional.
// The fake host says hello with `DEFAULT_PREFERENCES` (UTC) or its `preferences` option (null: a
// plugin whose manifest doesn't declare the capability), changes them with `preferences()`, and
// shows a tree as the person reads it with `shown()`.
import {expect,test} from 'bun:test';
import {DEFAULT_PREFERENCES,PERSON,formatDateTime,formatMoney,formatNumber,type Node} from '@toolbelt/sdk';
import {parsePackageManifest} from '@toolbelt/sdk/package';
import {ACTIONS,FORMS} from '../src/declarations';
import {RENT,RENT_DUE,formatLine} from '../src/formats';
import {jsonLines} from '../src/records';
import {find,manifest,started,type Page} from './host';

const SCREEN='screen:formats';
const ALL=[...manifest.capabilities.required,...manifest.capabilities.optional];
const NO_TYPED=ALL.filter(c=>c!=='ui.typed-values');
const DE={region:'DE',hourCycle:'h23' as const,firstDayOfWeek:1 as const,measurement:'metric' as const,timeZone:'Europe/Berlin',currency:'EUR'};
const text=(v:unknown)=>JSON.stringify(v);
const isTyped=(v:unknown)=>!!v&&typeof v==='object'&&'typed'in v;
const field=(p:Page,id:string)=>find(p,'form','formats-form').fields.find(f=>f.id===id)!;
const prefs=(p:Page):Record<string,unknown>=>{const card=find(p,'card','formats-prefs');return {...Object.fromEntries(card.children.flatMap(n=>n.type==='details'?n.items.map(i=>[i.label,i.value]):n.type==='stats'?n.items.map(i=>[i.label,i.value]):[])),raw:card.children.flatMap(n=>n.type==='text'?[String(n.text)]:[]).join('')};};
const toasts=(t:Awaited<ReturnType<typeof started>>)=>t.host.messages.filter(m=>m.type==='toast').map(m=>(m as {text:string}).text);

test('preferences and ui.typed-values are optional, the screen and its declarations are in place, and the host minimum is kept',()=>{
 expect(manifest.capabilities.optional).toEqual(expect.arrayContaining(['preferences','ui.typed-values']));
 expect(manifest.capabilities.required).not.toContain('preferences');
 expect(manifest.capabilities.required).not.toContain('ui.typed-values');
 expect(manifest.requires.host).toBe('>=0.20.0');
 expect(manifest.screens.find((s:{id:string})=>s.id==='formats')).toEqual({id:'formats',title:'Formats',icon:'globe',role:'content',shortcut:'n'});
 expect(manifest.tabs).toBe('sidebar');
 expect(()=>parsePackageManifest(manifest)).not.toThrow();
 expect(ACTIONS['formats-line'].effect).toBe('write');
 expect(FORMS['formats-form'].effect).toBe('write');
});

test('typed values stand in every place a screen shows text, with one composite typed.text',async()=>{
 const t=await started();
 try{
  await t.open(SCREEN);
  const tree=t.host.tree(SCREEN) as Page;
  expect(isTyped(tree.summary)).toBe(true);
  const table=find(tree,'table','typed-payments'),rows=table.rows;
  const cell=(id:string,key:string)=>rows.find(r=>r.id===id)!.cells[key] as {text:unknown,sub?:unknown};
  // Money in several currencies: a negative amount, yen without decimals, the dinar's three.
  expect(cell('pay-refund','amount').text).toEqual({typed:'money',minor:-4599,currency:'EUR'});
  expect(cell('pay-train','amount').text).toEqual({typed:'money',minor:12800,currency:'JPY'});
  expect(cell('pay-fee','amount').text).toEqual({typed:'money',minor:1250,currency:'KWD'});
  expect(table.columns.find(c=>c.key==='amount')?.align).toBe('right');
  expect(cell('pay-rent','item').sub).toMatchObject({typed:'text'});
  expect(rows.find(r=>r.id==='pay-rent')!.cells.paid).toMatchObject({typed:'datetime',style:'short'});
  expect(rows.every(r=>r.stats?.some(s=>isTyped(s.value))&&r.details?.some(d=>isTyped(d.value)))).toBe(true);
  const group=(rows[0]!.group as {summary?:{value:unknown}}[])[0]!;
  expect(group.summary?.value).toEqual({typed:'money',minor:120000+8437-4599,currency:'EUR'});
  const list=find(tree,'list','formats-upcoming');
  expect(list.items.every(i=>isTyped(i.subtitle)&&isTyped(i.meta))).toBe(true);
  // Two tiles a row, so they stay readable at phone width.
  const stats=find(tree,'card','formats-quantities').children.filter((n):n is Extract<Node,{type:'stats'}>=>n.type==='stats');
  expect(stats.map(n=>n.items.length)).toEqual([2,2]);
  expect(stats.flatMap(n=>n.items).map(i=>i.value)).toEqual([
   {typed:'quantity',value:42.195,unit:'km',decimals:1},{typed:'quantity',value:21.5,unit:'°C'},{typed:'quantity',value:100,unit:'km/h',decimals:0},{typed:'quantity',value:5,unit:'km',fixed:true}]);
  expect(find(tree,'card','formats-about').children.find(n=>n.type==='text')).toMatchObject({text:{typed:'text'}});
  const dates=find(tree,'card','formats-dates').children[0] as Extract<Node,{type:'details'}>;
  expect(dates.items.map(i=>(i.value as {typed:string,style?:string}).style??(i.value as {typed:string}).typed)).toEqual(['short','date','long','day','weekday','month','date','short','datetime','long','weekday','number','number','number']);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('shown() reads them by the person’s region, and a change in Settings redraws the screen and re-sends the line',async()=>{
 const t=await started();
 try{
  await t.open(SCREEN);
  let shown=text(t.host.shown(SCREEN));
  for(const [minor,currency] of [[120000,'EUR'],[-4599,'EUR'],[12800,'JPY'],[1250,'KWD']] as const)expect(shown).toContain(formatMoney({minor,currency},DEFAULT_PREFERENCES));
  expect(shown).toContain('¥12,800');
  // Spaces in formatted values are no-break spaces (U+00A0).
  expect(shown).toContain('26.2\u00a0mi');expect(shown).toContain('5\u00a0km');
  // The formatted line, written with formatMoney and formatDateTime by the preferences now.
  await t.event(SCREEN,PERSON,'formats-line',{rowId:'formats-prefs'});
  expect(t.host.lines).toContainEqual(formatLine(DEFAULT_PREFERENCES));
  expect(t.host.lines.find(l=>l.id==='fmt-rent')?.title).toBe('Rent €1,200.00');
  await t.host.preferences({region:'DE'});
  expect(t.host.currentPreferences.region).toBe('DE');
  shown=text(t.host.shown(SCREEN));
  expect(shown).toContain(formatMoney(RENT,{region:'DE'}));
  expect(shown).toContain(formatMoney({minor:-4599,currency:'EUR'},{region:'DE'}));
  const p=t.page(SCREEN);
  expect(prefs(p)).toMatchObject({Region:'Germany',raw:jsonLines('ctx.preferences',t.host.currentPreferences),onPreferences:'ran 1 time',formatMoney:formatMoney(RENT,t.host.currentPreferences)});
  expect(prefs(p).formatDateTime).toBe(formatDateTime(RENT_DUE,t.host.currentPreferences));
  const line=t.host.lines.find(l=>l.id==='fmt-rent')!;
  expect(line.title).toBe(`Rent ${formatMoney(RENT,{region:'DE'})}`);
  expect(line.reason).toBe(`Due ${formatDateTime(RENT_DUE,t.host.currentPreferences)}`);
  expect(prefs(p)['Formatted line']).toMatch(/sent 2 times; onPreferences sends it again$/);
  // The sample lines are untouched: the line joins them only while it's on.
  await t.event(SCREEN,PERSON,'formats-line',{rowId:'formats-prefs'});
  expect(t.host.lines.some(l=>l.id==='fmt-rent')).toBe(false);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('the money and number fields send exact values, which a toast repeats, and out-of-range values are refused',async()=>{
 const t=await started(undefined,undefined,undefined,undefined,{preferences:DE});
 try{
  await t.open(SCREEN);
  const p=t.page(SCREEN);
  expect(field(p,'amount')).toMatchObject({type:'money',value:{minor:120000,currency:'EUR'},currency:'EUR',currencies:['EUR','USD','GBP','JPY','HUF','KWD']});
  expect(field(p,'distance')).toMatchObject({type:'number',value:42.2,decimals:1,unit:'km',min:0,max:1000});
  const fill=(id:string,value:unknown)=>t.event(SCREEN,PERSON,'field',{form:'formats-form',field:id,value});
  expect(await fill('amount',{minor:-123450,currency:'USD'})).toMatchObject({data:{amount:{minor:-123450,currency:'USD'}}});
  expect(toasts(t).at(-1)).toBe(`Amount received: {"minor":-123450,"currency":"USD"} · ${formatMoney({minor:-123450,currency:'USD'},t.host.currentPreferences)}`);
  expect(field(t.page(SCREEN),'amount')).toMatchObject({value:{minor:-123450,currency:'USD'},currency:'USD'});
  await fill('distance',12.5);
  expect(toasts(t).at(-1)).toBe(`Distance received: 12.5 · ${formatNumber(12.5,{region:'DE'},1)} km`);
  await fill('distance',null);
  expect(t.state.formats.distance).toBeNull();
  expect(await fill('distance',1200)).toMatchObject({error:'Distance takes 0 to 1000 km'});
  expect(await fill('amount',{minor:100,currency:'CHF'})).toMatchObject({error:expect.stringContaining('EUR, USD, GBP, JPY, HUF, KWD')});
  expect(find(t.page(SCREEN),'list','formats-received').items.map(i=>i.title)).toEqual(['Distance: empty',`Distance: ${formatNumber(12.5,{region:'DE'},1)} km`,`Amount: ${formatMoney({minor:-123450,currency:'USD'},{region:'DE'})}`]);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('without ui.typed-values the SDK sends text formatted by ctx.preferences, and the fields are text SDK Explorer reads itself',async()=>{
 const t=await started(undefined,undefined,NO_TYPED,undefined,{preferences:{region:'DE'}});
 try{
  await t.open(SCREEN);
  const tree=t.host.tree(SCREEN) as Page;
  // Nothing typed reaches a host without the capability: the SDK formatted it all.
  expect(text(tree)).not.toContain('"typed"');
  expect(tree.summary).toBe(`Rent ${formatMoney(RENT,{region:'DE'})} due 5 Mar 2027`);
  expect(text(tree)).toContain(formatMoney({minor:12800,currency:'JPY'},{region:'DE'}));
  expect(text(find(tree,'card','formats-fallback'))).toContain('the SDK formatted everything on this screen by SDK Explorer’s preferences (region DE)');
  expect(field(tree,'amount')).toMatchObject({type:'text',value:formatMoney(RENT,{region:'DE'})});
  expect(await t.event(SCREEN,PERSON,'field',{form:'formats-form',field:'amount',value:'1.234,50'})).toMatchObject({data:{amount:{minor:123450,currency:'EUR'}}});
  expect(await t.event(SCREEN,PERSON,'field',{form:'formats-form',field:'distance',value:'12,5'})).toMatchObject({data:{distance:12.5}});
  expect(await t.event(SCREEN,PERSON,'field',{form:'formats-form',field:'amount',value:'lots'})).toMatchObject({error:'Can’t read “lots” as an amount in EUR (region DE)'});
  // The Records tab's number field falls back too.
  await t.open('screen:records');
  expect(find(t.page('screen:records'),'form','link-policy').fields.find(f=>f.id==='days')).toMatchObject({type:'text'});
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('preferences: null (not told): ctx.preferences is US English at the process’s time zone, onPreferences never runs, and the host still formats typed values',async()=>{
 // A host that doesn't tell preferences offers no `preferences` capability.
 const t=await started(undefined,undefined,ALL.filter(c=>c!=='preferences'),undefined,{preferences:null});
 try{
  await t.open(SCREEN);
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
  expect(t.state.formats.prefs).toEqual({...DEFAULT_PREFERENCES,timeZone:zone});
  let p=t.page(SCREEN);
  expect(find(p,'card','formats-prefs').description).toMatch(/^This ToolBelt doesn’t tell preferences/);
  await t.host.preferences({region:'DE'});
  p=t.page(SCREEN);
  expect(t.state.formats.told).toBe(0);
  expect(prefs(p)).toMatchObject({Region:'United States',onPreferences:'never runs on this ToolBelt',formatMoney:'€1,200.00'});
  // Typed values are still the host's to format: the person reads them by their region.
  expect(text(t.host.shown(SCREEN))).toContain(formatMoney(RENT,{region:'DE'}));
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});
