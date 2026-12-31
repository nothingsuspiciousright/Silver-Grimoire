import {postTokenTexts} from './reader-token-counts.js';
import {readingText} from './manuscript-core.js';
import {safeReferences} from './provider-options.js';
export function prefixHeights(heights){const p=new Float64Array(heights.length+1);for(let i=0;i<heights.length;i++)p[i+1]=p[i]+heights[i];return p}

// Fenwick index for measured row heights. Full build O(n), point changes and
// offset lookup O(log n), with the same boundary semantics as a dense prefix.
export class HeightIndex{
 constructor(heights){
  this.length=heights.length+1;this.tree=new Float64Array(this.length);
  for(let i=1;i<this.length;i++){this.tree[i]+=heights[i-1];const parent=i+(i&-i);if(parent<this.length)this.tree[parent]+=this.tree[i]}
  this.topBit=1;while(this.topBit*2<this.length)this.topBit*=2;
 }
 at(i){let sum=0;for(let j=i;j>0;j-=j&-j)sum+=this.tree[j];return sum}
 add(id,delta){if(!Number.isInteger(id)||id<0||id>=this.length-1||!Number.isFinite(delta))throw Error('Invalid height update');for(let j=id+1;j<this.length;j+=j&-j)this.tree[j]+=delta}
 rowAt(y){let i=0,sum=0;for(let bit=this.topBit;bit;bit>>=1){const j=i+bit;if(j<this.length&&sum+this.tree[j]<=y){i=j;sum+=this.tree[j]}}return Math.max(0,Math.min(this.length-2,i))}
}
export function rowAt(prefix,y){if(prefix.length<=1)return 0;if(prefix instanceof HeightIndex)return prefix.rowAt(y);let l=0,r=prefix.length-1;while(l+1<r){const m=(l+r)>>>1;if(prefix[m]<=y)l=m;else r=m}return l}

// Visible rows take precedence over overscan. The cap is soft only if the
// physical viewport itself contains more rows than the ordinary budget.
export function windowFor(prefix,top,viewport,overscan=900,cap=40){
 const n=prefix.length-1;if(n<=0)return [0,0];
 const first=rowAt(prefix,Math.max(0,top)),last=Math.min(n,rowAt(prefix,Math.max(top,top+viewport-1))+1);
 const limit=Math.max(cap,last-first);
 const beforePixels=typeof overscan==='object'?overscan.before:overscan,afterPixels=typeof overscan==='object'?overscan.after:overscan;
 let start=rowAt(prefix,Math.max(0,top-beforePixels));
 let end=Math.min(n,rowAt(prefix,top+viewport+afterPixels)+1);
 if(end-start>limit){const room=limit-(last-first),before=Math.min(first-start,Math.floor(room*(beforePixels>afterPixels?.75:beforePixels<afterPixels?.25:.5)));start=first-before;end=Math.min(n,start+limit);start=Math.max(0,Math.min(start,end-limit))}
 return [start,end];
}

// Keep physical scroll height far below browser coordinate limits.
// Logical positions remain in the full prefix-height coordinate space.
export function scrollSegment(prefix,viewport,top,previousOrigin=0,limit=2000000,minTop=0){
 const n=prefix.length-1,view=Math.max(1,viewport);
 // The last row need not align at the top. Never manufacture scrollable space after it.
 const total=n?prefix.at(n):0,minimum=Math.max(0,Math.min(total,Math.round(Number(minTop)||0)));
 const maxTop=Math.max(minimum,total-view);
 const span=Math.min(maxTop-minimum,limit),maxOrigin=maxTop-span;
 const y=Math.max(minimum,Math.min(maxTop,Number(top)||0));
 let origin=Math.max(minimum,Math.min(maxOrigin,Math.round(previousOrigin)||0));
 const margin=Math.min(100000,span/4);
 if(y<origin||y>origin+span||(origin>minimum&&y-origin<margin)||(origin<maxOrigin&&origin+span-y<margin)){
  origin=Math.max(minimum,Math.min(maxOrigin,Math.round(y-span/2)));
 }
 return {origin,local:y-origin,top:y,span,height:span+view,maxTop,segmented:maxOrigin>minimum};
}

export function storyText(text,mode){const raw=String(text??"");if(mode==="raw")return raw;const s=readingText(raw);const ru=[...s.matchAll(/<ru(?:\s[^>]*)?>([\s\S]*?)<\/ru>/gi)];return (ru.length?ru.map(x=>x[1]).join("\n\n"):s.replace(/<en(?:\s[^>]*)?>[\s\S]*?<\/en>/gi,"").replace(/<mobile_header\b[^>]*\/>/gi,"")).trim()}

function timing(source){
 const ms=source?.extra?.generation_ms;
 if(typeof ms==='number'&&Number.isFinite(ms)&&ms>=0)return ms;
 const timestamp=v=>typeof v==='number'?v:typeof v==='string'&&v.trim()?Date.parse(v):NaN;
 const a=timestamp(source?.gen_started),b=timestamp(source?.gen_finished);
 return Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>=a?b-a:null;
}
export function messageMeta(m,chosen,overridden,text){
 const info=m.swipe_info?.[chosen],extra=overridden?(info?.extra||{}):{...(m.extra||{}),...(info?.extra||{})};
 const model=typeof extra.model==='string'?extra.model.slice(0,160):'';
 const {recap}=postTokenTexts(text);
 const estimate=s=>Math.ceil(s.length/3.5);
 const generationMs=m.is_user||m.is_system?null:timing(info)??(overridden?null:timing(m));
 const p=extra.generation_preset;const generationPreset=!m.is_user&&!m.is_system&&p&&typeof p.name==='string'&&p.name.trim()?{name:p.name.slice(0,200),revision:Number.isSafeInteger(p.revision)&&p.revision>=0?p.revision:null,mode:extra.generation_mode==='continue'?'continue':null}:null;
 const gi=extra.generation_identity;const short=v=>typeof v==='string'?v.slice(0,200):null;const generationIdentity=generationPreset&&gi&&typeof gi==='object'?{persona:short(gi.persona),facet:short(gi.facet),user:short(gi.user)}:null;
 const connectionProfile=info?.extra?info.extra.generation_connection_profile:overridden?null:m.extra?.generation_connection_profile;
 const generationConnectionProfile=!m.is_user&&!m.is_system&&typeof connectionProfile==='string'&&connectionProfile.trim()?connectionProfile.slice(0,160):null;
 const usage={};for(const key of ['prompt_tokens','completion_tokens','total_tokens','cached_tokens','cache_creation_tokens','reasoning_tokens','tool_input_tokens'])if(Number.isSafeInteger(extra.usage?.[key])&&extra.usage[key]>=0)usage[key]=extra.usage[key];
 return {model,impersonateEdited:m.is_user===true&&extra.generation_mode==='impersonate'&&extra.impersonate_edited===true,impersonate:m.is_user===true&&extra.generation_mode==='impersonate',generationMs,generationPreset,generationIdentity,generationConnectionProfile,usage,finishReason:typeof extra.finish_reason==='string'?extra.finish_reason.slice(0,100):null,auditId:typeof extra.audit_id==='string'?extra.audit_id.slice(0,100):null,tokenLabel:'≈'+estimate(text)+'t'+(recap?' (recap: ≈'+estimate(recap)+'t)':'')};
}
// Temporary prose-test provenance: clipboard only, never story text or context.
export function diagnosticCopy(row){
 const value=row.text,p=row.generationPreset;if(!p||row.role!=='assistant')return value;
 const name=p.name.replace(/[\r\n\x00-\x1f\x7f]/g,' ').trim();
 const i=row.generationIdentity,clean=v=>String(v??'').replace(/[\r\n\x00-\x1f\x7f]/g,' ').trim();
 const identity=i?' · Persona: '+(clean(i.persona)||'None')+' · Facet: '+(clean(i.facet)||(i.persona?'Original':'None'))+' · Compiler user: '+(clean(i.user)||'Unknown'):'';
 return value+'\n\n[Starlight · '+(p.mode==='continue'?'Continuation preset':'Preset')+': '+name+(p.revision!==null?' · rev '+p.revision:'')+identity+(clean(row.generationConnectionProfile)?' · Connection profile: '+clean(row.generationConnectionProfile):'')+']';
}
export function parseMessage(raw,id,variant){const m=JSON.parse(raw.replace(/^\uFEFF/,''));if(!m||typeof m!=="object"||Array.isArray(m)||typeof m.mes!=="string")throw Error("Invalid message "+(id+1));const swipes=Array.isArray(m.swipes)?m.swipes:[];const overridden=Number.isInteger(variant)&&typeof swipes[variant]==='string'&&!(variant===(Number.isInteger(m.swipe_id)?m.swipe_id:0)&&swipes[variant]===m.mes);const chosen=overridden?variant:Number.isInteger(m.swipe_id)?m.swipe_id:0;const text=overridden?swipes[chosen]:String(m.mes??'');return {...messageMeta(m,chosen,overridden,text),references:safeReferences(overridden?m.swipe_info?.[chosen]?.extra?.references:m.swipe_info?.[chosen]?.extra?.references??m.extra?.references),assistantWelcome:m.extra?.assistant_welcome===true,id,name:String(m.name??(m.is_user?"You":"Narrator")),role:m.is_user?"user":m.is_system?"system":"assistant",date:String((overridden?m.swipe_info?.[chosen]?.send_date:m.send_date)??''),text:overridden?swipes[chosen]:String(m.mes??""),reasoning:typeof m.swipe_info?.[chosen]?.extra?.reasoning==='string'?m.swipe_info[chosen].extra.reasoning:!overridden&&typeof m.extra?.reasoning==='string'?m.extra.reasoning:'',swipes,chosen}}

export function trimCache(cache,keep,maxRows=96,maxBytes=16*1024*1024){
 const cost=r=>2*(r.text.length+r.name.length+r.date.length+(r.reasoning?.length||0)+(r.displayText?.length||0)+(r.model?.length||0)+(r.tokenLabel?.length||0)+(r.references??[]).reduce((n,x)=>n+x.url.length+x.title.length,0))+256;
 let bytes=0;for(const row of cache.values())bytes+=cost(row);
 for(const [id,row] of cache){if(cache.size<=maxRows&&bytes<=maxBytes)break;if(keep.has(id))continue;bytes-=cost(row);cache.delete(id)}
 return bytes;
}
export function captureAnchor(prefix,top){const id=rowAt(prefix,top);return {id,offset:Math.max(0,top-(prefix.at(id)||0))}}
// When an unmeasured row is entering from above, keep a nearby already
// measured page at its previous screen coordinate, rather than anchoring
// into a guessed 520px row that may grow or shrink dramatically.
export function measurementAnchor(prefix,top,viewport,measured,mounted,updates,upward=false){
 const ordinary=captureAnchor(prefix,top);
 if(!upward||measured.has(ordinary.id)&&(!updates.has(ordinary.id)||ordinary.offset<updates.get(ordinary.id)))return {...ordinary,signed:false};
 const next=[...mounted].filter(id=>id>ordinary.id&&measured.has(id)&&prefix.at(id)-top<=viewport+900).sort((a,b)=>a-b)[0];
 return next===undefined?{...ordinary,signed:false}:{id:next,offset:top-prefix.at(next),signed:true};
}
export function measuredAnchorTop(prefix,a){return a.signed?prefix.at(a.id)+a.offset:anchorTop(prefix,a)}
export function anchorTop(prefix,a){if(prefix.length<=1)return 0;const id=Math.max(0,Math.min(prefix.length-2,Math.trunc(a.id)||0));return prefix.at(id)+Math.min(Math.max(0,Number(a.offset)||0),Math.max(0,prefix.at(id+1)-prefix.at(id)-1))}

export function readerRow(raw,id,variant){
 const parsed=parseMessage(raw,id,variant),valid=parsed.swipes.flatMap((s,i)=>typeof s==='string'?[i]:[]);
 const {swipes,...rest}=parsed;if(!valid.includes(rest.chosen)&&valid.length)rest.chosen=valid[0];
 return {...rest,valid,swipeCount:valid.length};
}
export function streamCut(text,shown,flush=false){
 if(shown>=text.length)return text.length;
 const remaining=text.length-shown;
 if(flush||remaining<=12)return text.length;
 const budget=Math.min(remaining,Math.max(14,Math.ceil(remaining/6))),end=Math.min(text.length,shown+budget);
 let cut=end;
 while(cut>shown&&cut>end-18&&!/[\s\u2800,.;!?…»]/u.test(text[cut-1]))cut--;
 if(cut<=shown||cut<=end-18)cut=end;
 if(/[\uD800-\uDBFF]/.test(text[cut-1])&&cut<text.length)cut++;
 return cut;
}

// A formatted selection is safe only when its entire containing text node
// has one exact source occurrence. Raw mode provides exact source offsets.
export function eraseRange(raw,selected,nodeText,offset,exactRaw=false){
 if(typeof raw!=='string'||typeof selected!=='string'||!selected||!Number.isInteger(offset)||offset<0||typeof nodeText!=='string'||nodeText.slice(offset,offset+selected.length)!==selected)return null;
 const base=exactRaw?(nodeText===raw?0:-1):raw.indexOf(nodeText);
 if(base<0||!exactRaw&&raw.indexOf(nodeText,base+1)>=0)return null;
 const start=base+offset,end=start+selected.length;
 if(raw.slice(start,end)!==selected||!raw.slice(0,start).concat(raw.slice(end)).trim())return null;
 return {start,end};
}

// Touch intent: allow a small diagonal lead-in, but never turn a committed
// vertical scroll into a swipe. All distances are CSS pixels.
export function swipeAxis(axis,dx,dy){
 if(axis!=='pending')return axis;
 const x=Math.abs(dx),y=Math.abs(dy);
 if(y>=24&&y>=x*1.2)return 'vertical';
 if(x>=16&&x>=y*1.3)return 'horizontal';
 return 'pending';
}
export function swipeDirection(axis,dx,dy,ms){
 const x=Math.abs(dx),y=Math.abs(dy);
 if(axis==='vertical'||ms<0||ms>1600||x<32||x<y*1.35)return 0;
 const fast=ms<=360&&x/ms>=.22;
 if(x<48&&!fast)return 0;
 return dx<0?1:-1;
}

export function recentStart(count,limit){return limit>0?Math.max(0,count-limit):0}
