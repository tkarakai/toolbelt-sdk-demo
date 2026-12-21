// An agent's change made from a value it read (SDK 0.19.0, `agent.field-expect`): the SDK checks
// the event's `expect` against a fresh render of the agent's instance before SDK Explorer's handler
// runs, and answers a conflict without calling it when the field changed since. Nothing in the plugin.
import {expect,test} from 'bun:test';
import {PERSON} from '@toolbelt/sdk';
import {started} from './host';

const AGENT='agent:s1:actions';

test('an agent’s pane field change goes through while the field holds what it read, and is refused once someone changed it',async()=>{
 const t=await started();
 try{
  await t.open('screen:actions',AGENT);await t.drawers(AGENT);
  const note=(value:string,read:string)=>t.host.event('screen:actions','field',{form:'item-pane',field:'note',value,rowId:'i1'},{instance:AGENT,origin:'agent',agent:'Test Agent',expect:{value:read}});
  const before=t.state.actions.items[0]!.note;
  expect(await note('From the agent',before)).toMatchObject({handled:true});
  expect(t.state.actions.items[0]?.note).toBe('From the agent');
  // The person changes it; the agent's next change was made from the value before that.
  await t.event('screen:actions',PERSON,'field',{form:'item-pane',field:'note',value:'From the person',rowId:'i1'});
  const refused=await note('Again from the agent','From the agent');
  expect(refused).toMatchObject({handled:false,error:expect.stringContaining('conflict'),conflict:{value:'From the person'}});
  expect(t.state.actions.items[0]?.note).toBe('From the person');
  expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});
