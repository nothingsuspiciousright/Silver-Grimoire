// Explicit static asset allowlist. Never expose arbitrary paths or library data.
import {readdir} from 'node:fs/promises';
import {join} from 'node:path';
export const routes=new Map([['/stability-trace.js',['stability-trace.js','text/javascript']],['/lore-settings.js',['lore-settings.js','text/javascript']],['/preset-generation-editor.js',['preset-generation-editor.js','text/javascript']],['/preset-generation.js',['preset-generation.js','text/javascript']],['/smooth-presenter.js',['smooth-presenter.js','text/javascript']],['/constellations.js',['constellations.js','text/javascript']],['/constellations-core.js',['constellations-core.js','text/javascript']],['/silly-regex-engine.js',['silly-regex-engine.js','text/javascript']],['/silly-eventemitter.js',['silly-eventemitter.js','text/javascript']],['/silly-events.js',['silly-events.js','text/javascript']],['/nexus.js',['nexus.js','text/javascript']],['/silly-streaming.js',['silly-streaming.js','text/javascript']],['/',['index.html','text/html']],['/style.css',['style.css','text/css']],['/updater-sky.css',['updater-sky.css','text/css']],['/reader.js',['reader.js','text/javascript']],['/poetic-wait.js',['poetic-wait.js','text/javascript']],['/home-guardian.js',['home-guardian.js','text/javascript']],['/gentle-wonders.js',['gentle-wonders.js','text/javascript']],['/v-letters-core.js',['v-letters-core.js','text/javascript']],['/v-letter-storage.js',['v-letter-storage.js','text/javascript']],['/v-correspondence.js',['v-correspondence.js','text/javascript']],['/luminance.js',['luminance.js','text/javascript']],['/margin-core.js',['margin-core.js','text/javascript']],['/atmosphere.js',['atmosphere.js','text/javascript']],['/soundscape-engine.js',['soundscape-engine.js','text/javascript']],['/soundscape-core.js',['soundscape-core.js','text/javascript']],['/soundscape.js',['soundscape.js','text/javascript']],['/original-weather.js',['original-weather.js','text/javascript']],['/composer-frost.js',['composer-frost.js','text/javascript']],['/cinematic-weather.js',['cinematic-weather.js','text/javascript']],['/original-weather.css',['original-weather.css','text/css']],['/narrative-magic.js',['narrative-magic.js','text/javascript']],['/narrative-magic-core.js',['narrative-magic-core.js','text/javascript']],['/arcana.css',['arcana.css','text/css']],['/library-session.js',['library-session.js','text/javascript']],['/loading.js',['loading.js','text/javascript']],['/updater.js',['updater.js','text/javascript']],['/migration.js',['migration.js','text/javascript']],['/linguistic-install.js',['linguistic-install.js','text/javascript']],['/reader-worker.js',['reader-worker.js','text/javascript']],['/reader-core.js',['reader-core.js','text/javascript']],['/shell.js',['shell.js','text/javascript']],['/workspace.js',['workspace.js','text/javascript']],['/variables.js',['variables.js','text/javascript']],['/command-core.js',['command-core.js','text/javascript']],['/quick-replies.js',['quick-replies.js','text/javascript']],['/stscript-editor.js',['stscript-editor.js','text/javascript']],['/stscript-dialog.js',['stscript-dialog.js','text/javascript']],['/celestial-library.js',['celestial-library.js','text/javascript']],['/cognitive-tools.js',['cognitive-tools.js','text/javascript']],['/backup.js',['backup.js','text/javascript']],['/starbridge.js',['starbridge.js','text/javascript']],['/starbridge-qr.js',['starbridge-qr.js','text/javascript']],['/theme-core.js',['theme-core.js','text/javascript']],['/spectrum.js',['spectrum.js','text/javascript']],['/utility-prompts.js',['utility-prompts.js','text/javascript']],['/reasoning-capabilities.js',['reasoning-capabilities.js','text/javascript']],['/provider-options.js',['provider-options.js','text/javascript']],['/gemini-safety.js',['gemini-safety.js','text/javascript']],['/memory.js',['memory.js','text/javascript']],['/memory-live.js',['memory-live.js','text/javascript']],['/epoch-protection.js',['epoch-protection.js','text/javascript']],['/astral-index.js',['astral-index.js','text/javascript']],['/astral-index-core.js',['astral-index-core.js','text/javascript']],
  ['/bm25f-core.js',['bm25f-core.js','text/javascript']],['/astral-index-worker.js',['astral-index-worker.js','text/javascript']],['/summary.js',['summary.js','text/javascript']],['/observatory.js',['observatory.js','text/javascript']],['/silly-custom.js',['silly-custom.js','text/javascript']],['/prompt-transport.js',['prompt-transport.js','text/javascript']],['/payload-comparison.js',['payload-comparison.js','text/javascript']],['/context-meter-core.js',['context-meter-core.js','text/javascript']],['/connections.js',['connections.js','text/javascript']],['/mobile',['mobile.html','text/html']],['/mobile.css',['mobile.css','text/css']],['/mobile.js',['mobile.js','text/javascript']],['/library.js',['library.js','text/javascript']],['/narrative.js',['narrative.js','text/javascript']],['/identity.js',['identity.js','text/javascript']],['/identity-autosave.js',['identity-autosave.js','text/javascript']],['/lore-core.js',['lore-core.js','text/javascript']],['/lore-editor.js',['lore-editor.js','text/javascript']],['/recap-notes.js',['recap-notes.js','text/javascript']],['/scene-markers.js',['scene-markers.js','text/javascript']],['/manuscript-core.js',['manuscript-core.js','text/javascript']],['/manuscript.js',['manuscript.js','text/javascript']],['/imported-markup.js',['imported-markup.js','text/javascript']],['/regex-core.js',['regex-core.js','text/javascript']],['/regex-studio.js',['regex-studio.js','text/javascript']],['/display-regex.js',['display-regex.js','text/javascript']],['/display-regex-worker.js',['display-regex-worker.js','text/javascript']]]);
routes.set('/npc-profiles.js',['npc-profiles.js','text/javascript']);
routes.set('/roleplay-format.js',['roleplay-format.js','text/javascript']);
routes.set('/settings-checkpoints.js',['settings-checkpoints.js','text/javascript']);
routes.set('/moon-garden.js',['moon-garden.js','text/javascript']);
routes.set('/status-banner.js',['status-banner.js','text/javascript']);
routes.set('/reader-token-counts.js',['reader-token-counts.js','text/javascript']);
routes.set('/observatory-fetch.js',['observatory-fetch.js','text/javascript']);
routes.set('/local-read.js',['local-read.js','text/javascript']);
const defaultDirectory=new URL('../public/',import.meta.url);
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html'};
export async function assertPublicAssets(directory=defaultDirectory,registry=routes){
 const files=new Set(),errors=[];
 async function walk(dir,prefix=''){
  for(const entry of await readdir(dir,{withFileTypes:true})){
   const name=prefix+entry.name;
   if(entry.isDirectory())await walk(directory instanceof URL?new URL(name+'/',directory):join(directory,name),name+'/');
   else if(entry.isFile())files.add(name);
   else errors.push('unsupported public entry: '+name);
  }
 }
 await walk(directory);
 const mapped=new Set();
 for(const [url,[file,type]] of registry){
  mapped.add(file);
  if(!files.has(file))errors.push('missing file: '+file+' ('+url+')');
  const ext=file.slice(file.lastIndexOf('.')),expected=mime[ext];
  if(expected&&type!==expected)errors.push('wrong MIME type: '+url);
  if(['.js','.mjs','.css'].includes(ext)&&url!=='/'+file)errors.push('noncanonical asset route: '+url+' for '+file);
 }
 for(const file of files)if(!mapped.has(file))errors.push('unregistered public file: '+file);
 if(errors.length)throw Error('Public asset check failed: '+errors.sort().join('; '));
 return {files:files.size,routes:registry.size};
}
