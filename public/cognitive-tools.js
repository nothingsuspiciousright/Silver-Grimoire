// Explicit story-scoped opt-in, off by default.
const key=story=>'starlight-cognitive-tools:'+story;
export function cognitiveEnabled(story){try{return typeof story==='string'&&localStorage.getItem(key(story))==='on'}catch{return false}}
export function mountCognitiveTools(parent,currentStory){
 const root=document.createElement('details'),summary=document.createElement('summary'),label=document.createElement('label'),toggle=document.createElement('input'),note=document.createElement('p'),status=document.createElement('p');
 root.className='panel-card';summary.textContent='✧ Cognitive Tools · Function Calling';toggle.type='checkbox';label.append(toggle,document.createTextNode(' Разрешить инструменты в текущем чате'));note.className=status.className='panel-note';
 note.textContent='Модель может читать метаданные истории и искать по включённым документам. Без изменения чата, файлов и сети. Пока только OpenAI-compatible без streaming, media и web search; требуется 8192 свободных токенов. Возможен один дополнительный запрос к модели.';
 let story=null;
 const refresh=()=>{const s=currentStory();story=s&&!s.assistant?s.id:null;toggle.disabled=!story;toggle.checked=cognitiveEnabled(story);status.textContent=story?'Настройка для чата: '+(s.title??''):'Открой RP-историю'};
 root.ontoggle=()=>{if(root.open)refresh()};
 toggle.onchange=()=>{if(!story||currentStory()?.id!==story){refresh();return}try{if(toggle.checked)localStorage.setItem(key(story),'on');else localStorage.removeItem(key(story));status.textContent=toggle.checked?'Включено для текущего чата':'Выключено'}catch{refresh();status.textContent='Не удалось сохранить настройку'}};
 root.append(summary,label,note,status);parent.append(root);refresh();
}
