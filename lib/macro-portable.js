// Portable helpers for chat-completion presets. No external I/O or persistent writes.
export const macroAliases=Object.freeze({chardescription:'description',charpersonality:'personality',charscenario:'scenario',creatornotes:'charcreatornotes',version:'charversion',char_version:'charversion',greeting:'charfirstmessage',varexists:'hasvar',globalvarexists:'hasglobalvar',flushvar:'deletevar',flushglobalvar:'deleteglobalvar',setvarindex:'setvarkey',getvarindex:'getvarkey',setglobalvarindex:'setglobalvarkey',getglobalvarindex:'getglobalvarkey',idle_duration:'idleduration'});
export const disabledInstructMacros=new Set('instructstorystringprefix instructstorystringsuffix instructuserprefix instructinput instructusersuffix instructassistantprefix instructoutput instructassistantsuffix instructseparator instructsystemprefix instructsystemsuffix instructfirstassistantprefix instructfirstoutputprefix instructlastassistantprefix instructlastoutputprefix instructstop instructuserfiller instructsysteminstructionprefix instructfirstuserprefix instructfirstinput instructlastuserprefix instructlastinput'.split(' '));
export function indexedVariable(raw,key,next){
 if(!key||key.length>128||['__proto__','prototype','constructor'].includes(key))return {ok:false};
 const n=Number(key),numeric=Number.isFinite(n);
 if(numeric&&(!Number.isInteger(n)||n<0||n>1023))return {ok:false};
 let v;
 try{v=raw===undefined?null:JSON.parse(raw)}catch{return {ok:false}}
 if(next===undefined){
  if(v===null||typeof v!=='object'||!Object.hasOwn(v,numeric?n:key))return {ok:true,value:''};
  const x=v[numeric?n:key];return {ok:true,value:x==null?'':typeof x==='object'?JSON.stringify(x):String(x)};
 }
 if(v===null)v=numeric?[]:{};
 if(typeof v!=='object'||Array.isArray(v)!==numeric)return {ok:false};
 v[numeric?n:key]=next;const value=JSON.stringify(v);
 return value.length<=16384?{ok:true,value}:{ok:false};
}
const pad=n=>String(n).padStart(2,'0');
const month=(d,kind='long')=>d.toLocaleString('en-US',{month:kind});
const weekday=(d,kind='long')=>d.toLocaleString('en-US',{weekday:kind});
const clock=d=>pad(d.getHours())+':'+pad(d.getMinutes());
const date=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const shortTime=d=>(d.getHours()%12||12)+':'+pad(d.getMinutes())+' '+(d.getHours()<12?'AM':'PM');
function humanize(ms,suffix=false){
 if(!Number.isFinite(ms))return 'Invalid date';
 const s=Math.abs(ms)/1000,m=Math.round(s/60),h=Math.round(s/3600),d=Math.round(s/86400),mo=Math.round(s/2629800),y=Math.round(s/31557600);
 const v=s<45?'a few seconds':m<=1?'a minute':m<45?m+' minutes':h<=1?'an hour':h<22?h+' hours':d<=1?'a day':d<26?d+' days':mo<=1?'a month':mo<11?mo+' months':y<=1?'a year':y+' years';
 return !suffix?v:ms>0?'in '+v:v+' ago';
}
export function portableTime(key,args,env){
 const now=new Date(env.macroNow??Date.now());
 if(!Number.isFinite(now.getTime()))return null;
 if(key==='time'){
  const m=/^UTC([+-]\d+)$/.exec(args[0]??'');
  if(!m)return shortTime(now);
  const n=Number(m[1]);if(!Number.isSafeInteger(n)||Math.abs(n)>840)return null;
  const offset=Math.abs(n)<16?n*60:n;
  const shifted=new Date(now.getTime()+offset*60000);
  return (shifted.getUTCHours()%12||12)+':'+pad(shifted.getUTCMinutes())+' '+(shifted.getUTCHours()<12?'AM':'PM');
 }
 if(key==='date')return month(now)+' '+now.getDate()+', '+now.getFullYear();
 if(key==='weekday')return weekday(now);
 if(key==='isotime')return clock(now);
 if(key==='isodate')return date(now);
 if(key==='idleduration')return env.macroLastUserDate?humanize(now.getTime()-Date.parse(env.macroLastUserDate)):'just now';
 if(key==='timediff')return humanize(Date.parse(args[0])-Date.parse(args[1]),true);
 if(key==='datetimeformat'){
  if(!args.length||args[0].length>256)return null;
  const z=-now.getTimezoneOffset(),offset=(z<0?'-':'+')+pad(Math.floor(Math.abs(z)/60))+':'+pad(Math.abs(z)%60);
  const values={YYYY:String(now.getFullYear()),YY:String(now.getFullYear()).slice(-2),MMMM:month(now),MMM:month(now,'short'),MM:pad(now.getMonth()+1),M:String(now.getMonth()+1),DD:pad(now.getDate()),D:String(now.getDate()),dddd:weekday(now),ddd:weekday(now,'short'),HH:pad(now.getHours()),H:String(now.getHours()),hh:pad(now.getHours()%12||12),h:String(now.getHours()%12||12),mm:pad(now.getMinutes()),m:String(now.getMinutes()),ss:pad(now.getSeconds()),s:String(now.getSeconds()),SSS:String(now.getMilliseconds()).padStart(3,'0'),A:now.getHours()<12?'AM':'PM',a:now.getHours()<12?'am':'pm',Z:offset,ZZ:offset.replace(':',''),X:String(Math.floor(now.getTime()/1000)),x:String(now.getTime()),LT:shortTime(now),LTS:(now.getHours()%12||12)+':'+pad(now.getMinutes())+':'+pad(now.getSeconds())+' '+(now.getHours()<12?'AM':'PM'),L:pad(now.getMonth()+1)+'/'+pad(now.getDate())+'/'+now.getFullYear(),LL:month(now)+' '+now.getDate()+', '+now.getFullYear()};
  values.LLL=values.LL+' '+values.LT;values.LLLL=weekday(now)+', '+values.LLL;
  let out='',at=0;const tokens=Object.keys(values).sort((a,b)=>b.length-a.length);
  while(at<args[0].length){if(args[0][at]==='['){const end=args[0].indexOf(']',at+1);if(end<0)return null;out+=args[0].slice(at+1,end);at=end+1;continue}const token=tokens.find(k=>args[0].startsWith(k,at));if(token){out+=values[token];at+=token.length}else if(/[A-Za-z]/.test(args[0][at]))return null;else out+=args[0][at++]}
  return out;
 }
 return null;
}
