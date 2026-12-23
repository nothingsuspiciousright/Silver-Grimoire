// Adapted for Starlight Constellations from SillyTavern c96a1d0c6a8fccf458591829146f9df4acea4d9f.
// Upstream contributors retain copyright. GNU AGPLv3; see UPSTREAM.md and ../../../LICENSE.
import { SlashCommandClosure } from './SlashCommandClosure.js';

export class SlashCommandNamedArgumentAssignment {
    /** @type {number} */ start;
    /** @type {number} */ end;
    /** @type {string} */ name;
    /** @type {string|SlashCommandClosure} */ value;


    constructor() {
    }
}
