// Actions › Dialogs that ask, through the production SDK and its fake host: a subject list, choice
// cards starting with nothing picked, a boxed card, and the approval summary with what was picked
// (agent.preview-summary, agent.summary-choices). Each capability's fallback too.
import {expect,test} from 'bun:test';
import {PERSON,type Node} from '@toolbelt/sdk';
import {validateTree} from '@toolbelt/sdk/validation';
import {find,manifest,started,type Page} from './host';

const AGENT='agent:s1:actions';
const ALL=[...manifest.capabilities.required,...manifest.capabilities.optional];
const without=(...caps:string[])=>ALL.filter(c=>!caps.includes(c));
const dialogOf=(p:Page)=>{if(!p.dialog)throw Error('No dialog open');return p.dialog;};
const select=(p:Page)=>{const f=find({type:'page',children:dialogOf(p).children} as Node,'form','ask-form').fields[0]!;if(f.type!=='select')throw Error('Expected a select');return f;};

test('the dialog: a subject list, choice cards with nothing picked, a boxed card, Delete disabled until picked',async()=>{
 const t=await started();
 try{
  await t.open('screen:actions',AGENT);
  await t.event('screen:actions',AGENT,'ask-open');
  const p=t.page('screen:actions',AGENT),d=dialogOf(p);
  expect(d.id).toBe('ask-delete');
  expect(d.children.map(n=>[n.type,'id'in n?n.id:''])).toEqual([['list','ask-subject'],['form','ask-form'],['card','ask-note']]);
  expect(d.children[0]).toMatchObject({appearance:'subject',items:[{title:'#P1 Kitchen fixture'}]});
  expect(d.children[2]).toMatchObject({boxed:true,tone:'warning'});
  const f=select(p);
  expect(f).toMatchObject({appearance:'cards',value:'',label:'What happens to the 3 items under it?'});
  expect(f.options.map(o=>[o.value,o.tone??null,!!o.description])).toEqual([['keep',null,true],['delete','danger',true]]);
  expect(d.actions?.[0]).toMatchObject({id:'ask-confirm',disabled:true});
  // The person's screen has no dialog: it is the agent's copy's alone.
  await t.open('screen:actions');expect(t.page('screen:actions',PERSON).dialog).toBeUndefined();
  // Delete with nothing picked is refused, saying what to pick.
  const early=await t.event('screen:actions',AGENT,'ask-confirm');
  expect(early.handled).toBe(true);expect(early.error).toContain('Pick an answer first');
  await t.event('screen:actions',AGENT,'field',{form:'ask-form',field:'under',value:'delete'});
  expect(dialogOf(t.page('screen:actions',AGENT)).actions?.[0]?.disabled).toBe(false);
  expect(t.host.rejected).toEqual([]);expect(t.host.invalid).toEqual([]);
 }finally{await t.host.close();}
});

test('the approval summary says what was picked and lists the items it reaches, nested by depth',async()=>{
 const t=await started();
 try{
  await t.open('screen:actions',AGENT);
  const describe=async()=>{const before=JSON.stringify(t.state);const p=await t.host.preview('screen:actions','ask-confirm',undefined,{instance:AGENT,agent:'Test Agent'});expect(JSON.stringify(t.state)).toBe(before);return p;};
  expect(await describe()).toEqual({unavailable:'Open Delete project… first.'});
  await t.event('screen:actions',AGENT,'ask-open');
  expect((await describe()).unavailable).toContain('Pick an answer first');
  await t.event('screen:actions',AGENT,'field',{form:'ask-form',field:'under',value:'delete'});
  const p=await describe();
  expect(p.summary).toMatchObject({verb:'Delete',tone:'danger',item:'project',subjects:[{title:'Kitchen fixture',ref:'#P1'}],changes:[]});
  expect(p.summary?.choices).toEqual([{question:'What happens to the 3 items under it?',answer:'Delete them too',description:'#P2, #P3, #P4 go with it. Restore fixture brings everything back.',tone:'danger',items:[{title:'Pick the tiles',ref:'#P2',depth:0},{title:'Order tile samples',ref:'#P3',depth:1},{title:'Book the fitter',ref:'#P4',depth:0}]}]);
  await t.event('screen:actions',AGENT,'field',{form:'ask-form',field:'under',value:'keep'});
  expect((await describe()).summary?.choices?.[0]).toMatchObject({answer:'Keep them',tone:'change'});
  // Running it does what the summary said.
  const r=await t.event('screen:actions',AGENT,'ask-confirm');
  expect(r.handled).toBe(true);expect(r.error).toBeUndefined();
  expect(t.state.ask.project).toBeNull();expect(t.state.ask.items.map(i=>[i.ref,i.depth])).toEqual([['#P2',0],['#P3',0],['#P4',0]]);
  expect(t.page('screen:actions',AGENT).dialog).toBeUndefined();
  expect(await describe()).toEqual({unavailable:'The project is gone already; Restore fixture brings it back.'});
  // Restore puts it back; restoring again finds nothing to do (event.unchanged).
  expect((await t.event('screen:actions',PERSON,'ask-restore')).unchanged).toBeUndefined();
  expect((await t.event('screen:actions',PERSON,'ask-restore')).unchanged).toBe(true);
 }finally{await t.host.close();}
});

test('Delete them too deletes the items with the project',async()=>{
 const t=await started();
 try{
  await t.open('screen:actions');
  await t.event('screen:actions',PERSON,'ask-open');
  await t.event('screen:actions',PERSON,'field',{form:'ask-form',field:'under',value:'delete'});
  await t.event('screen:actions',PERSON,'ask-confirm');
  expect(t.state.ask).toMatchObject({project:null,items:[],last:'#P1 Kitchen fixture deleted · 3 items with it'});
  expect(find(t.page('screen:actions'),'card','ask').actions?.[0]).toMatchObject({id:'ask-open',disabled:true});
 }finally{await t.host.close();}
});

test('fallbacks: a plain list, a dropdown with Keep them picked, no boxed card, and the summary as prose or without choices',async()=>{
 const t=await started(undefined,undefined,without('ui.list-subject','ui.choice-cards','ui.select-unpicked','ui.card-boxed','agent.preview-summary'));
 try{
  await t.open('screen:actions',AGENT);
  await t.event('screen:actions',AGENT,'ask-open');
  const p=t.page('screen:actions',AGENT),d=dialogOf(p),f=select(p);
  expect(d.children[0]).not.toHaveProperty('appearance');expect(d.children[2]).not.toHaveProperty('boxed');
  expect(f).not.toHaveProperty('appearance');expect(f.value).toBe('keep');
  expect(f.options).toEqual([{value:'keep',label:'Keep them'},{value:'delete',label:'Delete them too'}]);
  expect(d.actions?.[0]?.disabled).toBe(false);
  expect(()=>validateTree(p)).not.toThrow();
  // Without agent.preview-summary the SDK sends the summary as prose.
  const prose=await t.host.preview('screen:actions','ask-confirm',undefined,{instance:AGENT,agent:'Test Agent'});
  expect(prose.summary).toBeUndefined();
  expect(prose.text).toContain('**Delete: #P1 Kitchen fixture**');
  expect(prose.text).toContain('What happens to the 3 items under it? → Keep them');
  expect(t.host.rejected).toEqual([]);
 }finally{await t.host.close();}
 // A host with summaries but not their choices gets the summary without them.
 const u=await started(undefined,undefined,without('agent.summary-choices'));
 try{
  await u.open('screen:actions',AGENT);await u.event('screen:actions',AGENT,'ask-open');
  await u.event('screen:actions',AGENT,'field',{form:'ask-form',field:'under',value:'keep'});
  const p=await u.host.preview('screen:actions','ask-confirm',undefined,{instance:AGENT,agent:'Test Agent'});
  expect(p.summary?.verb).toBe('Delete');expect(p.summary).not.toHaveProperty('choices');
 }finally{await u.host.close();}
});
