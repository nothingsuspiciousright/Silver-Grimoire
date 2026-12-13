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
