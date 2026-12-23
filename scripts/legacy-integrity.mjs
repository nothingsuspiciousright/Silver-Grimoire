import {auditLegacyFile,compareLegacyFiles,legacyPaths} from '../lib/legacy-integrity.js';
const args=process.argv.slice(2);
try{
 if(args[0]==='--compare'&&args.length===3)console.log(JSON.stringify({schema:1,comparison:await compareLegacyFiles(args[1],args[2])},null,2));
 else{
  if(args.length!==1)throw Error('usage');
  let id=0,failed=0;const totals={};let errors=0;
  console.log('{"schema":1,"files":[');
  for await(const path of legacyPaths(args[0])){
   let report;try{report=await auditLegacyFile(path)}catch{report={unreadable:true};failed++}
   if(id)console.log(',');
   for(const v of report.findings??[]){totals[v.code]=(totals[v.code]??0)+v.count;if(v.severity==='ERROR')errors+=v.count}
   console.log(JSON.stringify({id:++id,...report}));
  }
  console.log('],"summary":'+JSON.stringify({files:id,unreadable:failed,errors,counts:totals})+'}');
  if(!id||failed)process.exitCode=1;
 }
}catch{console.error('Legacy Integrity: cannot read input or invalid arguments. Use a JSONL file/folder or --compare fileA fileB.');process.exitCode=1}
