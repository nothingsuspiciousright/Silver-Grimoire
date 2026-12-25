import {test,expect} from '@playwright/test';
test('Observatory console trace is opt-in and reaches selected and auxiliary profiles',async({page})=>{
 await page.addInitScript(()=>{localStorage.setItem('starlight-connections-v1',JSON.stringify({profiles:[{id:'trace-test',name:'Trace',endpoint:'https://example.com/v1',model:'test'}],selected:'trace-test'}))});
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu button.arcana-action[data-panel="observatory"]').click();
 const trace=page.getByLabel('Включить Console Trace',{exact:true});await expect(trace).not.toBeChecked();
 const read=()=>page.evaluate(async()=>{const m=await import('/connections.js');return [m.selectedConnection()?.consoleTrace,m.auxiliaryConnection('trace-test')?.consoleTrace,m.chronicleConnection(m.CURRENT_AUX_PROFILE)?.consoleTrace]});
 expect(await read()).toEqual([false,false,false]);await trace.check();expect(await read()).toEqual([true,true,true]);
 await trace.uncheck();expect(await read()).toEqual([false,false,false]);
});
