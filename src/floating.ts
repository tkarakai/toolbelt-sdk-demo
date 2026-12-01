// The SDK Explorer's floating window (`ui.floating`): an ask bar with grouped suggestions that grows
// into a panel with a fixture conversation, a form or a long list. Nothing is sent anywhere: answers
// are canned, "work" is a timer, and the voice only counts the audio it hears and plays a tone back.
// Optional capabilities, each with a fallback for hosts without it:
// - `ui.conversation-steps`: "Answer with steps" plays a work log (a thought, tool calls, an approval
//   wait, `working`); without it the conversation gets the same messages minus thoughts and status.
// - `ui.conversation-more`: "Show 4 earlier messages" above the first message; without it, none.
// - `ui.floating-meter`: a fixture context ring that fills with each answer; without it, the
//   subtitle says "context N%".
// - `ui.voice`: a microphone beside the box; without it, no microphone.
import type {Action,Context,Message,Node,Suggestion,VoicePlayed,VoiceStart,VoiceState} from '@toolbelt/sdk';

export type FloatingPage='chat'|'form'|'list';
/** A voice session: how much audio it heard, and the clip it's playing, if any. */
type VoiceSession={session:string,heard:number,shownAt:number,state:VoiceState,muted:boolean,playing?:string,clips:number};
export type FloatingState={mode:'bar'|'panel',page:FloatingPage,messages:Message[],busy:boolean,fields:{title:string,size:string,pinned:boolean},
 /** A work log is playing (`working`). */working:boolean,/** The fixture context, 0–1. */context:number,/** The earlier messages were loaded. */earlier:boolean,voice?:VoiceSession,timers:ReturnType<typeof setTimeout>[]};
type Effects=Pick<Context,'invalidate'|'toast'>;

/** How long simulated work keeps the sidebar item spinning. */
export const BUSY_MS=3000;
/** When each step of "Answer with steps" happens, from the question. */
export const STEP_MS=[0,1200,2000,2800,4400];
/** Seconds of heard audio between the voice's tones. */
export const TONE_EVERY_S=3;
const START=Date.now();
const MINUTE=60_000;

export const initialFloating=():FloatingState=>({mode:'bar',page:'chat',messages:[],busy:false,fields:{title:'Fixture window',size:'medium',pinned:false},working:false,context:0,earlier:false,timers:[]});

/** Earlier "chats", shown under Continue with the time they were last used. */
const RECENT=[{id:'floating-recent-1',label:'Which fixtures are overdue?',metaAt:START-12*MINUTE},{id:'floating-recent-2',label:'Summarize the demo queue',metaAt:START-26*60*MINUTE}];
const TRY:Suggestion[]=[
 {id:'floating-steps',label:'Answer with steps',icon:'list-checks',group:'Try',meta:`${STEP_MS.at(-1)!/1000} s`},
 {id:'floating-page-form',label:'Open a panel with a form',icon:'sliders-horizontal',group:'Try',meta:'Panel'},
 {id:'floating-page-list',label:'Open a long list that scrolls',icon:'list',group:'Try',meta:'40 rows'},
 {id:'floating-busy',label:'Simulate background work',icon:'loader',group:'Try',meta:`${BUSY_MS/1000} s`},
];
export const SUGGESTIONS:Suggestion[]=[...RECENT.map(r=>({...r,icon:'rotate-ccw-clock',group:'Continue'})),...TRY];
/** What "Show 4 earlier messages" loads, before the first. */
export const EARLIER:Message[]=[
 {role:'user',author:'You',text:'What is this window?',at:START-40*MINUTE},
 {role:'assistant',author:'Explorer',text:'A fixture chat in a **floating window**. Nothing leaves it.',at:START-40*MINUTE+4000},
 {role:'user',author:'You',text:'Does anything here change real data?',at:START-38*MINUTE},
 {role:'assistant',author:'Explorer',text:'No: every answer, step and tool call is canned.',at:START-38*MINUTE+3000},
];

const answer=(question:string):Message=>({role:'assistant',author:'Explorer',text:`A canned answer to **${question.replace(/[*_`]/g,'')}**. Nothing was sent anywhere.\n\nMinimize this window (− or Esc) to shrink it into its sidebar item; ⌘J or the item brings it back.`,at:Date.now()});
const ROWS=Array.from({length:40},(_,i)=>({id:`row-${i+1}`,title:`Fixture row ${i+1}`,subtitle:i%3?'Disposable':'Pinned fixture',icon:i%3?'file':'pin',metaAt:START-i*37*MINUTE,actions:[{id:'floating-pick',label:'Pick',icon:'arrow-right'}]}));

/** Without `ui.conversation-steps`: no thoughts, and tool calls without their status. */
export const withoutSteps=(messages:Message[]):Message[]=>messages.filter(m=>m.role!=='thought').map(m=>m.tool?.status?{...m,tool:{name:m.tool.name,...(m.tool.detail!==undefined?{detail:m.tool.detail}:{})}}:m);

function composer(f:FloatingState,caps:readonly string[]):Node{
 const v=f.voice;
 const voice=caps.includes('ui.voice')?{voice:{label:'Talk to the Explorer',...(v?{state:v.muted?'listening' as const:v.state,words:`Heard ${v.heard.toFixed(1)} s of audio. Nothing is transcribed.`,hint:v.muted?'Muted':`A tone every ${TONE_EVERY_S} s of audio`}:{})}}:{};
 return{type:'composer',id:'floating-ask',single:true,placeholder:'Ask the Explorer…',action:{id:'floating-ask',label:'Ask'},...voice};
}

/** The fixture context: a ring (`ui.floating-meter`) or the subtitle's "context N%". */
function context(f:FloatingState,caps:readonly string[],subtitle:string){
 const pct=Math.round(f.context*100);
 if(!caps.includes('ui.floating-meter'))return{subtitle:f.context?`${subtitle} · context ${pct}%`:subtitle};
 return{subtitle,meter:{value:f.context,label:`Fixture context ${pct}% full`,detail:'Grows with each answer: amber from 40%, red from 65%',tone:f.context>=0.65?'danger' as const:f.context>=0.4?'warning' as const:'default' as const,busy:f.working}};
}

/** The `floating` surface's tree, for a host offering `caps`. */
export function floating(f:FloatingState,caps:readonly string[]=[]):Node{
 const actions:Action[]=[{id:'floating-new',label:'New chat',icon:'square-pen'},{id:'floating-page-form',label:'Form',icon:'sliders-horizontal'},{id:'floating-page-list',label:'List',icon:'list'},{id:'floating-busy',label:'Simulate work',icon:'loader'}];
 const ask=composer(f,caps);
 if(f.mode==='bar')return{type:'floating',mode:'bar',busy:f.busy||f.working,suggestions:SUGGESTIONS,children:[ask]};
 const steps=caps.includes('ui.conversation-steps');
 const more=caps.includes('ui.conversation-more')&&f.messages.length&&!f.earlier?{more:{id:'floating-earlier',label:`Show ${EARLIER.length} earlier messages`}}:{};
 const chat:Node={type:'conversation',id:'floating-chat',empty:'Ask something below.',messages:steps?f.messages:withoutSteps(f.messages),...more,...(steps?{working:f.working}:{})};
 const children:Node[]=f.page==='chat'?[chat,ask]
  :f.page==='form'?[{type:'text',text:'In a floating window, labels stack above their controls without a card. The panel scrolls like a page.',tone:'muted'},{type:'form',id:'floating-form',fields:[{type:'text',id:'title',label:'Title',value:f.fields.title},{type:'select',id:'size',label:'Size',value:f.fields.size,options:[{value:'small',label:'Small'},{value:'medium',label:'Medium'},{value:'large',label:'Large'}]},{type:'switch',id:'pinned',label:'Pinned',value:f.fields.pinned,description:'A fixture switch; nothing changes.'}]}]
  :[{type:'list',id:'floating-list',items:ROWS}];
 return{type:'floating',mode:'panel',...context(f,caps,{chat:'Fixture chat',form:'Form',list:'List'}[f.page]),busy:f.busy||f.working,actions,children};
}

const grow=(f:FloatingState)=>{f.context=Math.min(0.95,f.context+0.12);};
const stamp=(m:Message):Message=>Object.assign(m,{at:Date.now()});
const stop=(f:FloatingState)=>{for(const t of f.timers)clearTimeout(t);f.timers=[];f.working=false;};

/** "Answer with steps": a thought, three tool calls (one waits for approval), a note between them, then the answer. */
function workLog(f:FloatingState,c:Effects){
 stop(f);
 const question='Which fixtures need me today?';
 f.mode='panel';f.page='chat';f.working=true;
 f.messages.push({role:'user',author:'You',text:question,at:Date.now()});
 const read:Message={role:'tool',text:'fixture · queue',tool:{name:'read_screen',status:'running',detail:'{"plugin":"sdk-demo","screen":"queue"}'}};
 const lookup:Message={role:'tool',text:'fixture · due today',tool:{name:'fixture_lookup',status:'running'}};
 const act:Message={role:'tool',text:'fixture · mark reviewed',tool:{name:'run_action',status:'waiting'}};
 const steps:(()=>void)[]=[
  ()=>f.messages.push({role:'thought',text:'The queue holds the fixtures. Marking one reviewed is a change, so it needs an OK first.',at:Date.now()}),
  ()=>f.messages.push(stamp(read)),
  ()=>{read.tool!.status='done';read.tool!.detail+='\n→ 6 fixtures, 2 due today';f.messages.push(stamp(lookup));},
  ()=>{lookup.tool!.status='done';f.messages.push({role:'assistant',author:'Explorer',text:'Two are due. One needs your OK to mark reviewed (a fixture: nothing changes).',at:Date.now()},stamp(act));},
  ()=>{act.tool!.status='done';f.working=false;grow(f);f.messages.push({role:'assistant',author:'Explorer',text:'**Two fixtures** need you today: *Unread fixture* and *Working fixture*. I marked the first one reviewed.',at:Date.now()});},
 ];
 // The tool messages are kept and changed in place, so a call's status updates its row.
 steps.forEach((step,i)=>f.timers.push(setTimeout(()=>{step();c.invalidate('floating');},STEP_MS[i])));
}

/** Events from the floating surface. Returns false for names it doesn't know. */
export function floatingEvent(f:FloatingState,name:string,payload:any,c:Effects):boolean{
 const recent=RECENT.find(r=>r.id===name);
 if(recent){stop(f);f.mode='panel';f.page='chat';f.earlier=false;f.messages=[{role:'user',author:'You',text:recent.label,at:recent.metaAt},answer(recent.label)];}
 else switch(name){
  case'floating-ask':{const text=String(payload?.text??'').trim();if(!text)break;f.mode='panel';f.page='chat';f.messages.push({role:'user',author:'You',text,at:Date.now()},answer(text));grow(f);break;}
  case'floating-steps':workLog(f,c);break;
  case'floating-earlier':if(!f.earlier){f.earlier=true;f.messages.unshift(...EARLIER);}break;
  case'floating-new':stop(f);f.mode='bar';f.page='chat';f.messages=[];f.earlier=false;f.context=0;break;
  case'floating-page-form':f.mode='panel';f.page='form';break;
  case'floating-page-list':f.mode='panel';f.page='list';break;
  case'floating-busy':if(f.busy)break;f.busy=true;setTimeout(()=>{f.busy=false;c.invalidate('floating');},BUSY_MS);c.toast('Working for a few seconds: minimize the window to see its sidebar item spin, then a dot.');break;
  case'floating-pick':c.toast(`Picked ${String(payload?.rowId??payload?.item??'a row')}`);break;
  case'field':{const field=String(payload?.field),value=payload?.value;if(field==='title'||field==='size')f.fields[field]=String(value??'');else if(field==='pinned')f.fields.pinned=value===true;break;}
  default:return false;
 }
 c.invalidate('floating');
 return true;
}

/** A short tone with soft edges, as PCM16 at `rate`: what the fixture voice "says". */
export function tone(rate=24000,seconds=0.35,hz=660):Int16Array{
 const n=Math.round(rate*seconds),out=new Int16Array(n),fade=Math.round(rate*0.03);
 for(let i=0;i<n;i++){const edge=Math.min(1,i/fade,(n-1-i)/fade);out[i]=Math.round(Math.sin(2*Math.PI*hz*i/rate)*edge*0.25*32767);}
 return out;
}

/**
 * The fixture voice (`ui.voice`): it counts the seconds of audio it hears (nothing is transcribed
 * or kept) and plays a tone every `TONE_EVERY_S` of them; muting pauses the count.
 */
export const floatingVoice=(f:FloatingState)=>({
 start(start:VoiceStart,c:Context){f.voice={session:start.session,heard:0,shownAt:0,state:'listening',muted:false,clips:0};c.invalidate('floating');},
 audio(session:string,pcm:Int16Array,c:Context){
  const v=f.voice;if(!v||v.session!==session||v.muted)return;
  const before=Math.floor(v.heard/TONE_EVERY_S);v.heard+=pcm.length/16000;
  if(Math.floor(v.heard/TONE_EVERY_S)>before&&!v.playing){v.playing=`tone-${++v.clips}`;v.state='speaking';c.voice.play(session,v.playing,tone(),{rate:24000,last:true});}
  // At most a few redraws a second, however small the chunks.
  if(v.heard-v.shownAt>=0.5||v.state==='speaking'){v.shownAt=v.heard;c.invalidate('floating');}
 },
 played(played:VoicePlayed,c:Context){const v=f.voice;if(!v||v.session!==played.session||v.playing!==played.clip)return;v.playing=undefined;v.state='listening';c.invalidate('floating');},
 mute(session:string,on:boolean,c:Context){const v=f.voice;if(!v||v.session!==session)return;v.muted=on;if(on&&v.playing){c.voice.flush(session);v.playing=undefined;v.state='listening';}c.invalidate('floating');},
 stop(session:string,_reason:unknown,c:Context){if(f.voice?.session!==session)return;f.voice=undefined;c.invalidate('floating');},
});
