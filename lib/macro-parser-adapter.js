// Original ST parser is installed locally from the pinned reference checkout.
// Starlight's macro execution handlers remain independent.
import {existsSync} from 'node:fs';
const entry=new URL('../.macro-parser-local/public/scripts/macros/engine/MacroParser.js',import.meta.url);
let parser=null,loadFailure=false;
if(existsSync(entry)){
 try{const m=await import(entry.href);if(typeof m.MacroParser?.parseDocument!=='function')throw Error('Missing parser export');parser=m.MacroParser}catch{loadFailure=true}
}
export const macroParserStatus=()=>parser?'chevrotain':loadFailure?'unavailable':'portable';
export function parseMacroDocument(source){
 if(!source.includes('{{')||!parser)return null;
 // ST handles legacy time syntax in its preprocessor, outside the parser.
 // Retain the existing compatibility handler for that specific syntax.
 if(/\{\{\s*time_UTC[+-]\d+\s*\}\}/i.test(source))return null;
 if(source.length>4_000_000)throw Error('Macro source limit');
 const {cst,lexingErrors,parserErrors}=parser.parseDocument(source);
 // Preserve the existing diagnostics/recovery behavior for damaged documents.
 if(lexingErrors.length||parserErrors.length||!cst)return null;
 const entries=[];
 for(const node of cst.children.macro??[]){
  const c=node.children??{},start=c['Macro.Start']?.[0],end=c['Macro.End']?.[0];
  if(!Number.isInteger(start?.startOffset)||!Number.isInteger(end?.endOffset)||end.isInsertedInRecovery)continue;
  const at=start.startOffset,stop=end.endOffset+1;
  if(source.slice(at,at+2)!=='{{'||source.slice(stop-2,stop)!=='}}')continue;
  const body=c.macroBody?.[0]?.children,identifier=body?.['Macro.identifier']?.[0],flags=(c.flags??[]).map(x=>x.image);
  let parsed;
  if(identifier&&!flags.includes('/')&&identifier.image!=='//'){
   const arg=body.arguments?.[0]?.children,tail=source.slice(identifier.endOffset+1,end.startOffset);
   let args=[];
   if(arg){
    const sep=arg.separator?.[0];
    if(sep?.image==='::'){
     const separators=[sep,...(arg['Args.DoubleColon']??[])].sort((a,b)=>a.startOffset-b.startOffset);
     // The repeated separator tokens are direct children of the argument rule.
     args=separators.map((t,i)=>source.slice(t.endOffset+1,separators[i+1]?.startOffset??end.startOffset).trim());
     if(args.length!==(arg.argument??[]).length){
      // Fail closed to the portable argument extractor if upstream CST labels change.
      parsed=undefined;
     }else parsed={key:identifier.image.toLowerCase(),args,preserve:flags.includes('#')};
    }else{
     const raw=source.slice(sep?.image===':'?sep.endOffset+1:identifier.endOffset+1,end.startOffset).trim();
     parsed={key:identifier.image.toLowerCase(),args:raw?[raw]:[],preserve:flags.includes('#')};
    }
   }else if(!tail.trim())parsed={key:identifier.image.toLowerCase(),args:[],preserve:flags.includes('#')};
  }
  entries.push({at,end:stop,expr:source.slice(at+2,stop-2),parsed});
  if(entries.length>10000)throw Error('Macro count limit');
 }
 entries.sort((a,b)=>a.at-b.at);
 return {mode:'chevrotain',next(pos){let lo=0,hi=entries.length;while(lo<hi){const mid=(lo+hi)>>>1;if(entries[mid].at<pos)lo=mid+1;else hi=mid}return entries[lo]??null}};
}
