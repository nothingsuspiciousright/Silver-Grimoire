import {test,expect} from '@playwright/test';
test('Celestial Preview shares all weather kinds and persists independent effect switches',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="atmosphere"]').click();
 const select=page.getByLabel('Эффект предпросмотра',{exact:true}),toggle=page.getByLabel('Использовать выбранный эффект',{exact:true}),sample=page.locator('.atmosphere-weather-sample');
 await expect(select.locator('option')).toHaveCount(27);await select.selectOption('snow');await expect(sample.locator('.original-weather-layer[data-effect="snow"]')).toHaveCount(1);
 await toggle.uncheck();await expect(page.locator('body')).toHaveAttribute('data-disabled-weather-effects','snow');await expect(sample.locator('.original-weather-layer[data-effect="snow"]')).toHaveCount(1);
 await select.selectOption('surf');await expect(sample.locator('.original-weather-layer[data-effect="surf"]')).toHaveCount(1);await expect(toggle).toBeChecked();
 await select.selectOption('glitch');await expect(sample).toHaveClass(/glitch-preview/);await toggle.check();await expect(page.locator('body')).toHaveAttribute('data-glitch-effects','on');
 await page.locator('#panel-close').click();await expect(sample.locator('.original-weather-layer')).toHaveCount(0);
 await page.reload();await expect(page.locator('body')).toHaveAttribute('data-disabled-weather-effects','snow');await expect(page.locator('body')).toHaveAttribute('data-glitch-effects','on');
});

test('weather module initializes without browser errors',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');
 await page.evaluate(async()=>{const m=await import('/original-weather.js');m.syncOriginalWeather(null)});
 await page.locator('#orbit-toggle').click();await expect(page.locator('#orbit-menu')).toBeVisible();
 expect(errors).toEqual([]);
});

test('Momiji drifts slowly with limited rotation while Sakura keeps its own animation',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="atmosphere"]').click();
 const select=page.getByLabel('Эффект предпросмотра',{exact:true});await select.selectOption('leaves');const leaves=page.locator('.atmosphere-weather-sample .leaf');await expect(leaves.first()).toBeVisible();
 const profiles=await leaves.evaluateAll(nodes=>nodes.map(n=>({duration:parseFloat(n.style.animationDuration),sway:parseFloat(n.style.getPropertyValue('--leaf-sway')),name:getComputedStyle(n).animationName})));expect(profiles.every(p=>p.duration>=9&&Math.abs(p.sway)<=22&&p.name==='st-momiji-drift')).toBeTruthy();
 await select.selectOption('petals');await expect(page.locator('.atmosphere-weather-sample .petal').first()).toHaveCSS('animation-name','st-weather-fall');
});

test('chime description stays beneath its own heading after weather settings change',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="atmosphere"]').click();
 const description=page.locator('.chime-description');await expect(description).toContainText('Тихий звон');await expect(description.locator('xpath=preceding-sibling::*[1]')).toHaveText('✧ Celestial Chime');
 const weather=page.getByLabel('Погодные эффекты в заголовках',{exact:true});await weather.setChecked(false);await expect(description).toContainText('Тихий звон');await expect(page.locator('.atmosphere-save-status')).toHaveText('Настройки сохранены');
});

test('Tempest renders branched lightning with quiet intervals',async({page})=>{
 await page.goto('/');const result=await page.evaluate(async()=>{const {createCinematicWeather}=await import('/cinematic-weather.js');let strokes=0;const gradient={addColorStop(){}};const ctx=new Proxy({stroke(){strokes++},createRadialGradient(){return gradient},createLinearGradient(){return gradient}},{get:(target,key)=>key in target?target[key]:()=>{},set:(target,key,value)=>{target[key]=value;return true}});const draw=createCinematicWeather({append(){}},'tempest',350,110,{factory:()=>({getContext:()=>ctx,style:{}}),random:()=>.42,dpr:1});const frames=[];for(let ms=0;ms<=15000;ms+=50){strokes=0;draw(ms);frames.push(strokes)}return {baseline:frames[0],peak:Math.max(...frames),quiet:frames.slice(60,220).every(n=>n===frames[0])}});expect(result.peak).toBeGreaterThan(result.baseline+30);expect(result.quiet).toBeTruthy();
});

test('Moon Garden preview shares the guardian moon, mist and twelve petals; independent toggle persists',async({page})=>{
 await page.goto('/');await page.locator('#orbit-toggle').click();await page.locator('#orbit-menu [data-panel="atmosphere"]').click();
 const picker=page.getByLabel('Эффект предпросмотра',{exact:true}),toggle=page.getByLabel('Использовать выбранный эффект',{exact:true}),sample=page.locator('.atmosphere-weather-sample');
 await picker.selectOption('moongarden');
 await expect(sample.locator('.guardian-moon')).toBeVisible();await expect(sample.locator('.guardian-mist')).toBeVisible();await expect(sample.locator('.guardian-petal')).toHaveCount(12);
 await expect(sample.locator('.guardian-petal').first()).toHaveCSS('animation-play-state','running');
 await toggle.uncheck();await expect(page.locator('body')).toHaveAttribute('data-disabled-weather-effects','moongarden');await expect(sample.locator('.guardian-moon')).toBeVisible();
 await page.locator('#panel-close').click();await expect(sample.locator('.original-weather-layer')).toHaveCount(0);
 await page.reload();await expect(page.locator('body')).toHaveAttribute('data-disabled-weather-effects','moongarden');
});
test('Story Moon Garden is live, static, and independently disabled with no greeting text',async({page})=>{
 await page.goto('/');
 const rows=[{mes:'<mobile_header location="Ночная ярмарка" date="12 | Май" time="22:20 · Ночь" weather="Луна" /><ru>Тихий сад.</ru>',is_user:false}];
 await page.locator('#file').setInputFiles({name:'moon-garden-weather.jsonl',mimeType:'application/json',buffer:Buffer.from(rows.map(r=>JSON.stringify(r)).join('\n'))});
 const header=page.locator('.message[data-id="0"] .manuscript-header');
 await expect(header).toHaveClass(/header-weather-moongarden/);
 await expect(header.locator('.guardian-moon')).toBeVisible();await expect(header.locator('.guardian-petal')).toHaveCount(12);
 await expect(header).not.toContainText('С возвращением в сон');
 await page.evaluate(()=>document.body.dataset.weatherMode='still');
 await expect(header.locator('.guardian-petal')).toHaveCount(0);await expect(header.locator('canvas.weather-stillframe')).toHaveCount(1);
 const painted=await header.locator('canvas.weather-stillframe').evaluate(c=>{const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return a.some((v,i)=>i%4===3&&v>0)&&c.width*c.height<=48000});
 expect(painted).toBe(true);
 await page.evaluate(()=>document.body.dataset.disabledWeatherEffects='moongarden');
 await expect(header.locator('canvas.weather-stillframe')).toHaveCount(0);
});

test('Arctic overcast and sea ice mount fog plus frost with independent switches',async({page})=>{
 await page.goto('/');
 const rows=[{mes:'<mobile_header location="Лазарет, HMS «Эребус»" time="09:22" date="Сентябрь 1846" indoor="10°C" outdoor="-6°C" weather="Пасмурно, сгущающийся морской лёд" atmosphere="Тишина" /><ru>Тихо.</ru>',is_user:false}];
 await page.locator('#file').setInputFiles({name:'arctic-weather.jsonl',mimeType:'application/json',buffer:Buffer.from(rows.map(r=>JSON.stringify(r)).join('\n'))});
 const header=page.locator('.scene-header').first();
 await expect(header).toHaveClass(/header-weather-frost/);await expect(header).toHaveClass(/header-atmosphere-fog/);
 await expect(header.locator('.atmosphere-sublayer[data-effect="frost"]')).toHaveCount(1);
 await expect(header.locator('.atmosphere-sublayer[data-effect="fog"]')).toHaveCount(1);
 await page.evaluate(()=>document.body.dataset.disabledWeatherEffects='fog');
 await expect(header.locator('.atmosphere-sublayer[data-effect="fog"]')).toHaveCount(0);
 await expect(header.locator('.atmosphere-sublayer[data-effect="frost"]')).toHaveCount(1);
 await page.evaluate(()=>document.body.dataset.weatherMode='still');
 await expect(header.locator('canvas.weather-stillframe')).toHaveCount(1);
 await page.evaluate(()=>document.body.dataset.disabledWeatherEffects='frost fog');
 await expect(header.locator('canvas.weather-stillframe')).toHaveCount(0);
});
