import {Readable} from 'node:stream';
import {deflateSync} from 'node:zlib';
const worlds=[
 {key:'lighthouse',title:'Серебряный маяк',character:'Элиас · хранитель маяка',persona:'Мира',facet:'Путешественница',place:'СЕРЕБРЯНЫЙ МАЯК',weather:'Туман',description:'Сдержанный хранитель маяка, сухой юмор, знает остров.',personaDescription:'Взрослая путешественница, собирает истории о море.',lore:'Старый маяк зажигается только в безлунные ночи.',opening:'Ночь⠀опустилась⠀на⠀берег. В окне маяка дрожал серебряный огонь.',reply:'Мира постучала в дверь и поправила плащ.',next:'Элиас открыл дверь. «Если вы пришли за чудом, оно сегодня не дежурит».',letter:'В полночь огонь погаснет. Не забудь ключ.'},
 {key:'theatre',title:'Театр стеклянных звёзд',character:'Арлекин · распорядитель',persona:'Люция',facet:'Балерина',place:'ТЕАТР · ЗАКУЛИСЬЕ',weather:'Дождь',description:'Ироничный распорядитель театра, хранит чужие тайны.',personaDescription:'Взрослая артистка, ищет потерянную партитуру.',lore:'В закрытом зале зеркала отражают только сцену вчерашнего дня.',opening:'Занавес⠀дрогнул,⠀хотя⠀в⠀зале⠀не⠀было⠀ветра. Арлекин сверил часы.',reply:'Люция положила партитуру на стол.',next:'«Наконец-то», — сказал он. Часы, конечно, были остановлены.',letter:'Репетиция отменена. Зеркало не трогать.'},
 {key:'observatory',title:'Обсерватория зимних комет',character:'Ной · астроном',persona:'Ада',facet:'Исследовательница',place:'ОБСЕРВАТОРИЯ · КУПОЛ',weather:'Снег',description:'Астроном с невозмутимым характером и странными приборами.',personaDescription:'Взрослая исследовательница старинных карт звёзд.',lore:'Северная комета появляется над куполом раз в семь лет.',opening:'Снег⠀ложился⠀на⠀купол, пока Ной поправлял медный телескоп.',reply:'Ада раскрыла карту созвездий.',next:'«Прекрасно. Звезда опять опоздала». Он записал время.',letter:'Комета видна на северо-востоке. Архив открыт до рассвета.'}
];
const demoName=s=>'[ДЕМО] '+s;
// Small locally generated emblem images; no external art or personal data.
function emblem(index){
 const w=96,h=128,raw=Buffer.alloc((w*3+1)*h),pal=[[55,75,86],[78,57,76],[67,75,57],[91,73,55],[62,66,93],[78,83,91]][index%6];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=y*(w*3+1)+1+x*3,dx=x-48,dy=y-56,r=Math.hypot(dx,dy),glow=Math.max(0,1-r/80),ring=Math.abs(r-30)<.8,star=(Math.abs(dx)<1.4&&Math.abs(dy)<20)||(Math.abs(dy)<1.4&&Math.abs(dx)<20)||(Math.abs(dx)+Math.abs(dy)<9);
  const speck=(x*37+y*61+index*17)%997===0;
  for(let c=0;c<3;c++)raw[p+c]=Math.min(255,Math.round(pal[c]*(.45+.7*glow)+(ring?85:0)+(star?130:0)+(speck?110:0)));
 }
 function chunk(name,data){const type=Buffer.from(name),len=Buffer.alloc(4),crc=Buffer.alloc(4);len.writeUInt32BE(data.length);let n=0xffffffff;for(const b of Buffer.concat([type,data])){n^=b;for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0)}crc.writeUInt32BE((n^0xffffffff)>>>0);return Buffer.concat([len,type,data,crc])}
 const hdr=Buffer.alloc(13);hdr.writeUInt32BE(w);hdr.writeUInt32BE(h,4);hdr[8]=8;hdr[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
function message(w,part){
 const header='<mobile_header location="'+w.place+'" time="Полночь" weather="'+w.weather+'" />\n';
 const top='<statblock>Сцена: '+w.title+' · Полночь\nНастроение: ожидание</statblock>\n';
 const prose=part===0?w.opening+'\n\n*Тишина была почти осязаемой.*':w.next+'\n\n[LOCATION CHANGE - Соседняя комната]\n\n[LETTER - Записка]\n'+w.letter+'\n[LETTER - END]\n\n**На столе лежал ключ.**';
 const pose='\n[CURRENT POSES AND PHYSICAL CONTACT]\n'+w.persona+' стоит у стола. Контакта нет.\n[/CURRENT POSES AND PHYSICAL CONTACT]';
 return top+header+'<ru>'+prose+'</ru>'+pose+'\n<en><details><summary>recap</summary>'+ (part===0?'The scene opens at midnight.':'The characters discover a note and a key.')+'</details></en>';
}
export function createDemoSeeder(library,identity,narrative){
 let pending=null;
 async function seed(){
  const initial=await identity.list(),stories=await narrative.list();const records=new Map(initial.items.filter(i=>i.demoKey).map(i=>[i.demoKey,i]));
  async function ensure(key,body){if(records.has(key))return identity.get(records.get(key).id);const v=await identity.save(body,null,key);records.set(key,v);return v}
  let total=0;
  for(const [index,w] of worlds.entries()){
   const key='manuscript-v1:'+w.key;
   const portrait=(await identity.upload(emblem(index*2))).hash,personaPortrait=(await identity.upload(emblem(index*2+1))).hash;
   const ch=await ensure(key+':character',{kind:'character',portrait,gallery:[personaPortrait],payload:{spec:'chara_card_v2',spec_version:'2.0',data:{name:demoName(w.character),description:w.description,personality:'Спокойный, наблюдательный.',scenario:w.title,first_mes:message(w,0),mes_example:'',alternate_greetings:[message(w,1)]}}});
   const per=await ensure(key+':persona',{kind:'persona',portrait:personaPortrait,gallery:[portrait],name:demoName(w.persona),description:w.personaDescription,facets:[{name:w.facet,description:w.personaDescription+' В этой истории ищет подсказки.'},{name:'Гостья',description:'Взрослая гостья, впервые посещает это место.'}]});
   const lore=await ensure(key+':lore',{kind:'lorebook',name:demoName(w.title),payload:{entries:{0:{uid:0,key:[w.title.split(' ')[0]],comment:'Мир',content:w.lore,constant:true,disable:false}}}});
   if(!stories.stories.some(x=>x.demoKey===key)){
    const first=message(w,0),last=message(w,1),alt=last.replace('На столе лежал ключ.','На столе лежала карта.');
    const rows=[{chat_metadata:{starlight_demo:key},character_name:ch.name,user_name:per.name},{name:ch.name,mes:first,is_user:false,extra:{reasoning:'Демонстрационная заметка для проверки сворачивания, не рассуждение модели.'}},{name:per.name,is_user:true,mes:w.reply},{name:ch.name,mes:last,swipes:[last,alt],swipe_id:0,swipe_info:[{},{}]}];
    const raw=rows.map(x=>JSON.stringify(x)).join('\n')+'\n';
    const {entry}=await library.importStream(Readable.from([Buffer.from(raw)]),demoName(w.title)+'.jsonl');
    await narrative.create({source:entry.id,title:demoName(w.title),binding:{character:ch.id,persona:per.id,facet:per.facets[0]?.id??null,lorebooks:[lore.id],media:[portrait,personaPortrait]}},key);
   }
   total++;
  }
  return {stories:total,identities:worlds.length*3};
 }
 return ()=>{if(!pending)pending=seed().finally(()=>{pending=null});return pending};
}
