// Install the original AGPLv3 parser into an ignored LOCAL directory only.
// Requires a locally installed SillyTavern checkout and its dependencies.
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile,readFile,rename,rm,symlink,lstat,realpath} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
const pin='c96a1d0c6a8fccf458591829146f9df4acea4d9f';
const root=fileURLToPath(new URL('../',import.meta.url)),ref=resolve(process.argv[2]??join(root,'..','SillyTavern'));
const dest=join(root,'.macro-parser-local'),stage=dest+'.stage-'+randomUUID(),old=dest+'.previous-'+randomUUID();
const git=path=>execFileSync('git',['-C',ref,'show',pin+':'+path],{maxBuffer:2*1024*1024});
try{
 const deps=await realpath(join(ref,'node_modules'));
 const manifest=JSON.parse(await readFile(join(deps,'chevrotain','package.json'),'utf8'));
 if(!/^11\./.test(manifest.version))throw Error('Expected Chevrotain 11.x in the reference checkout');
 const engine='public/scripts/macros/engine/';
 await mkdir(join(stage,engine),{recursive:true});
 for(const file of ['MacroLexer.js','MacroParser.js'])await writeFile(join(stage,engine,file),git(engine+file));
 await writeFile(join(stage,'LICENSE'),git('LICENSE'));
 await writeFile(join(stage,'public/lib.js'),"export * as chevrotain from 'chevrotain';\n");
 await writeFile(join(stage,'package.json'),JSON.stringify({private:true,type:'module'}));
 await symlink(deps,join(stage,'node_modules'),'dir');
 const {MacroParser}=await import(pathToFileURL(join(stage,engine,'MacroParser.js')).href);
 const check=MacroParser.parseDocument('A {{reverse::abc}} {{.x = 2}}');
 if(check.errors.length||check.cst?.children?.macro?.length!==2)throw Error('Original parser self-test failed');
 await writeFile(join(stage,'SOURCE.json'),JSON.stringify({repository:'https://github.com/SillyTavern/SillyTavern',commit:pin,chevrotain:manifest.version},null,2));
 let had=false;try{const st=await lstat(dest);if(!st.isDirectory()||st.isSymbolicLink())throw Error('Unsafe parser directory');await rename(dest,old);had=true}catch(e){if(e.code!=='ENOENT')throw e}
 try{await rename(stage,dest)}catch(e){if(had)await rename(old,dest);throw e}
 if(had)await rm(old,{recursive:true,force:true});
 console.log('Original MacroLexer + MacroParser installed locally. Chevrotain '+manifest.version+'. Restart Starlight.');
}catch(e){console.error('Macro parser installation failed: '+e.message);process.exitCode=1}
finally{await rm(stage,{recursive:true,force:true})}
