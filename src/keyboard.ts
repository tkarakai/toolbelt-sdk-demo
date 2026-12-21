// The Forms tab's Dialogs and the keyboard card (ToolBelt 0.50.0): two fixture dialogs showing how
// ToolBelt's dialogs work by keyboard. Nothing here needs a capability: older hosts draw the same
// dialogs and only behave as they did.
// - Edit payment… has a long title, which ToolBelt shortens with … (hover or tap shows it whole); a
//   one-line Name field, where Return commits the text and saves the dialog; a free-form combobox
//   (Payee: typing on it opens it searching, the best match comes first, so Return picks it, and
//   "Use …" keeps your own text), a fixed one (Category: only its options) and a Note, where Return
//   starts a new line and ⌘Return saves.
// - Label fixture… focuses its `tags` field (`autofocus: true`) instead of the first field: the
//   keyboard lands on the field's Add button, not on its first label.
// Each instance keeps its own draft until Save; Save keeps the values in memory for the card.
import {InvalidInput,type Action,type Context,type Dialog,type EventInfo,type EventResult,type Field,type Node,type TagValue} from '@toolbelt/sdk';

export const PAYEES=['Northwind Energy Cooperative','Contoso Water','Fabrikam Broadband','Tailspin Rentals','Litware Insurance','Wide World Groceries'];
export const CATEGORIES=[{value:'utilities',label:'Utilities'},{value:'housing',label:'Housing'},{value:'groceries',label:'Groceries'},{value:'insurance',label:'Insurance'},{value:'subscriptions',label:'Subscriptions'}];
/** The long title a phone shortens with …: it names the payment in full. */
export const PAYMENT_TITLE='Edit the monthly electricity payment to Northwind Energy Cooperative';
export type Payment={name:string,payee:string,category:string,note:string};
export type KeyboardState={
 /** Each instance's open dialog and its draft, until Save or close. */
 drafts:Record<string,{dialog:'kbd-payment',draft:Payment}|{dialog:'kbd-labels',draft:{fixture:string,labels:TagValue[]}}>,
 payment:Payment,
 labels:TagValue[],
 /** How many times a dialog was saved. */
 saves:number,
};
export const initialKeyboard=():KeyboardState=>({drafts:{},payment:{name:'Electricity',payee:PAYEES[0]!,category:'utilities',note:''},labels:[{key:'area',value:'Home'}],saves:0});

const action=(id:string,label:string,extra:Partial<Action>={}):Action=>({id,label,...extra});
const LABEL_KEYS=[{key:'priority',label:'Priority',color:'orange' as const,values:['High','Medium','Low']},{key:'area',label:'Area',color:'blue' as const,values:['Home','Work','Car'],freeform:true}];
const categoryLabel=(v:string)=>CATEGORIES.find(c=>c.value===v)?.label??v;
const labelsText=(v:TagValue[])=>v.length?v.map(t=>t.value?`${t.key}: ${t.value}`:t.key).join(', '):'none';

function paymentDialog(d:Payment):Dialog{
 const fields:Field[]=[
  {type:'text',id:'name',label:'Name',value:d.name,placeholder:'Electricity',description:'A one-line field: Return commits what you typed and saves.'},
  {type:'combobox',id:'payee',label:'Payee',value:d.payee,freeform:true,placeholder:'Type to search payees',options:PAYEES.map(p=>({value:p,label:p})),description:'Free-form: type on it to search. The best match comes first, so Return picks it; “Use …” keeps your own text.'},
  {type:'combobox',id:'category',label:'Category',value:d.category,placeholder:'Choose a category',options:CATEGORIES,description:'Fixed: only these categories.'},
  {type:'textarea',id:'note',label:'Note',value:d.note,rows:3,placeholder:'Optional',description:'Return starts a new line here; ⌘Return saves from anywhere.'},
 ];
 return {id:'kbd-payment',title:PAYMENT_TITLE,description:'A fixture: nothing is paid. Its long title stays on one line with …; hover or tap it to read it whole.',
  children:[{type:'form',id:'kbd-payment-form',fields}],
  actions:[action('kbd-payment-save','Save',{primary:true})]};
}
function labelsDialog(d:{fixture:string,labels:TagValue[]}):Dialog{
 return {id:'kbd-labels',title:'Label fixture',description:'The plugin focuses Labels (autofocus: true), so the keyboard starts on its Add button: Return opens the picker.',
  children:[{type:'form',id:'kbd-labels-form',fields:[
   {type:'text',id:'fixture',label:'Fixture',value:d.fixture,description:'The first field, which a dialog focuses unless the plugin says otherwise.'},
   {type:'tags',id:'labels',label:'Labels',value:d.labels,keys:LABEL_KEYS,autofocus:true,description:'autofocus: true on a tags field lands on its Add button (ToolBelt 0.50.0), not on its first label.'},
  ]}],
  actions:[action('kbd-labels-save','Save',{primary:true})]};
}

/** The card on the Forms tab, and the dialog of `instance` when it has one open. */
export function keyboardCard(k:KeyboardState,instance:string):{card:Node,dialog?:Dialog}{
 const open=k.drafts[instance];
 const p=k.payment;
 const card:Node={type:'card',id:'keyboard',title:'Dialogs and the keyboard',
  description:'Return saves a dialog from a one-line field; multi-line fields keep it for new lines and open lists for picking. Typing on a closed combobox searches it. A tags field the plugin focuses starts on its Add button. Esc closes without saving.',
  actions:[action('kbd-payment-open','Edit payment…',{icon:'pencil'}),action('kbd-labels-open','Label fixture…',{icon:'tag'})],
  children:[{type:'details',items:[
   {label:'Payment',value:`${p.name} · ${p.payee} · ${categoryLabel(p.category)}`},
   {label:'Note',value:p.note||'none'},
   {label:'Labels',value:labelsText(k.labels)},
   {label:'Saved',value:k.saves?`${k.saves} time${k.saves===1?'':'s'}`:'not yet: open a dialog, type, press Return'},
  ]}]};
 if(!open)return {card};
 return {card,dialog:open.dialog==='kbd-payment'?paymentDialog(open.draft):labelsDialog(open.draft)};
}

const isTags=(v:unknown):v is TagValue[]=>Array.isArray(v)&&v.every(t=>!!t&&typeof t==='object'&&typeof (t as TagValue).key==='string');

/** Events of the card and its dialogs; `'unknown'` for others. */
export function keyboardEvent(k:KeyboardState,name:string,payload:any,c:Pick<Context,'toast'>,{instance}:Pick<EventInfo,'instance'>):EventResult|'unknown'{
 const open=k.drafts[instance];
 switch(name){
  case'kbd-payment-open':k.drafts[instance]={dialog:'kbd-payment',draft:{...k.payment}};return;
  case'kbd-labels-open':k.drafts[instance]={dialog:'kbd-labels',draft:{fixture:'Water bill',labels:structuredClone(k.labels)}};return;
  case'kbd-payment-save':{
   if(open?.dialog!=='kbd-payment')throw new InvalidInput('Open Edit payment… first');
   if(!open.draft.name.trim())throw new InvalidInput('Name the payment first');
   k.payment={...open.draft,name:open.draft.name.trim()};k.saves++;delete k.drafts[instance];
   c.toast(`Saved ${k.payment.name} (a fixture)`,'success');return;
  }
  case'kbd-labels-save':{
   if(open?.dialog!=='kbd-labels')throw new InvalidInput('Open Label fixture… first');
   k.labels=open.draft.labels;k.saves++;delete k.drafts[instance];
   c.toast(`Labels saved: ${labelsText(k.labels)}`,'success');return;
  }
  case'dialog-close':if(payload?.dialog!=='kbd-payment'&&payload?.dialog!=='kbd-labels')return 'unknown';delete k.drafts[instance];return;
  case'field':{
   if(payload?.form!=='kbd-payment-form'&&payload?.form!=='kbd-labels-form')return 'unknown';
   if(!open)return false;
   const {field,value}=payload;
   if(open.dialog==='kbd-payment'&&payload.form==='kbd-payment-form'){
    if(field==='category'){if(!CATEGORIES.some(o=>o.value===value))throw new InvalidInput(`Category takes one of ${CATEGORIES.map(o=>o.label).join(', ')}`);open.draft.category=value;return;}
    if(field==='name'||field==='payee'||field==='note'){
     const text=String(value??'');if(field!=='note'&&text.length>80)throw new InvalidInput(`${field==='name'?'Name':'Payee'} takes at most 80 characters`);
     open.draft[field as 'name'|'payee'|'note']=text;return;
    }
    return false;
   }
   if(open.dialog==='kbd-labels'&&payload.form==='kbd-labels-form'){
    if(field==='fixture'){open.draft.fixture=String(value??'');return;}
    if(field==='labels'){if(!isTags(value))throw new InvalidInput('Labels take a list of { key, value }');open.draft.labels=value.map(t=>({key:t.key,...(t.value!==undefined?{value:String(t.value)}:{})}));return;}
   }
   return false;
  }
  default:return 'unknown';
 }
}

/** A closed instance takes its dialog with it. */
export const keyboardClosed=(k:KeyboardState,instance:string)=>{delete k.drafts[instance];};
