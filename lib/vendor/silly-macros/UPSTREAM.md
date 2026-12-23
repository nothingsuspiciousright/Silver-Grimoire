# Original SillyTavern macro engine

Source: https://github.com/SillyTavern/SillyTavern/tree/c96a1d0c6a8fccf458591829146f9df4acea4d9f/public/scripts/macros

Copyright remains with the upstream contributors. GNU AGPLv3; original license included in LICENSE. Adapted 2026-12-10 by Starlight Constellations (nothingsuspiciousright).

The original MacroLexer, MacroParser, MacroEngine, MacroCstWalker, MacroRegistry and MacroFlags are included. Changes: import Chevrotain from Node, replace browser-specific utilities/diagnostics and variable access with bridge, report unknown macros to Inspector. The seven definition files retain upstream macro declarations and evaluation, with substitutions for browser state, time snapshot, prompt budget, outlets and bounded whitespace/dice. The application uses Chat Completion only. Bridge and index are Starlight-owned integration code. This is not a copy of the entire browser environment. Local transient variables, revision-based writes, and extension availability remain Starlight policy. The original MIT seedrandom file is retained at lib/vendor/seedrandom.cjs. Chevrotain (Apache-2.0), moment (MIT), droll (see installed license) are npm dependencies; retain their notices.
