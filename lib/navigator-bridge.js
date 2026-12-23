// Local, bounded bilingual phrase matching for retrieval ONLY. No inferred facts or identity aliases.
// Match distinct content anchors within the SAME annotated phrase and a nearby query window.
// Explicit lexical groups are intentionally narrow; never transitively expand them.
const groups=Object.freeze([
 ['remember memory memories recollection recollections recall','помнить помнил помнила помнить вспомнить вспоминать вспоминал вспоминала память воспоминание воспоминания воспоминаний'],
 ['forget forgot forgotten forgetfulness','забыть забыл забыла забывать забытый забытая забвение'],
 ['keep kept keeping preserve preserved preserving retain retained retaining save saved saving','хранить хранил хранила сохранить сохранил сохранила сохранять сохранение сберечь берегла беречь'],
 ['give gave given giving gift gifts present presents','дарить дарил дарила подарить подарил подарила подарок подарки дарение вручить вручал вручила'],
 ['return returned returning','вернуться вернулся вернулась возвращаться возвращение возвращал вернул возврат'],
 ['home house household dwelling','дом дома дому доме домой жилище'],
 ['family families kin relatives relative','семья семьи семье семейный семейная семейное семейных родня родственники'],
 ['childhood infancy','детство детстве детства детский детская детское детских'],
 ['child children kid kids youngster','ребенок ребенка ребенком дети детей детям детишки'],
 ['father dad daddy paternal','отец отца отцу отцом папа папы папе папин отцовский'],
 ['mother mom mum maternal','мать матери матерью мама мамы маме мамин материнский'],
 ['brother brothers','брат брата брату братья братьев братский'],
 ['sister sisters','сестра сестры сестре сестрой сестринский'],
 ['friend friends companion companions friendship','друг друга другу друзья друзей подруга подруги дружба дружбе товарищ спутник'],
 ['promise promises promised promising pledge pledged vow vowed oath sworn swear swore','обещание обещания обещал обещала обещать клятва клятву клятвы клялся клялась поклялся поклялась'],
 ['wait waits waited waiting await awaited awaiting','ждать ждал ждала ожидать ожидал ожидала ожидание дождаться'],
 ['leave leaves left leaving depart departed departure','уходить ушел ушла уходил уходила уйти уход отъезд уехал уехала уезжать'],
 ['farewell goodbye farewells goodbyes parting','прощание прощания прощаться попрощаться прощался прощалась расставание расставания'],
 ['reunite reunited reunion reunions','воссоединение воссоединились воссоединиться встретились'],
 ['separation separated estrangement','разлука разлуки разлуке разлучены разлучили разлучить отчуждение'],
 ['grief grieving grieve mourn mourning bereavement','скорбь скорби скорбеть горе горевать горевал горевала траур'],
 ['loss losses lost losing','утрата утраты утрате потеря потери потерял потеряла лишился лишилась'],
 ['dead death died dying deceased','смерть смерти умер умерла умерший умершая погиб погибла покойный покойная'],
 ['missing vanished vanish disappeared disappear disappearance','исчезновение исчез исчезла исчезнуть пропавший пропавшая пропал пропала пропасть'],
 ['lonely loneliness solitude alone solitary','одиночество одиночестве одинокий одинокая одинокие одинок'],
 ['protect protected protecting protection shield shielded shielding defend defended defending','защитить защитил защитила защищать защита защищал защищала заслонить заслонил заслонила оберегать оберегал'],
 ['care caring cared kindness','забота заботы заботиться заботился заботилась ухаживать ухаживал ухаживала'],
 ['comfort comforted comforting console consoled consolation soothe soothed soothing','утешить утешил утешила утешать утешение успокоить успокоил успокоила успокоение'],
 ['trust trusted trusting confidence','доверие доверия доверять доверял доверяла доверился доверилась'],
 ['betray betrayed betrayal treachery','предательство предательстве предал предала предать измена'],
 ['forgive forgiven forgave forgiving forgiveness pardon pardoned','простить простил простила прощение прощения прощать'],
 ['apology apologies apologize apologized apologised','извинение извинения извиниться извинился извинилась извиняться'],
 ['reconcile reconciled reconciliation reconciles','примирение примирения примириться помирились помириться'],
 ['guilt guilty remorse remorseful','вина вины виноват виновата виновный виновной раскаяние раскаялся раскаялась'],
 ['regret regrets regretted regretting','сожаление сожаления сожалел сожалела сожалеть жалел жалела'],
 ['hope hoped hoping hopeful','надежда надежды надежду надеждой надеялся надеялась надеяться'],
 ['despair desperate hopeless hopelessness','отчаяние отчаяния отчаянный отчаялся отчаялась безысходность'],
 ['fear fears afraid frightened scared terror','страх страха бояться боялся боялась испуг испугался испугалась'],
 ['shame ashamed humiliation humiliated','стыд стыда стыдно стыдился стыдилась унижение униженный'],
 ['jealous jealousy envy envious envied','ревность ревновать ревновал ревновала зависть завидовать завидовал завидовала'],
 ['silence silent silently wordless wordlessly','молчание молча молчал молчала безмолвие безмолвный безмолвно тишина'],
 ['secret secrets hidden concealed concealment','секрет секрета секреты тайна тайны тайну скрытый скрытая скрывать скрывала'],
 ['confess confession confessed admitting admit admitted','признание признания признаться признался призналась признал признала сознался созналась'],
 ['letter letters note notes','письмо письма письмом записка записки послание послания'],
 ['send sent sending mail mailed','отправить отправил отправила отправлять послать послал послала'],
 ['photo photos photograph photographs snapshot','фото фотография фотографии фотографию фотоснимок снимок снимки'],
 ['portrait portraits sketch sketches','портрет портрета портреты рисунок рисунки набросок нарисовал нарисовала'],
 ['song songs singing sang melody melodies tune tunes lullaby lullabies','песня песни песню мелодия мелодии мелодию напев колыбельная колыбельную'],
 ['ring rings','кольцо кольца кольцом колечко'],
 ['ribbon ribbons','лента ленты ленту ленточка ленточки ленточку'],
 ['flower flowers blossom blossoms','цветок цветка цветы цветами цветочек'],
 ['key keys','ключ ключа ключи ключом ключей'],
 ['cup cups mug mugs','чашка чашки чашку кружка кружки кружку'],
 ['clock clocks timepiece','часы часов часами часики'],
 ['repair repaired repairing mend mended mending fix fixed restore restored','починить починил починила чинить ремонт ремонтировать восстановить восстановил восстановила'],
 ['break broke broken breaking shatter shattered','сломать сломал сломала сломанный разбить разбил разбила разбитый'],
 ['hold held holding grasp grasped grip gripped','держать держал держала удержать удержал удержала хватать сжимать'],
 ['touch touched touching contact','касаться коснуться коснулся коснулась прикосновение прикосновения'],
 ['hand hands palm palms','рука руки руку ладонь ладони ладонью'],
 ['embrace embraced hug hugged hugging','объятие объятия обнять обнял обняла обнимать'],
 ['sleep slept sleeping asleep slumber','сон сна спать спал спала спящий спящая уснул уснула'],
 ['warm warmed warming warmth','тепло тепла теплом теплый теплая согреть согрел согрела'],
 ['cold colder chill chilly freezing frozen frost','холод холода холодный холодная замерз замерзла мороз'],
 ['rain raining rainfall drizzle downpour','дождь дождя дождем ливень ливня морось'],
 ['snow snowy snowfall','снег снега снегом снегопад'],
 ['river rivers stream','река реки реку ручей'],
 ['sea ocean seaside shore coast','море моря морем берег берега побережье'],
 ['door doorway threshold entrance','дверь двери дверью порог порога вход'],
 ['train railway railroad carriage','поезд поезда поездом вагон вагона железнодорожный'],
 ['station stations platform platforms','станция станции станцию вокзал вокзале перрон платформу платформа'],
 ['grave graves tomb cemetery','могила могилы могилу кладбище кладбища'],
 ['light lamp lantern candle flame','свет света лампа лампы фонарь фонаря свеча свечи пламя'],
 ['meal meals dinner supper food eating ate','еда еды еду обед ужин ужина пища трапеза'],
 ['cook cooked cooking recipe recipes','готовить готовил готовила приготовил приготовила рецепт рецепты блюдо'],
 ['hunger hungry starving starved','голод голода голодный голодная голодать голодал голодала'],
 ['name names named naming','имя имени именем имена'],
 ['freedom free freed freeing liberty','свобода свободы свободный свободная освободить освободил освободилась воля'],
 ['captive captivity imprisoned imprisonment confinement prisoner prison','плен плену пленник пленница заточение заключение заключенный тюрьма'],
 ['choice choose chose chosen choosing decide decided decision','выбор выбора выбрать выбрал выбрала выбирать решил решила решение'],
 ['teach taught teacher teaching mentor instructor','учить учил учила учитель учительница наставник наставница обучать'],
 ['learn learned learning apprentice student pupil','учиться учился училась ученик ученица обучение подмастерье'],
 ['inherit inherited inheritance legacy heirloom','наследие наследство унаследовал унаследовала реликвия реликвии'],
 ['work craft trade vocation profession','ремесло ремесла профессия дело труд'],
 ['road journey travel traveled travelled trip','дорога дороги путь пути путешествие поездка'],
 ['begin began beginning start started starting','начало начала начать начал начала начинать'],
 ['end ended ending finish finished final','конец конца завершить завершил завершила финал'],
 ['moment moments instant instants','мгновение мгновения миг момент момента'],
 ['beauty beautiful loveliness','красота красоты красоту красивый красивая прекрасный прекрасная'],
 ['fragile frail delicate','хрупкий хрупкая хрупкое хрупкость нежный нежная ломкий'],
 ['year years yearly decade decades','год года годы лет десятилетие десятилетия'],
 ['morning mornings dawn sunrise','утро утра утром рассвет рассвете'],
 ['night nights','ночь ночи ночью'],
]);
const stop=new Set('the a an and or but to of in on for at by from with as is was were be been being has have had do did does this that these those it its he she they him her them his their we you i me us my your our not no never only very more less when where which who what how why can could would should will may might than then again there here some something someone one two another other same thing things person people man woman и а но или в во на к ко с со от до по из за для об о под над при у не ни нет никогда только очень больше меньше чем это этот эта эти то тот та те он она они его ее их ей ему им я мы ты вы мне меня нас тебя вас мой моя наш свой себя такой такая так там здесь тут тогда потом когда где кто что как почему чтобы бы был была были быть есть еще уже один одна другой другая человек люди мужчина женщина'.split(' '));
const raw=s=>(String(s??'').slice(0,12000).normalize('NFKC').toLowerCase().replace(/ё/g,'е').match(/[\p{L}]+/gu)||[]);
const groupBy=new Map();for(const [i,g] of groups.entries())for(const t of g.join(' ').split(' ')){if(t.length<3)continue;if(groupBy.has(t)&&groupBy.get(t)!==i)groupBy.set(t,-1);else groupBy.set(t,i);}
// Inflection-only heuristic; no phonetic aliases, fuzzy names, prefixes, or character n-grams.
function stem(w){if(/^[а-я]+$/u.test(w)&&w.length>=6){const s=w.replace(/(?:иями|иями|ями|ами|иями|ого|его|ому|ему|ыми|ими|иях|иям|ая|яя|ое|ее|ые|ие|ую|юю|ов|ев|ам|ям|ах|ях|ой|ей|ом|ем|ы|и|а|я|у|ю|е|о)$/u,'');return s.length>=4?s:w;}if(/^[a-z]+$/.test(w)&&w.length>=5){let s=w.replace(/(?:ies)$/,'y');if(s===w)s=w.replace(/(?:ing|ed|es|s)$/,'');return s.length>=4?s:w;}return w;}
// Supplemental narrow lexical classes, active only for the new stage. Existing groups unchanged.
const extendedGroups=[['grumble grumbled grumbling mutter muttered','ворчать ворчал ворчала ворчание бурчать бурчал бурчала бормотать'],['gesture gestures sign signs','жест жесты жестом знак знаки знаком'],['hide hid hidden hiding conceal concealed concealing','прятать прятал прятала спрятать спрятал спрятала скрывать скрывал скрывала скрыть'],['comfort comforted comforting console consoled consolation','утешение утешать утешил утешила успокоить успокаивал успокаивала'],['shiver shivered trembling tremble trembled shaking','дрожать дрожал дрожала дрожь трястись тряслась'],['embrace embraced hug hugged hugging','обнять обнял обняла объятие объятия обнимать'],['repair repaired repairing mend mended mending fix fixed','чинить чинил чинила починить починил починила ремонт отремонтировал'],['protective shielding shield safeguard','защищать защищал защищала защищенный заслонить заслонил заслонила'],['expression express expressed expressing','выражать выразить выражение выразил выразила'],['afford affordable money funds wealth','позволить средства денег деньги достаток'],['silently wordless soundless','молча безмолвно безмолвный безмолвная'],['anger angry irritation irritated annoyance annoyed','злость злой злая раздражение раздраженный раздраженная сердиться'],['apology apologize apologised apologized apologizing','извинение извинения извиниться извинился извинилась'],['notice noticed noticing observe observed observation','заметить заметил заметила замечать наблюдать наблюдал наблюдала'],['admit admitted admitting acknowledge acknowledged','признаться признался призналась признать признал признала'],['hideaway refuge sanctuary haven','убежище пристанище укрытие'],['clumsy awkward awkwardness','неловкий неловкая неловкость неуклюжий неуклюжая'],['precious treasured valuable priceless','драгоценный драгоценная бесценный бесценная дорогой дорогая'],['sorrow sadness sad sorrowful','печаль печальный печальная грусть грустный грустная'],['softness gentleness gentle gently','мягкость мягкий мягкая мягко бережно бережный'],['loss lose lost losing','потеря потерять потерял потеряла утрата утратить'],['offering offered offer offers','предложение предложить предложил предложила'],['shelter sheltered sheltering cover covered','укрыть укрыл укрыла укрывать укрывал укрывала накрыть накрыл накрыла'],['lean leaned leaning','наклониться наклонился наклонилась склониться'],['absence absent missing','отсутствие отсутствующий отсутствовала отсутствовал'],['silent silently silence','молчание молчал молчала молчать тихо'],['inexpressible unspoken unsaid','невысказанный невысказанная невысказанное несказанный']];
const extendedBy=new Map();for(const [i,g] of extendedGroups.entries())for(const t of g.join(' ').split(' ')){if(groupBy.has(t))continue;if(extendedBy.has(t)&&extendedBy.get(t)!==i)extendedBy.set(t,-1);else extendedBy.set(t,i);}
// Explicit extra inflections for Symphony only; no phonetic or unconstrained fuzzy synonym matching.
const symphonyForms=new Map();for(const [base,forms] of [
 ['семейный','семейные семейную семейным семейными семейной семейного семейному семейном'],['фотография','фотографий фотографиям фотографиями фотографиях'],['снимок','снимков снимками снимках снимку'],['детский','детские детскую детским детскими детского детской детском'],['обещание','обещаний обещаниями обещаниях обещанию'],['подарок','подарков подарками подарках подарку'],['доверие','доверием доверию доверии'],['забота','заботой заботу заботам заботах'],['защита','защиту защитой защите'],['прощание','прощанием прощанию прощаний'],['воспоминание','воспоминанием воспоминаниям воспоминаниями воспоминаниях'],['друг','друзьям друзьями друзьях подруге подругой подругами'],['мать','матерей матерям матерями матерях'],['отец','отцы отцов отцам отцами'],['потеря','потерей потерю потерями'],['страх','страхом страху страхе'],['надежда','надежд надеждой надеждах'],['мелодия','мелодией мелодию мелодий мелодиях']
 ]){const g=groupBy.get(base);if(g>=0)for(const w of forms.split(' '))if(!groupBy.has(w))symphonyForms.set(w,g);}
const anchors=(w,mode)=>{const keys=['w:'+w];if(mode!=='literal'){const s=stem(w);keys.push('s:'+s);}const g=groupBy.get(w)??(mode==='symphony'?symphonyForms.get(w):undefined);if((mode==='full'||mode==='extended'||mode==='symphony')&&g>=0)keys.push('g:'+g);if((mode==='extended'||mode==='symphony')&&extendedBy.get(w)>=0)keys.push('g:x'+extendedBy.get(w));return keys;};
const content=s=>raw(s).map((w,pos)=>({w,pos})).filter(({w})=>w.length>=3&&!stop.has(w));
const samePhrase=(all,p)=>{const t=raw(p);return all.some((_,i)=>t.every((w,j)=>all[i+j]===w));};
// Cheap necessary (not sufficient) condition for a bridge hit. The final
// bridge still enforces distinct query tokens, coverage, frequency and proximity.
export function bridgeQueryMatcher(queries,{mode='extended'}={}){
 const keys=new Set(queries.flatMap(q=>content(q).slice(0,256).flatMap(({w})=>anchors(w,mode)))),cache=new Map();
 return label=>{if(typeof label!=='string'||label.length>150)return false;if(cache.has(label))return cache.get(label);
  const terms=new Set();for(const {w} of content(label)){const ks=anchors(w,mode),k=ks.find(x=>x.startsWith('g:'))||ks.find(x=>x.startsWith('s:'))||ks[0];if(ks.some(x=>keys.has(x)))terms.add(k);if(terms.size>=2)break}
  const hit=terms.size>=2;if(cache.size<8192)cache.set(label,hit);return hit;
 };
}
export function buildBridge(metadata,{mode='full',includeExact=false,minCoverage=2/3,queries=null}={}){const phrases=[],postings=new Map(),df=new Map(),queryKeys=queries?new Set(queries.flatMap(q=>content(q).slice(0,256).flatMap(({w})=>anchors(w,mode)))):null;for(const [row,m] of metadata){const distinct=new Set();for(const p of [...(m.cues||[]),...Object.values(m.facets||{}).flat()])for(const label of [p.en,p.ru]){if(distinct.has(label))continue;distinct.add(label);const words=[...new Set(content(label).map(x=>x.w))];if(words.length<2)continue;const dedup=new Set(),terms=[];for(const w of words){const ks=anchors(w,mode),k=ks.find(x=>x.startsWith('g:'))||ks.find(x=>x.startsWith('s:'))||ks[0];if(dedup.has(k))continue;dedup.add(k);terms.push(ks);}if(terms.length<2)continue;const keys=[...new Set(terms.flat())].filter(k=>!queryKeys||queryKeys.has(k));for(const key of keys){if(!df.has(key))df.set(key,new Set());df.get(key).add(row);}
 // Keep global document frequencies even for nonmatching phrases; only
 // allocate postings for phrases that can satisfy the two-anchor rule.
 if(queryKeys&&terms.filter(ks=>ks.some(k=>queryKeys.has(k))).length<2)continue;
 const id=phrases.length;phrases.push({row,label,terms});for(const key of keys){if(!postings.has(key))postings.set(key,[]);postings.get(key).push(id);}}}return {phrases,postings,df:new Map([...df].map(([k,ids])=>[k,ids.size])),rows:metadata.size,mode,includeExact,minCoverage:Math.max(.5,Math.min(1,minCoverage))};}
// A single word or a broad shared emotion cannot activate a bridge. Two distinct phrase anchors
// must match two different query tokens, within 12 raw-word positions, and cover >= 2/3 of the phrase.
export function bridgeSearch(index,query,{limit=160}={}){if(!index?.phrases.length)return [];const all=raw(query),q=content(query).slice(0,256),candidates=new Map();for(const [qi,{w,pos}] of q.entries())for(const key of anchors(w,index.mode)){const df=index.df.get(key)||0;if(!df||index.rows>=25&&df/index.rows>.45)continue;const weight=(key.startsWith('w:')?1:key.startsWith('s:')?.9:.78)*Math.min(1.5,.65+Math.log(1+index.rows/df)/4);for(const id of index.postings.get(key)||[]){if(!candidates.has(id))candidates.set(id,new Map());const m=candidates.get(id),p=index.phrases[id];for(const [ti,ks] of p.terms.entries())if(ks.includes(key)){if(!m.has(ti))m.set(ti,new Map());const t=m.get(ti),prev=t.get(qi);if(!prev||prev.weight<weight)t.set(qi,{qi,pos,weight,key});}}}
 const exactRows=new Set([...candidates.keys()].filter(id=>samePhrase(all,index.phrases[id].label)).map(id=>index.phrases[id].row));const bestByRow=new Map();for(const [id,m] of candidates){const p=index.phrases[id];if(!index.includeExact&&exactRows.has(p.row)||m.size<2||m.size/p.terms.length<(index.minCoverage||2/3))continue;const matches=[...m.values()].flatMap(x=>[...x.values()]),windows=[...new Set(matches.map(x=>x.pos))].sort((a,b)=>a-b);let best=null;for(const start of windows){const used=new Set(),usedKeys=new Set(),selected=[];const opts=[...m].map(([ti,x])=>({ti,opts:[...x.values()].filter(v=>v.pos>=start&&v.pos<=start+12).sort((a,b)=>b.weight-a.weight||a.qi-b.qi)})).filter(x=>x.opts.length).sort((a,b)=>a.opts.length-b.opts.length||a.ti-b.ti);for(const o of opts){const v=o.opts.find(x=>!used.has(x.qi)&&!usedKeys.has(anchors(q[x.qi].w,index.mode).at(-1)));if(v){used.add(v.qi);usedKeys.add(anchors(q[v.qi].w,index.mode).at(-1));selected.push(v);}}if(selected.length<2||selected.length/p.terms.length<(index.minCoverage||2/3))continue;const score=Math.min(4,selected.reduce((a,b)=>a+b.weight,0)*selected.length/p.terms.length*1.4);if(!best||best.score<score)best={id:p.row,score,reason:'resonance bridge: '+p.label+' ['+selected.map(v=>q[v.qi].w+(v.key.startsWith('g:')?'~syn':v.key.startsWith('s:')?'~form':'')).join(', ')+']'};}
 if(best&&(!bestByRow.has(p.row)||bestByRow.get(p.row).score<best.score))bestByRow.set(p.row,best);}
 return [...bestByRow.values()].sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,limit);}
