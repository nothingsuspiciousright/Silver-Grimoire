import {test,expect} from '@playwright/test';
test('memory repaint preserves expanded candidate cards, loaded pages and scroll after editing or removal',async({page})=>{
 await page.goto('/');
 const result=await page.evaluate(async()=>{
  const {mountMemoryPages,captureMemoryView,restoreMemoryView}=await import('/memory-live.js');
  const scroller=document.createElement('div');Object.assign(scroller.style,{height:'320px',width:'500px',overflow:'auto',overflowAnchor:'none',position:'fixed',top:'10px',left:'10px',zIndex:'99999',background:'white'});document.body.append(scroller);
  const host=document.createElement('div');scroller.append(host);
  const detail=(parent,key,label)=>{const d=document.createElement('details'),s=document.createElement('summary');d.dataset.memoryViewKey=key;s.textContent=label;s.style.height='30px';d.append(s);parent.append(d);return d};
  let records=Array.from({length:100},(_,id)=>({id,text:'Candidate '+id}));
  let drawer,list;
  const paint=()=>{host.replaceChildren();drawer=detail(host,'drawer','Settings');list=detail(drawer,'quarantine','Quarantine '+records.length);mountMemoryPages(list,records,(r,parent)=>{const d=detail(parent,'record:'+r.id,r.text);const editor=detail(d,'editor','Editor');const p=document.createElement('p');p.style.height='100px';p.textContent='Evidence';editor.append(p)})};
  const get=id=>host.querySelector('[data-memory-view-key="record:'+id+'"]');
  const open=d=>{d.open=true;d.dispatchEvent(new Event('toggle'))};
  const offset=d=>d.querySelector('summary').getBoundingClientRect().top-scroller.getBoundingClientRect().top;
  paint();open(drawer);open(list);list.querySelector(':scope > button').click();
  open(get(65));open(get(65).querySelector('details'));
  scroller.scrollTop+=offset(get(65))-12;
  const before=offset(get(65)),snapshot=captureMemoryView(host,scroller);
  records=records.map(r=>r.id===65?{...r,text:'Edited candidate'}:r);paint();restoreMemoryView(host,snapshot);
  const edited={open:drawer.open&&list.open&&get(65).open&&get(65).querySelector('details').open,count:list.querySelectorAll('[data-memory-view-key^="record:"]').length,delta:Math.abs(offset(get(65))-before),label:get(65).querySelector('summary').textContent};
  const deletion=captureMemoryView(host,scroller);records=records.filter(r=>r.id!==65);paint();restoreMemoryView(host,deletion);
  const removed={open:drawer.open&&list.open,count:list.querySelectorAll('[data-memory-view-key^="record:"]').length,delta:Math.abs(offset(get(66))-before),gone:!get(65)};
  scroller.remove();return {edited,removed};
 });
 expect(result.edited).toMatchObject({open:true,count:80,label:'Edited candidate'});
 expect(result.edited.delta).toBeLessThan(3);
 expect(result.removed).toMatchObject({open:true,count:80,gone:true});
 expect(result.removed.delta).toBeLessThan(3);
});

test('saved volume retries stay in advanced controls alongside a usable quarantine',async({page})=>{
 await page.goto('/');
 const id=await page.evaluate(async()=>{
  const res=await fetch('/api/stories',{method:'POST',headers:{'X-Starlight-Import':'1','Content-Type':'application/json'},body:JSON.stringify({title:'Memory retry '+Date.now(),text:'Scene'})});
  const {id}=await res.json();
  await (await import('/narrative.js')).openStory(id);
  return id;
 });
 const payments=[];
 page.on('request',req=>{if(req.method()==='POST'&&/\/api\/(?:chronicle|evidence)/.test(req.url()))payments.push(req.url())});
 await page.route('**/api/stories/'+id+'/memory?view=review',async route=>{
  const response=await route.fetch(),data=await response.json(),s=data.memory;
  const volume={id:'volume',title:'First',from:1,to:59,text:'Archive',source:Array.from({length:59},(_,i)=>({id:'m'+i,hash:'h'+i}))};
  const plan={volume:volume.id,kind:'both',from:1,to:59,signature:'attempt',manualOnly:true};
  Object.assign(data,{evidencePlans:[plan],evidenceAutoPlan:plan,messages:73});
  Object.assign(s,{mode:'chronicle',memoryPaused:false,volumes:[volume],evidenceQuarantine:Array.from({length:17},(_,i)=>({id:'q'+i,volumeId:volume.id,origin:'model',kind:'genesis',message:i+1,source:volume.source[i],text:'Pending',quote:'Quote',audit:{status:'quarantine',reason:'Review'}}))});
  await route.fulfill({response,json:data});
 });
 await page.locator('#orbit-toggle').click();
 await page.locator('#orbit-menu [data-panel=memory]').click();
 const panel=page.locator('.chronicle-dashboard');
 await expect(panel.getByRole('button',{name:/(?:Проверить|Разобрать) карантин · 17/})).toHaveCount(1);
 await expect(panel.getByRole('button',{name:/(?:Проверить|Разобрать) карантин · 17/})).toBeVisible();
 await expect(panel.locator('.chronicle-status')).toBeHidden();
 await expect(panel).not.toContainText('Повторить проверку источников');
 await expect(panel).not.toContainText('59 сообщ.');
 await expect(panel).toContainText('автоматически растёт до заданного лимита');
 await page.getByText('Расширенные настройки',{exact:true}).first().click();
 await page.getByText('✧ Подробности памяти · Genesis / Anima',{exact:true}).click();
 await expect(page.getByRole('button',{name:/Повторить извлечение .*#1–59/})).toBeVisible();
 expect(payments).toEqual([]);
});
