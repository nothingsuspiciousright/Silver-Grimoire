import {safeReferences} from './provider-options.js';
import {appendImportedMarkup,hasImportedMarkup} from './imported-markup.js';
import {nativeSettings} from './regex-core.js';
import {isSolaDocumentMarkup,splitMessage,markdownBlocks,inlineTokens,displaySpaces,speechParts,recapInlineTokens,headerEffects,headerDisplayField,headerGlitch,legacyInlineTokens,hiddenMemoryBlocks,hasIncompleteFinalRecap} from './manuscript-core.js';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
function markdownInline(host,text,drop,recap=false,depth=0){
 for(const token of (recap?recapInlineTokens(text):inlineTokens(text))){
  const node=token.kind==='text'?host:token.kind==='bracket'?el('span','st-recap-bracket'):el(token.kind);
  if(!recap&&depth<8&&!['text','code'].includes(token.kind)){
   markdownInline(node,token.text,drop,false,depth+1);host.append(node);continue;
  }
  if(drop?.pending&&token.kind!=='code'){
   const m=/\p{L}/u.exec(token.text);
   if(m){node.append(document.createTextNode(token.text.slice(0,m.index)),el('span','drop-cap',m[0]),document.createTextNode(token.text.slice(m.index+m[0].length)));drop.pending=false}
   else node.append(document.createTextNode(token.text));
  }else node.append(document.createTextNode(token.text));
  if(node!==host)host.append(node);
 }
}
function inline(host,text,drop,recap=false,secretPass=false){
 if(!recap&&!secretPass&&text.includes('<<')){let at=0;for(const m of text.matchAll(/<<([^<>\n]+)>>/g)){inline(host,text.slice(at,m.index),drop,false,true);const secret=el('span','corvus-secret',m[1]);secret.tabIndex=0;secret.title='Поднеси свечу, чтобы прочитать';secret.onclick=()=>secret.classList.toggle('revealed');secret.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();secret.classList.toggle('revealed')}};host.append(secret);at=m.index+m[0].length}if(at){inline(host,text.slice(at),drop,false,true);return}}
 const stack=[host];
 // Recap tokens use their own existing quote normalization and chips.
 if(recap){markdownInline(host,text,drop,true);return}
 for(const token of legacyInlineTokens(text)){
  const parent=stack.at(-1);
  if(token.kind==='text'){markdownInline(parent,token.text,drop);continue}
  if(token.kind==='break'){parent.append(el('br'));continue}
  if(token.kind==='close'){if(stack.length>1)stack.pop();continue}
  const node=el(token.name,'legacy-inline');
  for(const [k,v] of Object.entries(token.style))node.style[k]=v;
  parent.append(node);stack.push(node);
 }
}
export function renderDefinitionMarkdown(host,text){host.replaceChildren();markdown(host,String(text??''),null,false,false)}
function markdown(host,text,drop,dialogue=false,recap=false){
 if(text.length>256000){host.append(el('div','large-prose',displaySpaces(text)));return}
 for(const b of markdownBlocks(text)){
  if(b.kind==='rule'){host.append(el('hr','manuscript-rule'));continue}
  if(b.kind==='codeblock'){const pre=el('pre','manuscript-code');pre.append(el('code','',b.text));host.append(pre);continue}
  const n=el(b.kind==='heading'?'h'+b.level:b.kind==='quote'?'blockquote':'p',b.kind==='list'?'manuscript-list':'');
  if(b.kind==='list')n.append(el('span','list-marker',b.marker==='-'||b.marker==='*'?'• ':b.marker+' '));
  if(dialogue&&b.kind==='paragraph'&&!b.text.includes('<<')&&!/<\/?(?:span|br|b|strong|i|em|u|s|del|sub|sup|small|mark|q)\b/i.test(b.text)){
   const parts=speechParts(b.text);
   if(parts.some(p=>p.kind==='speech')){
    for(const part of parts){if(!part.text.trim())continue;const line=el(part.kind==='speech'?'div':'p',part.kind==='speech'?'celestial-whisper':'');inline(line,part.text.trim(),drop);host.append(line)}
    continue;
   }
  }
  if(dialogue&&b.kind==='quote')n.classList.add('celestial-whisper');
  inline(n,b.text,b.kind==='paragraph'?drop:null,recap);host.append(n);
 }
}
const labels={location:'',date:'',time:'',time_of_day:'',weather:'',temperature:'',temp:'',temperature_c:'',temperature_f:'',sensory_palette:'',senses:''};
function details(kind,text,label,rowId,index,folds,accents=true,rich=false){
 const d=el('details','recap manuscript-'+kind),key=rowId+':'+index+':'+kind;
 d.append(el('summary','',label));const content=el('div','fold-content');d.append(content);let rendered=false;
 const renderFold=(host)=>{if(!rich||!appendImportedMarkup(host,text,(dst,s)=>markdown(dst,s,null,false,kind==='recap'&&accents),folds,key))markdown(host,text,null,false,kind==='recap'&&accents)};
 const fill=()=>{if(!rendered){content.replaceChildren();renderFold(content);rendered=true}};
 d.foldSource={text,accents,key,rich};
 d.adoptFold=next=>{const src=next.foldSource;if(!src||src.key!==key)return false;if(text!==src.text||accents!==src.accents||rich!==src.rich){text=src.text;accents=src.accents;rich=src.rich;d.foldSource={...src};if(d.open){const fresh=el('div','fold-content');renderFold(fresh);reconcileStream(content,fresh);rendered=true}else rendered=false}return true};
 d.open=folds.has(key);if(d.open)fill();d.addEventListener('toggle',()=>{if(d.open){folds.add(key);if(folds.size>2000)folds.delete(folds.values().next().value);fill()}else folds.delete(key)});return d;
}
// A reader-only disclosure, deliberately separate from the delivered-memory
// constellation and from all prose/recap rendering and copy projections.
function memoryEnding(blocks,row,folds){
 const d=el('details','manuscript-memory-ending'),key=row.id+':'+row.chosen+':memory-ending';
 const summary=el('summary','memory-ending-star','✧');
 summary.title='Скрытые аннотации памяти';summary.setAttribute('aria-label',summary.title);
 const panel=el('div','memory-ending-panel');
 d.append(summary,panel);
 const fill=()=>{
  if(!d.open){panel.replaceChildren();return}
  if(panel.childElementCount)return;
  for(const block of blocks){
   const section=el('section','memory-ending-section');
   section.append(el('div','memory-ending-label',block.kind),el('pre','memory-ending-source',block.text));
   panel.append(section);
  }
 };
 d.open=folds.has(key);fill();
 d.addEventListener('toggle',()=>{
  if(d.open){folds.add(key);if(folds.size>2000)folds.delete(folds.values().next().value)}else folds.delete(key);
  fill();
 });
 return d;
}
export function renderManuscript(article,row,mode,folds,config){
 const native=nativeSettings(config);
 const body=el('div','body');if(mode==='raw'){body.textContent=String(row.text??'');article.append(body);return}
 if(row.assistant){markdown(body,row.text,null,false);article.append(body);return}
 // Book mode hides metadata, not safely rendered in-story documents.
 const rich=row.richProjection===true;
 const documentMarkup=text=>/<(?:details|section|article|div)\b[^>]*(?:\bdata-sola-document\s*=\s*['"](?:letter|note|diary|display)['"]|\bclass\s*=\s*['"][^'"]*\bsola-doc-card\b)/i.test(text);
 const memoryBlocks=mode!=='book'&&row.role==='assistant'&&!row.temporary?hiddenMemoryBlocks(row.sourceText??row.text):[];
 let memoryAdded=false;const appendMemory=()=>{if(!memoryAdded&&memoryBlocks.length){article.append(memoryEnding(memoryBlocks,row,folds));memoryAdded=true}};
 const {parts,large}=splitMessage(row.text,0,row.temporary===true&&!row.failure,rich,row.role==='user'),drop={pending:row.id===0&&row.role!=='system'&&document.body.dataset.drop!=='off'};
 const lastNarrative=parts.findLastIndex(p=>['prose','transition','paper'].includes(p.kind));
 const regularAnchor=parts.findIndex((p,i)=>i>lastNarrative&&(p.kind==='stat'||p.kind==='recap'));
 // Imported display regexes may strip the recap's opening tag. The raw
 // final envelope still proves that trailing text is not later narrative.
 const incompleteAnchor=regularAnchor<0&&memoryBlocks.length&&hasIncompleteFinalRecap(row.sourceText??row.text)?parts.findLastIndex(p=>p.kind==='stat'):-1;
 const memoryAnchor=regularAnchor>=0?regularAnchor:incompleteAnchor;
 // Keep .body restricted to narrative for legacy tests/selection. Put metadata beside it,
 // preserving ordering for transitions and in-story paper elements.
 let prose=body,added=false;function attach(){if(!prose.isConnected&&!article.contains(prose)){article.append(prose);added=true}}
 const renderPart=(host,text,index,d=null,dialogue=false)=>{
  if((rich||documentMarkup(text)||parts[index]?.imported)&&appendImportedMarkup(host,text,(dst,s)=>markdown(dst,s,d,dialogue),folds,row.id+':'+row.chosen+':'+index))return false;
  markdown(host,text,d,dialogue);return true;
 };
 let proseOrdinal=0;
 if(row.reasoning&&mode!=='book'){if(native.reasoning)article.append(details('reasoning',row.reasoning,"ORACLE'S REVERIE",row.id+':'+row.chosen,'extra',folds));else article.append(el('div','native-plain manuscript-reasoning',row.reasoning))}
 for(const [i,p] of parts.entries()){
  if(p.kind==='prose'){
   attach();const ordinal=proseOrdinal++,before=prose.childElementCount;
   if(renderPart(prose,p.text,i,drop,native.dialogue&&['assistant','user'].includes(row.role))){
    // Ephemeral render provenance, never imported from story markup. A
    // cross-block selection must belong to this exact native prose part.
    [...prose.children].slice(before).forEach((child,unit)=>{child.eraseProjection={ordinal,unit}});
   }
   continue;
  }
  if(p.kind==='transition'&&!native.transition){attach();prose.append(el('p','native-plain','['+p.text+']'));continue}
  if(p.kind==='transition'){attach();const divider=el('div','scene-transition'),label=el('span','scene-transition-label'),copy=el('span','scene-transition-copy'),at=p.text.indexOf(' · ');if(at>=0){copy.append(el('span','scene-transition-type',p.text.slice(0,at)),document.createTextNode(' · '+p.text.slice(at+3)))}else copy.textContent=p.text;label.append(copy);divider.append(label);divider.classList.toggle('scene-end',/\bEND$/i.test(p.text));prose.append(divider);continue}
  // An imported document already owns its title, frame and fold. Do not
  // print the transport marker or add a redundant native paper wrapper.
  if(p.kind==='paper'&&(p.imported||isSolaDocumentMarkup(p.text))){attach();renderPart(prose,p.text,i);continue}
  if(p.kind==='paper'&&!native.paper){attach();prose.append(el('p','native-plain',p.label));renderPart(prose,p.text,i);continue}
  if(p.kind==='paper'){attach();const isNote=/^NOTE(?: · |$)/i.test(p.label);const paper=el('section','manuscript-paper'+(isNote?' manuscript-note':''));paper.append(el('div','paper-title',isNote?'✧ '+p.label.replace(/^NOTE/i,'ЗАПИСКА')+' ✧':'✧ '+p.label));if(p.fields){
   paper.classList.add('manuscript-signed-paper');
   if(p.fields.date)paper.append(el('div','paper-date',p.fields.date));
   const writing=el('div','paper-writing');renderPart(writing,p.fields.body,i);paper.append(writing);
   const footer=el('footer','paper-footer');
   if(p.fields.place)footer.append(el('div','paper-place',p.fields.place));
   footer.append(el('div','paper-signature',p.fields.signature));paper.append(footer);
  }else renderPart(paper,p.text,i);
  if(isNote){const last=paper.lastElementChild;if(last?.tagName==='P'&&/^[—–]\s*[^\n]{1,80}$/.test(last.textContent.trim()))last.classList.add('note-signature');const ornament=el('div','note-ornament','❦');ornament.setAttribute('aria-hidden','true');paper.append(ornament)}prose.append(paper);continue}
  if(mode==='book')continue;
  if(i===memoryAnchor)appendMemory();
  const feature=p.kind==='stat'?'stat':p.kind;
  if(native[feature]===false){article.append(el('div','native-plain'+(p.kind==='reasoning'?' manuscript-reasoning':''),p.kind==='header'?p.fields.map(([k,v])=>k+': '+v).join('\n'):(p.label?p.label+'\n':'')+p.text));if(added)prose=el('div','body manuscript-continuation');continue}
  if(p.kind==='header'){
   const effects=headerEffects(p.fields);const h=el('div','scene-header manuscript-header'+(effects[0]?' header-weather-'+effects[0]:'')+(effects[1]?' header-atmosphere-'+effects[1]:''));if(headerGlitch(p.fields))h.classList.add('header-glitch');h.append(el('span','','✦'));
   for(const [k,v] of p.fields){const line=el(k==='location'?'strong':'small','header-field');line.textContent=headerDisplayField(k,v);h.append(line)}article.append(h);
  }else if(p.kind==='stat'){const box=el('section','mini-stat manuscript-stat');box.append(el('div','stat-label','✧ '+p.label));renderPart(box,p.text,i);article.append(box)}
  else if(p.kind==='recap'||p.kind==='reasoning')article.append(details(p.kind,p.text,p.kind==='recap'?(p.incomplete?'RECAP · НЕ ЗАВЕРШЁН':'RECAP'):"ORACLE'S REVERIE",row.id+':'+row.chosen,i,folds,native.recapAccents,rich));
  if(added)prose=el('div','body manuscript-continuation');
 }
 if(!added){article.append(body)}
 appendMemory();
 if(large)article.append(el('div','muted','Очень длинное сообщение · упрощённый рендеринг'));
 if(mode!=='book'&&row.role==='assistant'){const refs=safeReferences(row.references);if(refs.length){const d=el('details','recap celestial-references');d.append(el('summary','','✧ Celestial References · '+refs.length));const list=el('div','fold-content');for(const r of refs){const link=el('a','celestial-reference',r.title||new URL(r.url).hostname);link.href=r.url;link.target='_blank';link.rel='noopener noreferrer';list.append(link)}d.append(list);article.append(d)}}
}

export function reconcileStream(host,next,{final=false}={}){
 const motion=!final&&document.body.dataset.motion!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
 function sync(a,b){
  if(a.nodeType!==b.nodeType||a.nodeName!==b.nodeName){a.replaceWith(b);return}
  if(a.nodeType===3){if(a.data!==b.data)a.data=b.data;return}
  a.eraseProjection=b.eraseProjection;
  if(a.shadowRoot||b.shadowRoot){a.replaceWith(b);return}
  if(a.className!==b.className||a.classList?.contains('legacy-inline')&&a.getAttribute('style')!==b.getAttribute('style')){a.replaceWith(b);return}
  if(a.tagName==='DETAILS'&&b.foldSource){
   // The saved row must own its real fold key and listener, not the temporary one.
   if(!final&&a.adoptFold?.(b))return;
   b.open=a.open;a.replaceWith(b);return;
  }
  // The weather renderer owns its layer independently of streamed text.
  // Reconcile header fields, not the live canvas/particle subtree.
  const children=[...a.childNodes].filter(x=>!a.classList?.contains('manuscript-header')||!x.classList?.contains('original-weather-layer')&&!x.classList?.contains('weather-stillframe')),incoming=[...b.childNodes];
  if(incoming.every(x=>x.nodeType===3)&&children.every(x=>x.nodeType===3||x.classList?.contains('stream-ink'))){
   const value=b.textContent,old=a.textContent;if(value===old)return;
   if(value.startsWith(old)&&motion&&!a.closest('summary,code,pre,.drop-cap')){
    const tail=el('span','stream-ink',value.slice(old.length));a.append(tail);
    let timer;const settle=()=>{clearTimeout(timer);if(tail.isConnected){tail.replaceWith(document.createTextNode(tail.textContent));a.normalize()}};
    tail.addEventListener('animationend',settle,{once:true});timer=setTimeout(settle,350);return;
   }
   a.textContent=value;return
  }
  for(let i=0;i<incoming.length;i++){if(children[i])sync(children[i],incoming[i]);else a.append(incoming[i])}
  for(let i=incoming.length;i<children.length;i++)children[i].remove();
 }
 sync(host,next);
}
