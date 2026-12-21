// Sandbox mode: ToolBelt sets TOOLBELT_SANDBOX=1 when it tests plugins; Lifecycle shows it.
import {test,expect} from 'bun:test';
import {initialState,screen} from '../src/scenarios';
import {started} from './host';

test('Lifecycle shows sandbox mode, from ctx.sandbox (TOOLBELT_SANDBOX) at start',async()=>{
 const off=JSON.stringify(screen('lifecycle',initialState()));expect(off).toContain('Sandbox mode');expect(off).toContain('Off · TOOLBELT_SANDBOX');
 const saved=process.env.TOOLBELT_SANDBOX;
 try{
  for(const value of ['1',undefined]){
   if(value===undefined)delete process.env.TOOLBELT_SANDBOX;else process.env.TOOLBELT_SANDBOX=value;
   const p=await started();
   try{await p.open('screen:lifecycle');const tree=JSON.stringify(p.host.tree('screen:lifecycle'));expect(tree).toContain(value==='1'?'On · ToolBelt is testing this plugin':'Off · TOOLBELT_SANDBOX');}finally{await p.host.close();}
  }
 }finally{if(saved===undefined)delete process.env.TOOLBELT_SANDBOX;else process.env.TOOLBELT_SANDBOX=saved;}
});

