import {test,expect} from '@playwright/test';
const fixture=(count,options={})=>{
 const rows=options.noHeader?[]:[JSON.stringify({chat_metadata:{test:true}})];
 for(let i=0;i<count;i++){const mes='<ru>Scene '+(i+1)+' · Звёзды⠀'+('Море шумело. '.repeat(2+i%20))+'</ru><en>Recap '+(i+1)+'</en>';rows.push(JSON.stringify({name:'Narrator',mes,swipe_id:0,swipes:[mes,null,'<ru>Alternative '+(i+1)+'</ru>']}))}
 return Buffer.from((options.bom?'\uFEFF':'')+rows.join(options.crlf?'\r\n':'\n'));
};
async function open(page,buffer,name='fixture.jsonl'){await page.locator('#file').setInputFiles({name,mimeType:'text/plain',buffer});await expect(page.locator('#jump')).toBeEnabled()}
const row=(p,id)=>p.locator('.message[data-id="'+(id-1)+'"]');
async function jump(p,id){await p.locator('#orbit-toggle').click();await p.locator('#number').fill(String(id));await p.locator('#jump').click();await expect(row(p,id)).toBeVisible();await expect(p.locator('#position')).toHaveText(new RegExp('^'+id+' / '))}
for(const count of [300,1000,3000,10000])test('random access '+count,async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));await page.goto('/');await open(page,fixture(count));
 await expect(row(page,1)).toContainText('Scene 1');await jump(page,Math.floor(count/2));await jump(page,count);await jump(page,1);
 expect(await page.locator('.message').count()).toBeLessThanOrEqual(40);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 expect(await page.locator('#canvas').evaluate(e=>e.offsetHeight)).toBeLessThan(2010000);
 expect(errors).toEqual([]);
});
test('swipes survive cache eviction, raw mode and rapid jumps',async({page})=>{
 await page.goto('/');await open(page,fixture(3000));await jump(page,100);await row(page,100).getByRole('button',{name:'Следующий вариант'}).click();await expect(row(page,100)).toContainText('Alternative 100');
 for(const id of [400,800,1200,1600,2000,2400,2800,100])await jump(page,id);
 await expect(row(page,100)).toContainText('Alternative 100');
 await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('raw');await expect(row(page,100)).toContainText('<ru>Alternative 100</ru>');
 await page.evaluate(()=>{for(const id of [2000,3,1500,3000,22]){document.querySelector('#number').value=id;document.querySelector('#jump').click()}});
 await expect(row(page,22)).toContainText('Scene 22');await expect(page.locator('#position')).toHaveText(/^22 \/ /);
});
test('reopen same file restores location; replacing file does not',async({page})=>{
 await page.goto('/');const data=fixture(300);await open(page,data);await jump(page,150);
 await page.locator('#cancel').click();await expect(page.locator('#jump')).toBeDisabled();await open(page,data);
 await expect(row(page,150)).toContainText('Scene 150');await expect(page.locator('#position')).toHaveText(/^150 \/ /);
 await open(page,fixture(301));await expect(row(page,1)).toContainText('Scene 1');
});
test('BOM, CRLF, bad rows, and literal HTML',async({page})=>{
 await page.goto('/');const input=Buffer.from('\uFEFF'+JSON.stringify({mes:'<img src=x onerror=alert(1)>⠀abc',name:'<b>literal</b>'})+'\r\n\r\n{bad json}\r\n'+JSON.stringify({mes:'third'}));
 await open(page,input);await expect(row(page,1)).toContainText('<img src=x onerror=alert(1)>');expect(await page.locator('.message img').count()).toBe(0);
 await expect(row(page,2)).toContainText('Unreadable record');await jump(page,3);await expect(row(page,3)).toContainText('third');
});
test('resize and segment navigation retain reading row',async({page})=>{
 await page.goto('/');await open(page,fixture(10000));await jump(page,9000);await page.setViewportSize({width:360,height:720});await expect(page.locator('#position')).toHaveText(/^9000 \/ /);await expect(row(page,9000)).toContainText('Scene 9000');
 await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('raw');await expect(row(page,9000)).toContainText('<en>Recap 9000</en>');
});

test('replace and cancel while indexing, then reopen',async({page})=>{
 await page.goto('/');const input=page.locator('#file');await input.setInputFiles({name:'big.jsonl',mimeType:'text/plain',buffer:fixture(10000)});
 await page.locator('#cancel').click();await expect(page.locator('#jump')).toBeDisabled();
 await open(page,fixture(300,{bom:true,crlf:true}),'new.jsonl');await expect(row(page,1)).toContainText('Scene 1');await jump(page,300);
 await expect(page.locator('#position')).toHaveText('300 / 300');
});
test('scrolling preserves increasing DOM order and bounded window',async({page})=>{
 await page.goto('/');await open(page,fixture(1000));await jump(page,500);
 for(const dy of [600,600,-400,-800,200]){await page.locator('#viewport').evaluate((e,dy)=>e.scrollTop+=dy,dy);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const ids=await page.locator('.message').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.id)));expect(ids).toEqual([...ids].sort((a,b)=>a-b));expect(ids.length).toBeLessThanOrEqual(40)}
});

for(const width of [430,1280])test('no blank scroll tail after short terminal message at '+width,async({page})=>{
 await page.setViewportSize({width,height:932});await page.goto('/');
 const messages=Array.from({length:8},(_,i)=>JSON.stringify({name:'Narrator',mes:'<ru>'+('A previous scene. '.repeat(30))+'</ru>'}));
 messages.push(JSON.stringify({name:'Narrator',mes:'<ru>Last little scene.</ru><en>Last recap</en>',swipes:['<ru>Last little scene.</ru><en>Last recap</en>','<ru>Short.</ru>'],swipe_id:0}));
 await open(page,Buffer.from(messages.join('\n')));await jump(page,9);
 const bottomGap=()=>page.locator('#viewport').evaluate(e=>{e.scrollTop=e.scrollHeight;const last=e.querySelector('.message[data-id="8"]');return e.getBoundingClientRect().bottom-last.getBoundingClientRect().bottom});
 await expect.poll(bottomGap).toBeLessThan(35);await expect.poll(bottomGap).toBeGreaterThanOrEqual(-2);
 await row(page,9).getByRole('button',{name:'Следующий вариант'}).click();await expect(row(page,9)).toContainText('Short.');
 await expect.poll(bottomGap).toBeLessThan(35);await expect.poll(bottomGap).toBeGreaterThanOrEqual(-2);
});

test('Velvet swipe leaves unrelated visible message DOM intact',async({page})=>{
 await page.goto('/');await open(page,fixture(30));await expect(row(page,1)).toContainText('Scene 1');await expect(row(page,2)).toContainText('Scene 2');
 await row(page,2).evaluate(e=>e.dataset.velvetSentinel='preserved');
 await row(page,1).getByRole('button',{name:'Следующий вариант'}).click();await expect(row(page,1)).toContainText('Alternative 1');
 await expect(row(page,2)).toHaveAttribute('data-velvet-sentinel','preserved');
 await expect(row(page,1)).toHaveAttribute('data-chosen','2');expect(await row(page,1).evaluate(e=>getComputedStyle(e).animationName)).toBe('none');
});

test('500 long messages keep bounded DOM and restore decorative animation after scroll',async({page})=>{
 await page.setViewportSize({width:390,height:740});await page.goto('/');
 const messages=Array.from({length:500},(_,i)=>JSON.stringify({name:'Narrator',mes:'<ru>Scene '+(i+1)+' · '+('Звёзды⠀над⠀морем. '.repeat(180))+'</ru><en>Recap '+(i+1)+'</en>'}));
 await open(page,Buffer.from(messages.join('\n')));await jump(page,250);
 await page.locator('#viewport').evaluate(e=>{e.scrollTop+=1200;e.dispatchEvent(new Event('scroll'))});
 await expect.poll(()=>page.locator('#viewport').getAttribute('data-scrolling')).toBe(null);
 await jump(page,500);await expect(row(page,500)).toContainText('Scene 500');expect(await page.locator('.message').count()).toBeLessThanOrEqual(40);
 await jump(page,1);await expect(row(page,1)).toContainText('Scene 1');
});

const touchSequence=(locator,points,cancel=false)=>locator.evaluate((e,{points,cancel})=>{const send=(type,x,y)=>{const t=new Touch({identifier:9,target:e,clientX:195+x,clientY:200+y});e.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches:type==='touchend'||type==='touchcancel'?[]:[t],changedTouches:[t]}))};send('touchstart',0,0);for(const [x,y] of points)send('touchmove',x,y);send(cancel?'touchcancel':'touchend',...points.at(-1))},{points,cancel});
test('touch swipe selects only existing variants and ignores vertical movement',async({page})=>{
 await page.setViewportSize({width:390,height:740});await page.goto('/');await open(page,fixture(3));await expect(row(page,1)).toContainText('Scene 1');
 const gesture=(dx,dy)=>touchSequence(row(page,1).locator('.body').first(),[[dx,dy]]);
 await gesture(-95,2);await expect(row(page,1)).toContainText('Alternative 1');await gesture(-95,2);await expect(row(page,1)).toContainText('Alternative 1');await gesture(20,110);await expect(row(page,1)).toContainText('Alternative 1');await gesture(95,2);await expect(row(page,1)).toContainText('Scene 1');
});

test('thumb diagonal swipe tolerates short movement, cancellation and vertical intent',async({page})=>{
 await page.setViewportSize({width:390,height:740});await page.goto('/');await open(page,fixture(3));await expect(row(page,1)).toContainText('Scene 1');
 const gesture=(points,cancel=false)=>touchSequence(row(page,1).locator('.body').first(),points,cancel);
 await gesture([[-8,10],[-22,14],[-55,30]]);await expect(row(page,1)).toContainText('Alternative 1');
 await gesture([[8,30],[90,34]]);await expect(row(page,1)).toContainText('Alternative 1');
 await gesture([[70,4]],true);await expect(row(page,1)).toContainText('Alternative 1');
 await gesture([[20,8],[54,24]]);await expect(row(page,1)).toContainText('Scene 1');
});


test('reverse scroll measurement keeps the next measured page at its screen position',async({page})=>{
 await page.goto('/');
 const result=await page.evaluate(async()=>{
  const {HeightIndex,measurementAnchor,measuredAnchorTop,windowFor}=await import('/reader-core.js');
  const p=new HeightIndex([520,520,2200,520]);
  const top=700,measured=new Set([2]),mounted=[1,2],updates=new Map([[1,2100]]);
  const anchor=measurementAnchor(p,top,740,measured,mounted,updates,true);
  const before=p.at(2)-top;
  p.add(1,2100-520);
  const after=p.at(2)-measuredAnchorTop(p,anchor);
  const q=new HeightIndex(Array(100).fill(100));
  const [a,b]=windowFor(q,5000,700,{before:2400,after:900},40);
  return {before,after,anchor,a,b};
 });
 expect(result.anchor).toMatchObject({id:2,signed:true});
 expect(result.after).toBe(result.before);
 expect(result.a).toBeLessThan(41);expect(result.b-result.a).toBeLessThanOrEqual(40);
});
for(const mode of ['story','book'])test('reverse scrolling through mixed-length pages has no persistent overlaps in '+mode,async({page})=>{
 await page.setViewportSize({width:390,height:740});await page.goto('/');
 const messages=Array.from({length:120},(_,i)=>JSON.stringify({name:'Narrator',mes:'<ru>Scene '+(i+1)+' · '+('Звёзды над морем. '.repeat(i%3===0?200:i%3===1?8:85))+'</ru><en>Recap '+(i+1)+'</en>'}));
 await open(page,Buffer.from(messages.join('\n')));
 await page.locator('#mode').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('change'))},mode);
 await page.evaluate(()=>{document.querySelector('#number').value='90';document.querySelector('#jump').click()});
 await expect(row(page,90)).toContainText('Scene 90');
 for(let i=0;i<5;i++){
  await page.locator('#viewport').evaluate(e=>e.scrollTop-=480);
  await expect.poll(()=>page.locator('#viewport').getAttribute('data-scrolling')).toBe(null);
  await expect.poll(()=>page.locator('.message').evaluateAll(nodes=>nodes.every((n,i)=>i===0||nodes[i-1].getBoundingClientRect().bottom<=n.getBoundingClientRect().top+1))).toBe(true);
 }
 expect(await page.locator('.message').count()).toBeLessThanOrEqual(40);
});

test('post token labels count only on explicit click and preserve each swipe provider usage',async({page})=>{
 const requests=[],errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/api/spectrum/tokens',async route=>{
  const q=route.request().postDataJSON();requests.push(q);
  await route.fulfill({json:{status:'local-text',engine:'Gemma / SentencePiece',approximate:true,counts:q.texts.map(t=>t.length*2)}});
 });
 await page.goto('/');
 const raw='<ru>Слова⠀вот. '+('Снежное⠀утро. '.repeat(30))+'</ru><en>Recap A.</en>',alt='<ru>Новая⠀сцена.</ru>';
 const rows=[{name:'Narrator',mes:raw,extra:{model:'gemini-4-carbon',usage:{completion_tokens:8058,reasoning_tokens:75}},swipes:[raw,alt],swipe_id:0,swipe_info:[{}, {extra:{model:'gemini-4-neon',usage:{completion_tokens:2222,reasoning_tokens:0}}}]}];
 for(let i=1;i<100;i++)rows.push({name:'Narrator',mes:'<ru>Scene '+i+'</ru>',extra:{model:'gemini-4-carbon'}});
 await open(page,Buffer.from(rows.map(r=>JSON.stringify(r)).join('\n')));
 const post=row(page,1),original='≈'+raw.length*2+'t (recap: ≈'+('Recap A.'.length*2)+'t)';
 await expect(post.locator('.post-provider-tokens')).toHaveText('API: 8058t');
 await page.waitForTimeout(600);expect(requests).toHaveLength(0);
 await post.locator('.post-tokens').click();
 await expect(post.locator('.post-tokens')).toHaveText(original);
 await expect(post.locator('.post-tokens')).toHaveAttribute('title',/Gemma/);
 await expect(post.locator('.post-provider-tokens')).toHaveText('API: 8058t');
 await post.getByRole('button',{name:'Следующий вариант'}).click();
 await expect(post.locator('.post-provider-tokens')).toHaveText('API: 2222t');
 await page.waitForTimeout(600);expect(requests).toHaveLength(1);
 await post.locator('.post-tokens').click();
 await expect(post.locator('.post-tokens')).toHaveText('≈'+alt.length*2+'t');
 await expect(post.locator('.post-provider-tokens')).toHaveText('API: 2222t');
 await post.getByRole('button',{name:'Предыдущий вариант'}).click();
 await expect(post.locator('.post-tokens')).toHaveText(original);
 await expect(post.locator('.post-provider-tokens')).toHaveText('API: 8058t');
 expect(requests.filter(q=>q.texts.includes(raw))).toHaveLength(1);
 expect(requests.filter(q=>q.texts.includes(alt))).toHaveLength(1);
 expect(requests.every(q=>q.texts.length<=8)).toBeTruthy();
 expect(requests.flatMap(q=>q.texts)).not.toContain('<ru>Scene 99</ru>');
 expect(errors).toEqual([]);
});
