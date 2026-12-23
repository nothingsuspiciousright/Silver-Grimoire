// Original Sola Chronicle Cognition / Resonance vocabulary and graph, pinned 4cbba23d8fb5f75e9aedc7a367a42735bf58f853.
// Search-only semantics: no new evidence, identity aliases, or NPC knowledge.
import {lexicalTerms} from './linguistic-precision.js';
const content=lexicalTerms;
const RULES=[
 ['reduced support','денег деньги финансирован пособ пособие выплат содержан помощь|меньше сократ урез сниж уменьш','money funds funding stipend allowance benefit assistance support payment subsidy|cut reduc drop decreas lower less'],
 ['increased support','денег деньги финансирован пособ выплат помощь|больше увелич повыс поднял','money funds funding stipend allowance benefit assistance support payment subsidy|increas rais rise grow higher more'],
 ['administrative deadline','документ заявлен справк форм отчет|срок дедлайн успеть подать предоставить','document application certificate form report paperwork|deadline submit due file provide'],
 ['financial obligation','долг кредит задолжен заем|вернуть вернул погас выплат оплат','debt loan owed arrears|repay return settle pay'],
 ['housing loss','дом квартир жилье жилья жильем аренд|высел потерять лишиться лишил лишилась выгнали','home apartment housing rent tenancy|evict lose lost dispossess expel'],
 ['physical key','ключ|двер замок квартир запер открыть','key|door lock apartment unlock locked'],
 ['explanation key','ключ|разгад объяснен повед причин загадк','clue explanation insight key|behavior reason mystery puzzle understand'],
 ['water spring','ключ родник|лес лесной лесная лесу леса вод вода водой воде воды воду ручей пить','spring fountain source|forest water stream drink'],
 ['river bank','берег|река реки реке реку рекой вод течен','bank shore|river water stream'],
 ['financial bank','банк|счет вклад кредит деньги перевод','bank|account deposit loan money transfer'],
 ['medical appointment','врач доктор больниц клиник|прием запис встреч осмотр','doctor physician clinic hospital|appointment consult examination visit'],
 ['medicine change','лекарств таблетк доз препарат|смен отмен уменьш увелич дозиров','medicine medication pill dose drug|chang stop reduc increas dosage'],
 ['departure promise','обещ обещан|вернут возвращ приехать','promise vow pledge|return come back'],
 ['gift gratitude','подар дарил подарил|благодар спасибо признательн','gift present gave|gratitude thanks appreciation'],
 ['care after error','ошиб неудач провал испорт|прост поддерж успоко принят','mistake error failure failed ruined|forgiv support comfort accept reassure'],
 ['trust after fear','страх боял испуг|довер безопас успоко','fear afraid frighten|trust safe reassure calm'],
 ['loss reminder','утрат потерял умер погиб|памят воспомин ритуал помнит','loss lost died death|memory remember ritual memorial'],
 ['shared music','мелоди песн музык колыбельн|знаком вспомн детств прежн','melody song music lullaby|familiar remember childhood old'],
 ['scent reminder','запах аромат духи пахл|знаком вспомн детств прежн','smell scent perfume fragrance|familiar remember childhood old'],
 ['concealed care','забот помог поддерж защит|ворч раздраж злост груб','care help support protect|grumbl irritat angry rough'],
 ['reconciliation','ссор конфликт спор|извин примир прост','quarrel conflict argument fight|apolog reconcil forgiv'],
 ['distance for safety','отдал избег ушел ушла|защит безопас опасн','distance avoid left leave|protect safe danger'],
 ['train departure','поезд вагон станци вокзал|отъезд уех отправлен','train carriage station railway|depart left leave'],
 ['lost document','письмо документ паспорт записка|потер пропал исчез','letter document passport note|lost missing disappeared'],
 ['employment dismissal','работ должност служба|увол сократ лишил','job employment position work|dismiss fired laid off termination'],
 ['legal guardianship','опек подопеч приемн попеч|суд документ работник служб','foster guardian ward custody|court document caseworker service'],
].map(([id,ru,en])=>({id,ru:ru.split('|').map(s=>s.split(' ')),en:en.split('|').map(s=>s.split(' '))}));
const RIVALS=[['physical key','explanation key','water spring'],['river bank','financial bank'],['reduced support','increased support'],['reduced support','employment dismissal']];
const starts=(w,a)=>w===a||(a.length>=4&&w.startsWith(a));
function groupAnchors(words,groups){const used=new Set(),matches=[];for(const group of groups){const hit=words.find((w,i)=>!used.has(i)&&group.some(a=>starts(w,a)));if(!hit)return null;const i=words.findIndex((w,i)=>w===hit&&!used.has(i));used.add(i);matches.push(hit);}return matches;}
function concepts(words){const out=new Map();for(const rule of RULES){const ru=groupAnchors(words,rule.ru),en=groupAnchors(words,rule.en);if(ru||en)out.set(rule.id,ru||en);}return out;}

const vocabulary={
 nostalgia:['nostalgia','nostalgic','fond memories','old memories','remember those days','in the old days','the good old days','remain in the past','remains in the past','ностальг*','воспоминан*','остаются в прошлом','осталось в прошлом','былые дни','прежние времена'],
 fleeting_beauty:['fleeting beauty','fleeting moment','transient beauty','beauty fades','preserve the moment','capture the moment','passing beauty','nothing lasts forever','мимолет*','мимолёт*','уходящая красота','красота уходящего','сохранить мгновение','поймать момент','ничто не вечно','яркие вещи остаются в прошлом'],
 longing:['longing','yearning','homesick*','miss you','wish you were here','missed him','missed her','тосков*','тоска','скучаю по','скучал по','скучала по','тоскую по'],
 grief:['grief','bereavement','mourning','mourn*','passed away','loss of a loved one','скорб*','горев*','траур*','покойн*','утрата близкого'],
 farewell:['farewell','goodbye','parting ways','last goodbye','final farewell','прощан*','попрощ*','прощай','до свидания','последняя встреча'],
 reunion:['reunion','reunited','meet again','met again','after years apart','воссоедин*','снова встрет*','встретились снова','после долгой разлуки'],
 tenderness:['tenderness','tender gesture','affectionate','caress*','gentle touch','нежност*','ласк*','нежное прикосновение','бережно коснул*'],
 trust:['trust','trusted','trustworthy','confidant','confided','довер*','доверие','доверился','доверилась'],
 betrayal:['betray*','treachery','broken trust','stabbed in the back','предатель*','предал','предала','обманул доверие'],
 guilt:['guilt','guilty','remorse','self reproach','виноват*','раская*','угрызения совести','чувство вины'],
 regret:['regret*','if only','wish i had','too late to','сожален*','сожале*','если бы только','слишком поздно'],
 forgiveness:['forgiv*','forgiveness','second chance','make amends','простить','простил','простила','прощение','искуплен*','второй шанс'],
 reconciliation:['reconcil*','make peace','made peace','repair the relationship','помир*','примирен*','пойти на мировую'],
 jealousy:['jealous*','envy','envious','ревност*','ревну*','завист*','завиду*'],
 loneliness:['lonel*','isolation','isolated','all alone','nobody came','одиночеств*','одинок*','совсем один','совсем одна','никто не пришел'],
 belonging:['belonging','found family','feel at home','place to belong','нашел свой дом','нашла свой дом','чувство принадлежности','обретенная семья','как дома'],
 homecoming:['homecoming','return home','returned home','back home','вернуться домой','вернулся домой','вернулась домой','возвращение домой'],
 safety:['safe haven','felt safe','feel safe','sanctuary','shelter','убежищ*','безопасное место','чувствовал себя в безопасности','чувствовала себя в безопасности'],
 vulnerability:['vulnerab*','let down his guard','let down her guard','showed weakness','уязвим*','открыться кому','снял маску','сняла маску'],
 shame:['shame','ashamed','humiliat*','embarrass*','стыд*','стыдно','унижен*','смущен*'],
 courage:['courage','bravery','brave','stood up for','мужеств*','храбр*','смелост*','осмел*'],
 hope:['hope','hopeful','ray of hope','light at the end','надежд*','надея*','луч надежды','свет в конце тоннеля'],
 despair:['despair','hopeless*','no way out','gave up hope','отчая*','безысход*','нет выхода','потерял надежду','потеряла надежду'],
 promise:['promis*','vow','vowed','oath','swore to','обеща*','обещан*','клятв*','покля*','держать слово'],
 sacrifice:['sacrific*','self sacrifice','gave up everything','пожертв*','самопожертв*','отдал все ради','отдала все ради'],
 duty:['sense of duty','responsibility','obligation','duty','чувство долга','обязанност*','ответственност*','долг перед'],
 secrecy:['secret*','kept hidden','confidential','concealed truth','секрет*','тайн*','скрытая правда','не рассказал','не рассказала'],
 revelation:['revelation','confession','confess*','truth came out','признан*','признал*','раскрылась правда','узнал правду','узнала правду'],
 keepsake:['keepsake','memento','souvenir','token of remembrance','sentimental value','на память','сувенир*','памятная вещь','дорогая сердцу вещь','памятный подарок'],
 gift:['gift','presented a gift','gave as a gift','подар*','дарил','дарила','врученный подарок'],
 ritual:['ritual','tradition','every morning','every evening','same gesture','habitual gesture','ритуал*','традици*','каждое утро','каждый вечер','привычный жест'],
 motif:['recurring motif','recurring symbol','symbolic gesture','repeated gesture','повторяющийся символ','повторяющийся мотив','символический жест','повторил жест','повторила жест'],
 legacy:['legacy','inheritance','inherited','heirloom','наследи*','унаслед*','семейная реликвия','память о предках'],
 portrait:['portrait','painted a portrait','sketched','портрет*','набросок','наброски'],
 photography:['photograph*','snapshot','photographic','фотограф*','фотосним*','снимок','снимки'],
 autumn:['autumn','fall foliage','maple leaf','maple leaves','осень','осенн*','кленовый лист','кленовые листья','листопад*'],
 spring:['springtime','spring blossoms','весна','весенн*','цветущие деревья'],
 music:['melody','lullaby','song','tune','мелоди*','колыбельн*','песн*','напев*'],
 silence:['silence','silent pause','unspoken words','wordless','молчан*','тишин*','невысказанные слова','без слов'],
 memory_loss:['amnesia','lost memories','forgotten past','cannot remember','не помнит прошлого','амнези*','потеря памяти','забытое прошлое'],
 second_chance:['second chance','start over','fresh start','begin again','второй шанс','начать сначала','новое начало'],
 freedom:['freedom','liberty','set free','broke free','свобод*','освобожд*','вырвался на волю'],
 confinement:['confinement','imprison*','captivity','held captive','заточен*','заключен*','плен*','заперт*'],
 protection:['protect*','shielded','stood between','защит*','оберег*','заслони*'],
 separation:['separation','separated','apart from','forced apart','разлук*','расставан*','разлуч*'],
 mortality:['mortality','death','dying','mortal','смерт*','умира*','смерть'],
 identity:['true identity','who am i','sense of self','истинная личность','кто я','самоидентификац*'],
 unspoken_feelings:['unspoken feelings','unsaid words','could not say','words left unsaid','невысказанные чувства','непроизнесенные слова','так и не сказал','так и не сказала'],
 change:['changed forever','things have changed','nothing is the same','все изменилось','ничто не будет прежним','изменилось навсегда']
};
export const CONCEPTS=Object.freeze(Object.keys(vocabulary));
const known=new Set(CONCEPTS);
const fold=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е');
const words=s=>fold(s).match(/[\p{L}\p{N}]+/gu)||[];
const ruleMap=new Map(),stemMap=new Map();
for(const [id,patterns] of Object.entries(vocabulary))for(const p of patterns){const t=words(p);if(!t.length)continue;if(p.endsWith('*')){const last=t.pop();const key=t[0]||last.slice(0,3);const m=t.length?ruleMap:stemMap;const rs=m.get(key)||[];rs.push({id,parts:t,stem:last});m.set(key,rs);}else{const rs=ruleMap.get(t[0])||[];rs.push({id,parts:t});ruleMap.set(t[0],rs);}}
function matches(t,i,r){return r.parts.every((w,j)=>t[i+j]===w)&&(!r.stem||t[i+r.parts.length]?.startsWith(r.stem)&&t[i+r.parts.length].length<=r.stem.length+12);}
export function conceptHits(text){const t=words(String(text??'').slice(0,18000)),found=new Set();for(let i=0;i<t.length;i++){for(const r of ruleMap.get(t[i])||[])if(matches(t,i,r))found.add(r.id);for(const r of stemMap.get(t[i].slice(0,3))||[])if(matches(t,i,r))found.add(r.id);}return found;}

const graphEdges=[
 ['nostalgia','keepsake','evokes'],['nostalgia','longing','evokes'],['keepsake','gift','related'],['keepsake','photography','symbolized_by'],['keepsake','portrait','symbolized_by'],['fleeting_beauty','autumn','symbolized_by'],['fleeting_beauty','nostalgia','evokes'],['farewell','separation','related'],['separation','longing','evokes'],['reunion','homecoming','related'],['homecoming','belonging','evokes'],['belonging','safety','evokes'],['protection','safety','evokes'],['grief','mortality','related'],['grief','longing','evokes'],['guilt','regret','related'],['forgiveness','reconciliation','related'],['reconciliation','second_chance','related'],['promise','duty','related'],['legacy','keepsake','symbolized_by'],['silence','unspoken_feelings','related'],['ritual','motif','related'],['trust','betrayal','contrast'],['hope','despair','contrast'],['freedom','confinement','contrast'],['farewell','reunion','contrast']
];
export const CONCEPT_GRAPH=Object.freeze(graphEdges.map(e=>Object.freeze(e)));
export function expandConcepts(seeds){const out=new Map(),initial=new Set(seeds);for(const seed of initial){let frontier=[{id:seed,weight:1,path:[seed]}];for(let depth=1;depth<=2;depth++){const next=[];for(const x of frontier)for(const [a,b,type] of CONCEPT_GRAPH){if(a!==x.id||type==='contrast'||x.path.includes(b)||initial.has(b))continue;const weight=x.weight*(type==='related'?.38:.35);if(weight<.1)continue;const path=[...x.path,b],label=x.path.join(' → ')+' —'+type+'→ '+b;const old=out.get(b);if(!old||old.weight<weight)out.set(b,{weight,path,label});next.push({id:b,weight,path});}frontier=next;}}return out;}

export function cognitionTags(text){
 const w=content(text),found=new Set();
 for(let i=0;i<w.length;i+=18){for(const k of concepts(w.slice(i,i+26)).keys())found.add(k);if(i+26>=w.length)break}
 return found;
}
export function cognitionRelation(query,doc){
 const same=[...query].filter(k=>doc.has(k)),rivals=[];
 for(const group of RIVALS){const wanted=group.filter(k=>query.has(k));if(wanted.length!==1||doc.has(wanted[0]))continue;for(const k of group)if(k!==wanted[0]&&doc.has(k))rivals.push(k)}
 return {same,rivals:[...new Set(rivals)]};
}
