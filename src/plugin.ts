import {dataDir,InvalidInput,packageRoot,payload,type Context,type EventResult,type PluginDefinition} from '@toolbelt/sdk';
import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {initialState,logEvent,screen,event,viewChanged,type State} from './scenarios';
import {ECHO,echoService,serviceChanged,serviceStateChanged,servicesEvent,USED} from './services';
import {sampleLines} from './lines';
import {declarations,savedLabelKinds,SCREENS} from './views';
import {floating,floatingEvent,floatingInView,floatingVoice} from './floating';
import {ACTIONS,FORMS} from './declarations';
import {linkSearch} from './tag-search';
import {askClosed,askPreview} from './ask';
import {RECORDS,recordsChanged,recordsEvent,recordsService,recordsState} from './records';
import {formatLines,formatsEvent,lineSent,preferencesChanged} from './formats';
import {keyboardClosed} from './keyboard';
import {actionsPreview,actionsRevert,instanceClosed,instanceOpened,outcome,recordEvent,revertAnswered} from './actions';

/** A folder in the data folder that snapshots leave out (`history.exclude`): what's in it is rebuilt from the state. */
export const CACHE='cache';
/**
 * SDK Explorer's definition (protocol 3). Every action id and form is declared with its effect; views
 * are SDK-owned, and their declarations come from data (label filters) that `start` loads, so the SDK
 * sends them again after `start` without a `declare()` call. The host saves the person's view, so only
 * the counter and the label kinds are persisted here. `cache/summary.json` is rewritten from the state
 * after each change; it can always be rebuilt, so snapshots leave the folder out (`history.exclude`).
 */
export function sdkExplorer(state:State=initialState()):PluginDefinition{
 const file=()=>join(dataDir(),'demo.json');
 /** Rebuilds the cache from the state (write-then-rename, so a reader never sees half a file). */
 const rebuild=()=>{
  const dir=join(dataDir(),CACHE),path=join(dir,'summary.json');mkdirSync(dir,{recursive:true});
  const items=state.actions.items;
  writeFileSync(`${path}.tmp`,JSON.stringify({rebuilt:new Date().toISOString(),count:state.count,labelKinds:state.labelKinds,items:items.length,open:items.filter(i=>!i.done).length},null,1));
  renameSync(`${path}.tmp`,path);state.cache={writes:(state.cache?.writes??0)+1,at:Date.now()};
 };
 /** Pushes the lines (`ui.lines`) when they differ from the last push; a host without the capability gets nothing. */
 let pushed='';
 // The Formats tab's formatted line joins the samples when it's on; it changes with the preferences.
 const pushLines=(c:Pick<Context,'lines'>)=>{const lines=[...sampleLines(state.lines),...formatLines(state.formats)],key=JSON.stringify(lines);if(key===pushed)return;pushed=key;c.lines(lines);lineSent(state.formats);};
 const save=()=>{writeFileSync(file(),JSON.stringify({count:state.count,labelKinds:state.labelKinds}));rebuild();};
 return {
  views:()=>declarations(state),
  actions:ACTIONS,
  forms:FORMS,
  // Snapshots of the data folder leave out the rebuildable cache: changes in it don't count, and a restore leaves it as it is.
  history:{exclude:[CACHE]},
  // Services it provides (manifest services.provides): echo, which it also calls itself.
  // records: fixture records with facets (SDK 0.37.0), which the Records tab's linked item uses too.
  services:{[ECHO]:echoService(state.services,c=>c.invalidate('screen:services')),[RECORDS]:recordsService(state.records)},
  start(c){
   state.hostCapabilities=[...c.capabilities];state.sandbox=c.sandbox;state.formats.prefs=state.records.prefs=c.preferences;mkdirSync(dataDir(),{recursive:true});
   if(existsSync(file())){const saved=JSON.parse(readFileSync(file(),'utf8'));state.count=Number(saved.count)||0;state.labelKinds=savedLabelKinds(saved.labelKinds)??state.labelKinds;}
   state.packageFixture=readFileSync(payload("example.txt"),"utf8").trim();state.packagePath=packageRoot();c.badge(state.count);
   // Lines start empty: the Lines tab sends the samples when the person asks.
   pushLines(c);
   // What ToolBelt says about the services it uses comes once it's ready (onServiceState); until then they read unavailable.
   for(const id of USED)serviceStateChanged(state.services,id,c.services.state(id));
   rebuild();
  },
  prepare:async()=>({ready:!state.defer,...(state.defer?{reason:'SDK Explorer simulated unsafe operation. Turn off Defer in Lifecycle.'}:{})}),
  stop(){save();},
  render:{...Object.fromEntries(SCREENS.map(id=>[`screen:${id}`,(c:Context,view:Parameters<typeof screen>[2])=>screen(id,state,view,c)])),floating:()=>floating(state.floating,state.hostCapabilities)},
  // The fixture voice (`ui.voice`): counts the audio it hears and plays a tone back. Nothing is kept.
  voice:floatingVoice(state.floating),
  // The screen in view (`in-view`): the floating window's In view page shows it and its last changes.
  onInView(inView,c){floatingInView(state.floating,inView);c.invalidate('floating');},
  // records becoming available means anything may have changed while SDK Explorer couldn't hear: the linked item reads it again.
  async onServiceState(service,status,c){serviceStateChanged(state.services,service,status);c.invalidate('screen:services');if(service===RECORDS&&await recordsState(state.records,status,c,state.hostCapabilities))c.invalidate('screen:records');},
  // Change signals for echo (`services.changes`): not an event, so it only records and redraws, without a toast.
  // For records, the linked item reads the record again and reconciles (level-triggered), unless it's missing signals on purpose.
  async onServiceChange(service,change,c){
   if(serviceChanged(state.services,service,change))c.invalidate('screen:services');
   if(service===RECORDS&&await recordsChanged(state.records,change,c,state.hostCapabilities))c.invalidate('screen:records');
  },
  // Language & region (`preferences`): screens render again by themselves; the formatted line is plain text, so it goes again.
  onPreferences(preferences,c){state.records.prefs=preferences;if(preferencesChanged(state.formats,preferences))pushLines(c);},
  onView(surface,view,c){const r=viewChanged(state,surface,view);c.invalidate('screen:output','screen:lifecycle');return r;},
  onOpen(surface,c,{instance,origin}){instanceOpened(state.actions,surface,instance,origin);c.invalidate('screen:actions');},
  onClose(surface,c,{instance}){instanceClosed(state.actions,surface,instance);if(surface==='screen:actions')askClosed(state.ask,instance);if(surface==='screen:forms')keyboardClosed(state.keyboard,instance);c.invalidate('screen:actions');},
  // A catalog the plugin searches (`ui.tag-search`): Forms › Links' pickers find fixtures by topic too. Reads only.
  onTagSearch:(catalog,query)=>catalog==='links'?linkSearch(query):null,
  // Approval previews: describes an agent's change before the person allows it. Reads only.
  // Delete project's preview is a summary with what its dialog picked (agent.preview-summary, agent.summary-choices).
  async onPreview(surface,name,payload,_c,{instance}){if(surface==='screen:actions'&&name==='ask-confirm')return askPreview(state.ask,instance);const r=surface==='screen:actions'?await actionsPreview(state.actions,name,payload,state.hostCapabilities.includes('ui.history')):'unknown';return r==='unknown'?null:r;},
  // Per-record history: the person reverts a record of an action declared `revertible: true`.
  onRevert(record,c){
   try{actionsRevert(state.actions,record,c);}
   catch(error){revertAnswered(state.actions,record,`${error instanceof InvalidInput?'refused':'failed'}: ${(error as Error).message}`);c.invalidate();throw error;}
   revertAnswered(state.actions,record,'put back');c.invalidate();save();
  },
  async onEvent(surface,name,payload,c,info){
   let result:EventResult;
   try{
    if(surface==='floating')result=floatingEvent(state.floating,name,payload,c)?undefined:false;
    else{
     // The Services and Records tabs' calls wait for their answer; everything else is handled at once.
     let served=await servicesEvent(state.services,name,payload,c);
     if(served==='unknown')served=await recordsEvent(state.records,name,payload,c,state.hostCapabilities);
     if(served==='unknown')served=formatsEvent(state.formats,name,payload,c,state.hostCapabilities);
     if(served==='unknown')result=event(state,name,payload,c,info);
     else{logEvent(state,name,payload,info);result=served;c.invalidate();}
    }
   }
   catch(error){recordEvent(state.actions,surface,name,info,outcome(undefined,error));c.invalidate('screen:actions');throw error;}
   recordEvent(state.actions,surface,name,info,outcome(result));c.invalidate('screen:actions');
   // Whatever changed the Lines fixtures (a row, a line's button, a toast's Undo), the popover gets the new set.
   pushLines(c);
   save();
   return result;
  },
 };
}
