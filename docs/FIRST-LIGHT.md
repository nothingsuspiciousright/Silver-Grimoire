# First Light · reader prototype

Run with Node.js 22+ (no dependencies): `npm start`, then open http://127.0.0.1:8787 in your browser. Select a copy of a SillyTavern JSONL chat. The browser reads the file locally; it is never uploaded or modified. All messages are addressable from first to last; the worker scans byte offsets once and returns only requested records. The reader keeps a variable-height DOM window (cap 40), a bounded cache (96 messages after rendering), and adjusts scroll position when measured heights change. Use the jump field for direct navigation; the footer reports the rendered DOM count.

This is an independent proof of concept, not a complete RP client. No generation, persistent import, editing, Chronicle, Markdown/regex styling or image rendering yet. Story mode extracts RU text where available; raw mode shows original tags as plain text. Swipe previews are temporary and do not alter the file. Limit: 20,000 messages; 16 MiB per JSONL record preview. Extremely long records, fast scrolling, font/viewport changes and browser maximum scroll height need device testing. Very large messages can still be expensive individually. Browser navigation and actual FPS/RAM have not been measured. Core window math tested with synthetic 300–10,000-message histories; CI is configured for core checks.

Next: browser integration tests, robust height anchoring and cancellation under rapid scrolling, layout segmentation for browser height limits, and lossless durable storage design. Do not migrate a live library yet.


## v0.0.2-dev.1 preview

Windows: clone the development branch with Git (not ZIP for auto-update). Node.js 22+ and Git for Windows required. Double-click `Start-Starlight.bat` to run locally, `Start-Starlight-update.bat` to fast-forward the current branch and launch, `Make-Test-Chats.bat` to generate synthetic fixtures. Stop the server with Ctrl+C or close its console before updating. Launcher opens browser on server readiness. No npm dependencies.

New: one active window read plus latest pending window in worker, streamed rows, stale request rejection, swipe index persistence for the open file, byte-aware soft cache budget (visible rows exempt), content-derived identity and local reading position, cancel/close, BOM/malformed record handling. No persistent swipe preview, segmented layout, full browser verification or Android benchmark yet. Local position uses only file fingerprint and numeric anchor, no story content. Actual large-file/fast-scroll behavior still requires regression testing.


## v0.0.2-dev.2 preview

Logical scroll position is mapped to a moving physical segment (2 million CSS px span), with direct jumps across segments and anchoring on row height updates. The scrollbar represents the current segment, not the whole library. The normal 40-card limit yields to the visible range on unusually tall viewports. Extremely large individual messages still need further testing. Report button downloads local numeric diagnostics (no filename, story text, or credentials); user agent included. Cache bytes are estimated, heap optional, long tasks browser-dependent; not a full benchmark.

Browser checks use Playwright only in development/CI: `npm install --no-save --package-lock=false @playwright/test@1.56.1`, `npx playwright install chromium`, `npm run test:browser`. Runtime launcher remains dependency-free. Desktop and mobile-emulated Chromium are not real Android. New tests require actual execution before acceptance. See HANDOFF.md.


## v0.0.2-dev.3 preview

Previous dev.2 core checks passed; browser checks were skipped because Playwright 1.51.1 could not install dependencies on Ubuntu 26.04 (CI run 47698456702). Pin Ubuntu 24.04 and update test-only Playwright to 1.56.1. New browser regressions cover cancellation/replacement and DOM order; benchmark reports cold index and first text, random/adjacent jumps, swipe p50/p95/max, frame intervals, DOM/cache and available heap. Run `npm run benchmark:browser` after installing the test-only tooling; reports attach to Playwright results. These are measurements, not guaranteed target attainment. Windows runner smoke checks BAT startup without browser opening; actual owner Windows browser startup and updater still require manual verification. Runtime remains dependency-free.


## v0.0.2-dev.4 — Celestial Shell preview

Navigable mobile-first visual shell now hosts the existing reader. Initial story is an explicitly labeled fictional demonstration; opening a JSONL replaces it, closing restores it. All non-reader functionality is labeled planned, no API requests. Appearance controls change real local CSS tokens and persist in browser; local background file is session-only. Opening drop cap, statblocks, recap and reasoning styling on the demo are previews, not native parsing of real history. Sidebar expands on desktop, mobile menu uses dialog. No external fonts/images/dependencies. Previous core and Windows smoke passed, browser 19/20 passed; mobile last-row regression addressed by quantization and jump adjustment, pending CI. New shell tests cover settings, demo/reader separation and narrow widths.


## v0.0.2-dev.5 — Mobile preview

Windows: double-click Start-Starlight-mobile.bat (local) or Start-Starlight-mobile-update.bat (fast-forward update + launch). Close a prior server first. Browser opens /mobile, which embeds the real app at 320×640, 360×800, 390×844 or 430×932 CSS px. Rotate, fit/100%, simulated keyboard and reload are available. Same-origin app shares browser settings/storage with desktop. No additional npm dependencies. Keyboard is a visual viewport simulator only; touch, DPR, Android runtime, memory and actual IME require real testing. The agreed layout family will be implemented separately; existing shell unchanged.


Verified dev.5 CI 47700763809: 34 browser tests and 8 benchmarks passed, plus core and Windows jobs. See HANDOFF for measurements. Actual Android gate remains open. Provisional read-only Library Orbit storage spike documented in LIBRARY-ORBIT.md.
