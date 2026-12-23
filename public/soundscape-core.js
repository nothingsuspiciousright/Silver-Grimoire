// Bilingual trigger patterns from the original extension. No network requests.
import {splitMessage,headerEffect} from './manuscript-core.js';
export const soundTracks=[["rain","Дождь и гром","Rain & Distant Thunder"],["fire","Очаг","Campfire Crackle"],["wind","Ветер и вьюга","Howling Wind"],["vinyl","Винил","Spinning Vinyl"],["drone","Дарк-эмбиент","Dark Synth Drone"],["heart","Стук сердца","Deep Heartbeat"],["crickets","Сверчки","Night Crickets"],["ocean","Прибой","Ocean Waves"],["clock","Часы","Grandfather Clock"],["chimes","Фурин","Japanese Wind Chimes"],["city","Ночной город","Distant City & Neon Hum"],["cave","Капли в пещере","Cave Water Drops"],["purr","Мурлыканье","Cat Purr"]];
    function makeAudioRegex(words) {
        return new RegExp(`(?:^|[^a-zA-Zа-яА-ЯёЁ0-9])(${words})(?=$|[^a-zA-Zа-яА-ЯёЁ0-9])`, 'i');
    }

    const soundTriggers = [
        { id: 'rain', regex: makeAudioRegex('rain|raining|downpour|drizzle|pouring|thunder|thunderstorm|дождь|дождя|ливень|гроза|гром') },
        { id: 'fire', regex: makeAudioRegex('campfire|bonfire|fireplace|crackling fire|flames|embers|костер|костёр|костра|камин|камина|треск огня|пламя|hearth|очаг[а-яё]*|тлеющ[а-яё]* угл[а-яё]*') },
        { id: 'wind', regex: makeAudioRegex('howling wind|blizzard|snowstorm|cold wind|gale|завывание ветра|вьюга|метель|холодный ветер|снегопад|snowfall') },
        { id: 'heart', regex: makeAudioRegex('heart pounding|heart racing|heartbeat|pulse racing|сердце колотится|стук сердца|сердцебиение|пульс') },
        { id: 'crickets', regex: makeAudioRegex('crickets|cicadas|night forest|fireflies|сверчк[а-я]+|цикад[а-я]+|ночной лес') },
        { id: 'ocean', regex: makeAudioRegex('ocean waves|sea waves|beach|seashore|surf|прибой|волны океана|шум моря|морской берег|пляж') },
        { id: 'clock', regex: makeAudioRegex('clock ticking|ticking clock|pendulum|tick-tock|тиканье часов|часы тикают|маятник') },
        { id: 'chimes', regex: makeAudioRegex('wind chimes|furin|bell chimes|колокольчик[а-я]+|фурин|перезвон') },
        { id: 'city', regex: makeAudioRegex('city traffic|distant traffic|neon sign|city streets|шум города|гул машин|неоновая вывеска') },
        { id: 'cave', regex: makeAudioRegex('dripping water|cave|dungeon|sewer|капли воды|капает вода|пещер[а-я]+|подземель[а-я]+') },
        { id: 'purr', regex: makeAudioRegex('purring|cat purrs|purrs softly|мурлычет|мурлыканье|мурчит') }
    ];


const weatherMap={rain:'rain',snow:'wind',embers:'fire',vhs:'vinyl',fireflies:'crickets',petals:'chimes',leaves:'chimes'};
export function sceneSounds(rows){const parts=rows.filter(x=>typeof x==='string'&&x.length<=256000&&!/^(?:Proxy error|HTTP 402)/i.test(x.trim())).flatMap(x=>splitMessage(x).parts);const header=parts.filter(x=>x.kind==='header').at(-1);const text=parts.filter(x=>x.kind==='prose'||x.kind==='transition'||x===header).map(x=>x.kind==='header'?x.fields.map(([,v])=>v).join(' '):x.text).join('\n').replace(/\u2800/g,' ').slice(-32000);const clean=text.replace(/(?:^|[.;!?\n])\s*(?:no |without |без |нет )[^.;!?\n]*/giu,'');return {auto:soundTriggers.filter(x=>x.regex.test(clean)).map(x=>x.id),weather:header?weatherMap[headerEffect(header.fields)]??null:null}}
export function selectSounds({manual=[],muted=[],auto=[],weather=null,autoEnabled=false,syncWeather=false}){const known=new Set(soundTracks.map(x=>x[0]));return [...new Set([...manual,...(autoEnabled?auto:[]),...(syncWeather&&weather?[weather]:[])])].filter(x=>known.has(x)&&(!muted.includes(x)||manual.includes(x)))}
