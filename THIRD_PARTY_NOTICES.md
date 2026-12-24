# Third-party notices

Starlight Constellations' original project code is licensed under GNU AGPL version 3. Third-party material retains its original copyright and license; the project license does not grant rights to material its author does not own.

- **SillyTavern** — [upstream project](https://github.com/SillyTavern/SillyTavern), GNU AGPLv3. Preserve upstream copyright, attribution, license text and modification notices when integrating upstream components. Source reference: [`c96a1d0c6a8fccf458591829146f9df4acea4d9f`](https://github.com/SillyTavern/SillyTavern/tree/c96a1d0c6a8fccf458591829146f9df4acea4d9f). The current optional local macro parser installer uses the upstream Lexer and Parser; the installer retains the upstream license.
- **Chevrotain** — [upstream project](https://github.com/Chevrotain/chevrotain), Apache-2.0. Used by the optional upstream parser integration where installed. Preserve its license and applicable notices.
- **seedrandom 3.0.5** — Copyright 2019 David Bau, MIT; the full original license is retained in [lib/vendor/seedrandom.cjs](lib/vendor/seedrandom.cjs).
- **Linguistic data** — retain individual source licenses and notices in `linguistic-bundled/`, including its `licenses/` directory. They are not relicensed by the project license.
- **Moonlit Echoes** — thanks to [Rivelle](https://github.com/RivelleDays/SillyTavern-MoonlitEchoesTheme) for visual inspiration. Its public upstream repository includes an [AGPLv3 license](https://github.com/RivelleDays/SillyTavern-MoonlitEchoesTheme/blob/5336f368a41871275317c60a5bc9a806d59f4000/LICENSE). The customized Starlight Echo Tarot reference archive preserves its original acknowledgments. A comparison of published upstream CSS history did not establish direct upstream authorship of the particular runtime decorations reused from that archive. Preserve applicable upstream credits and licenses; the archive may contain other modifications whose provenance remains separate. See [design reference credits](design/reference/README.md). The archive is not a runtime dependency.
- **[Sola (Flame / Kindling)](https://pyrxpia.github.io/sola-hub/) by [Pyrxpia](https://github.com/Pyrxpia)** — inspiration for the structured `mobile_header` convention (location, time, atmosphere). Silver Grimoire extends this format with its own opening-state rules, date, indoor/outdoor temperatures and weather fields. The native parser, rendering, visual treatment and weather lifecycle are separate project implementations. The supplied Sola presets are not distributed with the application.
- **Other reference projects** — retain credits in README and source-specific documentation; inspiration is not a grant of permission to copy code.

This is a starting notice register, not a completed third-party rights audit. Verify the license and provenance of each imported component before distribution, and preserve required notices and corresponding source under the applicable licenses.

The original macro engine is now included at [lib/vendor/silly-macros/](lib/vendor/silly-macros/). See its UPSTREAM.md and LICENSE for the pinned revision, adaptations and upstream authorship.

- **STscript**: original slash-command parser and execution classes, adapted from SillyTavern under AGPLv3. See [upstream and modification notices](lib/vendor/silly-stscript/UPSTREAM.md).
