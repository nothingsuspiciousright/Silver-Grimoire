// Adapted for Starlight Constellations from SillyTavern c96a1d0c6a8fccf458591829146f9df4acea4d9f.
// Upstream authors retain copyright; GNU AGPLv3, see LICENSE and UPSTREAM.md.
import { MacroRegistry, MacroCategory } from '../engine/MacroRegistry.js';
import {runtime} from '../bridge.js';

export function registerStateMacros() {


    MacroRegistry.registerMacro('lastGenerationType', {
        category: MacroCategory.STATE,
        description: 'Type of the last queued generation request (e.g. "normal", "impersonate", "regenerate", "quiet", "swipe", "continue"). Empty if none yet or chat was switched.',
        returns: 'Type of the last queued generation request.',
        handler: () => runtime().env.lastgenerationtype ?? '',
    });

    // Macro that checks if an extension is enabled
    MacroRegistry.registerMacro('hasExtension', {
        category: MacroCategory.STATE,
        unnamedArgs: [{
            name: 'extensionName',
            type: 'string',
            description: 'The name of the extension to check',
        }],
        description: 'Checks if a specific extension is enabled. If the extension does not exist, returns false.',
        returns: 'true if the extension is enabled, false otherwise.',
        handler: ({ unnamedArgs: [extensionName] }) => {
            return 'false'; // SillyTavern browser extensions are not executed here.
        },
    });
}
