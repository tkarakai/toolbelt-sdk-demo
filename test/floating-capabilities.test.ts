// The floating window's optional capabilities, each with its fallback: the work log
// (`ui.conversation-steps`), earlier messages (`ui.conversation-more`), the context ring
// (`ui.floating-meter`) and the fixture voice (`ui.voice`).
import {expect,test} from 'bun:test';
import {PERSON,type Message,type Node} from '@toolbelt/sdk';
import {EARLIER,floating,floatingEvent,initialFloating,STEP_MS,TONE_EVERY_S,withoutSteps} from '../src/floating';
import {started} from './host';

const ALL=['ui.conversation-steps','ui.conversation-more','ui.floating-meter','ui.voice'];
const effects=()=>{const invalidated:string[]=[];return{invalidated,c:{invalidate(...s:string[]){invalidated.push(...s);},toast(){}}};};
type Floating=Extract<Node,{type:'floating'}>;
const tree=(n:Node)=>n as Floating;
const chat=(n:Node)=>tree(n).children.find(c=>c.type==='conversation') as Extract<Node,{type:'conversation'}>;
const composer=(n:Node)=>tree(n).children.find(c=>c.type==='composer') as Extract<Node,{type:'composer'}>;

test('“Answer with steps” plays a work log: a thought, tool calls with their status, an approval wait, then the answer',async()=>{
 const f=initialFloating(),{c}=effects();
 floatingEvent(f,'floating-steps',{},c);
 expect(chat(floating(f,ALL)).working).toBe(true);
 await Bun.sleep(STEP_MS[3]!+100);
 const mid=chat(floating(f,ALL));
 expect(mid.messages.map(m=>m.role)).toEqual(['user','thought','tool','tool','assistant','tool']);
 expect(mid.messages.filter(m=>m.role==='tool').map(m=>m.tool?.status)).toEqual(['done','done','waiting']);
 expect(tree(floating(f,ALL)).meter?.busy).toBe(true);
 await Bun.sleep(STEP_MS.at(-1)!-STEP_MS[3]!+100);
 const done=chat(floating(f,ALL));
 expect(done.working).toBe(false);
 expect(done.messages.at(-1)).toMatchObject({role:'assistant'});
 expect(done.messages.filter(m=>m.role==='tool').map(m=>m.tool?.status)).toEqual(['done','done','done']);
 expect(done.messages.every(m=>m.at!==undefined)).toBe(true);
 // Without the capability: the same chat, minus thoughts and status, and no `working`.
 const older=chat(floating(f,[]));
 expect(older.working).toBeUndefined();
 expect(older.messages.some(m=>m.role==='thought')).toBe(false);
 expect(older.messages.every(m=>m.tool?.status===undefined)).toBe(true);
},10000);

test('a new chat stops a work log that is still playing',async()=>{
 const f=initialFloating(),{c}=effects();
 floatingEvent(f,'floating-steps',{},c);floatingEvent(f,'floating-new',{},c);
 await Bun.sleep(STEP_MS[2]!+50);
 expect(f).toMatchObject({mode:'bar',messages:[],working:false});
});

test('earlier messages load above the first, once, with ui.conversation-more; without it there is no button',()=>{
 const f=initialFloating(),{c}=effects();
 expect(chat({...floating(f,ALL)} as Node)).toBeUndefined(); // still the bar
 floatingEvent(f,'floating-ask',{text:'Hi'},c);
 expect(chat(floating(f,ALL)).more).toMatchObject({id:'floating-earlier',label:'Show 4 earlier messages'});
 expect(chat(floating(f,[])).more).toBeUndefined();
 floatingEvent(f,'floating-earlier',{},c);
 expect(f.messages.slice(0,EARLIER.length)).toEqual(EARLIER);
 expect(chat(floating(f,ALL)).more).toBeUndefined();
 floatingEvent(f,'floating-earlier',{},c);
 expect(f.messages).toHaveLength(EARLIER.length+2);
});

test('the fixture context is a ring that fills and turns amber, then red; without ui.floating-meter the subtitle says it',()=>{
 const f=initialFloating(),{c}=effects();
 const tones:string[]=[];
 for(let i=0;i<6;i++){floatingEvent(f,'floating-ask',{text:`Q${i}`},c);tones.push(tree(floating(f,ALL)).meter!.tone!);}
 expect(tones).toEqual(['default','default','default','warning','warning','danger']);
 expect(tree(floating(f,ALL)).meter).toMatchObject({value:f.context,label:'Fixture context 72% full'});
 expect(tree(floating(f,[]))).toMatchObject({subtitle:'Fixture chat · context 72%'});
 expect(tree(floating(f,[])).meter).toBeUndefined();
});

test('the composer offers a microphone only with ui.voice',()=>{
 const f=initialFloating();
 expect(composer(floating(f,ALL)).voice).toEqual({label:'Talk to the Explorer'});
 expect(composer(floating(f,[])).voice).toBeUndefined();
 expect(withoutSteps([{role:'tool',text:'x',tool:{name:'t',status:'done'}} as Message])).toEqual([{role:'tool',text:'x',tool:{name:'t'}}]);
});

test('the fixture voice counts what it hears, plays a tone back every few seconds, pauses while muted and ends',async()=>{
 const t=await started();
 try{
  await t.open('floating');
  const session=await t.host.voiceStart('floating','floating-ask');
  const strip=()=>composer(t.host.tree('floating')!).voice!;
  expect(strip()).toMatchObject({state:'listening'});
  const tenth=new Int16Array(1600);
  for(let i=0;i<TONE_EVERY_S*10+2;i++)t.host.voiceAudio(session,tenth);
  await t.host.idle();
  const audio=t.host.voice(session).filter(v=>v.type==='audio');
  expect(audio).toHaveLength(1);
  expect(audio[0]).toMatchObject({clip:'tone-1',rate:24000,last:true});
  expect(strip()).toMatchObject({state:'speaking'});
  expect(strip().words).toContain('s of audio');
  t.host.voicePlayed(session,'tone-1');await t.host.idle();
  expect(strip()).toMatchObject({state:'listening'});
  await t.host.voiceMute(session,true);
  const heard=t.state.floating.voice!.heard;
  for(let i=0;i<10;i++)t.host.voiceAudio(session,tenth);
  await t.host.idle();
  expect(t.state.floating.voice!.heard).toBe(heard);
  expect(strip().hint).toBe('Muted');
  await t.host.voiceStop(session);
  expect(t.state.floating.voice).toBeUndefined();
  expect(strip()).toEqual({label:'Talk to the Explorer'});
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('every new floating tree passes the host’s checks',async()=>{
 const t=await started();
 try{
  await t.open('floating');
  await t.event('floating',PERSON,'floating-steps');
  await Bun.sleep(STEP_MS.at(-1)!+100);
  await t.event('floating',PERSON,'floating-earlier');
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
  expect(chat(t.host.tree('floating')!).messages.length).toBe(EARLIER.length+7);
 }finally{await t.host.close();}
},10000);
