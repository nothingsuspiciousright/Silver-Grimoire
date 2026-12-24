// Shared, source-local detection of a narrated backward time jump.
// No journal mutations, model call, or branch inference from a recap.
import {storyDay} from './narrative-calendar.js';
import {primaryProse} from './audit-source-packet.js';
import {readSceneHeader} from './memory-layers.js';
export const fold=s=>String(s??'').replace(/[\s\u2800]+/gu,' ').trim();
export const rewind=/\b(?:rewind(?:s|ing)?|rewound|time travel(?:led|ed|ing)?|time jump|jump(?:ed|s)? back in time)\b|отмот|перемот|фотопрыж|прыж(?:ок|ка|ку) во времен|(?:вернул(?:ся|ась|ись)|возврат|откат).{0,50}(?:в прошлое|назад во времени)/iu;
export const nonLive=/(?:^|\n)\s*\[(?:FLASHBACK|DREAM|INTERLUDE|MEMORY|ALTERNATE)\b/iu;
const week=/^(?:mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|пн|вт|ср|чт|пт|сб|вс|понедельник|вторник|среда|четверг|пятница|суббота|воскресенье),?\s+/iu;
export const clock=/^(\d{1,2}):(\d{2})(?:\s*(?:[·|].*)?)?$/u;
export function stamp(date,time){
 const t=clock.exec(fold(time));if(!t||+t[1]>23||+t[2]>59)return null;
 const clean=fold(date).replace(/\s*\|\s*/g,' ').replace(week,'');
 const full=storyDay(clean);
 const partial=full===null?storyDay(clean+' 2000'):full;
 if(partial===null)return null;
 const d=new Date(partial*86400000);
 return {year:full===null?null:d.getUTCFullYear(),month:d.getUTCMonth()+1,day:d.getUTCDate(),minute:+t[1]*60+(+t[2])};
}
export const stampText=s=>{const m=/^(.+?)\s+(\d{1,2}:\d{2})$/u.exec(fold(s));return m?stamp(m[1],m[2]):null};
const compare=(a,b)=>a.year!==null&&b.year!==null?(a.year-b.year||a.month-b.month||a.day-b.day||a.minute-b.minute):a.month===b.month?(a.day-b.day||a.minute-b.minute):null;
export const sameDay=(a,b)=>a&&b&&a.month===b.month&&a.day===b.day&&(a.year===null||b.year===null||a.year===b.year);
// A short weekday-only arrow is accepted only when both dates are
// independently explicit (origin scene and DATE CHANGE on the played turn).
const weekdayNames=[/^(?:sun(?:day)?|вс|воскресенье)$/iu,/^(?:mon(?:day)?|пн|понедельник)$/iu,/^(?:tue(?:sday)?|вт|вторник)$/iu,/^(?:wed(?:nesday)?|ср|среда)$/iu,/^(?:thu(?:rsday)?|чт|четверг)$/iu,/^(?:fri(?:day)?|пт|пятница)$/iu,/^(?:sat(?:urday)?|сб|суббота)$/iu];
const weekdayOf=s=>weekdayNames.findIndex(r=>r.test(fold(s).split(/[ ,]/u)[0]));
function dateBoundClock(value,date){
 const m=/^([\p{L}]+)\s+(\d{1,2}:\d{2})$/u.exec(fold(value));
 if(!m||weekdayOf(m[1])<0||weekdayOf(m[1])!==weekdayOf(date))return null;
 return stamp(date,m[2]);
}
export function explicitTarget(text,originDate=null){
 const source=String(text).replaceAll('\u2800',' ');
 const lines=[...source.matchAll(/(?:^|\n)\s*\[TIMESKIP\s*[-:–—]\s*([^\]\n]+?)\s*(?:→|->|↩(?:️)?)\s*([^\]\n]+)\]/giu)];
 if(lines.length!==1)return null;
 const line=lines[0],prefix=source.slice(0,line.index);
 const dateChange=/\[DATE CHANGE\s*[-:–—]\s*([^\]\n]+)\]\s*$/iu.exec(prefix)?.[1];
 // A scene may advance the story date inside this very response before the rewind.
 const loc=[...prefix.matchAll(/\[LOCATION CHANGE\s*[-:–—]\s*([^\]\n]+)\]/giu)].at(-1)?.[1];
 const locStamp=/(?:^|\s+·\s+)([^·]+?)\s+·\s+(\d{1,2}:\d{2})$/u.exec(loc??'');
 const narratedOrigin=locStamp&&stamp(locStamp[1],locStamp[2])?locStamp[1]:null;
 const a=stampText(line[1])||dateBoundClock(line[1],narratedOrigin??originDate);
 const b=stampText(line[2])||dateBoundClock(line[2],dateChange);
 return a&&b&&compare(a,b)>0?b:null;
}

export function playedRewindTarget(row,previous=null){
 const prose=primaryProse(row);
 return rewind.test(prose)&&!nonLive.test(prose)?explicitTarget(prose,previous?readSceneHeader(previous.mes).date:null):null;
}
// A finished comment in an interrupted response may suggest its intended ID.
// It remains a proposal, NEVER grounds branch state or character knowledge.
export function proposedRewindBranch(row){
 const raw=String(row?.mes??''),ru=raw.lastIndexOf('</ru>');
 if(ru<0)return null;
 const blocks=[...raw.matchAll(/<!--SC_WORLD_DELTA\s+([\s\S]*?)-->/gu)];
 if(blocks.length!==1||blocks[0].index<ru+5||blocks[0][1].length>12000)return null;
 try{
  const ops=JSON.parse(blocks[0][1]);if(!Array.isArray(ops))return null;
  const b=ops.filter(o=>o?.op==='BRANCH');
  return b.length===1&&typeof b[0].id==='string'&&/^[a-z][a-z0-9_-]{1,63}$/.test(b[0].id)?b[0].id:null;
 }catch{return null}
}
