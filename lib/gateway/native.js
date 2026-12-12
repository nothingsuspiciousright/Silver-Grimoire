// Native conversation conversion: upstream SillyTavern converters behind the
// existing Starlight protocol and media validation boundary.
import {fail} from './transport.js';
import {convertClaudeMessages,convertGooglePrompt} from './silly-native-converters.js';
export function convertNative(c,messages){
 const gem=c.protocol==='gemini',prepared=[];let seen=false,firstRole=null;
 for(const m of messages){
  if(!m||!['system','user','assistant'].includes(m.role))fail('Unsupported native message role',422);
  let role=m.role,content=m.content;
  if(m.tool_calls||m.tool_call_id)fail('Native tool calls unsupported',422);
  if(role==='system'&&!seen){
   if(typeof content!=='string')fail('Unsupported system media');
   prepared.push({role,content,...(typeof m.name==='string'?{name:m.name}:{})});continue;
  }
  if(role==='system'){
   if(!c.adaptSystem)fail('Native protocol cannot preserve interleaved system roles. Enable explicit system-role adaptation or use OpenAI-compatible route.',422);
   if(typeof content!=='string')fail('Unsupported system media');
   role='user';content='[System instruction]\n'+content+'\n[/System instruction]';
  }
  seen=true;firstRole??=role;
  if(typeof content!=='string'){
   if(!Array.isArray(content))fail('Unsupported native content',422);
   content=content.map(p=>{
    if(p?.type==='text'&&typeof p.text==='string')return {type:'text',text:p.text};
    const a=/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(p?.image_url?.url||'');
    if(p?.type!=='image_url'||!a)fail('Unsupported inline media');
    return {type:'image_url',image_url:{url:p.image_url.url}};
   });
  }
  prepared.push({role,content,...(typeof m.name==='string'?{name:m.name}:{})});
 }
 if(!seen)fail('Native protocol requires a conversation',422);
 if(!gem&&firstRole!=='user')fail('Anthropic requires a first user message; use an OpenAI route or start with a user turn',422);
 const names={userName:c.promptNames?.user??'',charName:c.promptNames?.char??'',groupNames:[],startsWithGroupName:()=>false};
 // Only freshly allocated message objects are passed to the mutating upstream converters.
 if(gem){
  const result=convertGooglePrompt(prepared,c.model,true,names,c.geminiPartsMode==='separate');
  return {gem,system:result.system_instruction.parts.map(p=>p.text),turns:result.contents};
 }
 const result=convertClaudeMessages(prepared,'',true,false,names);
 return {gem,system:result.systemPrompt.map(p=>p.text),turns:result.messages};
}
