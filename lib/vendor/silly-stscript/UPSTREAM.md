# STscript headless engine

Upstream: https://github.com/SillyTavern/SillyTavern/tree/c96a1d0c6a8fccf458591829146f9df4acea4d9f/public/scripts/slash-commands

Copyright remains with SillyTavern contributors, GNU AGPLv3 (see root LICENSE). Adapted on 2026-12-10 for Starlight Constellations. Original parser, closure execution, scopes, executor objects, argument types, break/abort/debug control and errors are included. Changes: remove browser help, highlighting and autocomplete; replace browser dependencies and macro substitution with server adapters; bound script/closure execution and reject unsafe variable names and reserved arguments. The initial host command callbacks are Starlight implementations, not the entire SillyTavern command catalogue. The bridge and index are Starlight code. No automatic script execution, real chat access, network or filesystem command is registered. This is a limited explicit development runner, not a full compatibility guarantee.
