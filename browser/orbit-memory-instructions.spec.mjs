import {test,expect} from '@playwright/test';

for(const model of ['mock','gemini-4-neon'])test('Astral Orbit shows compiler memory guidance separately · '+model,async({page})=>{
 await page.addInitScript(model=>localStorage.setItem('starlight-connections-v1',JSON.stringify({
  profiles:[{id:'orbit-model',name:'Orbit model',endpoint:'https://example.invalid/v1',model,keyless:true}],selected:'orbit-model',stories:{}
 })),model);
 let modelRequests=0;
 await page.route('**/api/generate',route=>{modelRequests++;return route.abort()});
 await page.goto('/');
 await page.evaluate(async()=>{
  const post=async(path,body)=>{
   const response=await fetch('/api/'+path,{method:'POST',headers:{'X-Starlight-Import':'1','Content-Type':'application/json'},body:JSON.stringify(body)});
   if(!response.ok)throw Error(await response.text());return response.json();
  };
  let story=await post('stories',{title:'Orbit instructions test',text:'<ru>An ordinary opening.</ru><en><details closed><summary>recap</summary>Opening.</details></en>'});
  story=await post('stories/'+story.id,{op:'memory',revision:story.revision,action:{type:'chronicle-enable',enabled:true}});
  await (await import('/narrative.js')).openStory(story.id);
 });
 await expect(page.locator('.message .body')).toContainText('An ordinary opening.');
 // Capture the genuine compiler response through the ordinary Orbit button.
 // The mock family tests fallback; Gemini tests real local tokenization if the pack is installed.
 const response=page.waitForResponse(r=>r.url().endsWith('/api/spectrum/preview')&&r.request().method()==='POST');
 await page.locator('#orbit-toggle').click();
 const result=await (await response).json();
 const count=page.locator('#context-counter .orbit-context-line').filter({has:page.getByText('Инструкции памяти',{exact:true})});
 await expect(count).toBeVisible();
 expect(result.budget.memoryInstructionTokens).toBeGreaterThan(0);
 const value=await count.locator('.orbit-context-value').textContent();
 const blocks=result.tokenization?.status==='local-text'?result.tokenization.blocks.filter(b=>/^memory:(recap|profile|nomina|echoes|psyche|divergence|narrative|layer-identity)-instruction$/.test(b.source)):null;
 const tokens=blocks?blocks.reduce((n,b)=>n+b.tokens,0):result.budget.memoryInstructionTokens;
 expect(value.replace(/[^0-9]/g,'')).toBe(String(tokens));
 expect(modelRequests).toBe(0);
 console.log('Orbit '+model+' '+(result.tokenization?.status??'fallback')+' '+tokens+' instruction tokens');
});
