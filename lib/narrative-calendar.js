// Explicit narrative dates only: no machine date, inferred year or relative deadline.
const months=[/^(?:jan(?:uary)?|янв(?:арь|аря)?)$/iu,/^(?:feb(?:ruary)?|фев(?:раль|раля)?)$/iu,/^(?:mar(?:ch)?|мар(?:т|та)?)$/iu,/^(?:apr(?:il)?|апр(?:ель|еля)?)$/iu,/^(?:may|май|мая)$/iu,/^(?:jun(?:e)?|июн(?:ь|я)?)$/iu,/^(?:jul(?:y)?|июл(?:ь|я)?)$/iu,/^(?:aug(?:ust)?|авг(?:уст|уста)?)$/iu,/^(?:sep(?:t(?:ember)?)?|сен(?:т|тябрь|тября)?)$/iu,/^(?:oct(?:ober)?|окт(?:ябрь|ября)?)$/iu,/^(?:nov(?:ember)?|ноя(?:брь|бря)?)$/iu,/^(?:dec(?:ember)?|дек(?:абрь|абря)?)$/iu];
const weekdays=[/^(?:sun(?:day)?|вс|воскресенье)$/iu,/^(?:mon(?:day)?|пн|понедельник)$/iu,/^(?:tue(?:sday)?|вт|вторник)$/iu,/^(?:wed(?:nesday)?|ср|среда)$/iu,/^(?:thu(?:rsday)?|чт|четверг)$/iu,/^(?:fri(?:day)?|пт|пятница)$/iu,/^(?:sat(?:urday)?|сб|суббота)$/iu];
const month=v=>months.findIndex(re=>re.test(v))+1;
export function storyDay(value){
 let s=String(value??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[\s\u2800]+/gu,' ').trim().replace(/^(?:by|on|до|к)\s+/u,'').replace(/\s*\|\s*/gu,' ').replace(/\./gu,'').trim();
 // Only recognized time-of-day qualifiers, not alternative dates/conditions.
 s=s.replace(/\s*\((?:breakfast|lunch|dinner|supper|morning|afternoon|evening|night|dawn|noon|завтрак|обед|ужин|утро|день|вечер|ночь|рассвет|полдень)\)$/iu,'');
 let weekday=null;
 const lead=/^([\p{L}]+),?\s+/u.exec(s);
 if(lead){const i=weekdays.findIndex(re=>re.test(lead[1]));if(i>=0){weekday=i;s=s.slice(lead[0].length).replace(/^(?:morning|afternoon|evening|night|утром|днем|вечером|ночью),?\s+/u,'');}}
 let y,m,d;
 const iso=/^(\d{4})-(\d{2})-(\d{2})$/u.exec(s),dayFirst=/^(\d{1,2})\s+([\p{L}]+)\s*,?\s+(\d{4})$/u.exec(s),monthFirst=/^([\p{L}]+)\s+(\d{1,2}),?\s+(\d{4})$/u.exec(s);
 if(iso){[,y,m,d]=iso.map(Number)}else if(dayFirst){d=Number(dayFirst[1]);m=month(dayFirst[2]);y=Number(dayFirst[3])}else if(monthFirst){m=month(monthFirst[1]);d=Number(monthFirst[2]);y=Number(monthFirst[3])}else return null;
 if(y<1000||y>9999||m<1||m>12||d<1||d>31)return null;
 const date=new Date(Date.UTC(y,m-1,d));if(date.getUTCFullYear()!==y||date.getUTCMonth()!==m-1||date.getUTCDate()!==d||weekday!==null&&date.getUTCDay()!==weekday)return null;
 return date.getTime()/86400000;
}


// A relative weekday deadline can be anchored only by a single explicit,
// matching weekday/date in the already reviewed assertion. Never infer a
// week from the current scene or treat the date of an unrelated event as due.
export function obligationDay(f){
 const direct=storyDay(f?.due);if(direct!==null)return direct;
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
