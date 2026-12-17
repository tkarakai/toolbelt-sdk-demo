// The Services tab (capability `services`, ToolBelt 0.41.0): plugins provide services to each other
// through ToolBelt. SDK Explorer provides `echo` (manifest `services.provides`, `definePlugin({
// services })`) and uses it too (`services.uses`, `ctx.services.call`): a plugin may use a service
// it provides itself without asking, so `ctx.services.state("echo")` reads `available` without a
// second plugin. It also uses `explorer-missing`, which nobody provides (`unavailable`, with
// ToolBelt's reason), and calls `explorer-undeclared`, which its manifest doesn't list. Each error
// button makes one call fail its own way. Echo keeps, per caller, how many calls it answered and
// the last text, in memory; `forget` deletes that and the tab says "Forgotten: …". On a host
// without the capability every call fails as `unavailable`, and the tab says what's needed.
import {InvalidInput,LIMITS,ServiceCallError,type Action,type Context,type EventResult,type Node,type Row,type ServiceCaller,type ServiceDefinition,type ServiceState} from '@toolbelt/sdk';

/** The service SDK Explorer provides and calls on itself. */
export const ECHO='echo';
/** A service SDK Explorer uses that no plugin provides. */
export const MISSING='explorer-missing';
/** A service SDK Explorer calls without listing it in `services.uses`. */
export const UNDECLARED='explorer-undeclared';
/** The services in the manifest's `services.uses`: ToolBelt tells SDK Explorer whether it can call each. */
export const USED=[ECHO,MISSING] as const;
/** The longest text echo takes. */
export const ECHO_TEXT_MAX=500;
/** How many calls the tab lists, and how many forgets. */
export const CALL_LOG=8,FORGET_LOG=5;

/** What echo keeps for one caller. */
export type Kept={caller:ServiceCaller,calls:number,last:string,at:number};
/** A call SDK Explorer made, with its outcome: the answer, or the error's code and message. */
export type CallEntry={seq:number,at:number,label:string,call:string,params:string}&({ok:true,answer:unknown}|{ok:false,code:string,message:string});
export type ServicesState={
 /** What ToolBelt last said about each service SDK Explorer uses (`onServiceState`). */
 states:Record<string,ServiceState>,
 /** The Echo card's text field. */
 text:string,
 /** Calls made from the tab, newest first. */
 calls:CallEntry[],
 /** Echo's records, by caller (repository and plugin id: callers never see each other's). */
 kept:Record<string,Kept>,
 /** The callers `forget` deleted, newest first, with how many calls it deleted the record of. */
 forgotten:{seq:number,caller:ServiceCaller,at:number,calls:number}[],
 seq:number,
};
type Effects=Pick<Context,'services'>;

export const initialServices=():ServicesState=>({states:{},text:'Hello from SDK Explorer',calls:[],kept:{},forgotten:[],seq:0});
const keyOf=(caller:ServiceCaller)=>`${caller.repo}/${caller.plugin}`;

/**
 * Echo, as SDK Explorer provides it. `echo` answers `{ text, caller, calls }`: the text sent, the
 * caller ToolBelt said (never the caller's own say) and how many calls it answered that caller. It
 * refuses params that aren't `{ text: string }` (InvalidInput: `invalid`) and throws a
 * `ServiceCallError("busy")` when the params ask it to. `changed` redraws the tab.
 */
export function echoService(s:ServicesState,changed:(c:Context)=>void):ServiceDefinition{
 return {
  methods:{
   echo(params,{caller},c){
    const p=params as {text?:unknown,busy?:unknown}|null|undefined;
    // Params are untrusted input: check them before using them.
    if(!p||typeof p!=='object'||Array.isArray(p)||typeof p.text!=='string')throw new InvalidInput('echo takes { text: string }');
    if(p.text.length>ECHO_TEXT_MAX)throw new InvalidInput(`echo takes at most ${ECHO_TEXT_MAX} characters`);
    if(p.busy===true)throw new ServiceCallError('busy','Echo is busy on purpose (busy: true): call again without it');
    const key=keyOf(caller),kept=s.kept[key]={caller,calls:(s.kept[key]?.calls??0)+1,last:p.text,at:Date.now()};
    changed(c);
    return {text:p.text,caller,calls:kept.calls};
   },
  },
  // ToolBelt asks when the person removes a caller with its data, or stops its use and asks to delete.
  forget(caller,c){
   const key=keyOf(caller),kept=s.kept[key];
   delete s.kept[key];
   s.forgotten=[{seq:++s.seq,caller,at:Date.now(),calls:kept?.calls??0},...s.forgotten].slice(0,FORGET_LOG);
   changed(c);
  },
 };
}

/** The tab's calls: each button's label, what it calls and with which params. */
const CALLS:Record<string,{label:string,service:string,method:string,params:(s:ServicesState)=>unknown,shown?:string}>={
 'services-echo':{label:'Call echo',service:ECHO,method:'echo',params:s=>({text:s.text})},
 'services-busy':{label:'Busy',service:ECHO,method:'echo',params:s=>({text:s.text,busy:true})},
 'services-invalid':{label:'Invalid params',service:ECHO,method:'echo',params:()=>({text:42})},
 'services-large':{label:'Too large',service:ECHO,method:'echo',params:()=>({text:'x'.repeat(LIMITS.serviceBytes)}),shown:`{"text":"x × ${LIMITS.serviceBytes}"}`},
 'services-unknown':{label:'Unknown method',service:ECHO,method:'shout',params:s=>({text:s.text})},
 'services-undeclared':{label:'Undeclared service',service:UNDECLARED,method:'echo',params:s=>({text:s.text})},
 'services-missing':{label:'Call it anyway',service:MISSING,method:'echo',params:s=>({text:s.text})},
};
export const SERVICE_EVENTS=Object.keys(CALLS);

/** Records what ToolBelt said about a service SDK Explorer uses. */
export function serviceStateChanged(s:ServicesState,service:string,status:ServiceState){s.states[service]=status;}

/**
 * The tab's events: the Echo text field, and each button's call, which waits for the answer (a
 * provider answers calls alongside its events, so calling itself from an event is fine). A failed
 * call is still a handled event: the tab shows the error. 'unknown' when the event isn't the tab's.
 */
export async function servicesEvent(s:ServicesState,name:string,payload:any,c:Effects):Promise<EventResult|'unknown'>{
 if(name==='field'&&payload?.form==='echo-form'){if(payload.field!=='text')return false;s.text=String(payload.value??'');return;}
 const plan=CALLS[name];
 if(!plan)return 'unknown';
 const params=plan.params(s),base={seq:++s.seq,at:Date.now(),label:plan.label,call:`${plan.service}.${plan.method}`,params:plan.shown??JSON.stringify(params)};
 let entry:CallEntry;
 try{entry={...base,ok:true,answer:await c.services.call(plan.service,plan.method,params)};}
 catch(error){
  if(!(error instanceof ServiceCallError))throw error;
  entry={...base,ok:false,code:error.code,message:error.message};
 }
 s.calls=[entry,...s.calls].slice(0,CALL_LOG);
 return {data:entry.ok?{answer:entry.answer}:{code:entry.code,message:entry.message}};
}

const action=(id:string,label:string,extra:Partial<Action>={}):Action=>({id,label,...extra});
type ListItem=Extract<Node,{type:'list'}>['items'][number];
/** A service's state as the tab reads it: its word, then the provider or ToolBelt's reason. */
export function stateText(status:ServiceState|undefined):string{
 if(!status)return 'unavailable · ToolBelt hasn’t said yet';
 if(status.state==='available')return `available · ${status.provider.name} (${status.provider.id}) ${status.provider.version}, API ${status.provider.api}`;
 return `${status.state} · ${status.reason}`;
}
const stateItem=(label:string,status:ServiceState|undefined)=>({label,value:stateText(status),mono:true,tone:status?.state==='available'?'success' as const:status?.state==='unauthorized'?'warning' as const:undefined});
/** An answer as the list shows it; a caller on its own line, since it's what ToolBelt set. */
function answerText(answer:unknown):string{
 if(answer&&typeof answer==='object'&&'caller'in answer){const {caller,...rest}=answer as {caller:ServiceCaller};return `${JSON.stringify(rest)} · caller ${JSON.stringify(caller)}`;}
 return JSON.stringify(answer)??'nothing';
}

const SECOND_PLUGIN=`To see a plugin that isn’t allowed yet, the Settings section and a forget, use echo from a second plugin, such as a scratch one opened in plugin development mode. Its \`toolbelt.json\` declares the capability and the use:

\`\`\`json
"capabilities": {
  "required": ["ui.core"],
  "optional": ["services"]
},
"services": {
  "uses": [{
    "id": "echo", "api": "1.0",
    "purpose": "Tries SDK Explorer's echo"
  }]
}
\`\`\`

and it calls \`await ctx.services.call("echo", "echo", { text: "Hi" })\`.

1. Until you allow it, its \`ctx.services.state("echo")\` reads **unauthorized**, with ToolBelt's reason (“Allow … to use Echo (SDK Explorer) from SDK Explorer in Settings → Plugins.”), and its calls fail as \`unauthorized\`.
2. In **Settings → Plugins**, open it and pick SDK Explorer under **Services**. Its calls now reach echo with its own \`caller\`, and it appears under *What echo keeps* here.
3. Open SDK Explorer in Settings → Plugins: under **Services** it lists the plugins allowed to use echo, each with **Stop**.
4. Stop it (or switch it to another plugin that provides echo, if your ToolBelt asks then) and tick the box asking SDK Explorer to delete what it keeps for that plugin. ToolBelt calls echo’s \`forget\` with that caller, and this tab lists it as “Forgotten: (its name)”. Removing the plugin with its data does the same.`;

/** The Services screen's content; `screen()` adds the shared page parts. */
export function servicesPage(s:ServicesState,capabilities:readonly string[]):Pick<Extract<Node,{type:'page'}>,'summary'|'children'>{
 const has=capabilities.includes('services');
 const echo=s.states[ECHO],missing=s.states[MISSING];
 const lastEcho=s.calls.find(x=>x.call==='echo.echo'&&x.ok);
 const calls:ListItem[]=s.calls.map(x=>({id:`call-${x.seq}`,title:`${x.label}: ${x.call}(${x.params.length>60?`${x.params.slice(0,59)}…`:x.params})`,subtitle:x.ok?`ok · ${answerText(x.answer)}`:`${x.code} · ${x.message}`,dot:{color:x.ok?'green':'red',label:x.ok?'answered':x.code},metaAt:x.at}));
 const kept:Row[]=Object.entries(s.kept).map(([key,k])=>({id:key,cells:{caller:{text:k.caller.name,sub:k.caller.plugin},repo:{text:k.caller.repo,mono:true},calls:k.calls,last:k.last,at:{text:'',at:k.at}}}));
 return {
  summary:has?`echo ${echo?.state??'unavailable'} · ${s.calls.length} calls`:'Services unavailable on this host',
  children:[
   {type:'card',id:'services-about',title:'Services: plugins working for each other',tone:'info',
    description:'A plugin provides services other plugins call through ToolBelt (manifest services.provides, definePlugin({ services })) and uses services others provide (services.uses, ctx.services.call). ToolBelt passes calls only between plugins you allowed, and tells the provider who is calling.',
    children:[
     ...(has?[]:[{type:'text' as const,text:'Services need ToolBelt 0.41.0 or newer (capability services). On this ToolBelt ctx.services.state reads unavailable and every call fails as unavailable: the buttons below still run and show that.',tone:'muted' as const}]),
     {type:'details',items:[
      {label:'Provides',value:'echo 1.0.0 · “Echo (SDK Explorer)”: answers with the text sent and who sent it'},
      {label:'Uses',value:'echo 1.0 (its own: no permission needed) and explorer-missing 1.0 (no plugin provides it)'},
      {label:'Limits',value:`Params and answers are JSON of at most ${LIMITS.serviceBytes/1024/1024} MiB, at most ${LIMITS.serviceCalls} calls wait at once, and a provider answers in ${LIMITS.serviceMs/1000} s or the call fails as timeout.`},
     ]}]},
   {type:'card',id:'services-echo',title:'Calling echo, which SDK Explorer provides',
    description:'SDK Explorer both provides and uses echo. A plugin may use a service it provides itself without asking, so ctx.services.state("echo") reads available and the call goes to SDK Explorer’s own echo.',
    actions:[action('services-echo','Call echo',{icon:'send',primary:true})],
    children:[
     {type:'form',id:'echo-form',fields:[{type:'text',id:'text',label:'Text to send',value:s.text,placeholder:'Anything up to 500 characters',description:'Sent as { text } with Call echo.'}]},
     {type:'details',items:[
      stateItem('ctx.services.state("echo")',echo),
      {label:'Last answer',value:lastEcho&&lastEcho.ok?answerText(lastEcho.answer):'None yet: press Call echo.',mono:!!lastEcho},
      {label:'caller',value:'Set by ToolBelt from the calling plugin’s installation, never by the caller: echo answers it back, so here it’s SDK Explorer itself.'},
     ]}]},
   {type:'card',id:'services-missing',title:'A service nobody provides',
    description:'The person decides whether a provider is there, so every use needs a fallback: show what works without it, and the reason where it matters.',
    actions:[action('services-missing','Call it anyway',{icon:'circle-slash'})],
    children:[{type:'details',items:[stateItem('ctx.services.state("explorer-missing")',missing)]}]},
   {type:'card',id:'services-errors',title:'When a call fails',
    description:'A failed call rejects with a ServiceCallError whose code says why. Each button makes one fail its own way.',
    actions:[action('services-busy','Busy',{icon:'hourglass'}),action('services-invalid','Invalid params',{icon:'circle-alert'}),action('services-large','Too large',{icon:'weight'}),action('services-unknown','Unknown method',{icon:'circle-help'}),action('services-undeclared','Undeclared service',{icon:'file-x'})],
    children:[{type:'details',items:[
     {label:'busy',value:'Echo throws ServiceCallError("busy") when asked (busy: true). ToolBelt answers busy itself when 16 calls already wait.'},
     {label:'invalid',value:'Echo refuses { text: 42 } with InvalidInput: a provider checks params as untrusted input.'},
     {label:'too-large',value:'Params of 1 MiB of text plus the JSON around it: the SDK refuses them before sending. ToolBelt refuses oversized params and answers too.'},
     {label:'unknown',value:'echo has no method shout: the SDK answers unknown for the provider.'},
     {label:'undeclared',value:'explorer-undeclared isn’t in services.uses: ToolBelt refuses the call.'},
     {label:'Others',value:'unavailable (no provider running or none serves the API), unauthorized (not allowed yet), timeout and failed (any other error the provider throws).'},
    ]}]},
   {type:'card',id:'services-calls',title:'Calls',description:'The latest calls from this tab, newest first.',
    children:[{type:'list',id:'service-calls',items:calls,empty:{title:'No calls yet',description:'Press Call echo or one of the error buttons.',icon:'send'}}]},
   {type:'card',id:'services-kept',title:'What echo keeps',
    description:'For each caller, how many calls echo answered and the last text, kept apart by caller and in memory only (a restart clears it). forget deletes a caller’s record.',
    children:[
     {type:'table',id:'echo-callers',columns:[{key:'caller',title:'Caller',grow:true,minWidth:150},{key:'repo',title:'Repository',width:200,optional:true,priority:2},{key:'calls',title:'Calls',width:70,align:'right',mono:true},{key:'last',title:'Last text',width:180,optional:true,priority:1},{key:'at',title:'Last call',width:110,optional:true,priority:3}],rows:kept,
      empty:{title:'No callers yet',description:'Call echo above, or from a second plugin.',icon:'users'}},
     ...(s.forgotten.length?[{type:'list' as const,id:'echo-forgotten',items:s.forgotten.map(f=>({id:`forgot-${f.seq}`,title:`Forgotten: ${f.caller.name}`,subtitle:`${f.caller.plugin} · ${f.caller.repo} · ${f.calls?`deleted the record of ${f.calls} call${f.calls===1?'':'s'}`:'nothing was kept'}`,icon:'eraser',metaAt:f.at}))}]:[]),
    ]},
   {type:'card',id:'services-second',title:'From a second plugin: permission, Settings and forgetting',
    children:[{type:'markdown',text:SECOND_PLUGIN}]},
  ],
 };
}
