import test from 'node:test';
import assert from 'node:assert/strict';
import {splitMessage,inlineTokens,markdownBlocks,displaySpaces} from '../public/manuscript-core.js';
test('native Sola header, RU prose, transitions, lower pose and recap',()=>{
 const raw='<mobile_header location="Маяк" time="Полночь" weather="Дождь" />\n<ru>Ночь⠀тиха.\n[LOCATION CHANGE - Берег]\n**Свет**.</ru>\n[CURRENT POSES AND PHYSICAL CONTACT]\nСтоит у двери.\n[/CURRENT POSES AND PHYSICAL CONTACT]\n<en><details closed><summary>recap</summary>They arrived.</details></en>';
 const {parts}=splitMessage(raw);assert.deepEqual(parts.map(p=>p.kind),['header','prose','transition','prose','stat','recap']);assert.equal(parts[0].fields[0][1],'Маяк');assert.equal(parts[1].text,'Ночь тиха.');assert.equal(parts.at(-1).text,'They arrived.');assert(raw.includes('⠀'));
});
test('paper, unknown markup, malformed wrappers and plain text',()=>{
 const {parts}=splitMessage('[DIARY - Moon]\nA note.\n[DIARY - END]\n<img src=x onerror=alert(1)>\n<ru>Unclosed');assert.equal(parts[0].kind,'paper');assert.match(parts[1].text,/<img/);assert.match(parts[1].text,/<ru>Unclosed/);
 assert.equal(splitMessage('[NOTE - unfinished]\ntext').parts[0].text,'[NOTE - unfinished]\ntext');
 assert.equal(splitMessage('plain').parts[0].text,'plain');
});
test('bounded rich preview and markdown subset',()=>{
 assert.equal(splitMessage('x'.repeat(256001)).large,true);assert.equal(displaySpaces('a⠀b'),'a b');
 assert.deepEqual(inlineTokens('**a** and *b*').map(x=>x.kind),['strong','text','em']);
 assert.deepEqual(markdownBlocks('# Title\n\n> Quote\n- item\n\n---').map(x=>x.kind),['heading','quote','list','rule']);
});

test('stream projection renders partial wrappers without changing source',async()=>{
 const {streamProjection,speechParts}=await import('../public/manuscript-core.js');
 const raw='<statblock>State</statblock><ru>Привет <mob';
 assert.deepEqual(splitMessage(streamProjection(raw)).parts.map(p=>p.kind),['stat','prose']);assert.equal(splitMessage(streamProjection(raw)).parts[1].text,'Привет');
 assert.equal(splitMessage(streamProjection('<ru>Story</ru><en>Memory')).parts.at(-1).kind,'recap');
 assert.equal(streamProjection('<ru>Done</ru>'),'<ru>Done</ru>');
 assert.deepEqual(speechParts('Он сказал: «Привет».').map(p=>p.kind),['text','speech']);assert.equal(speechParts('«Привет»')[0].text,'«Привет»');
});

test('speech punctuation stays with closing quotation, source text preserved',async()=>{
 const {speechParts}=await import('../public/manuscript-core.js');
 for(const s of ['"Да", — сказал он.','«Да». Потом ушёл.','“Да”!','«Да» … и тишина.','Он сказал: «Да», а затем «Нет».']){
  const p=speechParts(s);assert.equal(p.map(x=>x.text).join(''),s);
  assert(p.filter(x=>x.kind==='speech').every(x=>/[,.!?;:…]$/.test(x.text)));
 }
});

test('recap transition chips preserve ordinary brackets and original quotes',async()=>{
 const {recapInlineTokens}=await import('../public/manuscript-core.js');
 const t=recapInlineTokens('<q>"Hello"</q> [LOCATION CHANGE - Pier] [ordinary]');
 assert.deepEqual(t.map(x=>x.kind),['text','bracket','text']);assert.equal(t.map(x=>x.text).join(''),'"Hello" [LOCATION CHANGE - Pier] [ordinary]');
});

test('core item markers are display-only recap chips',async()=>{
 const {recapInlineTokens}=await import('../public/manuscript-core.js');
 const t=recapInlineTokens("A (CORE ITEM: Noah's quartz-lensed folding caliper) B");
 assert.equal(t[1].kind,'bracket');assert.equal(t[1].text,"(CORE ITEM: Noah's quartz-lensed folding caliper)");
});

test('recap highlights survive Markdown splits, parentheses and transition boundaries',async()=>{
 const {recapInlineTokens}=await import('../public/manuscript-core.js');
 const t=recapInlineTokens('**[LOCATION CHANGE — Pier]** (**TIME OF DAY CHANGE:** Evening) [FLASHBACK END] (CORE ITEM: key) [ordinary] **normal**');
 assert.deepEqual(t.filter(x=>x.kind==='bracket').map(x=>x.text),['[LOCATION CHANGE — Pier]','(TIME OF DAY CHANGE: Evening)','[FLASHBACK END]','(CORE ITEM: key)']);
 assert.ok(t.some(x=>x.kind==='strong'&&x.text==='normal'));
 assert.ok(t.some(x=>x.kind==='text'&&x.text.includes('[ordinary]')));
});

test('header weather is bilingual and conservative for absent or stopped effects',async()=>{
 const {headerWeather}=await import('../public/manuscript-core.js');
 for(const [text,kind] of [['🌨 Снег, мокрые хлопья','snow'],['Тихий снегопад','snow'],['Blizzard','snow'],['Ливень','rain'],['Rain','rain'],['Густой туман','fog'],['Fireflies','fireflies'],['Сакура','petals'],['Листопад','leaves'],['Ash','embers'],['Sunbeams','sun'],['Дождь прекратился',''],['Без снега',''],['—',''],['Облачно',''],['brain','']])assert.equal(headerWeather(text),kind,text);
});

test('legacy inline markup allows only inert tags and bounded decorative styles',async()=>{
 const {legacyInlineTokens,legacyStyles}=await import('../public/manuscript-core.js');
 const t=legacyInlineTokens("<span style='opacity: 0.85; text-shadow: 0 0 4px #a3c2c2; display:inline-block; background:transparent'>Verse<br>Line</span>");
 assert.deepEqual(t.map(x=>x.kind),['open','text','break','text','close']);
 assert.deepEqual(t[0].style,{opacity:'0.85',textShadow:'0 0 4px #a3c2c2'});
 assert.deepEqual(legacyStyles('color:url(https://evil);position:fixed;opacity:0;text-shadow:0 0 999px red'),{});
 for(const input of ['<svg onload=alert(1)>','<span onclick="alert(1)">','<img src=x onerror=alert(1)>','<script>alert(1)</script>','\x60<br>\x60'])assert.deepEqual(legacyInlineTokens(input),[{kind:'text',text:input}]);
});

test('quoted words in Markdown thoughts do not become dialogue blocks',async()=>{
 const {speechParts,inlineTokens}=await import('../public/manuscript-core.js');
 for(const thought of ['*Это же «просьба»! Рут «Покорность».*','_He thought: "a request"._','*She thought “yes” and „no“.*','**Quoted «word»**','~~Quoted «word»~~','\x60"literal"\x60']){
  assert.deepEqual(speechParts(thought),[{kind:'text',text:thought}]);
  assert.equal(inlineTokens(thought).length,1);
 }
 const s='*В мыслях «снег».* Он сказал: «Да, *конечно*». Затем _«тишина»_ и «Нет»!';
 const parts=speechParts(s);assert.equal(parts.map(p=>p.text).join(''),s);
 assert.deepEqual(parts.filter(p=>p.kind==='speech').map(p=>p.text),['«Да, *конечно*».']);
});

test('braced documents preserve quoted inscriptions and following narrative',()=>{
 const raw='<ru>До.\n[NOTE]\n{note Конверт «Мисс Гретель», штемпель «31 ноября 1922 года». {Внутри печать.}}\nПосле.</ru>';
 const parts=splitMessage(raw).parts;
 assert.deepEqual(parts.map(p=>p.kind),['prose','paper','prose']);
 assert.equal(parts[1].label,'NOTE');assert.equal(parts[1].text,'Конверт «Мисс Гретель», штемпель «31 ноября 1922 года». {Внутри печать.}');assert.equal(parts[2].text,'После.');
 const partial='<ru>[NOTE]\n{note «Мисс Гретель»</ru>';
 assert.equal(splitMessage(partial).parts[0].kind,'prose');
 assert.equal(splitMessage(partial,0,true).parts[0].kind,'paper');
 assert.equal(splitMessage(partial,0,true).parts[0].text,'«Мисс Гретель»');
 assert.equal(splitMessage('[LETTER]\n{letter A}\n[LETTER - END]\nB').parts.length,2);
 for(const type of ['note','letter','diary','display']){
  assert.deepEqual(splitMessage('{'+type+' Text}').parts,[{kind:'paper',text:'Text',label:type.toUpperCase()}]);
 }
 assert.equal(splitMessage('{note Unclosed').parts[0].kind,'prose');
 assert.equal(splitMessage('{other Text}').parts[0].kind,'prose');
});

test('guillemets in running prose are not dialogue without a speech cue',async()=>{
 const {speechParts}=await import('../public/manuscript-core.js');
 for(const [s,want] of [
  [
    "При слове «ярмарочной» пальцы Энн на секунду выпустили перо.",
    []
  ],
  [
    "Никакая «Теория притяжения» на втором ярусе не стояла.",
    []
  ],
  [
    "«Теория притяжения» лежала на столе.",
    []
  ],
  [
    "Он открыл книгу: «Теория притяжения».",
    []
  ],
  [
    "Он сказал: «Да, *конечно*».",
    [
      "«Да, *конечно*»."
    ]
  ],
  [
    "«Да», — тихо заметил он.",
    [
      "«Да»,"
    ]
  ],
  [
    "«Привет»",
    [
      "«Привет»"
    ]
  ],
  [
    "\"Да\", — сказал он.",
    [
      "\"Да\","
    ]
  ],
  [
    "*В мыслях «снег».* Он сказал: «Да, *конечно*». Затем _«тишина»_ и «Нет»!",
    [
      "«Да, *конечно*»."
    ]
  ],
  [
    "Никакая «Теория притяжения» не стояла. \"Он всегда так делает,\" — сказал он.",
    [
      "\"Он всегда так делает,\""
    ]
  ],
  [
    "*Это же «просьба»!*",
    []
  ],
  [
    "«Да». Потом ушёл.",
    [
      "«Да»."
    ]
  ]
]){
  const parts=speechParts(s);assert.equal(parts.map(x=>x.text).join(''),s);
  assert.deepEqual(parts.filter(x=>x.kind==='speech').map(x=>x.text),want,s);
 }
});

test('Celestial Atmospherium selects at most two contextual weather layers',async()=>{
 const {headerEffects,headerEffect}=await import('../public/manuscript-core.js');
 const cases=[[[["weather","🌙 Ясно"],["atmosphere","мерцание звёзд"]],["moonveil","stars"]],[[["weather","Гроза, сильный дождь"]],["tempest"]],[[["weather","Снег"],["atmosphere","потрескивание дров в камине"]],["embers","snow"]],[[["weather","Густой туман"],["atmosphere","светлячки"]],["fog","fireflies"]],[[["atmosphere","Золотая пыль · свечное мерцание"]],["vesper","dust"]],[[["weather","Листопад, туман"]],["fog","leaves"]],[[["weather","Дождь за стеклом"]],["rainveil"]],[[["weather","Северное сияние"]],["aurora"]],[[["weather","Летний ветер"]],["sylph"]],[[["location","Подводный грот"]],["abyss"]],[[["atmosphere","Магические частицы"]],["arcana"]],[[["weather","Падающий пепел"]],["ashen"]],[[["weather","Лепестки роз"]],["rosarium"]],[[["weather","Песчаная буря"]],["sirocco"]],[[["weather","Дождь"]],["rain"]],[[["weather","Без дождя"]],[]],[[["weather","Ясно"]],[]],[[["weather","Снег"],["atmosphere","Камин · свечи · пылинки"]],["embers","snow"]],[[["weather","Moonlight"],["atmosphere","candlelight"]],["moonveil","vesper"]],[[["atmosphere","без свечей"]],[]]];
 for(const [fields,want] of cases){assert.deepEqual(headerEffects(fields),want,JSON.stringify(fields));assert.equal(headerEffect(fields),want[0]||'');}
});

test('recap highlights known transitions inside parenthetical lists and inline code',async()=>{
 const {recapInlineTokens,inlineTokens,displaySpaces}=await import('../public/manuscript-core.js');
 for(const [s,want] of [["Eleven hours later (`[TIMESKIP - ОДИННАДЦАТЬ ЧАСОВ СПУСТЯ]`, `[DATE CHANGE - ПЯТНИЦА, 5 СЕНТЯБРЯ 1890]`, `[TIME OF DAY CHANGE - УТРО]`), at 09:18 in the Potions Classroom (`[LOCATION CHANGE - ХОГВАРТС · КАБИНЕТ ЗЕЛЬЕВАРЕНИЯ]`).",["[TIMESKIP - ОДИННАДЦАТЬ ЧАСОВ СПУСТЯ]","[DATE CHANGE - ПЯТНИЦА, 5 СЕНТЯБРЯ 1890]","[TIME OF DAY CHANGE - УТРО]","[LOCATION CHANGE - ХОГВАРТС · КАБИНЕТ ЗЕЛЬЕВАРЕНИЯ]"]],["Eleven⠀hours⠀later⠀(`[TIMESKIP⠀-⠀ОДИННАДЦАТЬ⠀ЧАСОВ⠀СПУСТЯ]`,⠀`[DATE⠀CHANGE⠀-⠀ПЯТНИЦА,⠀5⠀СЕНТЯБРЯ⠀1890]`,⠀`[TIME⠀OF⠀DAY⠀CHANGE⠀-⠀УТРО]`),⠀at⠀09:18⠀in⠀the⠀Potions⠀Classroom⠀(`[LOCATION⠀CHANGE⠀-⠀ХОГВАРТС⠀·⠀КАБИНЕТ⠀ЗЕЛЬЕВАРЕНИЯ]`).",["[TIMESKIP - ОДИННАДЦАТЬ ЧАСОВ СПУСТЯ]","[DATE CHANGE - ПЯТНИЦА, 5 СЕНТЯБРЯ 1890]","[TIME OF DAY CHANGE - УТРО]","[LOCATION CHANGE - ХОГВАРТС · КАБИНЕТ ЗЕЛЬЕВАРЕНИЯ]"]],["Eleven hours later ([TIMESKIP - ОДИННАДЦАТЬ ЧАСОВ СПУСТЯ], [DATE CHANGE - ПЯТНИЦА, 5 СЕНТЯБРЯ 1890], [TIME OF DAY CHANGE - УТРО]), at 09:18 in the Potions Classroom ([LOCATION CHANGE - ХОГВАРТС · КАБИНЕТ ЗЕЛЬЕВАРЕНИЯ]).",["[TIMESKIP - ОДИННАДЦАТЬ ЧАСОВ СПУСТЯ]","[DATE CHANGE - ПЯТНИЦА, 5 СЕНТЯБРЯ 1890]","[TIME OF DAY CHANGE - УТРО]","[LOCATION CHANGE - ХОГВАРТС · КАБИНЕТ ЗЕЛЬЕВАРЕНИЯ]"]],["A (`[TIMESKIP - Later], [DATE CHANGE - Friday]`) B",["[TIMESKIP - Later]","[DATE CHANGE - Friday]"]],["**[LOCATION CHANGE — Pier]** (**TIME OF DAY CHANGE:** Evening) [FLASHBACK END] (CORE ITEM: key) [ordinary] **normal**",["[LOCATION CHANGE — Pier]","(TIME OF DAY CHANGE: Evening)","[FLASHBACK END]","(CORE ITEM: key)"]],["A (ordinary [unknown] text) `x = [1, 2]` `(not a marker)`.",[]],["`(CORE ITEM: letter)` and `(ordinary)`",["(CORE ITEM: letter)"]],["`before [DREAM - START] after`",["[DREAM - START]"]],["A (in a dream [DREAM - START]) B",["[DREAM - START]"]]]){
  const tokens=recapInlineTokens(s);assert.deepEqual(tokens.filter(t=>t.kind==='bracket').map(t=>t.text),want,s);
  assert.equal(tokens.map(t=>t.text).join(''),inlineTokens(displaySpaces(s)).map(t=>t.text).join(''));
 }
 assert.deepEqual(recapInlineTokens("`x = [1, 2]` and `ordinary`").filter(t=>t.kind==='code').map(t=>t.text),['x = [1, 2]','ordinary']);
});

test('sunlight recognizes visible sun but never a completed sunset or obscured sun',async()=>{
 const {headerWeather,headerEffects}=await import('../public/manuscript-core.js');
 for(const [s,want] of [["🌤️ Прохладное солнце, свежий ветер",true],["Прохладное солнце",true],["солнце",true],["☀️",true],["Солнечные лучи",true],["солнечно",true],["Солнце пробивается сквозь облака",true],["Солнце взошло",true],["Sunlight",true],["Cool sun",true],["Sunbeams",true],["Солнце село",false],["Солнце уже село",false],["🌤️ Солнце скрылось за облаками",false],["Солнце за плотными тучами",false],["Солнца нет",false],["Солнце не видно",false],["Без солнца",false],["Нет солнечных лучей",false],["После заката солнца",false],["До восхода солнца",false],["Солнце ещё не взошло",false],["Солнечные лучи исчезли",false],["Солнце за горизонтом",false],["Sun has set",false],["Sun hidden behind clouds",false],["No sunlight",false],["After sunset",false],["Солнечное сплетение",false],["Подсолнечник",false],["Солнце садится",true],["Закатное солнце",true],["Солнце выглянуло",true]]){
  assert.equal(headerWeather(s)==='sun',want,s);assert.equal(headerEffects([['weather',s]]).includes('sun'),want,s);
 }
 for(const [fields,want] of [[[["weather","☀️"],["atmosphere","Солнце село"]],false],[[["weather","Солнце село"],["atmosphere","солнечные лучи"]],false],[[["location","Храм Солнца"],["weather","Облачно"]],false],[[["weather","Облачно"],["atmosphere","Луч солнца сквозь окно"]],true],[[["time","Полночь"],["weather","☀️"]],false],[[["weather","Снег"],["atmosphere","Солнечные лучи"]],true],[[["weather","Солнце"],["atmosphere","Свечи"]],true],[[["weather","Солнце село, туман"]],false]])assert.equal(headerEffects(fields).includes('sun'),want,JSON.stringify(fields));
});

test('pipe-delimited letter does not swallow later consecutive scene transitions',()=>{
 const raw='<ru>До письма.\n[LOCATION CHANGE - БОЛЬШОЙ ЗАЛ]\n[LETTER]\n{letter|5⠀сентября⠀1890⠀года|Милая⠀наша⠀Энн,⠀сова⠀принесла⠀письмо.|Адар,⠀графство⠀Лимерик|Дедушка⠀Аэрель⠀и⠀мама}\nЭнн⠀сложила⠀письмо.\n[TIMESKIP - ОДИН ЧАС СПУСТЯ]\n[LOCATION CHANGE - ХОГВАРТС · ТЕПЛИЦА №2]\nВ⠀теплице.</ru>';
 const parts=splitMessage(raw).parts;
 assert.deepEqual(parts.map(p=>p.kind),['prose','transition','paper','prose','transition','transition','prose']);
 assert.equal(parts[2].label,'LETTER');
 assert.equal(parts[2].text,'5 сентября 1890 года|Милая наша Энн, сова принесла письмо.|Адар, графство Лимерик|Дедушка Аэрель и мама');
 assert.equal(parts[4].text,'TIMESKIP · ОДИН ЧАС СПУСТЯ');
 assert.equal(parts[5].text,'LOCATION CHANGE · ХОГВАРТС · ТЕПЛИЦА №2');
 assert.equal(parts[6].text,'В теплице.');
 for(const type of ['letter','note','diary','display'])assert.deepEqual(splitMessage('{'+type+'|Text}').parts,[{kind:'paper',text:'Text',label:type.toUpperCase()}]);
});
test('unclosed paper recovers at next transition, closed paper keeps literal markers',()=>{
 const raw='[LETTER]\nUnfinished text.\n[TIMESKIP - Later]\n[LOCATION⠀CHANGE - Pier]\nAfter.';
 assert.deepEqual(splitMessage(raw).parts.map(p=>p.kind),['prose','transition','transition','prose']);
 assert.deepEqual(splitMessage(raw,0,true).parts.map(p=>p.kind),['prose','transition','transition','prose']);
 const closed=splitMessage('[LETTER]\nA note.\n[TIMESKIP - Quoted]\n[LETTER - END]\nAfter.').parts;
 assert.equal(closed[0].kind,'paper');assert.match(closed[0].text,/\[TIMESKIP - Quoted\]/);assert.equal(closed[1].text,'After.');
});


test('twilight headers need explicit sunlight, not weather emoji or candle glow',async()=>{
 const {headerEffects}=await import('../public/manuscript-core.js');
 const hogwarts=[['location','Хогвартс · Большой зал'],['time','18:14 · Вечер'],['weather','🌤️ Вечерняя прохлада, лёгкий ветер'],['atmosphere','Густой аромат жаркого и розмарина · гул сотен голосов · мягкое сияние парящих свечей']];
 assert.deepEqual(headerEffects(hogwarts),['vesper']);
 const cases=[
  ['Вечер','⛅ Переменная облачность','Золотой свет свечей',false],
  ['Evening','☀️ Cool breeze','Golden rays of candlelight',false],
  ['Рассвет','🌤️ Прохлада','Тихое утро',false],
  ['Dawn','⛅','Sunlight through the window',true],
  ['Вечер','Закатное солнце','',true],
  ['Сумерки','Солнечные лучи','Солнце уже село',false],
  ['23:30','☀️','Солнечные лучи',false],
  ['Ночью','☀️','Sunlight',false],
  ['18:14','⛅ Ветер','',false],
  ['12:30','⛅','',true],
  ['День','☀️','',true],
  ['Утро','🌨 Снег','Солнечные лучи',true],
  ['После заката','☀️','Солнечные лучи',false]
 ];
 for(const [time,weather,atmosphere,want] of cases)assert.equal(headerEffects([['time',time],['weather',weather],['atmosphere',atmosphere]]).includes('sun'),want,time+' / '+weather);
 assert.deepEqual(headerEffects([['time','Вечер'],['weather','🌨 Снег'],['atmosphere','Свечи']]),['snow','vesper']);
 assert.equal(headerEffects([['time','18:14'],['time_of_day','День'],['weather','☀️']]).includes('sun'),true);
});

test('inline scene transitions split Braille-separated prose without modifying source or recap',()=>{
 const raw='<ru>Он свернул.⠀[LOCATION⠀CHANGE⠀-⠀ХОГВАРТС⠀·⠀ПЕРЕХОД⠀ЧАСОВОЙ⠀БАШНИ]⠀Здесь⠀светло. [TIMESKIP - Later] Дальше.</ru><en>Before [LOCATION CHANGE - Pier] after.</en>';
 assert.deepEqual(splitMessage(raw).parts,[
  {kind:'prose',text:'Он свернул.'},{kind:'transition',text:'LOCATION CHANGE · ХОГВАРТС · ПЕРЕХОД ЧАСОВОЙ БАШНИ'},{kind:'prose',text:'Здесь светло.'},{kind:'transition',text:'TIMESKIP · Later'},{kind:'prose',text:'Дальше.'},{kind:'recap',text:'Before [LOCATION CHANGE - Pier] after.'}
 ]);
 assert(raw.includes('\u2800'));
});
test('inline scene markers do not turn arbitrary brackets, paper markers or code examples into dividers',()=>{
 const raw='Текст [ordinary] [LETTER] '+String.fromCharCode(96)+'[LOCATION CHANGE - Example]'+String.fromCharCode(96)+'\n'+String.fromCharCode(96).repeat(3)+'\n[LOCATION CHANGE - Example]\n'+String.fromCharCode(96).repeat(3);
 assert.deepEqual(splitMessage(raw).parts,[{kind:'prose',text:raw}]);
 assert.deepEqual(splitMessage('A [LOCATION CHANGE - Pier] B',0,false,true).parts,[{kind:'prose',text:'A [LOCATION CHANGE - Pier] B'}]);
});

test('legacy imported letter ends at its own closing HTML tag, not the next scene transition',async()=>{
 const {speechParts}=await import('../public/manuscript-core.js');
 const card='<div class="sola-doc-card" data-sola-document="letter"><style>.sola-doc-card::after{content:"</div>"}</style><div>Letter body</div><div><div>Signature</div></div></div>';
 const after='Пока⠀она⠀читала.\n\n"Точнее⠀некуда,"⠀—⠀отозвался⠀он.⠀"Спасибо⠀тебе."';
 for(const marker of ['[LETTER]\n','']){
  const raw='<ru>До письма.\n'+marker+card+'\n'+after+'\n[LOCATION CHANGE - Коридор]\n"Идём."</ru>';
  const parts=splitMessage(raw,0,false,true).parts;
  assert.deepEqual(parts.map(p=>p.kind),['prose','paper','prose','transition','prose']);
  assert.equal(parts[1].text,card);assert.equal(parts[1].imported,true);
  assert.deepEqual(markdownBlocks(parts[2].text).flatMap(b=>speechParts(b.text)).filter(p=>p.kind==='speech').map(p=>p.text),['"Точнее некуда,"','"Спасибо тебе."']);
  assert(raw.includes('\u2800'));
 }
 const sameLine=splitMessage('[LETTER]\n'+card+' "После письма."').parts;
 assert.equal(sameLine[1].text,'"После письма."');
 const explicit=splitMessage('[LETTER]\n'+card+'\n[LETTER - END]\n"После."').parts;
 assert.deepEqual(explicit.map(p=>p.kind),['paper','prose']);
});
test('marked display-regex paper may have leading CSS and generic nested HTML',()=>{
 const card='<style>.letter-card{color:red}</style>\n<details class="letter-card"><summary>Letter</summary><div><details><summary>Inner</summary></details></div></details>';
 const p=splitMessage('[LETTER]\n'+card+'\n"After."').parts;
 assert.equal(p[0].text,card);assert.equal(p[0].imported,true);assert.equal(p[1].text,'"After."');
});

test('shore wash recognizes coastal sensory cues without confusing underwater or ordinary salt',async()=>{
 const {headerEffects}=await import('../public/manuscript-core.js');
 for(const [fields,want] of [
  [[['atmosphere','Мокрая галька · соль и водоросли ·']],['surf']],
  [[['sensory_palette','Мокрая галька · соль и водоросли']],['surf']],
  [[['atmosphere','Белые гребни волн · морская пена']],['surf']],
  [[['location','Морское побережье'],['weather','Густой туман']],['surf','fog']],
  [[['atmosphere','Sea spray and breaking waves']],['surf']],
  [[['atmosphere','Wet pebbles · seaweed']],['surf']],
  [[['location','Подводный грот']],['abyss']],
  [[['atmosphere','Соль на столе']],[]],
  [[['atmosphere','Мокрая галька']],['surf']],
  [[['atmosphere','Без морского прибоя']],[]],
  [[['atmosphere','Surface of a desk']],[]]
 ])assert.deepEqual(headerEffects(fields),want,JSON.stringify(fields));
});

test('white surf accepts coastal textures and standalone shore and sand, but not explicit inland contexts',async()=>{
 const {headerEffects}=await import('../public/manuscript-core.js');
 for(const [fields,want] of [
  [[['atmosphere','Мокрый камень, солёная пена, запах гниющих водорослей, водоросли']],['surf']],
  [[['atmosphere','Мокрый камень']],['surf']],
  [[['atmosphere','Солёная пена']],['surf']],
  [[['atmosphere','Запах гниющих водорослей']],['surf']],
  [[['atmosphere','Водоросли']],['surf']],
  [[['location','Берег']],['surf']],
  [[['location','На берегу']],['surf']],
  [[['atmosphere','Песок']],['surf']],
  [[['atmosphere','Мокрый песок']],['surf']],
  [[['location','Пляж']],['surf']],
  [[['location','Beach'],['atmosphere','Wet sand · seaweed']],['surf']],
  [[['location','Берег реки']],[]],
  [[['location','Берег озера'],['atmosphere','Мокрый песок']],[]],
  [[['location','Пустыня'],['atmosphere','Песок']],[]],
  [[['location','Подводный грот'],['atmosphere','Водоросли · песок']],['abyss']],
  [[['atmosphere','Без водорослей']],[]],
  [[['atmosphere','Соль на столе']],[]]
 ])assert.deepEqual(headerEffects(fields),want,JSON.stringify(fields));
});

test('Composer frost mirrors explicit header frost, otherwise prioritizes indoor temperature and ignores recap text',async()=>{
 const {composerFrostScene}=await import('../public/composer-frost.js');
 const header=(fields)=>'<mobile_header '+fields+' />';
 assert.equal(composerFrostScene(header('outdoor="−8°C" weather="Метель"')),true);
 assert.equal(composerFrostScene(header('indoor="21°C" outdoor="-20°C" weather="Снег"')),false);
 assert.equal(composerFrostScene(header('indoor="—" outdoor="11°C" weather="Пасмурно"')),false);
 assert.equal(composerFrostScene(header('weather="Иней"')),true);
 assert.equal(composerFrostScene(header('indoor="21°C" outdoor="-5°C" weather="Ясный морозный вечер, тонкий иней на стеклах"')),true);
 assert.equal(composerFrostScene(header('indoor="22°C" outdoor="-5°C" atmosphere="Icy window, frost patterns"')),true);
 assert.equal(composerFrostScene(header('indoor="21°C" outdoor="-5°C" weather="Иней растаял"')),false);
 assert.equal(composerFrostScene(header('indoor="21°C" weather="Без инея"')),false);
 assert.equal(composerFrostScene(header('outdoor="32°F"')),true);
 assert.equal(composerFrostScene(header('weather="Без снега"')),false);
 assert.equal(composerFrostScene('<mobile_header weather="Метель"'),null);
 assert.equal(composerFrostScene('<en>'+header('weather="Метель"')+'</en>'),null);
 assert.equal(composerFrostScene(header('outdoor="-10°C"')+'<ru>Scene</ru>'+header('indoor="20°C"')),false);
 assert.equal(composerFrostScene('No header'),null);
});

test('nested straight quotations stay in one speech block without merging distinct replies',async()=>{
 const {speechParts}=await import('../public/manuscript-core.js');
 for(const [source,expected] of [
  ['"Что "Алекс"? Я по делу." Он поднялся.', ['"Что "Алекс"? Я по делу."']],
  ['"Она сказала: "Да!"", — ответил он. "И ушла."', ['"Она сказала: "Да!"",','"И ушла."']],
  ['"Он сказал "да" и "нет" в одном предложении." Потом замолчал.', ['"Он сказал "да" и "нет" в одном предложении."']],
  ['"Что "Алекс"? *Серьёзно?*" — спросил он.', ['"Что "Алекс"? *Серьёзно?*"']],
  ['"Что «Алекс»? Я по делу."', ['"Что «Алекс»? Я по делу."']],
  ['"Да". Она посмотрела. "Нет".', ['"Да".','"Нет".']],
  ['"Да" "Нет".', ['"Да"','"Нет".']],
  ['*Мысль "внутри" мысли.* "Ответ."',['"Ответ."']],
  ['"Что "Алекс"?\n"Новая реплика."', ['"Что "','"Новая реплика."']],
  ['"Что⠀"Алекс"?⠀Я⠀по⠀делу."⠀Он поднялся.', ['"Что⠀"Алекс"?⠀Я⠀по⠀делу."']]
 ]){
  const parts=speechParts(source);
  assert.equal(parts.map(p=>p.text).join(''),source);
  assert.deepEqual(parts.filter(p=>p.kind==='speech').map(p=>p.text),expected,source);
 }
});

test('malformed nested quotes do not repeatedly rescan a long line',async()=>{
 const {speechParts}=await import('../public/manuscript-core.js');
 const source='"word '.repeat(20000)+'\n"Next reply."';
 const parts=speechParts(source);
 assert.equal(parts.map(p=>p.text).join(''),source);
 assert.equal(parts.at(-1).text,'"Next reply."');
});

test('complete signed Sola paper fields are a display projection, not changes to the source',()=>{
 for(const name of ['note','letter','diary']){
  const raw='<ru>Before.\n['+name.toUpperCase()+']\n{'+name+'|1 февраля 2005|Первый⠀абзац.\n\nВторой абзац.|Сосновый город|Ада}\nAfter.</ru>';
  const parts=splitMessage(raw).parts;
  assert.deepEqual(parts.map(p=>p.kind),['prose','paper','prose']);
  assert.deepEqual(parts[1].fields,{date:'1 февраля 2005',body:'Первый абзац.\n\nВторой абзац.',place:'Сосновый город',signature:'Ада'});
  assert.equal(parts[1].text,'1 февраля 2005|Первый абзац.\n\nВторой абзац.|Сосновый город|Ада');
  assert.ok(raw.includes('⠀'));assert.equal(parts[2].text,'After.');
 }
 assert.deepEqual(splitMessage('{diary||Text||Author}').parts[0].fields,{date:'',body:'Text',place:'',signature:'Author'});
 for(const raw of ['{display|date|body|place|signature}','{note|a|b|c}','{diary|date|body|literal |place|signature}','{letter|date|body|place|}','{diary|date|body|place|a\nb}','[DIARY]\nA | B | C | D\n[DIARY - END]']){
  const p=splitMessage(raw).parts[0];assert.equal(p.fields,undefined,raw);assert.match(p.text,/\|/u);
 }
 assert.equal(splitMessage('{diary|date|body|place|signature',0,true).parts[0].fields,undefined);
});

test('multiline verse emphasis preserves hard line breaks and quoted words',async()=>{
 const {speechParts}=await import('../public/manuscript-core.js');
 const verse='*Silver tides rise,\nThe bells whisper "rest",\nA lantern glows.*';
 assert.deepEqual(inlineTokens(verse),[{kind:'em',text:verse.slice(1,-1)}]);
 assert.deepEqual(speechParts(verse),[{kind:'text',text:verse}]);
 assert.deepEqual(markdownBlocks('Before\n'+verse).map(b=>b.kind),['paragraph']);
 assert.equal(inlineTokens('**line one\nline two**')[0].kind,'strong');
 assert.equal(inlineTokens('`line one\nline two`')[0].kind,'text');
});

test('overcast maps to a decorative fog layer and physical ice to frost, without overriding precipitation',async()=>{
 const {headerWeather,headerEffects}=await import('../public/manuscript-core.js');
 const arctic=[['location','Лазарет, HMS «Эребус»'],['time','09:22'],['date','Сентябрь 1846'],['indoor','10°C'],['outdoor','-6°C'],['weather','Пасмурно, сгущающийся морской лёд'],['atmosphere','Тишина, запах камфоры и сырого дерева, далёкий шум вахты']];
 assert.deepEqual(headerEffects(arctic),['frost','fog']);
 const cases=[
  ['Пасмурно','fog'],['Пасмурное небо','fog'],['Overcast','fog'],['Сплошная облачность','fog'],
  ['Пасмурно, без осадков','fog'],['Пасмурно, снег','snow'],['Пасмурно, дождь','rain'],
  ['☀️ Пасмурно','fog'],['Облачно',''],['Не пасмурно',''],['Not overcast',''],
  ['Пасмурно, без тумана',''],['Пасмурно, туман рассеялся',''],['Overcast, no fog','']
 ];
 for(const [text,kind] of cases)assert.equal(headerWeather(text),kind,text);
 for(const [text,effects] of [['Overcast, pack ice',['frost','fog']],['Пасмурно, льда нет',['fog']],['Пасмурно, без льда',['fog']],['Пасмурно, лёд растаял',['fog']],['Лёд',['frost']],['Пасмурно, морские льды',['frost','fog']],['☀️ Пасмурно',['fog']],['Пасмурно, снег',['snow']],['Лёд в стакане',[]],['Ice cream',[]]])assert.deepEqual(headerEffects([['weather',text]]),effects,text);
 assert.deepEqual(headerEffects([['atmosphere','Пасмурное настроение, ледяной взгляд']]),[]);
 assert.deepEqual(headerEffects([['location','Ice Cream Shop'],['weather','Ясно']]),[]);
 assert.deepEqual(headerEffects([['weather','Overcast'],['date','July'],['time','Night']]),['fog']);
 const {composerFrostScene}=await import('../public/composer-frost.js');
 const markup='<mobile_header '+arctic.map(([k,v])=>k+'="'+v+'"').join(' ')+' />';
 assert.equal(composerFrostScene(markup),true);
});

test('mixed guillemets with speech attribution highlight the resumed reply but not mentioned words',async()=>{
 const {speechParts}=await import('../public/manuscript-core.js');
 for(const [source,expected] of [
  ['Она вписала «veris» в список.',[]],
  ['«Primula veris», — повторила она тихо, пробуя название, и взяла следующий лист. — Первоцвет. Красивое имя.', ['«Primula veris»,','— Первоцвет. Красивое имя.']],
  ['«Да», — ответила она, — конечно.',['«Да»,','— конечно.']],
  ['«Да», — сказала она. — Конечно, — добавила она.',['«Да»,','— Конечно,']],
  ['«Да», — согласилась она. «Конечно».',['«Да»,','«Конечно».']],
  ['«Да», — сказала она. — «Конечно».',['«Да»,','«Конечно».']],
  ['«Да», — сказала она. — Я читала «Путь домой».',['«Да»,','— Я читала «Путь домой».']],
  ['«Да», — сказала она. Потом вышла. — Вторая часть.',['«Да»,']],
  ['«Гербарий» — лежал на столе. — Книга была старой.',[]],
  ['*«Да», — повторила она про себя. — Наверное.*',[]],
  ['«Да»,⠀—⠀повторила⠀она.⠀—⠀Конечно.',['«Да»,','—⠀Конечно.']],
  ['«Да», — повторила она. — Конечно.\nОн встал.', ['«Да»,','— Конечно.']]
 ]){
  const parts=speechParts(source);assert.equal(parts.map(p=>p.text).join(''),source);
  assert.deepEqual(parts.filter(p=>p.kind==='speech').map(p=>p.text),expected,source);
 }
});

test('closed braced papers ignore only an adjacent redundant inline delimiter and preserve prose',()=>{
 for(const name of ['note','letter','diary','display'])for(const end of ['', ' - END']){
  const tag=name.toUpperCase();
  const raw=`<ru>До.\n[${tag}]\n{${name} Увидимся завтра.}\n[${tag}${end}]⠀После⠀занятий».⠀Она⠀убрала⠀лист.\n\nЗатем вышла.</ru>`;
  for(const partial of [false,true]){
   const parts=splitMessage(raw,0,partial).parts;
   assert.deepEqual(parts,[{kind:'prose',text:'До.'},{kind:'paper',text:'Увидимся завтра.',label:tag},{kind:'prose',text:'После занятий». Она убрала лист.\n\nЗатем вышла.'}]);
  }
  assert.ok(raw.includes(`[${tag}${end}]⠀`));
 }
});

test('document delimiter recovery does not erase new wrappers, other tags, or literal directions',()=>{
 const opener='[NOTE]\n{note First.}\n';
 for(const tail of ['[LETTER] After.', '[NOTE] {note Second.}', '[NOTE] <note>Second.</note>', '[NOTE] `literal`', '\n[NOTE] After.']){
  assert.match(splitMessage(opener+tail).parts.map(p=>p.text).join('\n'),/\[NOTE\]|\[LETTER\]/u,tail);
 }
 const second=splitMessage(opener+'[NOTE]\n{note Second.}\nAfter.').parts;
 assert.deepEqual(second.map(p=>[p.kind,p.text]),[['paper','First.'],['paper','Second.'],['prose','After.']]);
 const explicit=splitMessage(opener+'[NOTE]\nAnother note.\n[NOTE - END]\nAfter.').parts;
 assert.deepEqual(explicit.map(p=>[p.kind,p.text]),[['paper','First.'],['paper','Another note.'],['prose','After.']]);
 assert.match(splitMessage(opener+'[NOTE] After.',0,false,false,true).parts.at(-1).text,/^\[NOTE\]/);
 assert.match(splitMessage('{note First.}\n[NOTE] After.').parts.at(-1).text,/^\[NOTE\]/);
 assert.match(splitMessage('```\n'+opener+'[NOTE] After.\n```').parts[0].text,/\[NOTE\] After\./);
 assert.deepEqual(splitMessage('{note First.}\n[NOTE - END] After.').parts.map(p=>p.text),['First.','After.']);
});

test('rich display repairs only a glued explicit meanwhile closer, preserving all words and source',async()=>{
 const {inlineMeanwhileClosers,sceneMarkerMatches}=await import('../public/scene-markers.js');
 const prose='Начало.\n[MEANWHILE - Коридор]\n"Поговорим⠀потом?"[MEANWHILE - END]\n\nПосле.';
 const source='<ru>'+prose+'</ru><en>Recap.</en>';
 for(const rich of [false,true]){
  const parts=splitMessage(source,0,false,rich).parts;
  assert.deepEqual(parts.map(p=>p.kind),['prose','transition','prose','transition','prose','recap']);
  assert.equal(parts[2].text,'"Поговорим потом?"');assert.equal(parts[3].text,'MEANWHILE · END');assert.equal(parts[4].text,'После.');
 }
 const spans=inlineMeanwhileClosers(prose);assert.equal(spans.length,1);
 assert.equal(prose.slice(spans[0].start,spans[0].end),'[MEANWHILE - END]');
 const marks=sceneMarkerMatches(prose,/(?:^|\n)\s*\[MEANWHILE(?:[ \u2800]*[-–—:]?[ \u2800]*(END))?[^\]\r\n]*\]/giu);
 assert.equal(marks[1].index,spans[0].start);assert.equal(marks[1][1],'END');assert.equal(marks[1].input,prose);
 assert(source.includes('?"[MEANWHILE - END]'));
 for(const literal of [
  'Без открытия. [MEANWHILE - END]',
  '[MEANWHILE - room]\nShe cites "[MEANWHILE - END]".',
  '[MEANWHILE - room]\nA marker. [MEANWHILE - END] is a label.',
  '[MEANWHILE - room]\n`Literal marker. [MEANWHILE - END]`',
  '[MEANWHILE - room]\n```\nExample. [MEANWHILE - END]\n```',
  '[LETTER]\n{letter [MEANWHILE - room]\nExample. [MEANWHILE - END]}',
  '[MEANWHILE - room]\n[MEANWHILE - other]\nExample. [MEANWHILE - END]'
 ])assert.deepEqual(inlineMeanwhileClosers(literal),[],literal);
});

test('Celestial Whisper retains a quoted speech across single line breaks and bilingual verse',async()=>{
 const {speechParts}=await import('../public/manuscript-core.js');
 const quote='"Я люблю музыку. A quiet light remains,\nThe wind carries it home. До свидания."';
 const source='Она посмотрела на проигрыватель.\n'+quote+'\nОн кивнул.';
 const parts=speechParts(source);
 assert.deepEqual(parts,[{kind:'text',text:'Она посмотрела на проигрыватель.\n'},{kind:'speech',text:quote},{kind:'text',text:'\nОн кивнул.'}]);
 assert.equal(parts.map(x=>x.text).join(''),source);
 assert.deepEqual(markdownBlocks(source).flatMap(b=>speechParts(b.text)),parts);
 for(const [a,b] of [['«','»'],['“','”'],['„','“']]){
  const s=a+'Первая строка.\nВторая строка.'+b;
  assert.deepEqual(speechParts(s),[{kind:'speech',text:s}]);
 }
 for(const [s,expected] of [
  ['"Unclosed\n"Separate answer."', ['"Separate answer."']],
  ['"Unclosed\nNarrator said "Other reply."', ['"Other reply."']],
  ['"Unclosed\n\nSecond paragraph."', []],
  ['*Мысль "первая строка\nвторая строка".*', []],
  ['`Literal "quote" example`\n"New reply."', ['"New reply."']],
  ['"First."\n"Second."', ['"First."','"Second."']]
 ]){
  const p=speechParts(s);assert.equal(p.map(x=>x.text).join(''),s);
  assert.deepEqual(p.filter(x=>x.kind==='speech').map(x=>x.text),expected,s);
 }
});
test('many unmatched multiline opening glyphs remain literal and bounded',async()=>{
 const {speechParts}=await import('../public/manuscript-core.js');
 const raw='«word\n'.repeat(20000),p=speechParts(raw);
 assert.deepEqual(p,[{kind:'text',text:raw}]);
});

test('Celestial Whisper recovers a missing opener after a complete speech without changing the source',async()=>{
 const {speechParts}=await import('../public/manuscript-core.js');
 const first='"Хорошо,"',second='"Где встретимся?"',last='Встретимся у библиотеки. Я уже там буду."';
 const text=first+' — ответил он. '+second+' '+last;
 for(const source of [text,text.replaceAll(' ','\u2800')]){
  const expected=source===text?[first,second,last]:[first,second,last].map(t=>t.replaceAll(' ','\u2800'));
  const got=speechParts(source);
  assert.deepEqual(got.filter(x=>x.kind==='speech').map(x=>x.text),expected);
  assert.equal(got.map(x=>x.text).join(''),source);
 }
 for(const [source,expected] of [
  ['"First." I can meet you there."', ['"First."','I can meet you there."']],
  ['"First." "I can meet you there."', ['"First."','"I can meet you there."']],
  ['"First." The door opened."', ['"First."']],
  ['"First." She read the word "blue" aloud.', ['"First."','"blue"']],
  ['"First." Do you know the place? "Cafe" was its name.', ['"First."','"Cafe"']],
  ['"First." I can meet you there.', ['"First."']],
  ['"First."\n\nI can meet you there."', ['"First."']],
  ['"First." *I can meet you there.*"', ['"First."']],
  ['"First." I can meet you there." — replied Ada.', ['"First."','I can meet you there."']],
  ['Он ответил: «Хорошо.» Я буду там.»', ['«Хорошо.»','Я буду там.»']],
  ['«Хорошо.» Я буду там.»', []]
 ]){
  const parts=speechParts(source);assert.equal(parts.map(x=>x.text).join(''),source);assert.deepEqual(parts.filter(x=>x.kind==='speech').map(x=>x.text),expected,source);
 }
});

test('padded inner straight quotes preserve a single speech and exact source',async()=>{
 const {speechParts}=await import('../public/manuscript-core.js');
 for(const [s,expected] of [
  ['"Спасибо. Я имею в виду друга, а не вежливое " мистер Лейн", я это запомнила."',['"Спасибо. Я имею в виду друга, а не вежливое " мистер Лейн", я это запомнила."']],
  ['"Это " название " и всё."',['"Это " название " и всё."']],
  ['"Это⠀"⠀название",⠀не⠀имя."',['"Это⠀"⠀название",⠀не⠀имя."']],
  ['"Это " название", а потом " другое", и всё."',['"Это " название", а потом " другое", и всё."']],
  ['"Хорошо. " Она сказала "Нет".',['"Хорошо. "','"Нет".']],
  ['"Да " " Нет."',['"Да "','" Нет."']],
  ['"Да " — сказал он. "Нет."',['"Да "','"Нет."']],
  ['"Да " Она сказала " и ушла."',['"Да "','" и ушла."']],
  ['"Да " Она поднялась " и ушла."',['"Да "','" и ушла."']],
  ['"Это " название", а продолжение без закрытия.',['"Это "']],
  ['"Это " название"\n"Новая реплика."',['"Это "','"Новая реплика."']]
 ]){
  const parts=speechParts(s);
  assert.equal(parts.map(x=>x.text).join(''),s);
  assert.deepEqual(parts.filter(x=>x.kind==='speech').map(x=>x.text),expected,s);
 }
});

test('rich display recognizes native inline scene transitions at sentence boundaries only',()=>{
 const labels=['TIMESKIP','DATE CHANGE','TIME OF DAY CHANGE','WEATHER CHANGE','LOCATION CHANGE','POV CHANGE','INTERLUDE','MEANWHILE','FLASHBACK','DREAM','MEMORY','WORLDBUILDING','RUMOR','NEWS','FORESHADOW','SPECULATION','SPOILER','FACTS','TRIVIA'];
 for(const label of labels){
  const before='Дверь закрылась.',after='Она вошла.',marker='['+label+' - Комната, 3-й этаж]';
  for(const gap of [' ','\u2800','']){
   const source='<ru>'+before+gap+marker.replaceAll(' ',gap||' ')+gap+after+'</ru><en>Before '+marker+' after.</en>';
   const expected=[{kind:'prose',text:before},{kind:'transition',text:label+' · Комната, 3-й этаж'},{kind:'prose',text:after},{kind:'recap',text:'Before '+marker+' after.'}];
   assert.deepEqual(splitMessage(source,0,false,true).parts,expected,source);
  }
 }
 for(const source of [
  'A [LOCATION CHANGE - Pier] B',
  'Она читала. [LOCATION CHANGE - Pier] is a label.',
  '"Гляди. [LOCATION CHANGE - Pier] Она вошла."',
  'Она читала «Гляди. [LOCATION CHANGE - Pier] Она вошла.»',
  'Без открытия. [MEANWHILE - END]',
  '*Мысль. [LOCATION CHANGE - Pier] Она вошла.*',
  'Текст. `[LOCATION CHANGE - Pier]` Она вошла.',
  'Текст. \\[LOCATION CHANGE - Pier] Она вошла.',
  '<span title="[LOCATION CHANGE - Pier]">Текст.</span> [LOCATION CHANGE - Other] Она вошла.',
  'Текст. [LETTER] Она вошла.',
  'Текст. [UNKNOWN] Она вошла.'
 ]){
  assert.equal(splitMessage(source,0,false,true).parts.some(p=>p.kind==='transition'),false,source);
 }
 for(const source of [
  '[LOCATION CHANGE - Pier] Она вошла.',
  'Текст. [TIMESKIP - Later] [LOCATION CHANGE - Pier] Она вошла.',
  'Текст. [MEANWHILE - Pier] Другой текст. [MEANWHILE - END] Она вошла.',
  '"Пойдём?"[LOCATION CHANGE - Pier] Она вошла.',
  'Текст. [LOCATION CHANGE - Pier]'
 ]){
  assert.ok(splitMessage(source,0,false,true).parts.some(p=>p.kind==='transition'),source);
 }
 const protectedDoc='[LETTER]\nA note. [LOCATION CHANGE - Pier] The next line.\n[LETTER - END]\nAfter.';
 assert.deepEqual(splitMessage(protectedDoc,0,false,true).parts.map(x=>x.kind),['paper','prose']);
 assert.deepEqual(splitMessage('A. [LOCATION CHANGE - Pier] B.',0,false,true,true).parts,[{kind:'prose',text:'A. [LOCATION CHANGE - Pier] B.'}]);
});
