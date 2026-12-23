import {test,expect} from '@playwright/test';
test('Personae: private profile facets, lazy paging and source link fit the panel',async({page})=>{
 await page.goto('/');
 await page.locator('.header-actions [data-panel="settings"]').click();
 await expect(page.locator('#panel')).toBeVisible();
 await page.evaluate(async()=>{
  const {mountNpcProfiles}=await import('/npc-profiles.js');
  const parent=document.querySelector('#panel-content');parent.replaceChildren();
  const host=document.createElement('div');host.className='memory-view';parent.append(host);
  window.profileCalls=[];window.profileSource=[];
  const records=Array.from({length:42},(_,i)=>({id:'p'+i,name:i===0?'Alma — deliberately long NPC name':'Character '+i,origin:i===0?'canon':'unknown',count:i===0?3:0,facets:i===0?[
   {facet:'personality',text:'Silver patience',status:'current',hidden:false,message:13,quote:'Exact source.'},
   {facet:'personality',text:'Earlier fear',status:'historical',hidden:true,knows:['Alma'],message:5},
   {facet:'preferences',text:'Possibly likes tea',status:'unreviewed',hidden:true,knows:['Rin'],message:15,quote:'<script>literal text</script>'}
  ]:[]}));
  mountNpcProfiles(host,{story:'s',revision:1,npcProfilesCount:42},{read:async offset=>{window.profileCalls.push(offset);return {story:'s',revision:1,collection:'npcProfiles',count:42,offset,records:records.slice(offset,offset+40),next:offset===0?40:null}},onSource:n=>window.profileSource.push(n)});
 });
 expect(await page.evaluate(()=>window.profileCalls)).toEqual([]);
 await page.locator('.npc-profiles > summary').click();
 await expect(page.locator('.npc-profile-card')).toHaveCount(40);
 const first=page.locator('.npc-profile-card').first();
 await first.locator(':scope > summary').click();
 await expect(first.getByText('Silver patience',{exact:true})).toBeVisible();
 await expect(first.getByText('Знающие на момент источника: Alma')).toBeVisible();
 await expect(first.getByText('Заявленные знающие (не проверено): Rin')).toBeVisible();
 const proof=first.locator('.npc-profile-row').filter({hasText:'Possibly likes tea'}).locator('.npc-profile-proof');
 await proof.locator('summary').click();
 await expect(proof.locator('blockquote')).toHaveText('<script>literal text</script>');
 await proof.getByRole('button',{name:'К сообщению'}).click();
 expect(await page.evaluate(()=>window.profileSource)).toEqual([15]);
 await page.getByRole('button',{name:'Показать ещё 2'}).click();
 await expect(page.locator('.npc-profile-card')).toHaveCount(42);
 expect(await page.evaluate(()=>window.profileCalls)).toEqual([0,40]);
 expect(await page.locator('.npc-profiles').evaluate(e=>e.scrollWidth<=e.clientWidth+2)).toBeTruthy();
});
