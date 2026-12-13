import {panelPaint} from './loading.js';
import {createIdentityAutosave} from './identity-autosave.js';
import {currentStory,reapplyRecentRegex} from './narrative.js';
import {scriptList,setScriptList,importedRules,validateRules,nativeFeatures,nativeSettings,effectivePresetId,lastInspectedPreset,characterScripts,characterScriptsAllowed,setCharacterScripts} from './regex-core.js';
import {mountDisplayRules} from './display-regex.js';
import {splitMessage,headerFields,recapText,speechParts,recapInlineTokens,headerWeather,headerStarfall,headerGlitch,headerEffect,headerDisplayField} from './manuscript-core.js';
import {renderManuscript} from './manuscript.js';
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const button=(t,fn,label=t)=>{const b=el('button','',t);b.type='button';b.onclick=fn;b.setAttribute('aria-label',label);return b};
function exportIcon(label,fn){const b=actionIcon(button('',fn,label),'download');b.classList.add('regex-export','icon-button');b.title=label;return b}
function actionIcon(b,kind){
 const shapes={download:'M8 2.5v8m-3-3 3 3 3-3M3 10.5v3h10v-3',menu:'M5 8h.01M8 8h.01M11 8h.01',edit:'M3 11.8 2.5 14l2.2-.5L12 6.2 9.8 4 3 11.8ZM9.8 4l1.5-1.5 2.2 2.2L12 6.2',trash:'M3 5h10M6 3h4M5 5l.5 8h5L11 5M7 7v4M9 7v4'};
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS('http://www.w3.org/2000/svg','path');svg.setAttribute('viewBox','0 0 16 16');svg.setAttribute('aria-hidden','true');path.setAttribute('d',shapes[kind]);if(kind==='menu')path.setAttribute('stroke-width','2.3');svg.append(path);b.replaceChildren(svg);b.classList.add('regex-action');return b
}
const field=(host,label,value='',type='text')=>{const l=el('label',type==='checkbox'?'setting-toggle':'library-field',label),i=el(type==='textarea'?'textarea':'input');if(type!=='textarea')i.type=type;if(type==='checkbox')i.checked=!!value;else if(type!=='file')i.value=value??'';i.setAttribute('aria-label',label);l.append(i);host.append(l);return i};
function select(host,label,options,value){const l=el('label','library-field',label),s=el('select');s.setAttribute('aria-label',label);for(const [v,t] of options){const o=el('option','',t);o.value=v;s.append(o)}s.value=value;l.append(s);host.append(l);return s}
const download=(name,v)=>{const u=URL.createObjectURL(new Blob([JSON.stringify(v,null,2)],{type:'application/json'})),a=el('a');a.href=u;a.download=name.replace(/[\\/:*?"<>|]/g,'_')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
const newId=()=>globalThis.crypto?.randomUUID?.()??'rx-'+Date.now().toString(36)+'-'+Array.from(crypto.getRandomValues(new Uint32Array(2)),x=>x.toString(36)).join('-');
const sampleRule=()=>({id:newId(),scriptName:'New script',findRegex:'',replaceString:'',trimStrings:[],placement:[2],disabled:false,markdownOnly:false,promptOnly:true,runOnEdit:true,substituteRegex:0,minDepth:null,maxDepth:null});
const clone=x=>structuredClone(x);
const headers={'Content-Type':'application/json','X-Starlight-Import':'1'};
async function api(url,body){const r=await fetch(url,body===undefined?{}:{method:'POST',headers,body:JSON.stringify(body)}),v=await r.json();if(!r.ok)throw Error(v.error||'HTTP '+r.status);return v}
function changed(){document.dispatchEvent(new Event('starlight:display-rules'))}
function workerTest(text,rules,options){return new Promise((resolve,reject)=>{const w=new Worker('/display-regex-worker.js',{type:'module'}),timer=setTimeout(()=>{w.terminate();reject(Error('Regex timeout · input unchanged'))},15000);const finish=()=>{clearTimeout(timer);w.terminate()};w.onmessage=e=>{finish();e.data.error?reject(Error(e.data.error)):resolve(e.data)};w.onerror=()=>{finish();reject(Error('Regex worker failed'))};w.postMessage({text,rules,options:{...options,trace:true}})})}
function tester(parent,getRules){
 const d=el('details','panel-card regex-tester');d.append(el('summary','','✧ Regex Tester'));parent.append(d);
 const text=field(d,'Test input','','textarea'),mode=select(d,'Test mode',[['prompt','Prompt'],['display','Display'],['ordinary','Ordinary / edit']],'prompt'),placement=select(d,'Placement',[['1','User input'],['2','AI output'],['3','Slash command'],['5','World Info'],['6','Reasoning']],'2'),depth=field(d,'Depth',0,'number'),edit=field(d,'Run as edit',false,'checkbox'),char=field(d,'Sample {{char}}','Narrator'),user=field(d,'Sample {{user}}','You');
 const out=field(d,'Result','','textarea');out.readOnly=true;const trace=el('div','regex-trace'),status=el('p','panel-note');d.append(status,trace);
 const run=button('Test regex chain',async()=>{run.disabled=true;trace.replaceChildren();out.value='';try{const rules=getRules();if(!Array.isArray(rules))throw Error('Invalid regex scripts list');if(text.value.length>100000)throw Error('Tester limit 100000 characters');const v=await workerTest(text.value,rules,{placement:Number(placement.value),depth:Number(depth.value),mode:mode.value,edit:edit.checked,env:{char:char.value,user:user.value}});out.value=v.text;status.textContent=v.steps.reduce((n,r)=>n+r.count,0)+' matches · '+v.steps.length+' steps · '+v.steps.filter(r=>r.status==='invalid').length+' invalid (skipped) · no changes to chat';for(const r of v.steps){const s=el('details','panel-card');s.append(el('summary','',r.name+' · '+r.status+' · '+(r.reason??r.count+' matches')));if(r.captures?.length){const t=el('pre','regex-captures',JSON.stringify(r.captures,null,2));s.append(t)}trace.append(s)}}catch(e){status.textContent=e.message}finally{run.disabled=false}});d.insertBefore(run,out.parentElement);
 return {open(rule){d.open=true;if(rule){getRules=()=>[rule];status.textContent='Testing '+(rule.scriptName??'script')};d.scrollIntoView({block:'nearest'})},all(fn){getRules=fn;d.open=true;status.textContent='Testing current chain'}};
}
export function mountInlineRegexTester(parent,getRules){return tester(parent,getRules)}
export function mountScriptList(parent,{title,rules,enabled=true,onChange=()=>{},transfer=null,test=null,focusRefs=[]}){
 let list=clone(rules),on=enabled,expanded=-1,menu=-1,drag=null;const highlighted=new Set(list.filter((r,i)=>focusRefs.some(ref=>ref.id!=null?r.id===ref.id:ref.index===i&&ref.name===String(r.scriptName??'Unnamed script'))));
 const root=el('details','panel-card regex-list');root.open=true;const heading=el('summary',''),body=el('div','regex-list-body'),tools=el('div','regex-tools'),status=el('p','panel-note'),rows=el('div','regex-rows');root.append(heading,body);body.append(tools,status,rows);parent.append(root);
 const toggle=field(tools,'Enable scope',on,'checkbox'),search=field(tools,'Find scripts','','search');const scopeInfo=el('small','regex-scope-info');tools.append(scopeInfo);toggle.onchange=()=>{on=toggle.checked;notify();paint()};search.oninput=()=>{rows.scrollTop=0;paint()};
 function notify(){onChange(clone(list),on)}
 function safe(fn){return async()=>{try{await fn();status.textContent=''}catch(e){status.textContent=e.message}}}
 function move(i,j){if(i===j||j<0||j>=list.length)return;const [r]=list.splice(i,1);list.splice(j,0,r);expanded=menu=-1;notify();paint()}
 function editor(host,r,i){
  const name=field(host,'Script name',r.scriptName),find=field(host,'Find Regex',r.findRegex,'textarea'),replace=field(host,'Replace With',r.replaceString,'textarea'),trim=field(host,'Trim strings (one per line)',(r.trimStrings??[]).join('\n'),'textarea');
  const placements=el('div','regex-placements');host.append(placements);const known=[1,2,3,5,6],picks=known.map((v,j)=>[v,field(placements,['User input','AI output','Slash command','World Info','Reasoning'][j],r.placement?.includes(v),'checkbox')]);
  const md=field(host,'Display Only',r.markdownOnly,'checkbox'),pr=field(host,'Prompt Only',r.promptOnly,'checkbox'),edit=field(host,'Run On Edit',r.runOnEdit,'checkbox'),sub=select(host,'Substitute Regex',[['0','None'],['1','Raw'],['2','Escaped']],String(r.substituteRegex??0)),min=field(host,'Min depth',r.minDepth??'','number'),max=field(host,'Max depth',r.maxDepth??'','number');
  const collect=()=>({...r,scriptName:name.value,findRegex:find.value,replaceString:replace.value,trimStrings:trim.value?trim.value.split('\n'):[],placement:[...(r.placement??[]).filter(v=>!known.includes(v)),...picks.filter(([,c])=>c.checked).map(([v])=>v)],markdownOnly:md.checked,promptOnly:pr.checked,runOnEdit:edit.checked,substituteRegex:Number(sub.value),minDepth:min.value===''?null:Number(min.value),maxDepth:max.value===''?null:Number(max.value)});
  host.append(button('Apply script edits',safe(()=>{const v=collect();validateRules([v]);if(highlighted.delete(r))highlighted.add(v);list[i]=v;expanded=-1;notify();paint()})),button('Test this script',()=>test?.(collect())),exportIcon('Export JSON',()=>download(name.value||'regex',collect())));
 }
 function paint(){
  const scrollTop=rows.scrollTop,focused=document.activeElement,focusIndex=rows.contains(focused)?focused.closest('.regex-script')?.dataset.index:null,focusLabel=focused?.getAttribute('aria-label');
  heading.textContent=title+' · '+list.length+' scripts';scopeInfo.textContent=list.filter(rule=>!rule.disabled).length+' / '+list.length+' enabled'+(!on?' · scope off':'');rows.replaceChildren();const q=search.value.toLowerCase();
  for(const [i,r] of list.entries()){
   if(q&&!String(r.scriptName??'').toLowerCase().includes(q))continue;
   const box=el('div','regex-script'+(r.disabled?' regex-disabled':'')),row=el('div','regex-row');box.dataset.index=i;if(highlighted.has(r)){box.classList.add('regex-diagnostic-target');box.setAttribute('aria-description','HTML compatibility warning')}rows.append(box);box.append(row);
   const grip=button('⠿',()=>{},'Reorder '+(r.scriptName??i));grip.className='prompt-grip';grip.onkeydown=e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();move(i,i+(e.key==='ArrowUp'?-1:1))}};
   grip.onpointerdown=e=>{if(e.button!==0||!e.isPrimary)return;drag={i,y:e.clientY};grip.setPointerCapture(e.pointerId)};
   grip.onpointerup=e=>{const d=drag;drag=null;if(!d||Math.abs(e.clientY-d.y)<6)return;const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('.regex-script');if(hit&&rows.contains(hit))move(i,Number(hit.dataset.index))};grip.onpointercancel=()=>drag=null;grip.onlostpointercapture=()=>drag=null;
   const label=button(r.scriptName??'Unnamed script',()=>{expanded=expanded===i?-1:i;menu=-1;paint()},'Open '+(r.scriptName??'Unnamed script'));label.className='regex-name regex-open';label.title=label.textContent;label.setAttribute('aria-expanded',String(expanded===i));
   const active=el('input');active.type='checkbox';active.checked=!r.disabled;active.setAttribute('aria-label','Enable '+label.textContent);active.onchange=()=>{r.disabled=!active.checked;notify();paint()};
   row.append(grip,label,active,button('…',()=>{menu=menu===i?-1:i;expanded=-1;paint()},'Actions '+label.textContent),button('✎',()=>{expanded=expanded===i?-1:i;menu=-1;paint()},'Edit '+label.textContent),button('⌫',()=>{if(confirm('Delete '+label.textContent+'?')){list.splice(i,1);expanded=menu=-1;notify();paint()}},'Delete '+label.textContent));
   for(const [j,kind] of ['menu','edit','trash'].entries())actionIcon(row.children[j+3],kind);
   if(menu===i){const m=el('div','regex-menu');box.append(m);m.append(button('↑',()=>move(i,i-1),'Move up'),button('↓',()=>move(i,i+1),'Move down'),button('Duplicate',()=>{list.splice(i+1,0,{...clone(r),id:newId()});menu=-1;notify();paint()}),button('Test',()=>test?.(clone(r))),exportIcon('Export JSON',()=>download(r.scriptName??'regex',r)));
    if(transfer){m.append(button(transfer.copyLabel,safe(()=>transfer.run(i,false,clone(list),on))),button(transfer.moveLabel,safe(()=>transfer.run(i,true,clone(list),on))))}
   }
   if(expanded===i){const d=el('div','regex-editor');box.append(d);editor(d,r,i)}
  }
  if(!rows.childElementCount)rows.append(el('p','panel-empty',q?'Скрипты не найдены.':'В этой области пока нет скриптов.'));
  rows.scrollTop=scrollTop;if(focusIndex!==null&&focusIndex!==undefined&&focusLabel){const box=rows.querySelector('[data-index="'+CSS.escape(focusIndex)+'"]');const target=[...(box?.querySelectorAll('.regex-row [aria-label]')??[])].find(n=>n.getAttribute('aria-label')===focusLabel);target?.focus({preventScroll:true})}
 }
 const input=field(tools,'Import scripts','','file');input.multiple=true;input.accept='.json,application/json';input.onchange=safe(async()=>{let incoming=[];for(const f of input.files){if(f.size>8*1024*1024)throw Error('File exceeds 8 MiB');incoming.push(...importedRules(JSON.parse(await f.text())))}if(!incoming.length)return;const replace=confirm('Replace existing scripts? Cancel = merge, preserving existing order.');const next=replace?incoming:[...list,...incoming];validateRules(next);if(!confirm('Import '+incoming.length+' scripts ('+(replace?'replace':'merge')+')?'))return;list=clone(next);expanded=menu=-1;notify();paint();input.value=''});
 tools.append(button('＋ Script',()=>{list.push(sampleRule());expanded=list.length-1;search.value='';notify();paint()}),exportIcon('Export all JSON',()=>download(title,list)));
 paint();return {get:()=>clone(list),enabled:()=>on};
}
export function mountRegexStudio(parent,diagnostic=[]){
 // Ordinary atlas navigation passes null; diagnostic navigation passes refs.
 diagnostic=Array.isArray(diagnostic)?diagnostic.filter(x=>x&&typeof x==='object'):[];
 const root=el('section','regex-studio'),status=el('p','library-status');parent.append(root);status.setAttribute('role','status');root.append(status);let busy=false,epoch=0,viewedPreset=undefined,focusPending=Array.isArray(diagnostic)&&diagnostic.length>0;
 const safe=fn=>async()=>{if(busy)return;busy=true;try{await fn()}catch(e){status.textContent=e.message;status.setAttribute('role','alert')}finally{busy=false}};
 async function paint(){
  const ticket=++epoch,story=currentStory();
  let [g,shared,catalog]=await Promise.all([api('/api/regex/global'),api('/api/spectrum/shared'),api('/api/spectrum')]);
  const activeId=effectivePresetId(story,shared.settings),items=catalog.items??[],recent=lastInspectedPreset();
  if(viewedPreset===undefined)viewedPreset=activeId??(items.some(x=>x.id===recent)?recent:null);
  const presetId=viewedPreset;let p=null,presetError=null;
  if(presetId)try{p=await api('/api/spectrum/'+presetId)}catch(e){presetError=e.message}
  let character=null,characterError=null;const characterId=story?.assistant?null:story?.identity?.character;if(characterId)try{character=await api('/api/identity/'+characterId)}catch(e){characterError=e.message}
  if(!root.isConnected||ticket!==epoch)return;
  const finish=panelPaint(root);root.replaceChildren(status);
  const activeName=items.find(x=>x.id===activeId)?.name??(activeId?'Unknown saved preset':'Built-in preset');
  const selector=el('div','regex-preset-picker');selector.append(el('p','panel-note','Active RP preset · '+(story?.assistant?'Assistant mode (RP preset not applied)':activeName)));
  const picker=select(selector,'Inspect preset',[['','Built-in preset'],...items.map(x=>[x.id,x.name+(x.id===activeId?' · active':'')])],presetId??'');root.append(selector);
  if(presetError)selector.append(el('p','panel-note','Preset unavailable: '+presetError));
  if(p&&presetId!==activeId)selector.append(el('p','panel-note','Viewing saved preset · not active in generation'));
  const promptRegex=field(selector,'Включить Prompt Regex',(shared.settings??story?.spectrum)?.regex!==false,'checkbox');
  promptRegex.onchange=safe(async()=>{const previous=(shared.settings??story?.spectrum)?.regex!==false;promptRegex.disabled=true;try{const {note:localNote,summary:localSummary,scenario:localScenario,...fallback}=story?.spectrum??{};shared=await api('/api/spectrum/shared',{settings:fallback,runtimeSettings:{regex:promptRegex.checked}});promptRegex.checked=shared.settings?.regex!==false;status.textContent='✧ Сохранено';document.dispatchEvent(new Event('starlight:display-rules'))}catch(e){promptRegex.checked=previous;throw e}finally{promptRegex.disabled=false}});

  let gs,ps,cs,auto;const mark=()=>auto?.changed();const all=()=>[...(gs?.enabled()?gs.get():[]),...(ps?.enabled()?ps.get():[]),...(cs?.enabled()?cs.get():[])];
  const testing=el('div'),testerView=tester(testing,all),test=r=>testerView.open(r);
  const saveGlobal=async(rules,enabled,native=nativeSettings(g.native))=>{g=await api('/api/regex/global',{revision:g.revision,rules,enabled,native});changed()};
  const savePreset=async(rules,enabled)=>{if(!p)throw Error('Select a saved preset in Prompt Engine first');const preset=setScriptList(clone(p.preset),rules);preset.extensions={...preset.extensions,starlight_regex_enabled:enabled};p=await api('/api/spectrum/'+p.id,{name:p.name,revision:p.revision,preset});changed()};
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const nativeValues=()=>Object.fromEntries(controls.map(([k,n])=>[k,n.checked]));
  async function doTransfer(fromGlobal,index,move,rules,enabled){
   if(busy)throw Error('Another save is running');busy=true;
   root.inert=true;try{
    await auto.flush();
    if(!p)throw Error('Select a saved preset first');const source=fromGlobal?gs:ps,dest=fromGlobal?ps:gs,sourceSaved=fromGlobal?g.rules:scriptList(p.preset),destSaved=fromGlobal?scriptList(p.preset):g.rules;
    if(JSON.stringify(rules)!==JSON.stringify(sourceSaved)||JSON.stringify(dest.get())!==JSON.stringify(destSaved)||enabled!==(fromGlobal?g.enabled!==false:p.preset.extensions?.starlight_regex_enabled!==false)||dest.enabled()!==(fromGlobal?p.preset.extensions?.starlight_regex_enabled!==false:g.enabled!==false))throw Error('Scripts changed during transfer; try again.');
    const item=clone(rules[index]),target=dest.get();if(!item)throw Error('Rule no longer exists');
    if(!move)item.id=newId();else if(item.id!=null&&target.some(x=>x.id===item.id))throw Error('Destination ID collision; resolve before moving');
    if(!confirm((move?'Move':'Copy')+' '+item.scriptName+'? '+(!move?'Both enabled copies may execute.':'Destination is saved before removing source.')))return;
    validateRules([...target,item]);const writeDest=fromGlobal?savePreset:saveGlobal,writeSource=fromGlobal?saveGlobal:savePreset;
    await writeDest([...target,item],dest.enabled());
    if(move){try{await writeSource(rules.filter((_,i)=>i!==index),enabled)}catch(e){changed();await paint();status.textContent='Destination saved, source retained. Move incomplete: '+e.message;return}}
    changed();await paint();status.textContent=move?'Moved':'Copied';
   }finally{root.inert=false;busy=false}
  }
  const built=el('details','panel-card regex-list');built.open=true;built.append(el('summary','','✧ Native Scripts · Constellations'),el('p','panel-note','Built-in rendering only · independent of imported scripts. Off = plain readable content. Imported display scripts support isolated HTML, SVG and CSS. Active content is not executed.'));root.append(built);
  const flags=nativeSettings(g.native),nativeRows=el('div','native-regex-rows');built.append(nativeRows);
  const examples={header:'<mobile_header location="Winter Garden" time="23:42" weather="Snow" />',stat:'<statblock>Scene state</statblock>\n[CURRENT POSES AND PHYSICAL CONTACT]Standing by the window[/CURRENT POSES AND PHYSICAL CONTACT]',recap:'<en><details><summary>Recap</summary>One remembered event.</details></en>',transition:'[LOCATION CHANGE — Winter Garden]',paper:'<letter>Dear friend,</letter>',dialogue:'She thought *"not today"*. "Good evening," she said.',recapAccents:'<en>[LOCATION CHANGE — Garden] (CORE ITEM: silver key)</en>',reasoning:'<reasoning>Example reasoning text.</reasoning>'};
  const sources={header:[splitMessage,headerFields,headerEffect,headerWeather,headerStarfall,headerGlitch,headerDisplayField],stat:[splitMessage],recap:[splitMessage,recapText],transition:[splitMessage],paper:[splitMessage],dialogue:[speechParts],recapAccents:[recapInlineTokens],reasoning:[splitMessage]};
  const nativeDoc=(k,title,enabled)=>({type:'starlight-native-regex-rule',schema:1,id:k,scriptName:title,enabled,engine:'native-renderer',example:examples[k],sourceFiles:['public/manuscript-core.js','public/manuscript.js'],source:[...sources[k],renderManuscript].map(fn=>({name:fn.name,code:fn.toString()}))});
  const controls=nativeFeatures.map(([k,title])=>{
   const box=el('div','regex-script native-regex-script'),row=el('div','regex-row'),details=el('div','regex-editor native-regex-detail');details.hidden=true;box.dataset.nativeRule=k;box.append(row,details);nativeRows.append(box);
   const toggle=el('input');toggle.type='checkbox';toggle.checked=flags[k];toggle.onchange=mark;toggle.setAttribute('aria-label',title);
   const open=button(title,()=>{details.hidden=!details.hidden;open.setAttribute('aria-expanded',String(!details.hidden));if(!details.hidden&&!details.hasChildNodes())showDetails()},'Open '+title);open.className='regex-name regex-open';open.setAttribute('aria-expanded','false');
   const exportOne=exportIcon('Export '+title,()=>download('native-'+k,nativeDoc(k,title,toggle.checked)));row.append(open,toggle,exportOne);
   function showDetails(){
    details.append(el('p','panel-note','Native renderer · read-only implementation. Enabled state can be imported; source code is never executed from JSON.'));
    const example=field(details,'Example input',examples[k],'textarea');example.readOnly=true;
    const preview=el('div','native-regex-preview');details.append(preview);renderManuscript(preview,{text:examples[k],id:0,chosen:0,role:'assistant'},'story',new Set(),{...flags,[k]:true});
    const source=el('details','native-regex-source');source.append(el('summary','','Implementation · actual parser and renderer'));for(const f of nativeDoc(k,title,toggle.checked).source){source.append(el('h4','',f.name),el('pre','',f.code))}details.append(source,exportIcon('Export JSON',()=>download('native-'+k,nativeDoc(k,title,toggle.checked))));
   }
   return [k,toggle]
  });
  const nativeFile=field(built,'Import native settings','','file');nativeFile.accept='.json,application/json';nativeFile.onchange=safe(async()=>{try{const f=nativeFile.files?.[0];if(!f)return;if(f.size>65536)throw Error('Native settings file too large');const v=JSON.parse(await f.text());if(v.type==='starlight-native-regex-rule'&&v.schema===1&&typeof v.enabled==='boolean'&&controls.some(([k])=>k===v.id)){controls.find(([k])=>k===v.id)[1].checked=v.enabled}else{if(v.type!=='starlight-native-regex'||v.schema!==1||!v.settings||typeof v.settings!=='object'||nativeFeatures.some(([k])=>typeof v.settings[k]!=='boolean'))throw Error('Invalid native settings');for(const [k,n] of controls)n.checked=v.settings[k]}mark()}finally{nativeFile.value=''}});built.append(exportIcon('Export native settings',()=>download('native-regex',{type:'starlight-native-regex',schema:1,settings:nativeValues()})));
  gs=mountScriptList(root,{title:'Global Scripts',rules:g.rules,focusRefs:diagnostic.filter(x=>x.scope==='global'),enabled:g.enabled!==false,onChange:mark,test,transfer:p?{copyLabel:'Copy to current preset',moveLabel:'Move to current preset',run:(...args)=>doTransfer(true,...args)}:null});

  if(p){ps=mountScriptList(root,{title:'Preset Scripts · '+p.name,rules:scriptList(p.preset),focusRefs:diagnostic.filter(x=>x.scope==='preset'),enabled:p.preset.extensions?.starlight_regex_enabled!==false,onChange:mark,test,transfer:{copyLabel:'Copy to global',moveLabel:'Move to global',run:(...args)=>doTransfer(false,...args)}});}else{const empty=el('details','panel-card regex-list');empty.open=true;empty.append(el('summary','','Preset Scripts · '+(story?.assistant?'Assistant mode': 'Built-in preset')+' · 0 scripts'),el('p','panel-note','Select a saved preset in Prompt Engine and save the shared RP settings to show its rules here.'));root.append(empty)}
  if(character){root.append(el('p','panel-note','Character scripts apply only to this character, after global and preset rules. Imported cards require explicit permission.'));cs=mountScriptList(root,{title:'Character Scripts · '+character.name,rules:characterScripts(character),focusRefs:diagnostic.filter(x=>x.scope==='character'),enabled:characterScriptsAllowed(character),onChange:mark,test});}else if(characterError)root.append(el('p','panel-note','Character scripts unavailable: '+characterError));
  const snapshot=()=>({global:{rules:gs.get(),enabled:gs.enabled(),native:nativeValues()},preset:ps?{rules:ps.get(),enabled:ps.enabled()}:null,character:cs?{rules:cs.get(),enabled:cs.enabled()}:null});
  const indicator=el('small','identity-autosave-status regex-autosave-status','✧ Автосохранение');indicator.setAttribute('role','status');selector.append(indicator);
  auto=createIdentityAutosave({snapshot,initial:JSON.stringify(snapshot()),delay:350,write:async value=>{
   const a=value.global,b=value.preset;
   if(!same(a.rules,g.rules)||a.enabled!==(g.enabled!==false)||!same(a.native,nativeSettings(g.native)))await saveGlobal(a.rules,a.enabled,a.native);
   if(b&&(!same(b.rules,scriptList(p.preset))||b.enabled!==(p.preset.extensions?.starlight_regex_enabled!==false)))await savePreset(b.rules,b.enabled);
   const v=value.character;if(v&&character&&(!same(v.rules,characterScripts(character))||v.enabled!==characterScriptsAllowed(character))){validateRules(v.rules);character=await api('/api/identity/'+character.id,{revision:character.revision,payload:setCharacterScripts(character.payload,v.rules),regexAllowed:v.enabled});changed()}
  },onState:(state,error)=>{indicator.dataset.state=state;indicator.textContent=state==='pending'?'✧ Есть изменения':state==='saving'?'✧ Сохраняется…':state==='saved'?'✧ Сохранено':'Не сохранено · '+(error?.message??'Ошибка')}});
  root.starlightDirty=()=>auto.dirty;root.starlightFlush=()=>auto.flush();
  picker.onchange=safe(async()=>{const next=picker.value||null;root.inert=true;try{await auto.flush();viewedPreset=next;await paint()}catch(e){picker.value=presetId??'';throw e}finally{root.inert=false}});
  root.append(button(presetId===activeId?'Test active chain':'Test displayed chain',()=>testerView.all(all)),testing);
   if(story&&!story.assistant){const recentBox=el('section','panel-card');recentBox.append(el('h3','','Ordinary Regex · history'),el('p','panel-note','Ordinary scripts save transformed text once. Display Only and Prompt Only remain projections. Reapply processes up to 40 recent, unprocessed messages using saved active rules; memory-linked messages are protected. Undo restores the previous revision.'));
    const feedback=el('p','panel-note','');feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
    const reapply=button('Reapply Regex · Last 40 messages',async()=>{
     if(busy){feedback.textContent='Another operation is running. Try again.';return}
     if(!confirm('Apply saved ordinary scripts once to up to 40 recent messages? Previously imported messages may already contain changes. Undo is available.'))return;
     busy=true;root.inert=true;reapply.disabled=true;feedback.textContent='Applying ordinary regex…';feedback.setAttribute('role','status');
     try{await auto.flush();const expected=currentStory();if(!expected||expected.id!==story.id)throw Error('Story changed; reopen Regex Studio');
      const result=await reapplyRecentRegex(expected);if(!result)throw Error('No processing result received');
      feedback.textContent=result.processed===0?'✓ No eligible messages · already processed or protected by memory.':'✓ Regex: '+result.changed+' changed / '+result.processed+' processed';changed();
     }catch(e){feedback.setAttribute('role','alert');feedback.textContent='Regex failed: '+e.message}
     finally{root.inert=false;busy=false;reapply.disabled=false}
    });recentBox.append(reapply,feedback);root.append(recentBox)}

  const legacy=el('details','panel-card');legacy.append(el('summary','','Legacy local display rules'));root.append(legacy);mountDisplayRules(legacy);for(const ref of diagnostic.filter(x=>x.scope==='legacy')){const target=[...legacy.querySelectorAll('.legacy-regex-script')].find(x=>Number(x.dataset.regexIndex)===ref.index);if(target){legacy.open=true;target.classList.add('regex-diagnostic-target')}}
  legacy.append(button('Import legacy into globals',safe(async()=>{let old;try{old=JSON.parse(localStorage.getItem('starlight-display-rules-v1')||'[]')}catch{throw Error('Invalid legacy rules')};if(!old.length)throw Error('No legacy rules');await auto.flush();if(!confirm('Copy legacy rules to server globals? Local originals will be retained as a disabled migration backup.'))return;const mapped=old.map(r=>({...sampleRule(),scriptName:r.name,findRegex:'/'+r.pattern+'/'+r.flags,replaceString:r.replacement,disabled:r.enabled===false,markdownOnly:true,promptOnly:false,placement:[1,2]}));root.inert=true;try{await saveGlobal([...g.rules,...mapped],gs.enabled());localStorage.setItem('starlight-display-rules-v1-backup',JSON.stringify(old));localStorage.removeItem('starlight-display-rules-v1');changed();await paint();status.textContent='Legacy rules migrated; local backup retained'}finally{root.inert=false}})));
  finish();
  if(focusPending){focusPending=false;const targets=root.querySelectorAll('.regex-diagnostic-target');status.textContent=targets.length?targets.length+' scripts highlighted · HTML display compatibility':'Referenced scripts are no longer in the active scopes';const target=targets[0];if(target&&!root.closest('[data-panel-pending]'))requestAnimationFrame(()=>{if(target.isConnected)target.scrollIntoView({block:'center',behavior:'instant'})})}
 }
 return safe(paint)();
}
