# ✧ Starlight UI — visual reference

## Archived source

[starlight-echo-tarot.css](starlight-echo-tarot.css) is the complete customized user-supplied Starlight Echo Tarot stylesheet (not an unmodified upstream Moonlit Echoes release), received 2026-12-06 as `Вставленный текст(20261206-190246).txt`. It is retained byte-for-byte (230,351 bytes; 5,085 lines; UTF-8, LF).

- Original Git blob: `e58ac4196840864cb2c1c34d8ae5c1db660f4cb7`
- SHA-256: `01f99f4871c3458d3ac2eb5cc9dc94ab57ea456fcf3273642d1d74cdf6dc1573`

Identification in the archived stylesheet’s own file header (not the application’s scene header): **Moonlit Echoes 月下回聲**, author **Rivelle** (https://bio.site/rivelle); Optimized Version v2 (Snug fit, restored FX); Silver Control Polish; Starlight Echo Tarot — Celestial Arcana Edition. Original credits and comments are preserved. The archived reference is not a new license or a claim of authorship. Check permissions before any public redistribution of the reference or reuse of third-party assets.

## Original Grimoire scene header

The Silver Grimoire scene header (`mobile_header`) is an original project visual design. Its structured narrative content (location, time, date, weather, atmosphere and related metadata) is inspired by the Sola preset. Its visual layout, typography and header treatment are not attributed to Rivelle. Sola’s Flame and Kindling presets supply the three-field mobile_header convention and use a different display implementation (regex-to-HTML, warm horizontal ribbon). Silver Grimoire uses seven fields, an opening-state rule for every reply, and its own native silver renderer and weather lifecycle. Thank you to Rivelle for Moonlit Echoes and its visual inspiration, and to [Pyrxpia](https://github.com/Pyrxpia), creator of [Sola](https://pyrxpia.github.io/sola-hub/), for the header-format inspiration.

## Visual provenance comparison · 24 December 2026

Compared public Moonlit Echoes at [`5336f368`](https://github.com/RivelleDays/SillyTavern-MoonlitEchoesTheme/tree/5336f368a41871275317c60a5bc9a806d59f4000) and its available history (160 commits, 80 distinct historical CSS blobs) with the customized archive and Silver Grimoire runtime styles. A normalized declaration-block comparison (at least four shared declarations, including a nontrivial value, similarity at least 0.55; whitespace and `!important` variants checked) found no qualifying upstream-to-runtime block and no matching normalized SVG path among the examined runtime CSS. The archive itself contains six qualifying exact historical upstream rule blocks. The runtime retains three exact substantial declaration blocks for Celestial Whisper and 13 distinct SVG path geometries from the customized archive (tarot frame, toggles, filigree); those particular matches were not found in the examined public upstream history. This comparison identifies textual and geometric evidence, not absolute proof of independent authorship or a full rights audit. Preserve the archived source and applicable notices.

## Design direction

Use this stylesheet as a visual reference, **not a runtime dependency**. Do not link it into the app or transplant SillyTavern selectors and overrides. Build native components with our own design tokens and a small coherent cascade.

| Reference motif | Native design direction |
| --- | --- |
| Celestial Library V2 | Silver-bound story cards, slim bookmark motifs, compact library |
| Celestial Details | Fine-line stars, rings, celestial emblems and understated ornaments |
| Silver Grimoire | Delicate modal surfaces, thin silver borders, no excessive blur |
| Silver Control Atlas / Silver Control Polish | Compact controls, consistent spacing and readable states |
| Lunar Swipe | Moon-shaped swipe controls with clear accessible previous/next labels |
| Arcana Generation | A single celestial send/stop control, restrained motion |
| Arcana Actions | Compact contextual actions, subtle corner ornament |
| Oracle's Reverie | Collapsible reasoning display, never force-open long reasoning |
| Silver Lorebooks / Crystal Catalogue | Readable, restrained catalogue cards |

## UI acceptance criteria

- Silver-white neutral palette; no default blue accent. Respect user-selected light/dark contrast and accessible focus states.
- Mobile first, compact header and composer, no accidental multi-row toolbar overflow, no overlapping controls.
- Thin typography and readable prose, adjustable font size and spacing; long text and Unicode/Braille spaces tested.
- Native rendering of mobile_header, RU narrative, EN recap, statblocks and scene transitions without requiring raw CSS overrides.
- Ornament uses static/shared assets or lightweight CSS; visible-only effects, reduced-motion support, no animations or expensive filters on offscreen cards.
- Reader virtualization, layout stability and text selection outrank decorative effects.
- Preserve Silver Grimoire's original visual identity while acknowledging its visual inspirations.

Before each UI milestone: compare the component to this reference, verify on narrow Android widths and desktop, and record performance implications. Do not treat the stylesheet as the specification of the app's data or behavior.

## Appearance Studio

The visual reference guides the defaults, not a fixed theme. Expose independent background blur/dimming and panel backdrop blur, surface opacity, typography (UI and prose separately), line height, letter spacing, chat width, padding, gaps, density, avatars, colors, borders and ornament/motion controls through the native settings UI. Provide live preview, reset, reusable theme profiles and portable import/export. Default to silver-white; allow other user palettes. Preserve reading position on reflow. Use bounded effects and a zero-blur fallback, and benchmark on Android. See [Core Requirements](../../docs/CORE-REQUIREMENTS.md) for acceptance criteria.

**Opening drop cap:** optional book-like initial on the first narrative word of the entire chat/branch, not each message. Skip metadata, headers, recaps and leading punctuation. Configurable font, size, color, spacing and line span; display-only, stable under virtual rendering. Preserve original text and provide an off switch.

Mobile-first design starts with narrow touch layouts; desktop expands them. See [mobile-first policy](../../docs/MOBILE-FIRST.md) for viewport, keyboard, touch and performance acceptance criteria. Routine owner testing on PC does not change the primary target.
