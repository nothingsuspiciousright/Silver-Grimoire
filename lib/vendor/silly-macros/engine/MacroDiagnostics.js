// Starlight replacement for browser diagnostics. Do not emit raw prompt content.
import {report} from '../bridge.js';
const nameOf=o=>o.macroName??o.call?.name??o.def?.name??'';
export function createMacroRuntimeError(o){const e=new Error(o.message);e.name='MacroRuntimeError';e.isMacroRuntimeError=true;return e}
export function logMacroRuntimeWarning(o){report(o.message==='Unknown macro'?'Unsupported macro':'Macro runtime warning',nameOf(o))}
export function logMacroInternalError(o){report('Macro internal error',nameOf(o))}
export function logMacroRegisterWarning(o){report('Macro registration warning',nameOf(o))}
export function logMacroRegisterError(o){throw Error('Macro registration error: '+nameOf(o))}
export function logMacroGeneralError(){report('Macro evaluation error')}
export function logMacroSyntaxWarning(o){report('Macro '+(o.phase==='lexing'?'lexing':'parsing')+' error')}
