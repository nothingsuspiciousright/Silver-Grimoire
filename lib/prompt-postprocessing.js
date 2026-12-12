// The browser's local ST export comparison and server generation share one formatter.
import {LibraryError} from './library-store.js';
import {normalizePromptMode as normalize,postProcessMessages as process} from '../public/prompt-transport.js';
export {promptModes,squashSystemMessages} from '../public/prompt-transport.js';

export function normalizePromptMode(value, presetValue) {
 return normalize(value,presetValue,LibraryError);
}
export function postProcessMessages(messages, value, names, squashBoundaries, preserveParts=false) {
 return process(messages,value,names,squashBoundaries,LibraryError,preserveParts);
}
