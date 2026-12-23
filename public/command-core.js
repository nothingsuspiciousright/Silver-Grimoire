// Deliberately small command vocabulary. No eval, pipes, auto execution, or recursion.
export const commandHelp=[
 ['/help','Список команд'],['/send текст','Отправить текст выбранной модели'],['/manual текст','Сохранить сообщение без API'],['/continue','Продолжить ответ'],['/regenerate','Перегенерировать ответ'],['/undo','Отменить последнее изменение'],['/redo','Повторить изменение'],['/setvar имя значение','Сохранить постоянную переменную истории'],['/getvar имя','Показать переменную истории локально'],['/getglobalvar имя','Показать общую переменную локально'],['/qr имя','Вставить реплику или выполнить явно настроенный сценарий'],['/stscript сценарий','Выполнить STscript в текущей истории'],['//текст','Отправить буквальный текст с начальным /']
];
export function parseCommand(text){if(typeof text!=='string'||!text.startsWith('/'))return null;if(text.startsWith('//'))return {name:'literal',arg:text.slice(1)};const m=/^\/([a-z][a-z0-9_-]*)(?:[ \t]+([\s\S]*))?$/i.exec(text);if(!m)return {name:'unknown',arg:''};const alias={gen:'regenerate',swipe:'regenerate',cont:'continue'};const key=m[1].toLowerCase(),name=Object.hasOwn(alias,key)?alias[key]:key;return {name,arg:m[2]??''}}
export function validateReplies(v){if(!Array.isArray(v)||v.length>100)throw Error('Quick Replies: maximum 100');const seen=new Set();return v.map(x=>{if(!x||typeof x!=='object'||typeof x.name!=='string'||!x.name.trim()||x.name.trim().length>80||typeof x.text!=='string'||!x.text.trim()||x.text.length>16000||x.text.includes('\u0000')||x.story!=null&&(typeof x.story!=='string'||!/^[a-f0-9]{32}$/.test(x.story)))throw Error('Invalid quick reply');const name=x.name.trim(),story=x.story??null,key=(story??'')+'\u0000'+name.toLowerCase();if(seen.has(key))throw Error('Duplicate quick reply name in scope');seen.add(key);if(x.kind!==undefined&&!['text','script'].includes(x.kind))throw Error('Invalid reply kind');if(x.trigger!==undefined&&(x.kind!=='script'||x.trigger!=='after-answer'))throw Error('Invalid reply trigger');return {name,text:x.text,story,...(x.kind==='script'?{kind:'script'}:{}),...(x.trigger==='after-answer'?{trigger:x.trigger}:{})}})}
export function availableReplies(replies,story){return replies.filter(x=>x.story===null||x.story===story)}
export function findReply(replies,story,name){const key=name.trim().toLowerCase(),matching=availableReplies(replies,story).filter(x=>x.name.toLowerCase()===key);return matching.find(x=>x.story===story)??matching[0]??null}

// Explicit migration preview. No automatic trigger or hidden button is activated.
export function importSillyReplies(source,existing=[],story=null){
 if(!source||typeof source!=='object'||source.version!==2||typeof source.name!=='string'||!Array.isArray(source.qrList))throw Error('Expected SillyTavern Quick Reply set (version 2)');
 if(source.qrList.length>100)throw Error('Quick Reply set limit');
 const rows=[...validateReplies(existing)],used=new Set(rows.map(x=>(x.story??'')+'\u0000'+x.name.toLowerCase()));
 const report={imported:0,skipped:0,renamed:0,disabledAutomations:0,hidden:0,contextLinks:0};
 for(const qr of source.qrList){
  if(!qr||typeof qr.label!=='string'||typeof qr.message!=='string'||!qr.message.trim()||qr.message.length>16000||qr.message.includes('\u0000')){report.skipped++;continue}
  if(qr.isHidden){report.hidden++;continue}
  if(Object.keys(qr).some(k=>k.startsWith('executeOn')&&qr[k]===true)||qr.automationId)report.disabledAutomations++;
  if(Array.isArray(qr.contextList)&&qr.contextList.length)report.contextLinks++;
  const stem=(source.name.trim()+' · '+(qr.label.trim()||'Reply')).slice(0,74);let name=stem,i=2;
  while(used.has((story??'')+'\u0000'+name.toLowerCase())){name=stem.slice(0,72)+' '+i++;if(i>102)throw Error('Reply name limit')}
  if(name!==stem)report.renamed++;
  used.add((story??'')+'\u0000'+name.toLowerCase());rows.push({name,text:qr.message,story});report.imported++;
 }
 return {rows:validateReplies(rows),report};
}
