// Documented Google Gemini 4 capabilities, not a promise about third-party proxies.
// https://ai.google.dev/gemini-api/docs/thinking?generate-content=true
// https://ai.google.dev/gemini-api/docs/openai
export function gemini4(model){
 const match=/(?:^|[\/:])gemini-4-(carbon|argon|neon|hydrogen)(?=$|[-_.:/])/i.exec(String(model??''));
 if(!match)return null;
 const name=match[1].toLowerCase(),extended=['neon','hydrogen'].includes(name);
 return {name,defaultLevel:extended?'high':'medium',levels:extended?['low','medium','high','xhigh']:['low','medium','high']};
}
export function reasoningLevels(model,protocol='openai'){
 const g=gemini4(model);
 if(protocol==='anthropic'||protocol==='gemini'&&!g)return [];
 return g?.levels??['low','medium','high'];
}
export function officialGemini4(model,endpoint){
 try{return !!gemini4(model)&&new URL(endpoint).hostname==='generativelanguage.googleapis.com'}catch{return false}
}
export function reasoningBudgetNote(model,level,output){
 const g=gemini4(model);if(!g||!['high','xhigh'].includes(level||g.defaultLevel))return '';
 return 'Thinking и видимый ответ делят выходной бюджет'+(Number.isFinite(output)&&output<=8192?' (сейчас '+output+' токенов)':'')+'. При небольшом лимите ответ может оборваться или оказаться пустым. Лимит автоматически не повышается.';
}

 
// Only advertise a real Off mode for documented model IDs on their official native APIs.
// Proxy aliases do not establish support for vendor-specific request fields.
function endpointHost(endpoint){try{return new URL(endpoint).hostname}catch{return ''}}
export function reasoningOffMode(model,protocol,endpoint){
 const id=String(model??'').toLowerCase(),host=endpointHost(endpoint);
 if(protocol==='gemini'&&host==='generativelanguage.googleapis.com'&&['gemini-2.5-flash','gemini-2.5-flash-lite'].includes(id))return 'gemini-budget-zero';
 if(protocol==='anthropic'&&host==='api.anthropic.com'&&id==='claude-haiku-5-5')return 'anthropic-disabled';
 return '';
}
// These official Claude IDs default to adaptive thinking. Omit the returned summary,
// without disabling the thinking itself. Never infer support from a proxy model alias.
export function omitNativeClaudeThoughts(model,protocol,endpoint){
 return protocol==='anthropic'&&endpointHost(endpoint)==='api.anthropic.com'&&/^(?:claude-opus-5-5|claude-(?:fable|mythos)-5(?:-[12])?|claude-(?:sonnet|haiku)-5-5)$/.test(String(model??'').toLowerCase());
}
