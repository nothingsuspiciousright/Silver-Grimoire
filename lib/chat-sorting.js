// SillyTavern timestamps can be ISO, millisecond epochs, or humanized
// YYYY-M-D @HHh MMm SSs [mmmms]. Never infer dates from arbitrary prose.
const humanDate=/(\d{4})-(\d{1,2})-(\d{1,2})\s*@\s*(\d{1,2})h\s*(\d{1,2})m\s*(\d{1,2})s(?:\s*(\d{1,3})ms)?$/i;
export function chatDate(value){
 if(typeof value==='number'&&Number.isFinite(value)&&value>=1e11&&value<1e14)return new Date(value).toISOString();
 if(typeof value!=='string')return null;
 const s=value.trim(),match=s.match(humanDate);
 if(match&&match.index===0){
  const [y,m,d,h,min,sec,ms=0]=match.slice(1).map(Number),date=new Date(Date.UTC(y,m-1,d,h,min,sec,ms||0));
  return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d&&date.getUTCHours()===h&&date.getUTCMinutes()===min&&date.getUTCSeconds()===sec?date.toISOString():null;
 }
 if(!/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(s))return null;
 const n=Date.parse(s.length===10?s:/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)?s:s.replace(' ','T')+'Z');return Number.isFinite(n)?new Date(n).toISOString():null;
}
export function titleChatDate(title){
 const s=String(title??'').trim().replace(/\.jsonl$/i,'');
 const match=s.match(/(?:^|\s[-–—]\s)(\d{4}-\d{1,2}-\d{1,2}\s*@\s*\d{1,2}h\s*\d{1,2}m\s*\d{1,2}s(?:\s*\d{1,3}ms)?|\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?)$/i);
 return match?chatDate(match[1]):null;
}
export function isCustomChatTitle(title){
 const s=String(title??'').trim();
 return !!s&&!/^(?:Assistant|Новая история|Импортированная история)$/i.test(s)&&!/ · (?:история|рабочая копия|копия|ветка)$/i.test(s)&&!titleChatDate(s);
}
export function headerChatDate(row){return chatDate(row?.create_date)??chatDate(row?.created_at)??chatDate(row?.createdAt)}
