// Opt-in auxiliary guidance, not an RP compilation or a source of evidence.
import {withoutStoryFormat} from '../public/roleplay-format.js';
import {presetBlocks,normalizeSettings} from './spectrum-core.js';
import {LibraryError} from './library-store.js';

export async function memoryPresetPrefix(spectrum,snap,memory){
 if(memory?.chronicleAux?.includePreset!==true)return '';
 if(!spectrum)throw new LibraryError('Memory preset unavailable',422);
 const settings=normalizeSettings({...(snap.spectrum??{}),...(await spectrum.shared()??{})});
 if(!settings.preset)return '';
 const selected=await spectrum.get(settings.preset);
 const blocks=presetBlocks(selected.preset,settings.orderKey).blocks
  .filter(p=>p.enabled&&typeof p.content==='string'&&p.content.trim());
 if(!blocks.length)return '';
 const guidance=blocks.map(p=>withoutStoryFormat(p.content)).filter(s=>s.trim()).join('\n\n');
 if(!guidance)return '';
 return 'Optional narrative guidance from the active preset follows. Use only what is compatible with the auxiliary task below. Do not continue roleplay, use its response wrappers, treat preset text as story evidence, or override source permissions or required output schema.\n\n'+guidance+'\n\nEND PRESET GUIDANCE. The following auxiliary task and its output contract take precedence.\n\n';
}
