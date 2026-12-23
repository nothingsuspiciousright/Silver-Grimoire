// A small, local editor aid. No HTML from scripts is inserted into the DOM.
export function scriptTokens(source){
 const re=/(\{\{[\s\S]*?\}\}|\{:|:\}|\|\||\||\/[a-zA-Z][\w-]*|"(?:\\.|[^"\\])*")/g;
 const out=[];let pos=0;
 for(const m of source.matchAll(re)){if(m.index>pos)out.push({kind:'plain',text:source.slice(pos,m.index)});const s=m[0];out.push({kind:s.startsWith('{{')?'macro':s.startsWith('/')?'command':s.startsWith('"')?'string':'delimiter',text:s});pos=m.index+s.length}
 if(pos<source.length)out.push({kind:'plain',text:source.slice(pos)});return out;
}
export function bindScriptEditor(area,host,loadCommands){
 const preview=document.createElement('pre'),menu=document.createElement('div'),refresh=document.createElement('button');
 preview.className='panel-note';preview.style.whiteSpace='pre-wrap';preview.style.overflowWrap='anywhere';preview.style.maxHeight='12rem';preview.style.overflow='auto';
 menu.className='backup-controls';refresh.type='button';refresh.textContent='Подсказки команд';host.append(refresh,menu,preview);
 let commands=[],loading=false;
 function paint(){
  preview.replaceChildren();for(const t of scriptTokens(area.value)){const n=document.createElement('span');n.textContent=t.text;if(t.kind==='command')n.style.color='#a78bfa';else if(t.kind==='macro')n.style.color='#61b9b0';else if(t.kind==='delimiter')n.style.color='#d8ab66';else if(t.kind==='string')n.style.color='#a5b985';preview.append(n)}
  menu.replaceChildren();const end=area.selectionStart??area.value.length,m=/(?:^|[|\n])\s*\/([\w-]*)$/.exec(area.value.slice(0,end));if(!m)return;
  for(const name of commands.filter(x=>x.startsWith(m[1])).slice(0,8)){const b=document.createElement('button');b.type='button';b.textContent='/'+name;b.onclick=()=>{area.setRangeText(name+' ',end-m[1].length,end,'end');area.focus();paint()};menu.append(b)}
 }
 refresh.onclick=async()=>{if(loading)return;loading=true;refresh.disabled=true;try{const v=await loadCommands();commands=v.commands;refresh.textContent='Подсказки · '+commands.length;paint()}catch(e){refresh.textContent='Подсказки недоступны'}finally{loading=false;refresh.disabled=false}};
 area.addEventListener('input',paint);area.addEventListener('click',paint);area.addEventListener('keyup',paint);paint();
}
