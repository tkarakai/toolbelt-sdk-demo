// Forms › Repeats (ui.recurrence-field, ui.recurrence-choices) and the field descriptions agents read
// in the map (forms.<id>.fields.<id>.describe), through the production SDK and its fake host.
import {expect,test} from 'bun:test';
import {PERSON} from '@toolbelt/sdk';
import {validateTree} from '@toolbelt/sdk/validation';
import {FORMS} from '../src/declarations';
import {localToday,occurrences,type Recurrence} from '@toolbelt/sdk';
import {initialState,repeatField,SETTLED} from '../src/scenarios';

/** What the description says comes next: the rule's next three dates after today, counted from Due. */
const next=`Every Monday. Next: ${occurrences({freq:'weekly',interval:1,byDay:[{day:'mo'}]} satisfies Recurrence,'2026-11-20T14:30',{after:localToday(),limit:3}).map(d=>d.slice(0,10)).join(', ')}`;
import {find,manifest,started} from './host';

const ALL=[...manifest.capabilities.required,...manifest.capabilities.optional];
const without=(...caps:string[])=>ALL.filter(c=>!caps.includes(c));
const repeat=(t:Awaited<ReturnType<typeof started>>)=>{const f=find(t.page('screen:forms'),'form','preferences').fields.find(x=>x.id.startsWith('repeat'))!;return f;};

test('Repeats: a rule counted from Due, presets, Doesn’t repeat and As soon as I settle it',async()=>{
 const t=await started();
 try{
  await t.open('screen:forms');
  const f=repeat(t);if(f.type!=='recurrence')throw Error('Expected a recurrence field');
  expect(f).toMatchObject({value:{freq:'weekly',interval:1,byDay:[{day:'mo'}]},anchor:'2026-11-20T14:30',none:'Doesn’t repeat',choices:[SETTLED]});
  expect(f.presets?.length).toBe(3);
  expect(f.description).toContain(next);
  await t.event('screen:forms',PERSON,'field',{form:'preferences',field:'repeat',value:'settled'});
  const settled=repeat(t);expect(settled).toMatchObject({value:'settled'});expect(settled.description).toContain('As soon as I settle it');
  await t.event('screen:forms',PERSON,'field',{form:'preferences',field:'repeat',value:null});
  expect(repeat(t).description).toContain('Doesn’t repeat');
  const bad=await t.event('screen:forms',PERSON,'field',{form:'preferences',field:'repeat',value:{freq:'hourly'}});
  expect(bad.error).toContain('Repeats takes a rule');
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('fallbacks: no choices without ui.recurrence-choices, plain text without ui.recurrence-field',async()=>{
 const t=await started(undefined,undefined,without('ui.recurrence-choices'));
 try{
  await t.open('screen:forms');const f=repeat(t);expect(f.type).toBe('recurrence');expect(f).not.toHaveProperty('choices');
  const r=await t.event('screen:forms',PERSON,'field',{form:'preferences',field:'repeat',value:'settled'});
  expect(r.error).toContain('Repeats takes a rule');
 }finally{await t.host.close();}
 const s=initialState();const f=repeatField(s);
 expect(f).toMatchObject({type:'text',id:'repeat-fallback',value:next});
 expect(()=>validateTree({type:'page',children:[{type:'form',id:'preferences',fields:[f]}]})).not.toThrow();
});

test('field descriptions for agents: what each Labels tag means, and what Repeats takes',async()=>{
 const t=await started();
 try{
  const hello=t.host.messages.find(m=>m.type==='hello');if(hello?.type!=='hello')throw Error('No hello');
  const fields=hello.declarations.forms?.preferences?.fields;
  expect(fields?.labels?.describe).toContain('priority (High, Medium or Low)');
  expect(fields?.repeat?.describe).toContain('settled');
  // Agents may fill both: only the describe is declared.
  expect(Object.keys(FORMS.preferences.fields.labels)).toEqual(['describe']);
 }finally{await t.host.close();}
});
