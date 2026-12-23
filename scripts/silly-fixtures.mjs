import {Readable} from 'node:stream';
import {mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {createIdentity} from '../lib/identity-store.js';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createSpectrum} from '../lib/spectrum-store.js';
import {createGeneration} from '../lib/generation.js';
import {createObservatory} from '../lib/observatory.js';

const prompt=(identifier,content,props={})=>({identifier,name:identifier,role:'system',content,system_prompt:false,injection_position:0,...props});
const marker=identifier=>prompt(identifier,'',{system_prompt:true,marker:true});
const depth=(id,text,role,order=100,d=1)=>prompt(id,text,{role,injection_position:1,injection_depth:d,injection_order:order});
const history=marker('chatHistory');
const base=[prompt('scene','Read the map with {{user}} and {{char}}.'),marker('personaDescription'),marker('charDescription'),history,prompt('end','Describe the river.')];
const initial={name:'Robin',is_user:false,mes:'The map is here.'};
const question={name:'Previous Reader',force_avatar:'fixture.png',is_user:true,mes:'Где река? '};
const old={name:'Robin',is_user:false,mes:'Previous answer.'};
const note={text:'Use the map.\nRecall the bridge.',depth:4};
function fixture(label,{prompts=base,rows=[initial],draft='Привет. ',swipe=false,mode='semi',names=0,probs=false,stream=true,note=null,newChat='Start here.',squash=false,seed=-1}={}){
 const preset={prompts,prompt_order:[{character_id:100001,order:prompts.map(({identifier})=>({identifier,enabled:true}))}],new_chat_prompt:newChat,names_behavior:names,custom_prompt_post_processing:mode,squash_system_messages:squash,openai_max_context:100000,openai_max_tokens:8000,temperature:1,top_p:1,presence_penalty:0,frequency_penalty:0,seed};
 if(label==='disabled-markers'){
  for(const item of preset.prompt_order[0].order)if(['charDescription','personaDescription'].includes(item.identifier))item.enabled=false;
 }
 if(label==='character-formats'){
  preset.personality_format='Disposition: {{personality}}';
  preset.scenario_format='Location: {{scenario}}';
 }
 const character={name:'Robin',description:'A librarian.',...(label==='character-formats'?{personality:'Quiet.',scenario:'At the library.'}:{})};
 return {label,character,model:'gemini-4-argon-szn',preset,rows,draft,swipe,stream,probs,note};
}
export const cases=[
 fixture('send'),
 fixture('swipe-22',{prompts:[...base.slice(0,4),...Array.from({length:16},(_,i)=>prompt('cue'+i,'Map clue '+i+'.'))],rows:[question,old],draft:'',swipe:true,note,probs:true}),
 fixture('names-json',{names:1,stream:false,mode:'',seed:0,rows:[initial,question,old]}),
 fixture('content-squash',{names:2,mode:'merge',squash:true,rows:[initial,question,old]}),
 fixture('draft-macros',{prompts:[prompt('when','{{lastMessageId}}|{{lastUserMessage}}|{{lastMessage}}|{{allChatRange}}|{{input}}'),history]}),
 fixture('triggers',{prompts:[prompt('only','Blue.',{injection_trigger:['swipe']}),prompt('skip','Red.',{injection_trigger:['normal']}),history],rows:[question,old],draft:'',swipe:true}),
 fixture('injections',{prompts:[...base,depth('s','System','system'),depth('u','North','user'),depth('u2','South','user'),depth('a','Ready','assistant'),depth('early','East','system',50),depth('far','West','user',100,8)],note:{text:'  On paper.  ',depth:1}}),
 fixture('first-swipe',{rows:[initial],draft:'',swipe:true,mode:'strict'}),
 fixture('swipe-macros',{prompts:[prompt('when','{{lastMessageId}}|{{lastUserMessage}}|{{lastMessage}}|{{lastCharMessage}}|{{allChatRange}}'),history],rows:[initial,question,old],draft:'',swipe:true}),
 fixture('single',{mode:'single',names:-1,rows:[initial,question,old],stream:false,probs:true,seed:7}),
 fixture('normal-only',{prompts:[...base,prompt('normal','Start.',{injection_trigger:['normal']}),prompt('skip','Skip.',{injection_trigger:['swipe']})],mode:'strict'}),
 fixture('empty-boundary',{newChat:'',mode:'semi',draft:'North.\r\nSouth. '}),
 fixture('split-roles',{names:1,mode:'semi',rows:[initial,question,old],note,seed:0,probs:true}),
 fixture('different-depths',{prompts:[...base,depth('near','Near','user',50,4),depth('farther','Farther','system',200,8)],mode:'merge'}),
 fixture('identity-macros',{prompts:[...base,prompt('identity','{{user}} • {{char}} • {{persona}} • {{original}}')]}),
 fixture('text-stream',{mode:'semi',draft:'What is the scale?'}),
 fixture('swipe-without-probs',{rows:[initial,question,old],draft:'',swipe:true,note,stream:false}),
 fixture('multiple-ordered-injections',{prompts:[...base,depth('s1','A','system',100,0),depth('s2','B','system',100,0),depth('u1','C','user',200,0)],mode:'',stream:false}),
 fixture('disabled-markers',{prompts:base,mode:'semi'}),
 fixture('character-formats',{prompts:[...base,marker('charPersonality'),marker('scenario')]}),

];
export async function runStar(temp,f,endpoint,fetcher=fetch){
 const root=await mkdtemp(join(temp,'star-'));
 const id=createIdentity(root),lib=createLibrary(root),n=createNarrative(root,lib,id),s=createSpectrum(root,n,id),audit=createObservatory(root);
 const persona=await id.save({kind:'persona',name:'Mira',description:'A cartographer.'});
 const card=await id.save({kind:'character',payload:f.character});
 const preset=await s.save({name:'Map',preset:f.preset});
 await s.saveShared({settings:{preset:preset.id,regex:false,context:f.preset.openai_max_context,output:f.preset.openai_max_tokens}});
 const chat_metadata=f.note?{note_prompt:f.note.text,note_role:1,note_position:1,note_depth:f.note.depth,note_interval:1}:{};
 const jsonl=[{chat_metadata},...f.rows].map(x=>JSON.stringify(x)).join('\n')+'\n';
 const source=await lib.importStream(Readable.from([Buffer.from(jsonl)]),'map.jsonl');
 const story=await n.create({source:source.entry.id,title:'Map',binding:{persona:persona.id,character:card.id}});
 const generate=createGeneration(n,s,id,fetcher,audit,()=>{});
 const connection={endpoint,model:f.model,key:'',keyless:true,stream:f.stream,promptPostProcessing:'preset',requestTokenProbabilities:f.probs};
 await generate({story:story.id,revision:story.revision,mode:f.swipe?'regenerate':'send',swipe:f.swipe,draft:f.draft,connection},new AbortController().signal,()=>{});
 const current=await n.snapshot(story.id);
 let last;
 for await(const row of n.contextRows(story.id,current.revision))last=row;
 return {...audit.payload(story.id),reply:last?.mes,record:(await audit.list(story.id)).latest};
}

 // Synthetic legacy cases, opt-in for a live reference checkout; never include real chat data.
export const legacyCases=[
 fixture('legacy-hidden',{rows:[initial,{name:'Robin',is_system:true,is_user:false,mes:'Garden notification.'},question,old]}),
 fixture('legacy-names',{names:1,rows:[initial,{name:'Mira',is_user:true,mes:'Where is the garden?'},{name:'Previous Guide',is_user:false,mes:'At the river.'}]}),
 fixture('legacy-containers',{rows:[{...initial,mes:'<ru>A key.</ru><en><details><summary>Recap</summary>Key.</details></en>'},question,{...old,mes:'<ru>A map.</ru><en>Map.</details></en>'}]}),
 fixture('legacy-spacing',{rows:[{...initial,mes:'Garden.\r\n\u2800Gate.\u200b'},question,old]}),
 fixture('legacy-swipe-metadata',{rows:[{...initial,swipes:['An older map.',initial.mes],swipe_id:1,swipe_info:[null,{extra:{token_count:99}}],extra:{token_count:12}},question,old]}),
 fixture('legacy-role-runs',{rows:[initial,{...initial,mes:'Another map.'},question,{...question,mes:'And the gate?'},old]}),
 fixture('legacy-literal-macro',{rows:[{...initial,mes:'A card reads {{char}}.'},question,old]}),
];
