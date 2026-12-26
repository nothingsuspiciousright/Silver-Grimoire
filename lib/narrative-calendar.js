// Explicit narrative dates only: no machine date, inferred year or relative deadline.
const months=[/^(?:jan(?:uary)?|янв(?:арь|аря)?)$/iu,/^(?:feb(?:ruary)?|фев(?:раль|раля)?)$/iu,/^(?:mar(?:ch)?|мар(?:т|та)?)$/iu,/^(?:apr(?:il)?|апр(?:ель|еля)?)$/iu,/^(?:may|май|мая)$/iu,/^(?:jun(?:e)?|июн(?:ь|я)?)$/iu,/^(?:jul(?:y)?|июл(?:ь|я)?)$/iu,/^(?:aug(?:ust)?|авг(?:уст|уста)?)$/iu,/^(?:sep(?:t(?:ember)?)?|сен(?:т|тябрь|тября)?)$/iu,/^(?:oct(?:ober)?|окт(?:ябрь|ября)?)$/iu,/^(?:nov(?:ember)?|ноя(?:брь|бря)?)$/iu,/^(?:dec(?:ember)?|дек(?:абрь|абря)?)$/iu];
const weekdays=[/^(?:sun(?:day)?|вс|воскресенье)$/iu,/^(?:mon(?:day)?|пн|понедельник)$/iu,/^(?:tue(?:sday)?|вт|вторник)$/iu,/^(?:wed(?:nesday)?|ср|среда)$/iu,/^(?:thu(?:rsday)?|чт|четверг)$/iu,/^(?:fri(?:day)?|пт|пятница)$/iu,/^(?:sat(?:urday)?|сб|суббота)$/iu];
const month=v=>months.findIndex(re=>re.test(v))+1;
// Native headers can use either language, punctuation, date order or
// abbreviations. Require a complete, valid calendar date; ambiguous numeric
// month/day order is resolved only by an explicit weekday or unambiguous
// European dotted/ISO notation, never by the host computer's locale.
const weekIndex=v=>{
 const w=String(v??'').toLowerCase().replace(/\./g,'');
 const extra={пон:1,понед:1,пнд:1,втор:2,tues:2,сред:3,чет:4,пят:5,суб:6,воскр:0,вос:0,thur:4,thurs:4};
 const d=weekdays.findIndex(re=>re.test(w));return d>=0?d:extra[w]??-1;
};
const timeQual='(?:breakfast|lunch|dinner|supper|morning|afternoon|evening|night|dawn|noon|завтрак|обед|ужин|утро|утром|день|днем|вечер|вечером|ночь|ночью|рассвет|полдень)';
function validDay(y,m,d,weekday){
 if(!Number.isInteger(y)||!Number.isInteger(m)||!Number.isInteger(d)||y<1000||y>9999||m<1||m>12||d<1||d>31)return null;
 const date=new Date(Date.UTC(y,m-1,d));
 return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d&&(weekday===null||date.getUTCDay()===weekday)?date.getTime()/86400000:null;
}
export function storyDay(value){
 let s=String(value??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[\s\u2800]+/gu,' ').trim();
 if(!s||s.length>160)return null;
 s=s.replace(/^(?:by|on|до|к)\s+/u,'').replace(/[|·•]+/gu,' ').replace(/[–—]/gu,'-').replace(/(?<=\p{L})\.(?=\s|$)/gu,'').replace(/(?<=\p{L})\.(?=\d)/gu,' ').replace(/(?<=\d)\.(?=\p{L})/gu,' ').replace(/(?<=\d)(?:st|nd|rd|th|-го|-е|-й)(?![\p{L}])/gu,'').trim();
 s=s.replace(new RegExp('(?:\\s*\\('+timeQual+'\\)|,\\s*'+timeQual+'|\\s+-\\s*'+timeQual+')$','iu'),'').trim();
 let weekday=null;
 const takeWeek=w=>{const i=weekIndex(w);if(i<0)return false;if(weekday!==null&&weekday!==i)return null;weekday=i;return true};
 // Optional weekday in parentheses, after comma, or at either edge.
 let tail=/(?:\s*\(([\p{L}]+)\)|[,\s]+([\p{L}]+))$/u.exec(s);
 if(tail){const k=takeWeek(tail[1]??tail[2]);if(k===null)return null;if(k)s=s.slice(0,tail.index).trim().replace(/,$/u,'').trim();}
 const lead=/^([\p{L}]+)[,\s]+/u.exec(s);
 if(lead){const k=takeWeek(lead[1]);if(k===null)return null;if(k)s=s.slice(lead[0].length).replace(new RegExp('^'+timeQual+'[,\\s]+','iu'),'').trim();}
 s=s.replace(/\s*(?:года|г\.?|year)$/iu,'').trim().replace(/\s*,\s*/gu,' ').replace(/\s+/gu,' ');
 const japanese=/^(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日(?:\s*\(?([日月火水木金土])(?:曜日)?\)?)?$/u.exec(s);
 if(japanese){const d=japanese[4]?'日月火水木金土'.indexOf(japanese[4]):weekday;if(weekday!==null&&d!==weekday)return null;return validDay(Number(japanese[1]),Number(japanese[2]),Number(japanese[3]),d);}
 const ymd=/^(\d{4})([-./])(\d{1,2})\2(\d{1,2})$/u.exec(s);
 if(ymd)return validDay(Number(ymd[1]),Number(ymd[3]),Number(ymd[4]),weekday);
 const numeric=/^(\d{1,2})([-./])(\d{1,2})\2(\d{4})$/u.exec(s);
 if(numeric){
  const a=Number(numeric[1]),b=Number(numeric[3]),y=Number(numeric[4]);
  const dayFirst=validDay(y,b,a,weekday),monthFirst=validDay(y,a,b,weekday);
  if(numeric[2]==='.')return dayFirst;
  const candidates=[...new Set([dayFirst,monthFirst].filter(x=>x!==null))];
  return candidates.length===1?candidates[0]:null;
 }
 const dayFirst=/^(\d{1,2})[ -]+([\p{L}]+)[ -]+(\d{4})$/u.exec(s),monthFirst=/^([\p{L}]+)[ -]+(\d{1,2})[ -]+(\d{4})$/u.exec(s);
 if(dayFirst)return validDay(Number(dayFirst[3]),month(dayFirst[2]),Number(dayFirst[1]),weekday);
 if(monthFirst)return validDay(Number(monthFirst[3]),month(monthFirst[1]),Number(monthFirst[2]),weekday);
 return null;
}


// A relative weekday deadline can be anchored only by a single explicit,
// matching weekday/date in the already reviewed assertion. Never infer a
// week from the current scene or treat the date of an unrelated event as due.
export function obligationDay(f){
 const direct=storyDay(f?.due);if(direct!==null)return direct;
 // A reviewed deadline may contain an exact clock or clock range. Strip
 // only that recognized suffix, never a conditional or alternate date.
 if(f?.category==='obligation'&&typeof f.due==='string'){
  const explicit=/^(.*?)(?:,\s*|\s+at\s+|\s+в\s+|\s+)(\d{1,2}):([0-5]\d)(?:\s*[-–—]\s*(\d{1,2}):([0-5]\d))?\s*(AM|PM)?$/iu.exec(f.due.trim());
  if(explicit){const hours=[explicit[2],explicit[4]].filter(Boolean).map(Number),valid=hours.every(h=>explicit[6]?h>=1&&h<=12:h>=0&&h<=23);if(valid){const date=storyDay(explicit[1]);if(date!==null)return date;}}
 }

 if(f?.category!=='obligation'||typeof f.due!=='string'||typeof f.text!=='string')return null;
 const due=f.due.normalize('NFKC').toLowerCase().replace(/[\s\u2800]+/gu,' ').trim();
 const lead=/^([\p{L}]+)(?:\s+(?:after|before|morning|afternoon|evening|night|noon|после|до|утром|днем|вечером|ночью)\b[^\r\n]*)?$/iu.exec(due);
 if(!lead)return null;
 const weekday=weekdays.findIndex(re=>re.test(lead[1]));if(weekday<0)return null;
 const text=f.text.normalize('NFKC').replace(/[\s\u2800]+/gu,' ');
 const dates=[...text.matchAll(/\b(?:\d{4}-\d{2}-\d{2}|[\p{L}]+\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+[\p{L}]+,?\s+\d{4})\b/gu)].map(m=>storyDay(m[0])).filter(d=>d!==null);
 if(new Set(dates).size!==1)return null;
 // Require the explicit weekday/date pair itself and scheduling language.
 const scheduled=/\b(?:scheduled|due|appointment|inspection|meeting|agreed|promised|must|will|deadline|planned)\b/iu.test(text)||/(?:назначен|назначил|запланирован|обеща|договорил|должен|должна|срок)/iu.test(text);
 if(!scheduled)return null;
 const pairs=[...text.matchAll(/([\p{L}]+),?\s+((?:[\p{L}]+\s+\d{1,2},?\s+\d{4})|(?:\d{1,2}\s+[\p{L}]+,?\s+\d{4})|(?:\d{4}-\d{2}-\d{2}))/gu)];
 return pairs.some(m=>weekdays[weekday].test(m[1])&&storyDay(m[1]+' '+m[2])===dates[0])?dates[0]:null;
}
