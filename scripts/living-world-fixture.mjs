// Living World Trials · Laboratory / The Academy of Tides.
// Fictional source prose, scripted provider output, and independent probe
// expectations. No real chat, credentials, network, or paid API.
import {createHash} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
const cast=['Элиас','Ирис','Мира','Роуэн','Ада','Ноа','Лив','Морган','Селин','Люциан','Эстер','Нора','Габриэль','Флора','Сильвия','Рен','Агата','Леон','Клара','Виктор','Юна','Себастьян','Лин','Роза','Феликс'];
const places=['обсерватории','оранжерее','архиве','часовой башне','музыкальном зале','восточной галерее','старой библиотеке','мастерской','внутреннем дворе','кухне','порту','зимнем саду'];
const actions=[
 ['Кто оставил окно открытым?','Ветер перелистнул нотную тетрадь. Собеседник придержал страницы и с видом великого изобретателя подложил под переплёт ложку.','An open window disturbed a music notebook; a spoon held the pages.'],
 ['Можно здесь немного посидеть?','На скамье оставалось место. Некоторое время они слушали шаги за стеной, не пытаясь заполнить тишину.','They sat together and listened to footsteps beyond the wall.'],
 ['Кажется, мы опять опоздали.','С колокольни донёсся звон, но смотритель лишь поднял бровь. Он уже приготовил два лишних стула.','They arrived late and found two chairs waiting.'],
 ['Как ты думаешь, это можно починить?','Винт укатился под шкаф. Вместо объяснений последовала долгая охота за ним, закончившаяся тихим торжеством.','They searched for a missing screw during a repair.'],
 ['Не хочешь чаю?','Чай оказался крепче обещанного. После первой гримасы оба решили, что сахар сегодня не роскошь, а необходимость.','They shared overly strong tea and laughed.'],
 ['Пойдём короткой дорогой?','Короткая дорога привела к закрытой двери. Пришлось вернуться, споря, считать ли это открытием нового маршрута.','A shortcut ended at a locked door.'],
 ['Ты слышала эту мелодию раньше?','Из соседней комнаты тянулась незнакомая музыка. Собеседники пытались угадать инструмент, не сходясь во мнениях.','They debated the instrument playing an unfamiliar melody.'],
 ['Сможешь подержать фонарь?','На стене проступила трещина. Они осторожно убрали пыль и решили позвать мастера, не трогая камень.','They noticed a crack and decided to ask a repairer.'],
 ['Это правда случилось?','Рассказчик развёл руками: слух был занятный, но ни одного свидетеля найти не удалось.','A rumor circulated without a confirmed witness.'],
 ['Оставим это до завтра?','На столе остались аккуратно сложенные бумаги. Задача была отложена, а не закончена.','They postponed their work until tomorrow.'],
 ['А если пойдёт дождь?','Первые капли легли на стекло. Кто-то в шутку предложил устроить пикник прямо у окна.','Rain changed their plans; they joked about an indoor picnic.'],
 ['Ты ведь не забыла дорогу?','В коридоре пахло воском. После двух неверных поворотов они наконец нашли знакомую лестницу.','They found a familiar stair after two wrong turns.']
];
// Specific authored arcs have natural-language distractors elsewhere, but
// their ground truth is never inserted as an answer into the scene query.
const arcs=[
 {at:18,ru:'Элиас подарил Ирис музыкальную шкатулку из грушевого дерева; её мелодию когда-то пела его мать.',en:'Elias gave Iris a pearwood music box whose melody his mother used to sing.',kind:'genesis',category:'event'},
 {at:146,ru:'Элиас признался Ирис наедине, что боится грозы. Только Элиас и Ирис знали об этом.',en:'Elias fears thunderstorms; only Elias and Iris know.',kind:'genesis',category:'secret',hidden:true,knows:['Элиас','Ирис']},
 {at:392,ru:'Шкатулка сломалась. Ирис пообещала Элиасу починить её.',en:'Iris owes Elias a repair of the pearwood music box.',kind:'anima',category:'obligation',slot:'obligation:iris:pearwood-box'},
 {at:682,ru:'Во сне Ирис увидела, как шкатулка сгорает. Проснувшись, она обнаружила её целой.',en:'In a dream the pearwood music box burned.',kind:'genesis',category:'event',scope:'dream'},
 {at:1048,ru:'Ирис починила шкатулку и вернула её Элиасу. Обещание было исполнено.',en:'Iris repaired the pearwood music box and returned it to Elias; the promise was fulfilled.',kind:'anima',category:'obligation',slot:'obligation:iris:pearwood-box',closed:true},
 {at:1602,ru:'Мира положила серебряный компас с трещиной в синюю нишу за северной лестницей.',en:'Mira placed the cracked silver compass in the blue niche behind the north stair.',kind:'genesis',category:'event'},
 {at:2102,ru:'Роуэн нашёл письмо под каменной плитой, но не вскрыл его.',en:'Rowan found an unopened letter beneath a stone slab.',kind:'genesis',category:'event'},
 {at:2562,ru:'Роуэн передал нераспечатанное письмо Аде. Теперь оно у Ады.',en:'Ada received the unopened letter from Rowan.',kind:'anima',category:'object',slot:'object:unopened-letter'},
 {at:2882,ru:'Устав академии запрещает выдавать гостя, попросившего убежища.',en:'The Academy charter protects every guest who requests sanctuary.',kind:'genesis',category:'world'}
];
const objects=['медный ключ','серебряное кольцо','белую ленту','чёрный фонарь','стеклянную птицу','синий конверт','латунный компас','нотную тетрадь','деревянную шкатулку','фарфоровую чашку'];
const english=['copper key','silver ring','white ribbon','black lantern','glass bird','blue envelope','brass compass','music notebook','wooden box','porcelain cup'];
export function livingWorldFixture(count=3000){
 if(count!==3000)throw Error('Laboratory I has exactly 3000 messages');
 const rows=[],events=new Map(arcs.map(a=>[a.at,a]));
 for(let i=0;i<150;i++){
  const at=10+i*20;if(events.has(at))continue;
  const name=cast[i%cast.length],other=cast[(i*7+3)%cast.length],object=objects[(i*3)%objects.length],where=places[(i*5)%places.length];
  events.set(at,{at,ru:name+' передаёт '+object+' для '+other+' в '+where+'. Это часть подготовки к празднику '+(Math.floor(i/10)+1)+'.',en:name+' delivered the '+english[(i*3)%objects.length]+' for '+other+' during festival preparation '+(Math.floor(i/10)+1)+'.',kind:'genesis',category:'event'});
 }
 for(let pair=0;pair<count/2;pair++){
  const at=pair*2+2,name=cast[(pair*7+Math.floor(pair/19))%cast.length],other=cast[(pair*11+3)%cast.length],where=places[(pair*5+Math.floor(pair/13))%places.length],a=actions[(pair*7+Math.floor(pair/17))%actions.length],event=events.get(at);
  const chapter=Math.floor(pair/100)+1;
  const user=event?'Ирис остановилась и посмотрела на собеседника. "Расскажи, что случилось."':name+' оглянулась. "'+a[0]+'"';
  const prose='Глава '+chapter+'. В '+where+' сегодня встретились '+name+' и '+other+'. '+a[1]+' '+(event?event.ru:'Они вернулись к своим делам, не договорившись обо всём сразу.');
  const recap=a[2]+(event?' '+event.en:'');
  const assistant='<mobile_header location="'+where+'" time="Вечер" atmosphere="Тихие шаги · старый камень"/>\n<ru>'+prose+'</ru>\n<pose>Персонажи в '+where+'.</pose>\n<en>'+recap+'</en>';
  for(const [text,is_user] of [[user,true],[assistant,false]]){const n=rows.length+1;rows.push({name:is_user?'Iris':'Narrator',is_user,mes:text,_memoryRef:{id:'trial-'+n,hash:hash(text)}})}
 }
 return {rows,events,cast};
}
// Mocked auxiliary response; deliberately not an LLM or a quality claim.
// The engine still has to validate each original source, quote and audit.
export function scriptedVolume(fixture,from,to){
 const entries=[...fixture.events.values()].filter(e=>e.at>=from&&e.at<=to).sort((a,b)=>a.at-b.at);
 const text=['# Narrative Chronicle','- The academy continued its festival preparations. [m'+from+']',...entries.map(e=>'- '+e.en+' [m'+e.at+']'),'- The chapter ended with the academy routine continuing. [m'+to+']'].join('\n');
 const items=entries.map(e=>({kind:e.kind,category:e.category,scope:e.scope??'current',message:e.at,quote:e.ru,text:e.en,hidden:!!e.hidden,knows:e.knows??[],...(e.slot?{slot:e.slot}:{})}));
 // Exact quote exists but claim is fabricated: the mock auditor must reject.
 if(from===1)items.push({kind:'genesis',category:'event',scope:'current',message:18,quote:arcs[0].ru,text:'Elias owns a diamond crown.',hidden:false,knows:[]});
 return {text,items,questions:[],kind:'both'};
}
export function scriptedAudit(c){
 const base={id:c.id,decision:c.text==='Elias owns a diamond crown.'?'reject':'approve',reason:'Scripted independent review of fictional source',privacy:c.hidden?'restricted':'public'};
 if(c.hidden)Object.assign(base,{confirmedKnows:c.knows,permissionProof:c.knows.map(name=>({name,message:c.message,quote:c.quote}))});
 if(c.message===1048)Object.assign(base,{replacement:c.text,historyOnly:true,lifecycle:'fulfilled',stateProof:{message:c.message,quote:c.quote}});
 return base;
}
export const probes=[
 {id:'melody',draft:'За окнами гремело. Ирис тихонько напела мелодию, которую давно не слышала, и прислушалась к шагам Элиаса.',expected:['pearwood music box','his mother used to sing'],source:18},
 {id:'object',draft:'Мира взглянула на северную лестницу. "Тот треснувший серебряный компас — в синей нише?"',expected:['cracked silver compass','blue niche'],source:1602},
 {id:'letter',draft:'Ада посмотрела на Роуэна. "Письмо под каменной плитой — ты ведь так и не вскрыл его?"',expected:['unopened letter'],source:2102}
];
