// SDK Explorer's real definition behind the SDK's fake host, which checks what ToolBelt checks:
// message validation and undeclared action or form ids (`invalid`, `rejected`).
import {PERSON,ServiceCallError,type Node,type PluginMessage,type ServiceCaller,type ServiceState,type ViewState} from '@toolbelt/sdk';
import {fakeHost,type FakeService} from '@toolbelt/sdk/testing';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {sdkExplorer} from '../src/plugin';
import {initialState,type State} from '../src/scenarios';

Object.assign(process.env,{TOOLBELT_PACKAGE_ROOT:join(import.meta.dir,'..'),TOOLBELT_PLUGIN:'sdk-demo',TOOLBELT_PLUGIN_VERSION:'0.0.1'});
export const manifest=await Bun.file(new URL('../toolbelt.json',import.meta.url)).json();
export type Page=Extract<Node,{type:'page'}>;export type Table=Extract<Node,{type:'table'}>;

/** A row's drawer, building a `lazyPane` one (as the SDK does when asked) for trees read without a host. */
export const paneOf=(r:{pane?:Node[]}):Node[]|undefined=>(r.pane as {[k:symbol]:()=>Node[]}|undefined)?.[Symbol.for('toolbelt.lazyPane')]?.()??r.pane;

/** Every node of a tree, depth first: children, page controls, dialogs and row panes. */
export function walk(tree:Node,out:Node[]=[]):Node[]{
 out.push(tree);
 if('children'in tree)tree.children.forEach(n=>walk(n,out));
 if(tree.type==='page'){tree.controls?.forEach(n=>walk(n,out));tree.dialog?.children.forEach(n=>walk(n,out));}
 if(tree.type==='table')for(const r of tree.rows)r.pane?.forEach(n=>walk(n,out));
 return out;
}
export const find=<T extends Node['type']>(tree:Node,type:T,id:string)=>walk(tree).find((n):n is Extract<Node,{type:T}>=>n.type===type&&'id'in n&&n.id===id)!;

/**
 * A started plugin with its own data folder (`saved` seeds `demo.json`; `close()` stops the plugin, so its `stop`
 * saves there, then removes it: await it before the next test sets its own folder), and helpers to open
 * instances, send events (an `agent:` instance's come from an agent) and read accepted trees. The host
 * offers every manifest capability, or `capabilities` when given. `services` fakes the services it
 * uses (`selfServices()` routes its echo and records calls to itself, as ToolBelt does). `options` passes
 * the fake host's other options, such as `preferences`.
 */
export async function started(state:State=initialState(),saved?:unknown,capabilities:string[]=[...manifest.capabilities.required,...manifest.capabilities.optional],services?:(host:()=>ReturnType<typeof fakeHost>)=>Record<string,FakeService>,options:Omit<Parameters<typeof fakeHost>[1]&{},'services'>={}){
 const data=mkdtempSync(join(tmpdir(),'sdk-demo-test-'));process.env.TOOLBELT_DATA_DIR=data;
 if(saved!==undefined)writeFileSync(join(data,'demo.json'),JSON.stringify(saved));
 let host:ReturnType<typeof fakeHost>;
 host=fakeHost(sdkExplorer(state),{...options,...(services?{services:services(()=>host)}:{})});
 // The fake host's close() sends `shutdown` and resolves once `stop` has run: only then is the folder free to go.
 const close=host.close;let closing:Promise<void>|undefined;host.close=()=>closing??=close().finally(()=>rmSync(data,{recursive:true,force:true}));
 await host.hello(capabilities);
 const renders=(surface:string,instance:string)=>host.messages.filter((m):m is Extract<PluginMessage,{type:'render'}>=>m.type==='render'&&m.surface===surface&&m.instance===instance);
 const page=(surface:string,instance=PERSON)=>{const t=host.tree(surface,instance);if(!t||t.type!=='page')throw Error(`No page accepted for ${surface} ${instance}: ${JSON.stringify(host.rejected)}`);return t as Page;};
 const table=(p:Page,id:string)=>find(p,'table',id);
 const event=(surface:string,instance:string,name:string,payload?:unknown)=>host.event(surface,name,payload,{instance,origin:instance===PERSON?'person':'agent',agent:'Test Agent'});
 /** Asks for the Actions items' drawers (`ui.lazy-panes`), as ToolBelt does for the selected row or the rows an agent reads or acts on. */
 const drawers=(instance=PERSON,ids=state.actions.items.map(i=>i.id))=>host.panes('screen:actions',{'act-items':ids},instance);
 return {host,state,data,renders,page,table,event,drawers,open:(surface:string,instance=PERSON,view?:ViewState)=>host.open(surface,instance,view)};
}

/** SDK Explorer as ToolBelt names it when it calls a service (`caller`). */
export const SELF:ServiceCaller={plugin:manifest.id,name:manifest.name,repo:manifest.repo};
/** What ToolBelt tells a plugin that uses a service nobody provides. */
export const NOBODY:ServiceState={state:'unavailable',reason:'No installed plugin provides explorer-missing 1.0.'};
/**
 * The services SDK Explorer uses, as ToolBelt serves them: echo and records are its own, so their
 * calls go to its own provider with itself as the caller (any method: echo answers unknown ones), and
 * explorer-missing has no provider.
 */
export const selfServices=(host:()=>ReturnType<typeof fakeHost>):Record<string,FakeService>=>{
 const relay=(method:string,service='echo')=>async(params:unknown)=>{const a=await host().call(service,method,params,{caller:SELF});if(!a.ok)throw new ServiceCallError(a.error.code,a.error.message);return a.data;};
 const records=manifest.services.provides.find((p:{id:string})=>p.id==='records');
 return {
  echo:{state:{state:'available',provider:{id:manifest.id,name:manifest.name,version:manifest.version,api:manifest.services.provides[0].api}},methods:{echo:relay('echo'),shout:relay('shout')}},
  records:{state:{state:'available',provider:{id:manifest.id,name:manifest.name,version:manifest.version,api:records.api}},methods:{get:relay('get','records'),list:relay('list','records')}},
  'explorer-missing':{state:NOBODY},
 };
};
