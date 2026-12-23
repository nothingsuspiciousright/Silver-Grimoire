// Display-only rich HTML. Parse in an inert template, reconstruct allowlisted
// elements, and scope CSS inside a paint-contained shadow tree. Never adopt
// imported nodes, execute scripts or load imported resource URLs.
const htmlTags=new Set('div span p br hr section article header footer aside details summary strong b em i u s del sub sup small mark q blockquote pre code ul ol li dl dt dd table thead tbody tfoot tr th td caption h1 h2 h3 h4 h5 h6 font figure figcaption'.split(' '));
const svgTags=new Set('svg g path circle ellipse rect line polyline polygon text tspan defs linearGradient radialGradient stop'.toLowerCase().split(' '));
const dropTags=new Set('script iframe frame frameset object embed applet link meta base form input button textarea select option audio video source track img image use foreignobject animate set filter'.split(' '));
const svgNS='http://www.w3.org/2000/svg';
const svgAttrs=new Set('viewBox preserveAspectRatio d cx cy r rx ry x y x1 x2 y1 y2 width height points transform fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-miterlimit opacity offset stop-color stop-opacity text-anchor dominant-baseline font-size'.split(' ').map(x=>x.toLowerCase()));
const props=/^(?:--(?:sola-[\w-]+|shadowWidth)|(?:min-|max-)?(?:width|height)|(?:margin|padding)(?:-(?:top|bottom|left|right|inline|block|inline-start|inline-end|block-start|block-end))?|border(?:-(?:top|bottom|left|right|color|width|style|radius|top-left-radius|top-right-radius|bottom-left-radius|bottom-right-radius|top-color|bottom-color|left-color|right-color|top-width|bottom-width|left-width|right-width|top-style|bottom-style|left-style|right-style))?|background(?:-(?:color|image|size|position|repeat|clip|origin))?|color|display|position|top|right|bottom|left|inset|box-sizing|box-shadow|text-shadow|opacity|font(?:-(?:family|size|weight|style|variant|stretch))?|line-height|letter-spacing|word-spacing|white-space|overflow(?:-[xy]|-wrap)?|word-break|text-(?:align|transform|decoration|decoration-color|decoration-style|overflow|indent)|vertical-align|(?:align|justify)-(?:items|content|self)|flex(?:-(?:direction|wrap|grow|shrink|basis|flow))?|gap|row-gap|column-gap|grid(?:-(?:template-columns|template-rows|column|row|auto-flow))?|aspect-ratio|transform(?:-origin)?|transition(?:-(?:property|duration|delay|timing-function))?|animation(?:-(?:name|duration|delay|timing-function|iteration-count|direction|fill-mode|play-state))?|list-style(?:-type|-position)?|cursor|user-select|scrollbar-(?:width|color)|fill|stroke(?:-(?:width|linecap|linejoin|opacity|dasharray|dashoffset))?|content|outline(?:-(?:color|style|width|offset))?|filter|container-(?:type|name)|z-index|-webkit-(?:background-clip|text-fill-color|line-clamp|box-orient))$/;
const badValue=/(?:\\|[<>@;]|\b(?:url|src|image-set|image|paint|element|attr|expression|cross-fade)\s*\(|-webkit-image-set\s*\()/i;
function safeValue(v){return typeof v==='string'&&v.length<=8192&&!badValue.test(v)&&!/\bvar\s*\(\s*--(?!sola-|shadowWidth\b)/i.test(v)}
function cleanDeclarations(source,dest){
 for(let i=0;i<source.length;i++){
  const k=source.item(i),v=source.getPropertyValue(k).trim();
  if(!props.test(k)||!safeValue(v))continue;
  if(k==='position'&&!['relative','absolute','static'].includes(v))continue;
  if(k==='cursor'&&!/^(?:default|auto|pointer|text|help|crosshair|grab|grabbing|zoom-in|zoom-out|not-allowed)$/.test(v))continue;
  if(k==='filter'&&!/^(?:none|(?:(?:blur|brightness|contrast|grayscale|hue-rotate|invert|opacity|saturate|sepia|drop-shadow)\([^)]*\)\s*)+)$/i.test(v))continue;
  dest.setProperty(k,v,source.getPropertyPriority(k));
 }
}
function declarations(source){const tmp=document.createElement('span').style;cleanDeclarations(source,tmp);return tmp.cssText}
function cleanSheet(raw){
 if(typeof raw!=='string'||raw.length>120000||typeof CSSStyleSheet!=='function')return '';
 try{
  const sheet=new CSSStyleSheet();sheet.replaceSync(raw);
  let count=0;
  const visit=(rules,depth=0)=>{if(depth>5)return '';let out='';
   for(const r of rules){if(++count>1000)break;
    if(r.type===1){const sel=r.selectorText;if(!sel||sel.length>2000||/\\|:host|::slotted|::part|:root/i.test(sel))continue;const d=declarations(r.style);if(d)out+=sel+'{'+d+'}';}
    else if(r.type===7){if(!/^[a-zA-Z_][\w-]{0,100}$/.test(r.name))continue;const steps=[...r.cssRules].map(k=>/^[\d.% ,]+$|^(?:from|to)$/i.test(k.keyText)?k.keyText+'{'+declarations(k.style)+'}':'').join('');out+='@keyframes '+r.name+'{'+steps+'}';}
    else if(r.cssRules){const head=r.cssText.slice(0,r.cssText.indexOf('{')).trim();if(/^@(?:media|supports|container)\s/i.test(head)&&head.length<1000&&!badValue.test(head))out+=head+'{'+visit(r.cssRules,depth+1)+'}';}
   }return out;
  };return visit(sheet.cssRules);
 }catch{return ''}
}
export function hasImportedMarkup(text){return /<(?:div|section|article|details|summary|svg|style|table|font|span|figure|header|footer|aside|ul|ol|blockquote|h[1-6])(?=[\s/>])/i.test(text)}
export function appendImportedMarkup(host,text,renderPlain,folds,foldKey=''){
 if(!hasImportedMarkup(text)||text.length>1000000)return false;
 const template=document.createElement('template');template.innerHTML=text;
 const box=document.createElement('div');box.className='imported-markup';box.style.cssText='display:block;max-width:100%;min-width:0;contain:paint;isolation:isolate;overflow-wrap:anywhere;';
 const shadow=box.attachShadow({mode:'open'}),body=document.createElement('div');body.className='imported-content';
 const base=document.createElement('style');base.textContent=':host{display:block;max-width:100%;min-width:0} .imported-content{min-width:0;max-width:100%;overflow-wrap:anywhere} .imported-content svg{max-width:100%;vertical-align:middle} details>summary{cursor:pointer} pre{white-space:pre-wrap} table{max-width:100%}';shadow.append(base,body);
 let nodes=0,detail=0,styles=0;
 function copy(src,dst,depth=0,top=false){
  if(++nodes>16000||depth>64)return;
  if(src.nodeType===3){
   if(top&&renderPlain&&src.data.trim()){
    // Native manuscript markup must remain in light DOM so the application's
    // dialogue, typography and selection styles still apply. A named slot
    // preserves its position among the isolated imported cards.
    const name='native-prose-'+nodes,plain=document.createElement('div'),slot=document.createElement('slot');
    plain.slot=name;plain.style.display='contents';slot.name=name;
    renderPlain(plain,src.data);box.append(plain);dst.append(slot);
   }else dst.append(document.createTextNode(src.data));
   return;
  }
  if(src.nodeType!==1)return;
  const name=src.localName.toLowerCase();
  if(name==='style'){if(++styles<=100){const css=cleanSheet(src.textContent);if(css){const n=document.createElement('style');n.textContent=css;shadow.append(n)}}return}
  if(dropTags.has(name))return;
  const svg=src.namespaceURI===svgNS;
  if(!(svg?svgTags:htmlTags).has(name)){for(const child of src.childNodes)copy(child,dst,depth+1,top);return}
  const n=svg?document.createElementNS(svgNS,src.localName):document.createElement(name);
  for(const a of src.attributes){
   const key=a.name.toLowerCase(),v=a.value;if(v.length>8192)continue;
   if(key==='class'&&/^[\w\s-]{0,2000}$/.test(v))n.setAttribute('class',v);
   else if(/^(?:aria-[\w-]+|data-[\w-]+|title|role)$/.test(key))n.setAttribute(key,v);
   else if(key==='open'&&name==='details')n.open=true;
   else if(key==='tabindex'&&v==='0')n.tabIndex=0;
   else if(key==='style'){cleanDeclarations(src.style,n.style);}
   else if(name==='font'&&key==='color'&&safeValue(v))n.style.color=v;
   else if(svg&&svgAttrs.has(key)&&safeValue(v))n.setAttribute(a.name,v);
   else if(['colspan','rowspan'].includes(key)&&/^[1-9]\d?$/.test(v))n.setAttribute(key,v);
  }
  if(name==='details'&&folds){const k=foldKey+':html:'+detail++;if(folds.has(k))n.open=true;n.addEventListener('toggle',()=>{if(n.open){folds.add(k);if(folds.size>2000)folds.delete(folds.values().next().value)}else folds.delete(k)})}
  for(const child of src.childNodes)copy(child,n,depth+1);
  dst.append(n);
 }
 for(const child of template.content.childNodes)copy(child,body,0,true);
 host.append(box);return true;
}
