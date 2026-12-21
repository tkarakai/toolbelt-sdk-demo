// Services (`services`): SDK Explorer provides echo and uses it itself, uses a service nobody
// provides, and makes calls fail each way. The fake host plays ToolBelt on both sides: it calls
// echo as a provider (`call`, `forget`) and answers SDK Explorer's own calls (`selfServices`).
import {expect,test} from 'bun:test';
import {apiServes,LIMITS,PERSON} from '@toolbelt/sdk';
import {parsePackageManifest} from '@toolbelt/sdk/package';
import {ACTIONS} from '../src/declarations';
import {ECHO_TEXT_MAX,NOTIFY_EVENTS,SERVICE_EVENTS} from '../src/services';
import {find,manifest,NOBODY,SELF,selfServices,started,type Page} from './host';

const SCREEN='screen:services';
const SCRATCH={plugin:'scratch-consumer',name:'Scratch consumer',repo:'example/scratch-consumer'};
const details=(p:Page,card:string)=>Object.fromEntries(find(p,'card',card).children.flatMap(n=>n.type==='details'?n.items.map(i=>[i.label,i.value]):[]));
const calls=(p:Page)=>find(p,'list','service-calls').items;
const callers=(p:Page)=>find(p,'table','echo-callers').rows;

test('the manifest provides echo (and records) and uses them and explorer-missing, with services optional and its minimum ToolBelt kept',()=>{
 expect(manifest.capabilities.optional).toContain('services');expect(manifest.capabilities.required).not.toContain('services');
 expect(manifest.requires.host).toBe('>=0.20.0');
 expect(manifest.services.provides).toEqual([expect.objectContaining({id:'echo',api:'1.1.0',title:'Echo (SDK Explorer)'}),expect.objectContaining({id:'records',api:'1.0.0'})]);
 expect(manifest.services.uses.map((u:{id:string})=>u.id)).toEqual(['echo','explorer-missing','records']);
 // Its own echo serves its own use; the SDK's package check accepts the manifest.
 expect(apiServes(manifest.services.provides[0].api,manifest.services.uses[0].api)).toBe(true);
 expect(()=>parsePackageManifest(manifest)).not.toThrow();
 expect(manifest.screens.find((s:{id:string})=>s.id==='services')).toEqual({id:'services',title:'Services',icon:'plug',role:'content',shortcut:'s'});
 for(const id of SERVICE_EVENTS)expect(ACTIONS[id as keyof typeof ACTIONS]).toBeDefined();
});

test('echo answers each caller with its text and the caller ToolBelt said, and keeps their records apart',async()=>{
 const t=await started();
 try{
  await t.open(SCREEN);
  expect(await t.host.call('echo','echo',{text:'Hi'},{caller:SCRATCH})).toEqual({ok:true,data:{text:'Hi',caller:SCRATCH,calls:1}});
  expect(await t.host.call('echo','echo',{text:'Again'},{caller:SCRATCH})).toEqual({ok:true,data:{text:'Again',caller:SCRATCH,calls:2}});
  expect(await t.host.call('echo','echo',{text:'Mine'})).toMatchObject({ok:true,data:{calls:1,caller:{plugin:'caller'}}});
  await t.host.idle();
  expect(callers(t.page(SCREEN)).map(r=>[r.cells.caller,r.cells.calls,r.cells.last])).toEqual([
   [{text:'Scratch consumer',sub:'scratch-consumer'},2,'Again'],[{text:'Caller',sub:'caller'},1,'Mine']]);
  // Untrusted params are refused (invalid), busy is echo's own code, and a missing method is unknown.
  for(const params of [undefined,null,'Hi',[],{text:42},{text:'x'.repeat(ECHO_TEXT_MAX+1)}])
   expect(await t.host.call('echo','echo',params,{caller:SCRATCH})).toMatchObject({ok:false,error:{code:'invalid'}});
  expect(await t.host.call('echo','echo',{text:'Hi',busy:true},{caller:SCRATCH})).toMatchObject({ok:false,error:{code:'busy',message:expect.stringContaining('busy on purpose')}});
  expect(await t.host.call('echo','shout',{text:'Hi'},{caller:SCRATCH})).toMatchObject({ok:false,error:{code:'unknown'}});
  expect(await t.host.call('retrieval','search',{},{caller:SCRATCH})).toMatchObject({ok:false,error:{code:'unknown'}});
  // Refused calls change nothing.
  expect(callers(t.page(SCREEN)).find(r=>r.id.endsWith('/scratch-consumer'))!.cells.calls).toBe(2);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('forget deletes what echo keeps for that caller only, and the tab says Forgotten',async()=>{
 const t=await started();
 try{
  await t.open(SCREEN);
  await t.host.call('echo','echo',{text:'Hi'},{caller:SCRATCH});await t.host.call('echo','echo',{text:'Hi'},{caller:SCRATCH});
  await t.host.call('echo','echo',{text:'Stay'});
  expect(await t.host.forget('echo',SCRATCH)).toEqual({ok:true});
  await t.host.idle();
  const page=t.page(SCREEN);
  expect(callers(page).map(r=>r.cells.last)).toEqual(['Stay']);
  const forgotten=find(page,'list','echo-forgotten').items;
  expect(forgotten[0]).toMatchObject({title:'Forgotten: Scratch consumer',subtitle:'scratch-consumer · example/scratch-consumer · deleted the record of 2 calls',icon:'eraser'});
  // ToolBelt asks again after a restart until it's answered: a caller with nothing kept is fine.
  expect(await t.host.forget('echo',{plugin:'gone',name:'Gone',repo:'example/gone'})).toEqual({ok:true});
  await t.host.idle();
  expect(find(t.page(SCREEN),'list','echo-forgotten').items[0]!.subtitle).toBe('gone · example/gone · nothing was kept');
 }finally{await t.host.close();}
});

test('SDK Explorer calls its own echo: available, the answer with its caller, and each error',async()=>{
 const t=await started(undefined,undefined,undefined,selfServices);
 try{
  await t.open(SCREEN);
  expect(details(t.page(SCREEN),'services-echo')['ctx.services.state("echo")']).toBe(`available · SDK Explorer (sdk-demo) ${manifest.version}, API 1.1.0`);
  expect(details(t.page(SCREEN),'services-missing')['ctx.services.state("explorer-missing")']).toBe(`unavailable · ${NOBODY.state==='unavailable'?NOBODY.reason:''}`);
  await t.event(SCREEN,PERSON,'field',{form:'echo-form',field:'text',value:'Hello, me'});
  const echoed=await t.event(SCREEN,PERSON,'services-echo',{rowId:'services-echo'});
  expect(echoed).toMatchObject({handled:true,data:{answer:{text:'Hello, me',caller:SELF,calls:1}}});
  let page=t.page(SCREEN);
  expect(details(page,'services-echo')['Last answer']).toBe(`{"text":"Hello, me","calls":1} · caller ${JSON.stringify(SELF)}`);
  expect(callers(page).map(r=>[r.id,r.cells.calls])).toEqual([[`${SELF.repo}/${SELF.plugin}`,1]]);
  expect(calls(page)[0]).toMatchObject({title:'Call echo: echo.echo({"text":"Hello, me"})',subtitle:expect.stringMatching(/^ok · /),dot:{color:'green'}});
  // Each error button: the code ServiceCallError carries, as a handled event that lists it.
  const codes:Record<string,string>={'services-busy':'busy','services-invalid':'invalid','services-large':'too-large','services-unknown':'unknown','services-missing':'unavailable','services-undeclared':'unavailable'};
  for(const [name,code] of Object.entries(codes)){
   const r=await t.event(SCREEN,PERSON,name,{rowId:'services-errors'});
   expect(r.error).toBeUndefined();expect(r.handled).toBe(true);
   expect((r.data as {code:string}).code).toBe(code);
  }
  page=t.page(SCREEN);
  expect(calls(page).map(c=>c.dot)).toEqual([...Array(6).fill({color:'red',label:expect.any(String)}),{color:'green',label:'answered'}]);
  expect(calls(page).find(c=>c.title.startsWith('Too large'))!.title).toBe(`Too large: echo.echo({"text":"x × ${LIMITS.serviceBytes}"})`);
  // The SDK refuses params over the limit before sending; the others reached ToolBelt.
  // records (the Records tab's linked item reads it when it becomes available) isn't this tab's.
  expect(t.host.serviceCalls.filter(c=>c.service!=='records').map(c=>`${c.service}.${c.method}`)).toEqual(['echo.echo','echo.echo','echo.echo','echo.shout','explorer-missing.echo','explorer-undeclared.echo']);
  // Refused calls aren't counted by echo.
  expect(callers(page)[0]!.cells.calls).toBe(1);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('the tab follows what ToolBelt says about echo',async()=>{
 const t=await started(undefined,undefined,undefined,selfServices);
 try{
  await t.open(SCREEN);
  await t.host.serviceState('echo',{state:'unavailable',reason:'SDK Explorer isn’t running.'});
  expect(details(t.page(SCREEN),'services-echo')['ctx.services.state("echo")']).toBe('unavailable · SDK Explorer isn’t running.');
  expect(t.page(SCREEN).summary).toBe('echo unavailable · 0 calls');
  const r=await t.event(SCREEN,PERSON,'services-echo');
  expect(r.data).toMatchObject({code:'unavailable'});
 }finally{await t.host.close();}
});

test('without services the tab says what’s needed and every call fails as unavailable',async()=>{
 const t=await started(undefined,undefined,manifest.capabilities.required);
 try{
  await t.open(SCREEN);
  const page=t.page(SCREEN);
  expect(page.summary).toBe('Services unavailable on this host');
  expect(JSON.stringify(find(page,'card','services-about'))).toContain('Services need ToolBelt 0.41.0 or newer (capability services)');
  expect(details(page,'services-echo')['ctx.services.state("echo")']).toBe('unavailable · This ToolBelt doesn\'t pass service calls (no services capability)');
  // Calls fail as unavailable; change signals (services.changes) aren't sent either.
  for(const name of SERVICE_EVENTS){const r=await t.event(SCREEN,PERSON,name);expect(r.data).toEqual(NOTIFY_EVENTS.includes(name)?{sent:false}:expect.objectContaining({code:'unavailable'}));}
  expect(t.host.serviceCalls).toEqual([]);expect(t.host.serviceNotifies).toEqual([]);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});
