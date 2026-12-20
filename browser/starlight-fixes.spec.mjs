import {test,expect} from '@playwright/test';

test('changing the target replans without API generation and deleting a draft pauses it',async({page})=>{
 await page.goto('/');
 const id=await page.evaluate(async()=>{
  async function post(path,body){
   const res=await fetch('/api/'+path,{method:'POST',headers:{'X-Starlight-Import':'1','Content-Type':'application/json'},body:JSON.stringify(body)});
   if(!res.ok)throw Error(await res.text());return res.json();
  }
  const settings=await (await fetch('/api/chronicle/settings',{headers:{'X-Starlight-Import':'1'}})).json();
  await post('chronicle/settings',{revision:settings.revision,settings:{recent:1,budget:16000,autoPrepare:true,autoGenerate:false,recapsPerVolume:2,volumesPerEpoch:5,reservePercent:0,context:100000,maxOutput:8192}});
  let v=await post('stories',{title:'Resize',text:'First'});
  for(const text of ['Second','Tail'])v=await post('stories/'+v.id,{op:'append',revision:v.revision,text});
  v=await post('stories/'+v.id,{op:'memory',revision:v.revision,action:{type:'chronicle-enable',enabled:true}});
  await (await import('/narrative.js')).openStory(v.id);return v.id;
 });
 const requests=[];
 page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/chronicle'))requests.push(r.postDataJSON().op)});
 await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel=memory]').click();
 await page.getByText('Расширенные настройки',{exact:true}).click();
 const target=page.getByLabel('Recaps per volume',{exact:true});
 await target.fill('3');await target.blur();
 await expect(page.getByText(/2\/3 ready/)).toBeVisible();
 await target.fill('1');await target.blur();
 await expect(page.getByText(/Draft ready · #1–1/)).toBeVisible();
 const d=page.locator('.memory-draft-panel');
 if(!await d.evaluate(e=>e.open))await d.locator(':scope > summary').click();
 page.once('dialog',dialog=>dialog.accept());
 await d.getByText('Удалить черновик тома').click();
 await expect(d).toHaveCount(0);
 await expect(page.getByText(/Черновик удалён/)).toBeVisible();
 expect(requests).toEqual(['resize-draft','discard-draft']);
 const data=await page.evaluate(async id=>(await fetch('/api/stories/'+id+'/memory',{headers:{'X-Starlight-Import':'1'}})).json(),id);
 expect(data.messages).toBe(3);expect(data.memory.chronicleHold).toBe(true);
});
