import {seedFixtures,closePanels,openLegacyArchive} from './fixtures.mjs';
import {test,expect} from '@playwright/test';
const raw='<mobile_header location="Маяк" time="Полночь" weather="Дождь" />\n<ru>Ночь⠀тиха.\n\n**Свет**.\n[LOCATION CHANGE - Берег]\n<svg onload=alert(1)>literal</svg></ru>\n[CURRENT POSES AND PHYSICAL CONTACT]\nСтоит у двери.\n[/CURRENT POSES AND PHYSICAL CONTACT]\n<en><details closed><summary>recap</summary>They arrived.</details></en>';
async function open(page){await page.goto('/');await page.locator('#file').setInputFiles({name:'manuscript.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes:raw,extra:{reasoning:'Existing reasoning'}})+'\n'+JSON.stringify({mes:'Another message'}))});await expect(page.locator('.message[data-id="0"]')).toBeVisible()}
test('native markup, opening drop cap, safe text and reading modes',async({page})=>{
 await open(page);const row=page.locator('.message[data-id="0"]');
 await expect(row.locator('.manuscript-header')).toContainText('Маяк');await expect(row.locator('.drop-cap')).toHaveText('Н');
 await expect(row.locator('.body strong')).toHaveText('Свет');await expect(row.locator('.scene-transition')).toContainText('Берег');
 await expect(row.locator('.manuscript-stat')).toContainText('Стоит у двери');await expect(row.locator('.manuscript-recap')).not.toHaveAttribute('open','');
 await row.locator('.manuscript-recap summary').click();await expect(row.locator('.manuscript-recap .fold-content')).toBeVisible();
 await row.locator('.manuscript-reasoning summary').click();await expect(row.locator('.manuscript-reasoning')).toContainText('Existing reasoning');await expect(row.locator('.body svg')).toHaveCount(0);
 await expect(page.locator('.message[data-id="1"] .drop-cap')).toHaveCount(0);
 await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('raw');await expect.poll(()=>row.locator('.body').textContent()).toBe(raw);await expect(row.locator('.manuscript-header')).toHaveCount(0);
 await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('book');await expect(page.locator('body')).toHaveAttribute('data-reading','book');await expect(page.locator('.composer')).toBeHidden();await expect(row.locator('.manuscript-recap')).toHaveCount(0);
 await page.locator('#book-toggle').click();await expect(page.locator('body')).toHaveAttribute('data-reading','normal');await expect(row.locator('.manuscript-header')).toBeVisible();
});
test('display regex does not change raw view',async({page})=>{
 await page.goto('/');await page.evaluate(()=>localStorage.setItem('starlight-display-rules-v1',JSON.stringify([{name:'test',pattern:'Ночь',flags:'g',replacement:'Луна',enabled:true}])));await open(page);
 const row=page.locator('.message[data-id="0"]');await expect(row.locator('.body')).toContainText('Луна');await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('raw');await expect(row.locator('.body')).toContainText('Ночь');await expect(row.locator('.body')).not.toContainText('Луна');
});

test('demo library seed is repeatable and opens formatted working story',async({page})=>{
 await page.goto('/');await openLegacyArchive(page);
 await seedFixtures(page);
 await page.getByLabel('Поиск в библиотеке').fill('[ДЕМО] Серебряный маяк');const card=page.locator('.working-list article').filter({has:page.getByRole('heading',{name:'[ДЕМО] Серебряный маяк',exact:true})});
 await expect(card).toHaveCount(1);await seedFixtures(page);await expect(card).toHaveCount(1);
 await card.getByRole('button',{name:'Открыть историю',exact:true}).click();await expect(page.locator('#jump')).toBeEnabled();await page.locator('#orbit-toggle').click();await page.locator('#first').click();await expect(page.locator('.message[data-id="0"] .manuscript-header')).toContainText('СЕРЕБРЯНЫЙ МАЯК');
});

test('recap transitions retain native silver chips even with bold labels',async({page})=>{await page.goto('/');const mes='<ru>Тихо.</ru><en><details><summary>recap</summary>**[LOCATION CHANGE — Pier]** (**TIME OF DAY CHANGE:** Evening) (CORE ITEM: key) [ordinary]</details></en>';await page.locator('#file').setInputFiles({name:'recap.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes}))});const recap=page.locator('.message .manuscript-recap');await recap.locator('summary').click();await expect(recap.locator('.st-recap-bracket')).toHaveCount(3);await expect(recap.locator('.st-recap-bracket').first()).toHaveText('[LOCATION CHANGE — Pier]');await expect(recap.locator('.st-recap-bracket').first()).toHaveCSS('border-top-style','solid');await expect(recap).toContainText('[ordinary]')});

test('weather animates only the last message header and the home prologue',async({page})=>{
 await page.goto('/');const demo=page.locator('.demo-winter-header');await expect(demo).toBeVisible();await demo.scrollIntoViewIfNeeded();await expect(demo).toHaveAttribute('data-weather-active','true');
 const flakes=demo.locator('.original-weather-layer .snowflake');await expect.poll(()=>flakes.count()).toBeGreaterThanOrEqual(24);
 await expect(flakes.first()).toHaveCSS('animation-name','original-header-snow');
 await expect.poll(()=>demo.evaluate(n=>getComputedStyle(n,'::before').display)).toBe('none');
 const rows=[{mes:'<mobile_header location="Garden" weather="Snow" /><ru>Snow.</ru>'},{mes:'<mobile_header location="Pier" weather="Дождь" /><ru>Rain.</ru>'}];
 await page.locator('#file').setInputFiles({name:'weather.jsonl',mimeType:'application/json',buffer:Buffer.from(rows.map(r=>JSON.stringify(r)).join('\n'))});
 await expect(page.locator('#last')).toBeEnabled();await page.locator('#orbit-toggle').click();await page.locator('#last').click();const last=page.locator('.message[data-id="1"] .manuscript-header');
 await expect(last).toHaveAttribute('data-weather-active','true');const rain=last.locator('.original-weather-layer .legacy-rain-layer');await expect(rain).toHaveCount(1);await expect(rain).toHaveAttribute('data-effect','rain');await expect(last.locator('.rain__drop')).toHaveCount(0);
 const layers=await rain.evaluate(el=>['::before','::after'].map(p=>{const s=getComputedStyle(el,p);return {name:s.animationName,background:s.backgroundImage,duration:parseFloat(s.animationDuration)}}));expect(layers.map(x=>x.name)).toEqual(['header-rain','header-rain-near']);for(const layer of layers){expect(layer.background).toContain('data:image/svg+xml');expect(layer.duration).toBeGreaterThan(0)}
 await expect(page.locator('.message[data-id="0"] [data-weather-active]')).toHaveCount(0);await expect(page.locator('#canvas [data-weather-active]')).toHaveCount(1);
 await page.emulateMedia({reducedMotion:'reduce'});await expect(last.locator('.original-weather-layer')).toHaveCount(0);
 await page.emulateMedia({reducedMotion:'no-preference'});await page.locator('#cancel').click();await expect(demo).toBeVisible();await demo.scrollIntoViewIfNeeded();await expect(demo).toHaveAttribute('data-weather-active','true');await expect.poll(()=>demo.locator('.snowflake').count()).toBeGreaterThanOrEqual(24);
});

test('legacy poem renders safely with original raw text retained',async({page})=>{
 await page.goto('/');const mes="<ru><span style='opacity: 0.85; text-shadow: 0 0 4px #a3c2c2; background:url(https://invalid.example/a)'>Verse<br>Line</span> <img src=x onerror=alert(1)></ru>";
 await page.locator('#file').setInputFiles({name:'legacy-poem.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes}))});
 const row=page.locator('.message[data-id="0"]');const verse=row.locator('.legacy-inline');await expect(verse).toHaveCount(1);await expect(verse.locator('br')).toHaveCount(1);await expect(verse).toHaveCSS('opacity','0.85');await expect(verse).toHaveCSS('background-image','none');await expect(row.locator('.body img')).toHaveCount(0);await expect(row.locator('.body')).toContainText('<img');
 await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('raw');await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
});

test('italic thoughts keep inner quotation marks while actual dialogue remains highlighted',async({page})=>{
 await page.goto('/');const thought='Ах, какой снег... Это же «чудо»! И «тишина» здесь особенная.',mes='<ru>*'+thought+'* Он сказал: «Да, *конечно*».</ru>';
 await page.locator('#file').setInputFiles({name:'thoughts.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:false}))});
 const row=page.locator('.message[data-id="0"]');await expect(row.locator('.body p em')).toHaveText(thought);await expect(row.locator('.celestial-whisper')).toHaveCount(1);await expect(row.locator('.celestial-whisper')).toHaveText('«Да, конечно».');await expect(row.locator('.celestial-whisper em')).toHaveText('конечно');
 await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('raw');await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
});

test('Celestial Whisper formats persona speech as well as narrator speech without changing source',async({page})=>{
 await page.goto('/');
 const user='"Разбежался. Сам и пришивай!" Мелл скрестила руки. *Это же «чудо».*',assistant='<ru>Он ответил: «Как скажешь».</ru>';
 await page.locator('#file').setInputFiles({name:'persona-dialogue.jsonl',mimeType:'application/json',buffer:Buffer.from([{name:'Мелл',is_user:true,mes:user},{name:'Narrator',is_user:false,mes:assistant}].map(r=>JSON.stringify(r)).join('\n'))});
 const first=page.locator('.message[data-id="0"]'),second=page.locator('.message[data-id="1"]');
 await expect(first.locator('.celestial-whisper')).toHaveCount(1);
 await expect(first.locator('.celestial-whisper')).toContainText('"Разбежался. Сам и пришивай!"');
 await expect(first.locator('.body p em')).toHaveText('Это же «чудо».');
 await expect(second.locator('.celestial-whisper')).toHaveText('«Как скажешь».');
 await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('raw');
 await expect(first.locator('.body')).toHaveText(user);await expect(first.locator('.celestial-whisper')).toHaveCount(0);
});

test('braced note is a document and nested strike remains inside italic thought',async({page})=>{
 await page.goto('/');
 const mes='<ru>*Нет, им бы только в кости резать. ~~А потом мне слушать «кружево тянет».~~*\n\n[NOTE]\n{note Конверт «Мисс Гретель», штемпель «31 ноября 1922 года».}\n\nОн сказал: «Добрый вечер».</ru>';
 await page.locator('#file').setInputFiles({name:'note-and-strike.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes}))});
 const row=page.locator('.message[data-id="0"]');
 await expect(row.locator('.body em del')).toHaveText('А потом мне слушать «кружево тянет».');
 await expect(row.locator('.manuscript-note')).toContainText('«Мисс Гретель», штемпель «31 ноября 1922 года».');
 await expect(row.locator('.manuscript-note .celestial-whisper')).toHaveCount(0);
 await expect(row.locator('.celestial-whisper')).toHaveCount(1);
 await expect(row.locator('.celestial-whisper')).toHaveText('«Добрый вечер».');
 await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('raw');await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
});

test('Celestial Atmospherium layers are bounded and stop when motion is disabled',async({page})=>{
 await page.goto('/');
 const mes='<mobile_header location="Хогвартс" weather="Снег" atmosphere="Камин · свечи · пылинки" /><ru>Тихо.</ru>';
 await page.locator('#file').setInputFiles({name:'atmospherium.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:false}))});
 const h=page.locator('.message[data-id="0"] .manuscript-header');
 await expect(h).toHaveClass(/header-weather-embers/);await expect(h).toHaveClass(/header-atmosphere-snow/);
 await expect(h.locator('.original-weather-layer > .atmosphere-sublayer')).toHaveCount(2);
 await expect(h.locator('.atmosphere-sublayer[data-effect="embers"] canvas')).toHaveCount(1);
 await expect.poll(()=>h.locator('.atmosphere-sublayer[data-effect="snow"] .snowflake').count()).toBeGreaterThanOrEqual(24);
 await page.evaluate(()=>document.body.dataset.motion='off');
 await expect(h.locator('.original-weather-layer')).toHaveCount(0);
 await page.evaluate(()=>document.body.dataset.motion='on');
 await expect(h.locator('.original-weather-layer > .atmosphere-sublayer')).toHaveCount(2);
});

test('recap displays parenthesized backtick transitions as silver accents',async({page})=>{
 await page.goto('/');
 const mes="<ru>Тихо.</ru><en><details><summary>recap</summary>Eleven⠀hours⠀later⠀(`[TIMESKIP⠀-⠀ОДИННАДЦАТЬ⠀ЧАСОВ⠀СПУСТЯ]`,⠀`[DATE⠀CHANGE⠀-⠀ПЯТНИЦА,⠀5⠀СЕНТЯБРЯ⠀1890]`,⠀`[TIME⠀OF⠀DAY⠀CHANGE⠀-⠀УТРО]`),⠀at⠀09:18⠀in⠀the⠀Potions⠀Classroom⠀(`[LOCATION⠀CHANGE⠀-⠀ХОГВАРТС⠀·⠀КАБИНЕТ⠀ЗЕЛЬЕВАРЕНИЯ]`). Ordinary `x = [1, 2]`.</details></en>";
 await page.locator('#file').setInputFiles({name:'recap-nested-transitions.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:false}))});
 const recap=page.locator('.message .manuscript-recap');await recap.locator('summary').click();
 const chips=recap.locator('.st-recap-bracket');await expect(chips).toHaveText(["[TIMESKIP - ОДИННАДЦАТЬ ЧАСОВ СПУСТЯ]","[DATE CHANGE - ПЯТНИЦА, 5 СЕНТЯБРЯ 1890]","[TIME OF DAY CHANGE - УТРО]","[LOCATION CHANGE - ХОГВАРТС · КАБИНЕТ ЗЕЛЬЕВАРЕНИЯ]"]);
 await expect(chips.first()).toHaveCSS('border-top-style','solid');await expect(recap.locator('code')).toHaveText('x = [1, 2]');
 await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('raw');await expect(page.locator('.message .body')).toHaveText(mes);
});

test('cinematic atmosphere uses a bounded canvas and honors motion controls',async({page})=>{
 await page.goto('/');
 const mes='<mobile_header location="Башня" weather="Лунный свет" atmosphere="Мерцание звёзд" /><ru>Тихо.</ru>';
 await page.locator('#file').setInputFiles({name:'cinematic-weather.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:false}))});
 const h=page.locator('.message[data-id="0"] .manuscript-header');
 const canvases=h.locator('.cinematic-weather-canvas');
 await expect(canvases).toHaveCount(2);
 expect(await canvases.evaluateAll(xs=>xs.every(c=>c.width*c.height<=725000))).toBe(true);
 await page.evaluate(()=>document.body.dataset.motion='off');await expect(canvases).toHaveCount(0);
 await page.evaluate(()=>document.body.dataset.motion='on');await expect(canvases).toHaveCount(2);
});

test('visible sun activates rays, completed sunset does not',async({page})=>{
 await page.goto('/');
 const rows=[{mes:'<mobile_header location="Дворик" time="09:36 · Утро" weather="🌤️ Прохладное солнце, свежий ветер" /><ru>Утро.</ru>',is_user:false},{mes:'<mobile_header location="Дворик" time="Вечер" weather="☀️ Солнце уже село" /><ru>Вечер.</ru>',is_user:false}];
 await page.locator('#file').setInputFiles({name:'solar-context.jsonl',mimeType:'application/json',buffer:Buffer.from(rows.map(r=>JSON.stringify(r)).join('\n'))});
 await expect(page.locator('.message[data-id="0"] .manuscript-header')).toHaveClass(/header-weather-sun/);
 await expect(page.locator('.message[data-id="1"] .manuscript-header')).not.toHaveClass(/header-weather-sun/);
});

test('Celestial Stillframes preserves only one live scene, with bounded visible snapshots and mode switching',async({page})=>{
 await page.goto('/');
 const rows=Array.from({length:8},(_,i)=>({mes:'<mobile_header location="Room '+i+'" weather="Снежная погода" /><ru>'+('Снег. '.repeat(i===7?2:600))+'</ru>',is_user:false}));
 await page.locator('#file').setInputFiles({name:'stillframes.jsonl',mimeType:'application/json',buffer:Buffer.from(rows.map(r=>JSON.stringify(r)).join('\n'))});
 await expect(page.locator('#last')).toBeEnabled();
 await expect(page.locator('body')).toHaveAttribute('data-weather-mode','living');
 await page.locator('#orbit-toggle').click();await page.locator('#first').click();
 const first=page.locator('.message[data-id="0"] .manuscript-header');
 await expect(first.locator('.weather-stillframe')).toHaveCount(1);
 await expect(page.locator('#canvas [data-weather-active]')).toHaveCount(0);
 const snapshot=await first.locator('canvas.weather-stillframe').evaluate(c=>c.toDataURL());
 await page.locator('#orbit-toggle').click();await page.locator('#last').click();
 await expect(page.locator('.message[data-id="7"] .manuscript-header')).toHaveAttribute('data-weather-active','true');
 await expect(page.locator('#canvas .original-weather-layer')).toHaveCount(1);
 await expect(first.locator('.weather-stillframe')).toHaveCount(0);
 await page.locator('#orbit-toggle').click();await page.locator('#first').click();await expect(first.locator('.weather-stillframe')).toHaveCount(1);
 expect(await first.locator('canvas.weather-stillframe').evaluate(c=>c.toDataURL())).toBe(snapshot);
 await page.evaluate(()=>document.body.dataset.weatherMode='visible');
 await expect(first).toHaveAttribute('data-weather-active','true');
 await expect(page.locator('#canvas [data-weather-active]')).toHaveCount(1);
 await expect(first.locator('.weather-stillframe')).toHaveCount(0);
 await page.evaluate(()=>document.body.dataset.weatherMode='still');
 await expect(page.locator('#canvas .original-weather-layer')).toHaveCount(0);
 await expect(first.locator('.weather-stillframe')).toHaveCount(1);
 expect(await page.locator('.weather-stillframe').evaluateAll(cs=>cs.length<=6&&cs.every(c=>c.width*c.height<=48000))).toBe(true);
 await page.evaluate(()=>document.body.dataset.weatherEffects='off');
 await expect(page.locator('.weather-stillframe')).toHaveCount(0);
});

test('atmosphere playback mode persists in the browser settings',async({page})=>{
 await page.goto('/');
 await page.locator('.header-actions [data-panel="settings"]').click();
 await page.locator('[data-section-key="atmosphere"]').click();
 const still=page.getByRole('radio',{name:/Застывшее время/});await expect(still).toBeVisible();await still.check();
 await expect(page.locator('body')).toHaveAttribute('data-weather-mode','still');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('starlight-atmosphere-v1')).weatherMode)).toBe('still');
 await page.reload();await expect(page.locator('body')).toHaveAttribute('data-weather-mode','still');
});

test('welcome snow shares the chat weather renderer and obeys stillframe controls',async({page})=>{
 await page.goto('/');
 const demo=page.locator('.demo-winter-header');await expect(demo).toBeVisible();await demo.scrollIntoViewIfNeeded();
 await expect(demo.locator('.original-weather-layer')).toHaveCount(1);
 await page.evaluate(()=>document.body.dataset.weatherMode='still');
 await expect(demo.locator('.original-weather-layer')).toHaveCount(0);
 await expect(demo.locator('canvas.weather-stillframe')).toHaveCount(1);
 await page.evaluate(()=>document.body.dataset.weatherEffects='off');
 await expect(demo.locator('canvas.weather-stillframe')).toHaveCount(0);
 await page.evaluate(()=>{document.body.dataset.weatherEffects='on';document.body.dataset.weatherMode='living'});
 await expect(demo.locator('.original-weather-layer')).toHaveCount(1);
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect(demo.locator('.original-weather-layer,canvas.weather-stillframe')).toHaveCount(0);
});


test('Sola document cards stay formatted in book mode, raw source is unchanged',async({page})=>{
 await page.goto('/');
 const card='<details class="sola-doc-card sola-doc-letter" data-sola-document="letter"><style>.sola-doc-card{color:rgb(200,210,220);padding:8px} .sola-doc-letter{background:url(https://invalid.example/letter)}</style><summary>Письмо домой</summary><p>Дорогая мама!</p><script>window.letterExecuted=true</script><img src="https://invalid.example/letter"></details>';
 const mes='<ru>До письма.\n[LETTER]\n'+card+'\n[LETTER - END]\nПосле письма.</ru><en>Recap.</en>';
 await page.locator('#file').setInputFiles({name:'book-letter.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes}))});
 const row=page.locator('.message[data-id="0"]'),doc=row.locator('.imported-markup .sola-doc-letter');
 await expect(doc).toHaveCount(1);
 await page.locator('#book-toggle').click();
 await expect(page.locator('body')).toHaveAttribute('data-reading','book');
 await expect(doc).toHaveCount(1);
 await doc.locator('summary').click();
 await expect(doc.locator('p')).toHaveText('Дорогая мама!');
 await expect(doc).toHaveCSS('color','rgb(200, 210, 220)');
 await expect(doc).toHaveCSS('background-image','none');
 await expect(doc.locator('img,script')).toHaveCount(0);
 await expect(row.locator('.manuscript-recap')).toHaveCount(0);
 expect(await page.evaluate(()=>window.letterExecuted)).toBeUndefined();
 await page.locator('#mode').evaluate(e=>{e.value='raw';e.dispatchEvent(new Event('change'))});
 await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
});
test('display regex generated letter remains a safe card in book mode',async({page})=>{
 await page.goto('/');
 await page.evaluate(()=>localStorage.setItem('starlight-display-rules-v1',JSON.stringify([{name:'letter',pattern:'LETTER_TOKEN',flags:'g',replacement:'<details class="sola-doc-card" data-sola-document="letter"><style>.sola-doc-card{color:rgb(210,220,230)}</style><summary>Конверт</summary><p>Текст письма</p></details>',enabled:true}])));
 await page.reload();
 const mes='<ru>До письма.\nLETTER_TOKEN\nПосле письма.</ru>';
 await page.locator('#file').setInputFiles({name:'regex-letter.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes}))});
 const row=page.locator('.message[data-id="0"]'),doc=row.locator('.imported-markup .sola-doc-card');
 await expect(doc).toHaveCount(1);
 await page.locator('#book-toggle').click();
 await expect(doc).toHaveCount(1);await doc.locator('summary').click();await expect(doc.locator('p')).toHaveText('Текст письма');
});


for(const end of ['','\n[LETTER - END]'])test('Sola letter consumes service markers and uses its own frame '+(end?'closed':'legacy'),async({page})=>{
 await page.goto('/');
 const card='<details class="sola-doc-card sola-doc-letter" data-sola-document="letter"><style>.sola-doc-card{color:rgb(200,210,220)}</style><summary>Письмо домой</summary><p>Дорогая мама!</p></details>';
 const mes='<ru>До письма.\n[LETTER]\n'+card+end+'\n[MEANWHILE - Коридор]\nПосле письма.</ru>';
 await page.locator('#file').setInputFiles({name:'letter-marker.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes}))});
 const row=page.locator('.message[data-id="0"]');
 for(const mode of ['story','book']){
  await page.locator('#mode').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('change'))},mode);
  await expect(row.locator('.sola-doc-letter')).toHaveCount(1);
  await expect(row.locator('.paper-title')).toHaveCount(0);
  await expect(row).not.toContainText('[LETTER]');
  await expect(row).not.toContainText('[LETTER - END]');
  await expect(row.locator('.scene-transition')).toContainText('Коридор');
  await expect(row.locator('.body')).toContainText('После письма.');
 }
 await page.locator('#mode').evaluate(e=>{e.value='raw';e.dispatchEvent(new Event('change'))});
 await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
});


test('user bracketed stage directions share silver transition layout without changing stored text',async({page})=>{
 await page.goto('/');
 const user='[Тем временем разговоры в Слизерине]\n\nЯ открыла книгу [заметка].\n\n[Через два часа]\n\n[42]';
 const model='[Тем временем разговоры в Слизерине]\n\n[MEANWHILE - Коридор]';
 await page.locator('#file').setInputFiles({name:'user-directions.jsonl',mimeType:'application/json',buffer:Buffer.from([{mes:user,is_user:true},{mes:model,is_user:false}].map(x=>JSON.stringify(x)).join('\n'))});
 const first=page.locator('.message[data-id="0"]'),second=page.locator('.message[data-id="1"]');
 await expect(first.locator('.scene-transition-label')).toHaveText(['Тем временем разговоры в Слизерине','Через два часа']);
 await expect(first.locator('.body')).toContainText('[заметка]');await expect(first.locator('.body')).toContainText('[42]');
 await expect(second.locator('.scene-transition')).toHaveCount(1);
 await expect(second.locator('.body')).toContainText('[Тем временем разговоры в Слизерине]');
 await page.locator('#book-toggle').click();await expect(first.locator('.scene-transition')).toHaveCount(2);
 await page.locator('#mode').evaluate(e=>{e.value='raw';e.dispatchEvent(new Event('change'))});
 await expect.poll(()=>first.locator('.body').textContent()).toBe(user);
});


test('transition stars flank wrapped text without an orphan line at mobile widths',async({page})=>{
 await page.setViewportSize({width:320,height:740});await page.goto('/');
 const user='[Тем временем разговоры в Слизерине — продолжение разговора в подземельях Хогвартса]';
 const model='[MEANWHILE - Коридор подземелий у гостиной Слизерина]';
 await page.locator('#file').setInputFiles({name:'transition-stars.jsonl',mimeType:'application/json',buffer:Buffer.from([{mes:user,is_user:true},{mes:model}].map(x=>JSON.stringify(x)).join('\n'))});
 for(const width of [320,390,480]){
  await page.setViewportSize({width,height:740});
  for(const mode of ['story','book']){
   await page.locator('#mode').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('change'))},mode);
   const labels=page.locator('.scene-transition-label');await expect(labels).toHaveCount(2);
   for(const label of await labels.all()){
    const result=await label.evaluate(el=>{const copy=el.querySelector('.scene-transition-copy'),style=getComputedStyle(el),before=getComputedStyle(el,'::before'),after=getComputedStyle(el,'::after'),l=el.getBoundingClientRect(),c=copy.getBoundingClientRect();return {display:style.display,first:before.gridColumnStart,last:after.gridColumnStart,firstRow:before.gridRowStart,lastRow:after.gridRowStart,copyRow:getComputedStyle(copy).gridRowStart,left:c.left-l.left,right:l.right-c.right,overflow:el.scrollWidth-el.clientWidth}});
    expect(['inline-grid','grid']).toContain(result.display);expect(result.first).toBe('1');expect(result.last).toBe('3');expect(result.firstRow).toBe('1');expect(result.lastRow).toBe('1');expect(result.copyRow).toBe('1');expect(result.left).toBeGreaterThan(0);expect(result.right).toBeGreaterThan(0);expect(result.overflow).toBeLessThanOrEqual(1);
   }
  }
 }
});

test('inline scene change with Braille spaces renders as a divider between prose',async({page})=>{
 await page.goto('/');
 const mes='<ru>Он свернул.⠀[LOCATION⠀CHANGE⠀-⠀ХОГВАРТС⠀·⠀ПЕРЕХОД⠀ЧАСОВОЙ⠀БАШНИ]⠀Здесь⠀светло.</ru>';
 await page.locator('#file').setInputFiles({name:'inline-transition.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:false}))});
 const row=page.locator('.message[data-id="0"]');
 await expect(row.locator('.scene-transition-label')).toHaveText('LOCATION CHANGE · ХОГВАРТС · ПЕРЕХОД ЧАСОВОЙ БАШНИ');
 await expect(row.locator('.body > p')).toHaveText(['Он свернул.','Здесь светло.']);
 await page.locator('#mode').evaluate(el=>{el.value='raw';el.dispatchEvent(new Event('change'))});
 await expect(row.locator('.scene-transition')).toHaveCount(0);
 await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
});

test('raw mode preserves exact Unicode source on repeated switches',async({page})=>{
 await page.goto('/');
 const mes='<ru>А\u2800Б\tВ\nГ.</ru><en>Exact\u2800source.</en>';
 await page.locator('#file').setInputFiles({name:'exact-raw.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes}))});
 const row=page.locator('.message[data-id="0"]');
 await expect(row.locator('.body')).toContainText('А Б');
 for(const mode of ['raw','story','raw']){
  await page.locator('#mode').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('change'))},mode);
  if(mode==='raw')await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
  else await expect(row.locator('.body')).toContainText('А Б');
 }
});

test('native notes have distinct parchment typography; letters and raw text stay intact',async({page})=>{
 await page.setViewportSize({width:360,height:780});await page.goto('/');
 const mes='<ru>Before.\n\n[NOTE]\nДорогой друг,\n\nВстретимся утром.\n\n— Автор.\n[NOTE - END]\n\n[LETTER]\nA letter.\n[LETTER - END]\n\nAfter.</ru>';
 await page.locator('#file').setInputFiles({name:'notes.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes}))});
 const row=page.locator('.message[data-id="0"]'),note=row.locator('.manuscript-note'),letter=row.locator('.manuscript-paper:not(.manuscript-note)');
 await expect(note.locator('.paper-title')).toContainText('ЗАПИСКА');
 await expect(note).toHaveCSS('font-style','italic');
 await expect(note).toHaveCSS('border-top-style','solid');
 await expect(note.locator('.note-signature')).toHaveText('— Автор.');
 await expect(note.locator('.note-ornament')).toHaveAttribute('aria-hidden','true');
 await expect(letter.locator('.paper-title')).toContainText('LETTER');
 await expect(letter.locator('.note-ornament')).toHaveCount(0);
 expect(await note.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBeTruthy();
 await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('raw');
 await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
});

test('the recap fold hides Chronicle notes in both layouts and raw view preserves the saved reply',async({page})=>{
 await page.goto('/');
 const prose='<ru>На столе лежит письмо.</ru>';
 const notes='HIDDEN [BELIEF | owner: Captain | known: none]: Captain suspected a forgery.\nECHO {"source":"self","quote":"private words"}';
 const recap='The letter lay on the table.';
 const fold=body=>'<en><details closed><summary>recap</summary>\n'+body+'\n</details></en>';
 const messages=[prose+'<!--SC_MEMORY\n'+notes+'\n--><!--SC_WORLD_DELTA [{"op":"CLOCK","time":"02:03"}]-->'+fold(recap),prose+fold(recap+'\n'+notes)];
 await page.locator('#file').setInputFiles({name:'literary-recaps.jsonl',mimeType:'application/json',buffer:Buffer.from(messages.map(mes=>JSON.stringify({mes})).join('\n'))});
 for(const i of [0,1]){
  const row=page.locator('.message[data-id="'+i+'"]');
  await expect(row.locator('.body')).toContainText('На столе');
  await row.locator('.manuscript-recap summary').click();
  await expect(row.locator('.manuscript-recap .fold-content')).toHaveText(recap);
  await expect(row).not.toContainText(/forgery|private words|SC_MEMORY|SC_WORLD_DELTA/);
 }
 for(const mode of ['raw','book','story']){
  await page.locator('#mode').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('change'))},mode);
  for(const [i,mes] of messages.entries()){
   const row=page.locator('.message[data-id="'+i+'"]');
   if(mode==='raw')await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
   else {
    await expect(row.locator('.body')).toContainText('На столе');
    await expect(row).not.toContainText(/forgery|private words|SC_MEMORY|SC_WORLD_DELTA/);
    await expect(row.locator('.manuscript-recap')).toHaveCount(mode==='book'?0:1);
   }
  }
 }
});

test('nested straight quotes render as one Celestial Whisper, including in book mode',async({page})=>{
 await page.goto('/');
 const reply='"Что⠀"Алекс"?⠀Я⠀по⠀делу."',mes='<ru>"Доброе⠀утро."\n\n'+reply+'⠀Он поднялся.\n\n*Мысль "внутри".*\n\n"До встречи."</ru>';
 await page.locator('#file').setInputFiles({name:'nested-speech.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:false}))});
 const row=page.locator('.message[data-id="0"]');
 const whispers=row.locator('.celestial-whisper');
 await expect(whispers).toHaveText(['"Доброе утро."','"Что "Алекс"? Я по делу."','"До встречи."']);
 await expect(row.locator('.body p')).toHaveText(['Он поднялся.','Мысль "внутри".']);
 await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('book');
 await expect(whispers).toHaveText(['"Доброе утро."','"Что "Алекс"? Я по делу."','"До встречи."']);
 await page.locator('#book-toggle').click();
 await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('raw');
 await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
});

test('signed diary, letter and note separate date, paragraphs, place and italic signature without changing raw',async({page})=>{
 await page.goto('/');
 const mes='<ru>Before.\n[DIARY]\n{diary|1 февраля 2005|Первый⠀абзац.\n\nВторой абзац.|Спальня в доме, Сосновый город|Ада}\n[LETTER]\n{letter|5 мая|Письмо.|Дом|Автор}\n[NOTE]\n{note|Утро|Встретимся.|Сад|А.}\n[DISPLAY]\n{display|A|B|C|D}\n"After."</ru>';
 await page.locator('#file').setInputFiles({name:'signed-papers.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:false}))});
 const row=page.locator('.message[data-id="0"]'),cards=row.locator('.manuscript-signed-paper'),diary=cards.nth(0);
 await expect(cards).toHaveCount(3);
 await expect(diary.locator('.paper-date')).toHaveText('1 февраля 2005');
 await expect(diary.locator('.paper-writing > p')).toHaveText(['Первый абзац.','Второй абзац.']);
 await expect(diary.locator('.paper-place')).toHaveText('Спальня в доме, Сосновый город');
 await expect(cards.locator('.paper-signature')).toHaveText(['Ада','Автор','А.']);
 await expect(diary.locator('.paper-signature')).toHaveCSS('font-style','italic');
 await expect(diary.locator('.paper-signature')).toHaveCSS('text-align','right');
 expect(await cards.evaluateAll(ns=>ns.every(e=>!e.textContent.includes('|')&&e.scrollWidth<=e.clientWidth+1))).toBeTruthy();
 await expect(row.locator('.manuscript-paper').last()).toContainText('A|B|C|D');
 await expect(row.locator('.celestial-whisper')).toHaveText('"After."');
 for(const mode of ['book','raw','story']){
  await page.locator('#mode').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('change'))},mode);
  if(mode==='raw')await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
  else await expect(row.locator('.paper-signature')).toHaveCount(3);
 }
});

test('multiline italic verse is rendered in full without changing original text',async({page})=>{
 await page.goto('/');const verse='A lantern waits,\nThe bells whisper "rest",\nThe silver river glows.',mes='She remembered a poem:\n*'+verse+'*';
 await page.locator('#file').setInputFiles({name:'verse.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:true}))});
 const row=page.locator('.message[data-id="0"]');await expect(row.locator('.body em')).toHaveCount(1);expect(await row.locator('.body em').textContent()).toBe(verse);await expect(row.locator('.body em')).toHaveCSS('font-style','italic');await expect(row.locator('.body .celestial-whisper')).toHaveCount(0);
 await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('raw');await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
});

test('mixed guillemets and resumed dash dialogue render separately from author prose',async({page})=>{
 await page.goto('/');
 const mes='Она вписала «veris» в список.\n\n«Primula veris», — повторила она тихо, пробуя название, и взяла следующий лист. — Первоцвет. Красивое имя.\n\nОна потянулась за пером.\n\n«Да», — согласилась она. «Продолжим».';
 await page.locator('#file').setInputFiles({name:'mixed-speech.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:true}))});
 const row=page.locator('.message[data-id="0"]'),whispers=row.locator('.celestial-whisper');
 await expect(whispers).toHaveText(['«Primula veris»,','— Первоцвет. Красивое имя.','«Да»,','«Продолжим».']);
 await expect(row.locator('.body p')).toHaveText(['Она вписала «veris» в список.','— повторила она тихо, пробуя название, и взяла следующий лист.','Она потянулась за пером.','— согласилась она.']);
 await page.locator('#mode').evaluate(el=>{el.value='raw';el.dispatchEvent(new Event('change'))});
 await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
});

test('redundant inline document marker is display-only and leaves subsequent prose intact',async({page})=>{
 await page.goto('/');
 const mes='<ru>Она передала лист.\n[NOTE]\n{note Увидимся завтра.}\n[NOTE]⠀После⠀занятий».⠀Она⠀убрала⠀лист.\n\n[NOTE]\n{note Договорились.}\nПотом вышла.</ru>';
 const row=page.locator('.message[data-id="0"]');
 await page.locator('#file').setInputFiles({name:'mixed-paper-delimiters.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:false}))});
 await expect(row.locator('.manuscript-note')).toHaveCount(2);
 await expect(row.locator('.manuscript-note').first()).toContainText('Увидимся завтра.');
 await expect(row.locator('.manuscript-note').last()).toContainText('Договорились.');
 await expect(row.locator('.body')).toContainText('После занятий». Она убрала лист.');
 await expect(row.locator('.body')).toContainText('Потом вышла.');
 await expect(row.locator('.body')).not.toContainText('[NOTE]');
 await page.locator('#orbit-toggle').click();await page.locator('#mode').selectOption('raw');
 await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
});

test('glued meanwhile closer with a changed display projection remains a divider and raw stays exact',async({page})=>{
 await page.goto('/');
 await page.evaluate(()=>localStorage.setItem('starlight-display-rules-v1',JSON.stringify([{name:'cosmetic prefix',pattern:'SCENE_TOKEN',flags:'g',replacement:'Начало.',enabled:true}])));
 await page.reload();
 const mes='<ru>SCENE_TOKEN\n[MEANWHILE - Коридор]\n"Поговорим⠀потом?"[MEANWHILE - END]\n\nПосле сцены.</ru>';
 await page.locator('#file').setInputFiles({name:'glued-meanwhile.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:false}))});
 const row=page.locator('.message[data-id="0"]');
 for(const mode of ['story','book']){
  await page.locator('#mode').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('change'))},mode);
  await expect(row.locator('.scene-transition-label')).toHaveText(['MEANWHILE · Коридор','MEANWHILE · END']);
  await expect(row.locator('.body')).toContainText('Поговорим потом?');
  await expect(row.locator('.body')).toContainText('После сцены.');
  await expect(row).not.toContainText('[MEANWHILE - END]');
 }
 await page.locator('#mode').evaluate(e=>{e.value='raw';e.dispatchEvent(new Event('change'))});
 await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
});

test('multiline bilingual user dialogue retains silver frame, verse breaks and exact raw source',async({page})=>{
 await page.goto('/');
 const quote='"Я люблю музыку. A quiet light remains,\nThe wind carries it home. До свидания."';
 const mes='Она посмотрела на проигрыватель.\n'+quote;
 await page.locator('#file').setInputFiles({name:'multiline-whisper.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:true,name:'Player'}))});
 const row=page.locator('.message[data-id="0"]'),whisper=row.locator('.celestial-whisper');
 for(const mode of ['story','book']){
  await page.locator('#mode').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('change'))},mode);
  await expect(whisper).toHaveCount(1);
  await expect.poll(()=>whisper.textContent()).toBe(quote);
  await expect(whisper).toHaveCSS('white-space','pre-wrap');
 }
 await page.locator('#mode').evaluate(e=>{e.value='raw';e.dispatchEvent(new Event('change'))});
 await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
});

test('missing opening quote after a separate dialog turn receives a silver frame without changing raw',async({page})=>{
 await page.goto('/');
 const first='"Хорошо,"',second='"Где встретимся?"',last='Встретимся у библиотеки. Я уже там буду."';
 const mes='<ru>'+first+' — ответил он. '+second+' '+last+'</ru>';
 await page.locator('#file').setInputFiles({name:'orphan-whisper.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:false,name:'Narrator'}))});
 const row=page.locator('.message[data-id="0"]'),whispers=row.locator('.celestial-whisper');
 for(const mode of ['story','book']){
  await page.locator('#mode').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('change'))},mode);
  await expect(whispers).toHaveCount(3);
  await expect.poll(()=>whispers.allTextContents()).toEqual([first,second,last]);
 }
 await page.locator('#mode').evaluate(e=>{e.value='raw';e.dispatchEvent(new Event('change'))});
 await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
});

test('padded inner quotes keep the user dialogue in one Celestial Whisper',async({page})=>{
 await page.goto('/');
 const first='"До завтра."',reply='"Спасибо. Я имею в виду друга, а не вежливое " мистер Лейн", я это запомнила."';
 const mes=first+'\n\nОна улыбнулась.\n\n'+reply;
 await page.locator('#file').setInputFiles({name:'padded-inner-whisper.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:true,name:'Ada'}))});
 const row=page.locator('.message[data-id="0"]'),whispers=row.locator('.celestial-whisper');
 for(const mode of ['story','book']){
  await page.locator('#mode').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('change'))},mode);
  await expect(whispers).toHaveCount(2);
  await expect.poll(()=>whispers.allTextContents()).toEqual([first,reply]);
  await expect(row.locator('.body p')).toHaveText('Она улыбнулась.');
 }
 await page.locator('#mode').evaluate(e=>{e.value='raw';e.dispatchEvent(new Event('change'))});
 await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
});

test('rich display Regex preserves all clear inline transitions and exact raw source',async({page})=>{
 await page.goto('/');
 await page.evaluate(()=>localStorage.setItem('starlight-display-rules-v1',JSON.stringify([{name:'cosmetic prefix',pattern:'SCENE_TOKEN',flags:'g',replacement:'Она закрыла дверь.',enabled:true}])));
 await page.reload();
 const mes='<ru>SCENE_TOKEN⠀[LOCATION⠀CHANGE⠀-⠀Дом,⠀3-й⠀этаж]⠀Она⠀вошла.⠀[TIMESKIP⠀-⠀Later]⠀Она⠀открыла⠀окно.⠀[MEANWHILE - Столовая]⠀Другой⠀персонаж⠀читал.⠀[MEANWHILE - END]⠀Снова⠀тихо.\n\n"Это цитата. [LOCATION CHANGE - Example] Не переход."</ru>';
 await page.locator('#file').setInputFiles({name:'rich-inline-transitions.jsonl',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({mes,is_user:false}))});
 const row=page.locator('.message[data-id="0"]');
 for(const mode of ['story','book']){
  await page.locator('#mode').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('change'))},mode);
  await expect(row.locator('.scene-transition-label')).toHaveText(['LOCATION CHANGE · Дом, 3-й этаж','TIMESKIP · Later','MEANWHILE · Столовая','MEANWHILE · END']);
  await expect(row.locator('.body')).toContainText('Она вошла.');
  await expect(row.locator('.celestial-whisper')).toContainText('[LOCATION CHANGE - Example]');
 }
 await page.locator('#mode').evaluate(e=>{e.value='raw';e.dispatchEvent(new Event('change'))});
 await expect.poll(()=>row.locator('.body').textContent()).toBe(mes);
});
