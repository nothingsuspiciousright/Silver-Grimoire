// Chat Completions transport formatting. The compiler and stored history retain their original messages.


export const promptModes = ['none', 'merge', 'semi', 'strict', 'single'];
export const GLOBAL_PROMPT_MODE_KEY='starlight-prompt-post-processing-v1';

// Separate from profile autosaves (including stale tabs). Migrate exactly
// once from the currently active legacy profile, then only an explicit global
// choice changes the transport format. Undefined is legacy preset inheritance.
export function readGlobalPromptMode(storage,legacyMode){
 let fallback='preset';try{fallback=profilePromptMode(legacyMode)}catch{}
 try{const saved=storage?.getItem(GLOBAL_PROMPT_MODE_KEY);if(saved!==null&&saved!==undefined){try{return profilePromptMode(saved)}catch{}}
  if(legacyMode!==undefined)storage?.setItem(GLOBAL_PROMPT_MODE_KEY,fallback);
 }catch{/* read-only storage: keep legacy/default without inventing a save */}
 return fallback;
}
export function writeGlobalPromptMode(storage,value){const mode=profilePromptMode(value);storage.setItem(GLOBAL_PROMPT_MODE_KEY,mode);return mode;}


export function normalizePromptMode(value, presetValue, Failure=Error) {
 if (value === 'preset') value = presetValue;
 if (value == null || value === '') return 'none';
 if (value === 'claude') return 'merge';
 // Tool histories are checked separately. The text/media conversion is identical for these variants.
 if (['merge_tools', 'semi_tools', 'strict_tools'].includes(value)) value = value.slice(0, -6);
 if (!promptModes.includes(value)) throw new Failure('Invalid Prompt Post-Processing mode', 422);
 return value;
}

// Legacy profiles without this preference inherit the active preset.
// An explicit None remains authoritative.
export function profilePromptMode(value, Failure=Error) {
 return value == null || value === '' || value === 'preset' ? 'preset' : normalizePromptMode(value,undefined,Failure);
}

const placeholder = '[Start a new chat]';

function prefixName(parts, name) {
 if (!name) return;
 const prefix = name + ': ';
 if (typeof parts[0] === 'string') {
  if (!parts[0].startsWith(prefix)) parts[0] = prefix + parts[0];
 } else parts.unshift(prefix);
}

function mergeRuns(messages, mergeEmpty = false) {
 const merged = [];
 for (const message of messages) {
  const previous = merged.at(-1);
  if (previous?.role === message.role && (mergeEmpty || message.parts.length > 1 || message.parts[0])) {
   for (const part of message.parts) previous.parts.push(part);
  } else merged.push(message);
 }
 return merged;
}

function renderContent(parts) {
 if (parts.every(part => typeof part === 'string')) return parts.join('\n\n');
 const content = [];
 let text = [];
 for (const part of parts) {
  if (typeof part === 'string') text.push(part);
  else {
   if (text.length) content.push({type:'text', text:text.join('\n\n')});
   content.push(part);
   text = [];
  }
 }
 if (text.length) content.push({type:'text', text:text.join('\n\n')});
 return content;
}

export function squashSystemMessages(messages, boundaries) {
 const excluded = new Set(boundaries);
 const result = [];
 let previous = null;
 for (const [i, message] of messages.entries()) {
  if (message.role === 'system' && !message.content) continue;
  const canJoin = message.role === 'system' && typeof message.content === 'string' && !message.name && !excluded.has(i);
  if (canJoin && previous) previous.content += '\n' + message.content;
  else {
   const copy = {...message};
   result.push(copy);
   previous = canJoin ? copy : null;
  }
 }
 return result;
}

export function postProcessMessages(messages, value, names = {}, squashBoundaries = null, Failure=Error) {
 const mode = normalizePromptMode(value, undefined, Failure);
 if (squashBoundaries) messages = squashSystemMessages(messages, squashBoundaries);
 if (mode === 'none') return messages;
 const formatted = messages.map(message => {
  const {role, content, name} = message;
  if (!['system','user','assistant'].includes(role) || message.tool_calls?.length || message.function_call || message.tool_call_id) {
   throw new Failure('Prompt Post-Processing supports text and inline media, not tool-call history', 422);
  }
  if (typeof content !== 'string' && !Array.isArray(content)) throw new Failure('Unsupported message content', 422);
  const parts = typeof content === 'string' ? [content] : content.map(part => part.type === 'text' ? part.text : part);
  if (!parts.length) parts.push('');
  if (role !== 'system') prefixName(parts, name);
  else if (name === 'example_user') prefixName(parts, names.user);
  else if (name === 'example_assistant') prefixName(parts, names.char);
  if (mode === 'single' && role !== 'system') prefixName(parts, role === 'user' ? names.user : names.char);
  return {role:mode === 'single' ? 'user' : role, parts};
 });
 const alternating = mode === 'semi' || mode === 'strict';
 // Single is a single user message even with empty trailing blocks.
 let merged = mergeRuns(formatted, alternating || mode === 'single');
 if (!merged.length) merged.push({role:'user', parts:[placeholder]});
 if (mode === 'semi' || mode === 'strict') {
  for (let i = 1; i < merged.length; i++) if (merged[i].role === 'system') merged[i].role = 'user';
  const firstTurn = merged[0].role === 'system' ? 1 : 0;
  if (mode === 'strict' && merged[firstTurn]?.role !== 'user') merged.splice(firstTurn, 0, {role:'user', parts:[placeholder]});
  merged = mergeRuns(merged, true);
 }
 return merged.map(({role, parts}) => ({role, content:renderContent(parts)}));
}
