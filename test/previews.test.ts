// Approval previews and person-only fields through the production SDK and its fake host: each kind
// of mark, marks on rows not on screen, a decline with a reason, null, an answer later than
// ToolBelt's 2 s, and that describing sends nothing and changes nothing.
import {expect,test} from 'bun:test';
import {PERSON,PREVIEW_LIMITS} from '@toolbelt/sdk';
import {ACTIONS,FORMS} from '../src/declarations';
import {FIXTURE_NOTE} from '../src/actions';
import {find,started} from './host';

const AGENT='agent:s1:actions';
type Started=Awaited<ReturnType<typeof started>>;
/** Previews an agent's action; the fake host throws if anything else was sent, and the state must not change. */
async function preview(t:Started,name:string,payload?:unknown,timeout?:number){
 const before=JSON.stringify(t.state);
 const p=await t.host.preview('screen:actions',name,payload,{instance:AGENT,agent:'Test Agent',...(timeout?{timeout}:{})});
 expect(JSON.stringify(t.state)).toBe(before);
 return p;
}

test('declarations: which actions describe themselves, and the pane field that stays the person’s',()=>{
 const previewed=Object.entries(ACTIONS).filter(([,d])=>'preview'in d&&d.preview).map(([id])=>id).sort();
 expect(previewed).toEqual(['add-three','ask-confirm','item-add-note','item-clear-note','item-delete','item-raise','preview-decline','preview-none','preview-slow']);
 // The fallbacks show describe, so every action whose preview can be missing has one. (Plain
 // comparisons: Bun's asymmetric matchers write into the object they're compared with.)
 for(const id of ['preview-decline','preview-slow','preview-none']){const d=ACTIONS[id as keyof typeof ACTIONS] as {effect:string,describe?:string};expect(d.effect).toBe('write');expect(typeof d.describe).toBe('string');}
 const pane=structuredClone(FORMS['item-pane']);
 expect(pane.fields.priority.describe).toContain('Raise priority');
 expect({...pane,fields:{priority:{...pane.fields.priority,describe:''}}}).toEqual({effect:'write',fields:{priority:{agent:false,describe:''}}});
});

test('a change, an addition and a removal on the pane’s fields, and a removal of the whole row',async()=>{
 const t=await started();
 try{
  await t.open('screen:actions',AGENT);await t.drawers(AGENT);
  expect(await preview(t,'item-raise',{rowId:'i1'})).toEqual({text:'Raises **Water the fixture plant** from *Normal* to *High* priority. Only this in-memory fixture changes.',marks:[{kind:'change',row:'i1',form:'item-pane',field:'priority',from:'Normal',to:'High'}]});
  expect(await preview(t,'item-add-note',{rowId:'i2'})).toEqual({text:`Adds the note *${FIXTURE_NOTE}* to **Label the demo boxes**.`,marks:[{kind:'add',row:'i2',form:'item-pane',field:'note',to:FIXTURE_NOTE}]});
  expect(await preview(t,'item-clear-note',{rowId:'i1'})).toEqual({text:'Clears the note of **Water the fixture plant**. Revert in its history puts it back.',marks:[{kind:'remove',row:'i1',form:'item-pane',field:'note',from:'Every other day.'}]});
  const del=await preview(t,'item-delete',{rowId:'i3'});
  expect(del.text).toContain('Deletes **Archive last week’s fixtures** (Low priority, done)');
  expect(del.marks).toEqual([{kind:'remove',row:'i3'}]);
  // The marks name what the row's pane really has.
  const pane=find(t.page('screen:actions',AGENT),'table','act-items').rows.find(r=>r.id==='i1')!.pane!;
  expect(pane[0]).toMatchObject({type:'form',id:'item-pane'});
  const fields=(pane[0] as Extract<typeof pane[0],{type:'form'}>).fields.map(f=>f.id);
  for(const field of ['priority','note'])expect(fields).toContain(field);
  // Running them does what the previews said.
  await t.event('screen:actions',AGENT,'item-raise',{rowId:'i1'});
  await t.event('screen:actions',AGENT,'item-add-note',{rowId:'i2'});
  await t.event('screen:actions',AGENT,'item-clear-note',{rowId:'i1'});
  expect(t.state.actions.items.slice(0,2).map(i=>[i.priority,i.note])).toEqual([['high',''],['high',FIXTURE_NOTE]]);
  expect(t.host.rejected).toEqual([]);
 }finally{await t.host.close();}
});

test('marks on rows that aren’t on screen carry text, so ToolBelt lists them under the prose',async()=>{
 const t=await started();
 try{
  const p=await preview(t,'add-three',{rowId:'effects'});
  expect(p.text).toContain('- **Fixture item 4**\n- **Fixture item 5**\n- **Fixture item 6**');
  expect(p.marks).toEqual([4,5,6].map(n=>({kind:'add',row:`i${n}`,to:`Fixture item ${n}`,note:'a new row'})));
  expect(p.text!.length).toBeLessThanOrEqual(PREVIEW_LIMITS.text);
  const r=await t.event('screen:actions',PERSON,'add-three',{rowId:'effects'});
  expect(r.data).toEqual({ids:['i4','i5','i6']});
 }finally{await t.host.close();}
});

test('declines: a reason when the payload can’t be described, null for no preview, and an answer too late',async()=>{
 const t=await started();
 try{
  await t.open('screen:actions',AGENT);
  expect(await preview(t,'preview-decline',{rowId:'previews'})).toEqual({unavailable:'SDK Explorer declines to describe this one on purpose, to show the fallback.'});
  expect(await preview(t,'item-raise',{rowId:'gone'})).toEqual({unavailable:'That item is gone; read the screen again.'});
  t.state.actions.items[1]!.priority='high';
  expect(await preview(t,'item-raise',{rowId:'i2'})).toEqual({unavailable:'“Label the demo boxes” is already High priority.'});
  expect(await preview(t,'item-clear-note',{rowId:'i2'})).toEqual({unavailable:'“Label the demo boxes” has no note to clear.'});
  // null and an action without a preview both answer with neither text nor a reason.
  expect(await preview(t,'preview-none',{rowId:'previews'})).toEqual({});
  expect(await preview(t,'item-done',{rowId:'i1'})).toEqual({});
  // ToolBelt waits 2 s: Describe slowly answers later, so the host shows describe instead.
  await expect(preview(t,'preview-slow',{rowId:'previews'})).rejects.toThrow('no preview of preview-slow in 2000 ms');
  await Bun.sleep(t.state.actions.slowPreviewMs-2000+100);
  const late=await preview(t,'preview-slow',{rowId:'previews'},t.state.actions.slowPreviewMs+1000);
  expect(late.text).toContain('This arrived too late');
  // Running them only counts the run.
  for(const id of ['preview-decline','preview-slow','preview-none'])expect(await t.event('screen:actions',AGENT,id,{rowId:'previews'})).toMatchObject({handled:true,data:{runs:1}});
  await t.open('screen:actions');
  expect(JSON.stringify(find(t.page('screen:actions'),'card','previews'))).toContain('ran 1×');
 }finally{await t.host.close();}
},15_000);
