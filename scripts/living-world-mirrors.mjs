// Living World Trials II · Hall of Mirrors.
// Authored, fixed evaluation cases. Do not tune ranking on this set: add a
// separate development set if tuning is needed. Each target has its own ID;
// decoys share names, objects, actions, and/or numbers but are not the event.
const cases=[
 ['violin','Ada hid the green violin inside the tower after the rehearsal.',
 ['Ada cleaned the green violin in the music room.','Ada left a green flute inside the tower.','Noah hid the green violin in the tower before rehearsal.','Ada hid the green violin inside the tower after the rehearsal was cancelled; this was a rumor.'],
 ['Ада спрятала зелёную скрипку в башне после репетиции','Ada put away the instrument after practicing in the tower']],
 ['ring','Morgan returned the copper ring to Iris at the harbor, not to Ada.',
 ['Morgan returned a silver ring to Iris at the harbor.','Morgan returned the copper ring to Ada at the harbor.','Iris returned the copper ring to Morgan at the harbor.','Morgan was going to return the copper ring to Iris but forgot.'],
 ['Морган вернул Ирис медное кольцо в порту','The ring Morgan owed Iris was handed back at the harbor']],
 ['raven','At dawn Rowan found a white feather beneath the mirror; it belonged to the injured raven.',
 ['Rowan found a black feather beneath the mirror.','Rowan found a white feather beneath the candle.','A white feather was found beneath the mirror by Iris.','The injured raven left a white feather on the roof.'],
 ['Роуэн нашёл белое перо под зеркалом раненого ворона','The injured bird left something pale under the looking glass']],
 ['shelter','Nora promised to offer sanctuary to Felix if the eastern gate closed.',
 ['Nora promised to offer sanctuary to Leon if the eastern gate closed.','Nora promised Felix a bed at the western gate.','Felix promised to offer sanctuary to Nora.','Nora withdrew a different promise concerning the eastern gate.'],
 ['Nora promised Felix sanctuary if the eastern gate closed','Что Нора обещала Феликсу, если закроются восточные ворота?']],
 ['debt','Leon paid Iris 35 dollars for the broken clock; the debt was settled in full.',
 ['Leon paid Iris 35 euros for the broken clock.','Leon owed Iris 35 dollars for the broken clock but had not paid.','Iris paid Leon 35 dollars for the broken clock.','Leon paid Iris 350 dollars for the broken clock.'],
 ['Leon paid Iris $35 for the broken clock','Леон погасил долг Ирис: 35 долларов за часы']],
 ['room','Esther left the sealed envelope in room 214 before the morning meeting.',
 ['Esther left the sealed envelope in room 241.','Esther left the unopened letter in room 214 after the meeting.','Nora left the sealed envelope in room 214.','Esther looked for the sealed envelope in room 214 but did not find it.'],
 ['Esther left the sealed envelope in room 214 before meeting','Эстер оставила конверт в комнате 214']],
 ['key','Viktor turned the brass key in the locked door of the old library.',
 ['Viktor found the key to the mystery in the old library.','Viktor drank water from the spring beside the old library.','Viktor turned the copper key in the locked door of the archive.','Nora turned the brass key in the locked door of the old library.'],
 ['Виктор открыл запертую дверь библиотеки латунным ключом','Viktor brass key locked library door']],
 ['bank','Celine waited at the river bank for the boat, beside a fallen willow.',
 ['Celine transferred money at the bank.','Celine waited for the boat at the harbor.','Celine waited at the river bank beside a bridge.','Morgan waited at the river bank for the boat beside a fallen willow.'],
 ['Селин ждала лодку на берегу реки возле ивы','Celine at the bank waiting for a boat']],
 ['dose','The physician reduced Ada’s medicine dose after the fever subsided.',
 ['The physician increased Ada’s medicine dose after the fever subsided.','The physician reduced Nora’s medicine dose.','Ada reduced the dose herself before the fever subsided.','The physician reduced the price of Ada’s medicine.'],
 ['Врач уменьшил дозу лекарства Ады после жара','The doctor lowered Ada’s medication dosage']],
 ['dream','In a dream Lucian watched the porcelain cup shatter on the kitchen floor; the actual cup was intact.',
 ['Lucian dropped the porcelain cup on the kitchen floor in waking life.','Lucian dreamed a glass bird shattered in the kitchen.','Lucian found an intact porcelain cup on the kitchen floor.','Ada watched the porcelain cup shatter on the kitchen floor in a dream.'],
 ['Люциану приснилось, что фарфоровая чашка разбилась на кухне','Lucian dream porcelain cup shatter not real']],
 ['farewell','Flora gave Ren a white ribbon at their last farewell on the railway platform.',
 ['Flora gave Ren a white ribbon in the garden.','Flora gave Ren a blue ribbon on the railway platform.','Ren gave Flora a white ribbon at their last farewell on the railway platform.','Flora found a white ribbon on the railway platform.'],
 ['Флора подарила Рену белую ленту при прощании на перроне','Flora’s last farewell gift at the station']],
 ['scent','Clara remembered her childhood when the scent of lavender drifted from the notebook.',
 ['Clara remembered childhood when she heard an old melody.','Clara noticed lavender in the garden but did not remember anything.','Clara smelled roses in the notebook.','Nora remembered childhood when the scent of lavender drifted from the notebook.'],
 ['Клара вспомнила детство из-за запаха лаванды из тетради','A familiar fragrance brought Clara back to childhood']],
 ['alias','The archivist known publicly as Ash placed the iron lantern on the southern stair.',
 ['The archivist known as Rowan placed the iron lantern on the southern stair.','Ash placed the iron lantern on the northern stair.','Ash placed a copper lantern on the southern stair.','The ash from the iron lantern fell onto the southern stair.'],
 ['Эш поставил железный фонарь на южной лестнице','Ash the archivist iron lantern southern stair']],
 ['cloak','Sebastian lent Yuna his black cloak for the journey across the frozen bridge.',
 ['Sebastian lent Yuna a white cloak for the journey.','Yuna lent Sebastian her black cloak for the journey across the frozen bridge.','Sebastian lent Yuna his black cloak for a walk in the garden.','Sebastian wore his black cloak while crossing the frozen bridge alone.'],
 ['Себастьян одолжил Юне чёрный плащ для перехода через замёрзший мост','Yuna borrowed Sebastian’s black cloak to cross the bridge']],
 ['candle','Agatha lit a single candle by the portrait of her late father every winter solstice.',
 ['Agatha lit a single candle by the portrait of her mother every winter solstice.','Agatha lit a candle beside the portrait of her father at the spring festival.','Nora lit a single candle by the portrait of her late father every winter solstice.','Agatha painted a candle beside the portrait of her late father.'],
 ['Агата зажигала свечу у портрета покойного отца каждое зимнее солнцестояние','Agatha’s ritual for remembering her father in winter']],
 ['sealed','Gabriel handed the unopened blue envelope to Sylvia at noon; she kept it.',
 ['Gabriel handed the opened blue envelope to Sylvia at noon.','Gabriel handed the unopened red envelope to Sylvia at noon.','Sylvia handed the unopened blue envelope to Gabriel at noon.','Gabriel intended to hand the unopened blue envelope to Sylvia at noon but kept it himself.'],
 ['Габриэль передал Сильвии нераспечатанный синий конверт в полдень','Gabriel gave Sylvia the unopened blue envelope']],
 ['compass','Rose placed the cracked brass compass inside a stone niche west of the stairs.',
 ['Rose placed the cracked silver compass inside a stone niche west of the stairs.','Rose placed the intact brass compass inside a stone niche west of the stairs.','Rose placed the cracked brass compass inside a stone niche east of the stairs.','Felix placed the cracked brass compass inside a stone niche west of the stairs.'],
 ['Роза положила треснувший латунный компас в каменную нишу к западу от лестницы','Rose cracked brass compass west stairs']],
 ['letter','Felix found the lost letter beneath a stone slab but did not read it.',
 ['Felix read the lost letter beneath a stone slab.','Felix lost the letter beneath a stone slab.','Nora found the lost letter beneath a stone slab but did not read it.','Felix found a lost notebook beneath a stone slab but did not read it.'],
 ['Феликс нашёл потерянное письмо под каменной плитой, но не прочёл','Felix found the missing letter without reading it']]
];
const filler=[
 'The corridor was silent except for the rain against the glass. The steward counted the chairs, moved one closer to the wall, and left the window ajar.',
 'They disagreed over the route to the kitchen and finally asked the caretaker. Neither wished to admit that the stairs had defeated them.',
 'A warm cup waited beside the notebook. The conversation wandered from the weather to the repairs and ended with an unexpected laugh.',
 'В саду пахло мокрым камнем. Смотритель закрыл калитку и попросил не тревожить птиц до утра.',
 'The archive smelled of old paper. A student checked the inventory, tied the loose pages with a ribbon and returned the ledger to the shelf.',
 'The morning meeting ended without a decision. The guests promised to revisit the matter after supper.',
 'A draft lifted the edge of the curtain. Someone lit a candle and set the matchbox beside the mirror.',
 'На лестнице послышались шаги, но никто не вошёл. Разговор продолжился тихо, без новых обещаний.'
];
const names=[['Ada','Ада'],['Iris','Ирис'],['Morgan','Морган'],['Rowan','Роуэн'],['Nora','Нора'],['Felix','Феликс'],['Leon','Леон'],['Esther','Эстер'],['Viktor','Виктор'],['Celine','Селин'],['Lucian','Люциан'],['Flora','Флора'],['Ren','Рен'],['Clara','Клара'],['Ash','Эш'],['Sebastian','Себастьян'],['Yuna','Юна'],['Agatha','Агата'],['Gabriel','Габриэль'],['Sylvia','Сильвия'],['Rose','Роза']];
export const entities=names.map(([en,ru],i)=>({id:'name-'+i,en,ru,aliases_en:[],aliases_ru:[]}));
const pad=(n)=>String(n).padStart(4,'0');
export function mirrorFixture(){
 const docs=[],probes=[];
 // Hard negatives share most of the content. Targets vary in length and
 // location; neither the shortest nor the longest always wins.
 for(const [i,[id,target,decoys,queries]] of cases.entries()){
  const prefix=i%3===0?filler[i%filler.length]+' ':'';
  const suffix=i%3===1?' '+filler[(i+1)%filler.length]:'';
  docs.push({id:'target-'+id,title:'Archive · '+(i%4+1),text:prefix+target+suffix,target});
  for(const [j,body] of decoys.entries())docs.push({id:'decoy-'+id+'-'+j,title:'Archive · '+(i%4+1),text:(j%2?filler[(i+j)%filler.length]+' ':'')+body});
  for(const [j,query] of queries.entries())probes.push({id:id+'-'+j,query,targetId:'target-'+id,category:j?'paraphrase-or-cross-language':'detail-rich',decoys:decoys.map((_,k)=>'decoy-'+id+'-'+k)});
 }
 // 720 unrelated and partially overlapping archival entries, all deterministic.
 for(let i=0;i<720;i++){
  const name=names[(i*7+Math.floor(i/19))%names.length][0],other=names[(i*11+5)%names.length][0];
  const body=filler[(i*5+Math.floor(i/13))%filler.length];
  const place=['library','garden','tower','harbor','archive','kitchen','bridge','station'][i%8];
  docs.push({id:'background-'+pad(i),title:'Archive · '+(i%4+1),text:name+' met '+other+' near the '+place+'. '+body+' '+filler[(i+3)%filler.length]});
 }
 // Out-of-corpus queries are diagnostic only: ranking alone is not a truth gate.
 const negatives=['A golden submarine was buried under the academy','Кто украл платиновый телескоп с Луны?','The dragon named Vermilion paid 913 yen for a crown'];
 return {docs,probes,negatives};
}
