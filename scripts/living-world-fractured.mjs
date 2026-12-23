// Living World Trials III: fixed fictional timeline, layered review and replay.
import {createHash} from 'node:crypto';
import {livingWorldFixture,scriptedVolume,scriptedAudit} from './living-world-fixture.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
const arcs=[
 {at:62,ru:'Элиас Вейл и Элиас Рид — два разных человека, один архивариус, другой музыкант.',en:'Elias Vale and Elias Reed are distinct people, an archivist and a musician respectively.',kind:'genesis',category:'world',names:[{en:'Elias Vale',ru:'Элиас Вейл'},{en:'Elias Reed',ru:'Элиас Рид'}]},
 {at:102,ru:'Только Мира и Ирис знали, что за портретом находится лазурная печать.',en:'The azure seal is behind the portrait; only Mira and Iris know.',kind:'genesis',category:'secret',hidden:true,knows:['Мира','Ирис'],secret:true},
 {at:222,ru:'Мира пообещала Ирис вернуть янтарную брошь до зимнего бала.',en:'Mira owes Iris the return of the amber brooch before the winter ball.',kind:'anima',category:'obligation',slot:'obligation:mira:amber-brooch'},
 {at:462,ru:'Мира передала янтарную брошь Ирис. Обещание было исполнено.',en:'Mira returned the amber brooch to Iris; the promise was fulfilled.',kind:'anima',category:'obligation',slot:'obligation:mira:amber-brooch',closure:'fulfilled'},
 {at:602,ru:'В обсерватории треснула линза астролябии, когда Роуэн поднял её с пола.',en:'The astrolabe lens cracked when Rowan picked it up in the observatory.',kind:'genesis',category:'event'},
 {at:842,ru:'Из-за треснувшей линзы астролябии Роуэн отменил ночное наблюдение.',en:'Because the astrolabe lens cracked, Rowan cancelled the night observation.',kind:'genesis',category:'event',linkFrom:602},
 {at:962,ru:'Мира рассказала Аде о лазурной печати за портретом. Теперь о ней знали только Мира, Ирис и Ада.',en:'The azure seal is behind the portrait; Mira, Iris and Ada now know.',kind:'genesis',category:'secret',hidden:true,knows:['Мира','Ирис','Ада'],secret:true},
 {at:1222,ru:'Флора передала Рену шерстяной шарф на вокзале перед разлукой.',en:'Flora gave Ren a wool scarf at the station before their separation.',kind:'genesis',category:'event',resonance:{anticipation:[{en:'cold rain on the platform',ru:'холодный дождь на перроне',kind:'sensory',refs:[1222]}]}},
 {at:1462,ru:'Во сне Ирис увидела, что янтарная брошь превратилась в пепел. Проснувшись, она обнаружила брошь целой.',en:'In a dream Iris saw the amber brooch turn to ash; in waking life it was intact.',kind:'genesis',category:'event',scope:'dream'},
 {at:1782,ru:'Леон пообещал Норе доставить белый конверт в башню.',en:'Leon promised Nora to deliver the white envelope to the tower.',kind:'anima',category:'obligation',slot:'obligation:leon:envelope'},
 {at:2022,ru:'Нора отменила поручение Леону; белый конверт больше не нужно доставлять.',en:'Nora cancelled Leon’s white envelope delivery; no delivery is owed.',kind:'anima',category:'obligation',slot:'obligation:leon:envelope',closure:'cancelled'},
 {at:2282,ru:'Мира положила бронзовый медальон в левый ящик письменного стола.',en:'Mira placed the bronze medallion in the left desk drawer.',kind:'anima',category:'object',slot:'object:bronze-medallion'},
 {at:2602,ru:'Мира переложила бронзовый медальон из левого ящика в правый. Теперь медальон в правом ящике.',en:'The bronze medallion is now in the right desk drawer.',kind:'anima',category:'object',slot:'object:bronze-medallion'}
];
export function fracturedFixture(){
 const base=livingWorldFixture();
 for(const e of arcs){
  base.events.set(e.at,e);
  const mes='<ru>'+e.ru+'</ru><en>'+e.en+'</en>';
  const i=e.at-1;base.rows[i]={...base.rows[i],mes,_memoryRef:{id:base.rows[i]._memoryRef.id,hash:hash(mes)}};
 }
 return base;
}
export function fracturedVolume(fixture,from,to){
 const v=scriptedVolume(fixture,from,to),events=[...fixture.events.values()].filter(e=>e.at>=from&&e.at<=to);
 // Keep ordinary history verbose enough to exercise compression. Restricted
 // events have a separately delimited section so exact original text is pinned.
 const ordinary=events.filter(e=>!e.secret),secrets=events.filter(e=>e.secret);
 const lines=['# Narrative Chronicle','- Arrival at the academy courtyard [m'+from+']'];
 for(const e of ordinary)lines.push('- '+e.en+' The witnesses subsequently discussed the incident during their evening walk. The steward noted the circumstances, and the group continued its ordinary preparations without reaching another decision. [m'+e.at+']');
 lines.push('- The students returned to the archive and completed the ordinary evening routine. [m'+to+']');
 if(secrets.length)lines.push('# Hidden Knowledge',...secrets.map(e=>'- '+e.en+' [m'+e.at+']'));
 v.text=lines.join('\n');
 for(const c of v.items){const e=fixture.events.get(c.message);if(e?.resonance)c.resonance=e.resonance}
 v.names=events.flatMap(e=>(e.names??[]).map(n=>({...n,message:e.at,quote:n.en,ruQuote:n.ru})));
 return v;
}
export function fracturedAudit(c,fixture,state){
 if(c.kind==='entity')return {id:c.id,decision:'approve',privacy:'public',reason:'Exact public spelling pair in original prose and recap'};
 const d=scriptedAudit(c),e=fixture.events.get(c.message);
 if(e?.closure)Object.assign(d,{replacement:c.text,historyOnly:true,lifecycle:e.closure,stateProof:{message:c.message,quote:c.quote}});
 if(e?.linkFrom){const f=state.facts.find(f=>f.message===e.linkFrom);if(f)d.graphLink={from:f.id,kind:'causes',quote:c.quote}}
 return d;
}
export function epochReply(snapshot,fixture){
 const events=[...fixture.events.values()].filter(e=>e.at>=snapshot.from&&e.at<=snapshot.to&&!e.secret);
 // Compression mock is deliberately lossy for everyday scenes, retains
 // milestone citations and preserves private text via production pinning.
 const major=events.filter(e=>arcs.includes(e));
 return ['# Narrative Chronicle','- Academy routine continued [m'+snapshot.from+']',...major.map(e=>'- '+e.en+' [m'+e.at+']'),'- The chapter ended [m'+snapshot.to+']'].join('\n');
}
