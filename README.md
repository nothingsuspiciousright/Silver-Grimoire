# ✧ Starlight Constellations

*Every story is a star. Every world, a constellation.*

An independent, local-first workspace for long-form AI roleplay and literary storytelling. Designed for Android and Termux from the beginning, with desktop support as well.

**Status (2026-12-13):** Functional RP client, `v0.5.0-dev.10`, in Final Ascension stabilization on `experiment/silly-streaming`. Not a certified stable release. See [current acceptance gates](docs/FINAL-ASCENSION.md).

## Principles

- Mobile-first: predictable memory usage, responsive scrolling, minimal idle work.
- Narrative-first: preserve literary formatting, message variants, branches and world continuity.
- Memory-first: integrate context allocation, Chronicle and current-world state into the prompt pipeline rather than patching outgoing history.
- Data integrity: never modify the source SillyTavern library during import. Preserve unknown metadata, original messages and swipes; test round-trip exports.
- Local-first: credentials stay server-side, default bind to loopback, no mandatory remote services.
- Visual identity: silver-white celestial design, restrained effects and accessible controls.
- Independent implementation: NexusTavern is a friendly architectural reference, not a source-code donor. Credit its ideas; do not transplant its implementation.

## Proposed architecture

- **Storage:** lossless SillyTavern JSONL import/export, stable internal IDs, transactional writes and rebuildable indexes. Evaluate SQLite and its Android/Termux availability before selecting a storage backend.
- **Reading engine:** bounded variable-height message window, independent lazy swipe loading and direct message navigation.
- **Context engine:** server-side prompt compilation, explicit token budgets, regex processing, lorebook activation, memory selection and inspectable final payload.
- **Provider layer:** OpenAI-compatible streaming first; additional adapters only as needed.
- **Constellation UI:** one coherent design system, responsive layout, no dependence on SillyTavern DOM internals.
- **Modules:** Chronicle / Genesis, Anima, Facets, Scene Finder, Observatory, Luminance, Celestial Gallery (working name). Existing extension logic requires an explicit compatibility and migration audit; do not assume drop-in compatibility.

## Roadmap

1. **First Light — proof of concept:** read-only import of copied JSONL, bounded message windows, swipe selection and random access. Benchmark 300, 1,000, 3,000 and 10,000-message synthetic histories.
2. **Orbit — durable editing:** safe persistence, branch creation, backups, export and verified import/export round trips.
3. **Spectrum — generation:** streaming OpenAI-compatible connection, cancellation, prompt preview, token accounting and preset compatibility.
4. **Memory integration:** port Chronicle/Genesis, Anima, Facets and their migration contracts; test continuity, hidden knowledge permissions and alternate timelines.
5. **Library and polish:** indexed Scene Finder, branch-aware search, lorebooks, collections and the complete celestial UI.

## Release gates

Measure cold/warm opening, random jumps, swipe latency, main-thread stalls, memory, index rebuild time and prompt parity. Do not claim performance targets are achieved without measurements. Test on real Android/Termux before migrating any primary library.

Existing SillyTavern installations remain independent throughout development. No live shared writable data directory in the proof of concept.

## Inspiration

[NexusTavern](https://github.com/EatsMoss/NexusTavern) — architectural inspiration for paged history, lazy swipes, delta synchronization and server-side prompt construction. Starlight Constellations is a separate implementation.

[SillyTavern-PicturePrompt](https://github.com/RetroVioletRed/SillyTavern-PicturePrompt/tree/main) — functional inspiration for native visual references and multimodal prompt attachments, with an independently designed interface.


## First Light preview

Run `npm start` with Node.js 22+ and open `http://127.0.0.1:8787`. Current stabilization is on `experiment/silly-streaming`; the branch is **not a verified stable release**. See [current handoff](HANDOFF.md) for verification gates and [historical reader notes](docs/FIRST-LIGHT.md) for early preview milestones. Keep original libraries and make a backup before migration or update.

## Roadmap and design reference

- [Roadmap](ROADMAP.md) — milestones and target versions.
- [Development roadmap](docs/DEVELOPMENT-ROADMAP.md) — technical checklist and acceptance gates (Russian).
- [UI reference](design/reference/README.md) — visual direction and original reference stylesheet with attribution.
- [Mandatory native mechanics](docs/NATIVE-MECHANICS.md) — all 15 approved source projects, native integration requirements and beta gates.
- [Core requirements](docs/CORE-REQUIREMENTS.md) — mandatory baseline RP-client functionality, compatibility contracts and acceptance gates.
- [Master TODO](TODO.md) — ordered implementation queue, stable task IDs, dependencies, release gates and all 15 native mechanics.
- [Mobile-first test policy](docs/MOBILE-FIRST.md) — mobile-first product design, PC-first routine testing, targeted Android/Termux release checkpoints.
- [Handoff](HANDOFF.md) — current checkpoint and next action.
- [Functional release packages](docs/RELEASE-PACKAGES.md) — P01–P12 delivery queue.
- [Narrative Foundations](docs/NARRATIVE-FOUNDATIONS.md) — editable working stories, revision storage and recovery.
- [Identity & Worlds](docs/IDENTITY-WORLDS.md) — character cards, Facets, lorebooks, local gallery and backgrounds.
- [Celestial Manuscript](docs/CELESTIAL-MANUSCRIPT.md) — native safe rendering, book mode and display regex.
- [Silver Grimoire & Horizon](docs/SILVER-GRIMOIRE-HORIZON.md) — visual family and appearance profiles.
- [Spectrum Engine](docs/SPECTRUM-ENGINE.md) — local prompt compilation and preset editor.
- [First Generation](docs/FIRST-GENERATION.md) — local OpenAI-compatible connection and generation.

## In-app updates

Use **Settings → Starlight Updater** after installing the first updater-enabled release and starting with the revised BAT or `npm start`. See [Updater safety and troubleshooting](docs/UPDATER.md). Updates stay on your current Git tracking branch.

## License and authorship

Created by [nothingsuspiciousright](https://github.com/nothingsuspiciousright). Original project code is licensed under [GNU AGPLv3](LICENSE) (AGPL-3.0-only). See [copyright](COPYRIGHT.md) and [third-party notices](THIRD_PARTY_NOTICES.md). SillyTavern components may be integrated subject to their upstream license and attribution requirements. Commercial use and redistribution are permitted under AGPLv3; applicable source-disclosure and notice obligations remain in force.
