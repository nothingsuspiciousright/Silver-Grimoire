import {test,expect} from '@playwright/test';
test('mobile preview embeds actual app at selected CSS width and rotates',async({page})=>{
 await page.goto('/mobile');const frame=page.frameLocator('#app');await expect(frame.locator('.demo')).toBeVisible();
 await expect.poll(()=>page.locator('#app').evaluate(e=>e.contentWindow.innerWidth)).toBe(390);
 await page.locator('#device').selectOption('320,640');await expect.poll(()=>page.locator('#app').evaluate(e=>e.contentWindow.innerWidth)).toBe(320);
 await expect(frame.locator('.mobile-nav')).toHaveCount(0);await frame.getByRole('button',{name:'Меню',exact:true}).click();await expect(frame.locator('#panel-title')).toHaveText('Silver Control Atlas');await frame.getByRole('button',{name:'Закрыть меню',exact:true}).click();await page.locator('#rotate').click();await expect.poll(()=>page.locator('#app').evaluate(e=>e.contentWindow.innerWidth)).toBe(640);
 await page.locator('#keyboard').click();await expect.poll(()=>page.locator('#app').evaluate(e=>e.contentWindow.innerHeight)).toBeLessThan(320);
 await page.locator('#rotate').click();await page.locator('#keyboard').click();
 await frame.locator('#orbit-toggle').click();await frame.locator('#orbit-menu [data-panel="appearance"]').click();await expect(frame.locator('#panel-title')).toHaveText('Appearance Studio');
});

test('mobile header portrait preserves full prose width and optional centered composition',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 const sizes=await page.evaluate(()=>{document.body.dataset.avatars='on';document.body.dataset.reading='reader';document.body.dataset.mobilePortrait='header';document.documentElement.style.setProperty('--avatar-size','96px');
 const m=document.createElement('article');m.className='message has-portrait assistant';m.style.cssText='position:fixed;top:100px;left:0;right:0;z-index:100';m.innerHTML='<div class="tarot-rail"><div class="tarot-stick"><button class="tarot-card"></button><div class="cartographer-meta">#1</div></div></div><div class="heading">Story title</div><div class="scene-header manuscript-header">Scene location</div><div class="body">Full width prose</div>';document.body.append(m);
 const width=()=>({message:m.clientWidth,body:m.querySelector('.body').clientWidth,rail:m.querySelector('.tarot-rail').getBoundingClientRect().toJSON(),article:m.getBoundingClientRect().toJSON()});
 const header=width();document.body.dataset.mobilePortrait='center';const center=width();document.body.dataset.mobilePortrait='side';const side=width();m.remove();return {header,center,side}});
 expect(sizes.header.body).toBeGreaterThan(sizes.side.body+65);expect(sizes.center.body).toBeGreaterThan(sizes.side.body+65);expect(Math.abs(sizes.center.rail.left+sizes.center.rail.width/2-sizes.center.article.left-sizes.center.article.width/2)).toBeLessThan(2);
});

test('mobile portrait has equal left and right gutters in side and header layouts',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 const gaps=await page.evaluate(()=>{
  document.body.dataset.avatars='on';document.body.dataset.reading='reader';
  document.documentElement.style.setProperty('--avatar-size','96px');
  const m=document.createElement('article');m.className='message has-portrait assistant';m.style.cssText='position:fixed;top:100px;left:0;right:0';
  m.innerHTML='<div class="tarot-rail"><div class="tarot-stick"><button class="tarot-card"></button></div></div><div class="heading">Story title</div><div class="scene-header manuscript-header">Scene location</div><div class="body">Full width prose</div>';document.body.append(m);
  const measure=()=>{const a=m.getBoundingClientRect(),c=m.querySelector('.tarot-card').getBoundingClientRect(),h=m.querySelector('.heading').getBoundingClientRect();return [c.left-a.left-parseFloat(getComputedStyle(m).borderLeftWidth),h.left-c.right,a.right-h.right-parseFloat(getComputedStyle(m).borderRightWidth),c.width]};
  const out=[];for(const pad of [8,16,30]){document.documentElement.style.setProperty('--pad',pad+'px');for(const mode of ['side','header']){document.body.dataset.mobilePortrait=mode;out.push(measure())}}m.remove();return out;
 });
 for(const [left,right,end,portraitWidth] of gaps){expect(Math.abs(left-right)).toBeLessThan(1.1);expect(left).toBeCloseTo(6,0);expect(end).toBeLessThanOrEqual(8.1);expect(portraitWidth).toBeCloseTo(96,0)}
});

test('expanded mobile message actions stay in one row even with a large portrait and lunar bookmark',async({page})=>{
 await page.goto('/');
 for(const width of [320,360,390]){
  await page.setViewportSize({width,height:844});
  const result=await page.evaluate(()=>{
   document.body.dataset.avatars='on';document.body.dataset.reading='normal';document.body.dataset.mobilePortrait='side';
   document.documentElement.style.setProperty('--avatar-size','96px');
   const article=document.createElement('article');article.className='message assistant has-portrait has-lunar-bookmark';article.style.cssText='position:fixed;left:3px;right:3px;top:80px';
   const icon='<button class="post-icon"><svg viewBox="0 0 24 24"><path d="M3 3L20 20"/></svg></button>';
   article.innerHTML='<div class="heading"><div class="post-top"><span class="post-name">Dark Neverland · The Neverending Night</span><div class="post-actions">'+icon.repeat(2)+'<button class="post-icon quick-quote" hidden>Q</button><div class="post-menu">'+icon.repeat(6)+'</div></div></div></div>';
   document.body.append(article);
   const measure=()=>{const toolbar=article.querySelector('.post-actions'),a=toolbar.getBoundingClientRect(),icons=[...toolbar.querySelectorAll('.post-icon:not([hidden])')].map(x=>x.getBoundingClientRect());return {count:icons.length,spread:Math.max(...icons.map(x=>x.top))-Math.min(...icons.map(x=>x.top)),overflow:Math.max(0,...icons.map(x=>Math.max(a.left-x.left,x.right-a.right))),minWidth:Math.min(...icons.map(x=>x.width))}};
   const normal=measure();article.querySelector('.quick-quote').hidden=false;const selected=measure();article.remove();return {normal,selected}
  });
  expect(result.normal.count).toBe(8);expect(result.selected.count).toBe(9);
  for(const state of [result.normal,result.selected]){expect(state.spread).toBeLessThan(1);expect(state.overflow).toBeLessThan(1);expect(state.minWidth).toBeGreaterThan(10)}
 }
});

test('shared mobile panel header stays compact across section titles',async({page})=>{
 await page.setViewportSize({width:320,height:640});await page.goto('/');
 await page.getByRole('button',{name:'Меню',exact:true}).click();
 const geometry=await page.locator('#panel .panel-top').evaluate(n=>{
  const measure=()=>({height:n.getBoundingClientRect().height,icon:n.querySelector('svg').getBoundingClientRect().width,kicker:getComputedStyle(n.querySelector('#panel-kicker')).display});
  const initial=measure();n.querySelector('h2').textContent='A very long title that should never make the header taller on narrow phones';return {initial,long:measure()}
 });
 for(const g of [geometry.initial,geometry.long]){expect(g.height).toBeLessThanOrEqual(46);expect(g.icon).toBeLessThanOrEqual(24);expect(g.kicker).toBe('none')}
});

test('book reading ribbon keeps a large hit target and a small top-seam ornament',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 const boxes=await page.evaluate(()=>{
  document.body.dataset.avatars='on';document.body.dataset.reading='book';document.documentElement.style.setProperty('--avatar-size','96px');
  const m=document.createElement('article');m.className='message has-portrait assistant';m.style.cssText='position:fixed;left:3px;right:3px;top:100px';
  m.innerHTML='<div class="tarot-rail"><div class="tarot-stick"><button class="tarot-card"></button></div></div><div class="heading">Story</div><div class="scene-header">Scene</div><div class="body">Prose</div><button class="reading-ribbon book-ribbon-control" aria-pressed="true" aria-label="Убрать ленту чтения">⌑</button>';
  document.body.append(m);const out=[];for(const layout of ['side','header','center']){document.body.dataset.mobilePortrait=layout;const a=m.getBoundingClientRect(),b=m.querySelector('.reading-ribbon').getBoundingClientRect(),style=getComputedStyle(m);out.push({top:b.top-a.top-parseFloat(style.borderTopWidth),left:b.left-a.left-parseFloat(style.borderLeftWidth),width:b.width,height:b.height,ornamentWidth:parseFloat(getComputedStyle(m.querySelector('.reading-ribbon'),'::before').width),ornamentHeight:parseFloat(getComputedStyle(m.querySelector('.reading-ribbon'),'::before').height)})}m.remove();return out
 });for(const b of boxes){expect(Math.abs(b.top)).toBeLessThan(1.1);expect(b.left).toBeGreaterThanOrEqual(0);expect(b.left).toBeLessThanOrEqual(6.1);expect(b.width).toBeCloseTo(28,0);expect(b.height).toBeCloseTo(30,0);expect(b.ornamentWidth).toBeCloseTo(9,0);expect(b.ornamentHeight).toBeCloseTo(22,0)}
});


test('composer clips complete rows and fades only the upper scrolled draft edge',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 const draft=page.locator('#narrative-draft');
 await draft.evaluate(e=>{document.documentElement.style.setProperty('--composer-height','62px');e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))});
 await expect(draft).toHaveAttribute('data-overflow-above','false');
 const geometry=await draft.evaluate(e=>{const c=getComputedStyle(e);return {height:e.clientHeight,line:parseFloat(c.lineHeight),top:parseFloat(c.paddingTop),bottom:parseFloat(c.paddingBottom),mask:c.maskImage,round:CSS.supports('height','round(down,50px,20px)')}});
 expect(geometry.top).toBe(0);expect(geometry.bottom).toBe(0);expect(geometry.mask).toBe('none');if(geometry.round)expect(geometry.height%geometry.line).toBe(0);
 const value=Array.from({length:18},(_,i)=>'Draft line '+i).join('\n');
 await draft.evaluate((e,value)=>{e.value=value;e.scrollTop=0;e.dispatchEvent(new Event('input',{bubbles:true}))},value);
 await expect(draft).toHaveAttribute('data-overflow-above','false');await expect(draft).toHaveCSS('mask-image','none');
 await draft.evaluate(e=>{e.scrollTop=e.scrollHeight;e.dispatchEvent(new Event('scroll'))});
 await expect(draft).toHaveAttribute('data-overflow-above','true');await expect(draft).toHaveCSS('mask-image',/linear-gradient/);
 await expect(draft).toHaveValue(value);
 await expect(draft).toHaveCSS('scrollbar-width','none');
 await expect(draft).toHaveCSS('overflow-y','auto');
 expect(await draft.evaluate(e=>e.scrollTop>0&&e.scrollHeight>e.clientHeight)).toBe(true);
 await draft.evaluate(e=>{e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))});
 await expect(draft).toHaveAttribute('data-overflow-above','false');
});
