# ✧ Starlight Constellations — Roadmap

## ✧ Living Roadmap — 2026-12-20

**Working branch:** `dev` (renamed from `experiment/silly-streaming` on 25 December 2026; owner confirmed). Version in package.json: 0.5.0-beta.1. Promote reviewed snapshots to main only with owner approval. This section is the current navigation layer; historical plans below remain preserved. [Final Ascension](docs/FINAL-ASCENSION.md) remains the acceptance register, [HANDOFF](HANDOFF.md) the development journal, and [TODO](TODO.md) the detailed scope. No duplicate independent acceptance checklist.

### Current checkpoint and evidence

- **24 Dec checkpoint:** [HANDOFF](HANDOFF.md) records certified rewind/common history, object continuity, memory-instruction metering, World Pulse recovery, real Android owner reader metrics, Starbridge on two isolated supervised installations, and backup/update fault testing. The real two-phone move and current GitHub CI remain open; continue LR06 compatibility and LR07 release readiness without merging main. The older dated milestones below are historical.

- LR01 complete. Verified application baseline [8c9ea87](https://github.com/nothingsuspiciousright/Starlight-Constellations/commit/8c9ea87f6143d71896413ea419b0cc866b0d9218) on `experiment/silly-streaming`. All three jobs passed in [50483427153](https://github.com/nothingsuspiciousright/Starlight-Constellations/actions/runs/50483427153). See [Final Ascension](docs/FINAL-ASCENSION.md) for the evidence and the remaining acceptance work.
- Already implemented on this branch — Assistant editing, ZIP chat import and character merge, chat sorting, untouched empty-chat cleanup, streaming switch, updater cover, connection key retention and the first Starbridge package. Verify reported failures separately.
- The latest Chronicle changes handle unknown candidate types in the audit, check Psyche ownership, distinguish actual end citations from dates, refresh source numbering and keep extraction bundled for larger volumes. Existing volumes retain their original interpretation. No production story was rewritten.

- LR02 and early LR05, 19 Dec. [8963c57](https://github.com/nothingsuspiciousright/Starlight-Constellations/commit/8963c573b0dbd110e23f89aa0d5d0d26fdd9239b) exercises the full recovery and audit cycle through the next compiled request. [89c5823](https://github.com/nothingsuspiciousright/Starlight-Constellations/commit/89c58239f27f8c063430b513f3533a2481e708a8) opens the profile when a chat fails to load. Local synthetic and browser results are in [HANDOFF](HANDOFF.md). The cause of the original device incident remains unconfirmed.

- LR02–03, 20 Dec. [da63e38](https://github.com/nothingsuspiciousright/Starlight-Constellations/commit/da63e38d8c70b4cc0346915c62fbe4f72257ce3b) and [0769cc9](https://github.com/nothingsuspiciousright/Starlight-Constellations/commit/0769cc995653a6dd468f8452d8fdf50f75809fb0) cover bilingual event links and early archive selection. Default synthetic target delivery improved to 36/36. The second set initially delivered 15/16. [070567e](https://github.com/nothingsuspiciousright/Starlight-Constellations/commit/070567ec894c6054de1c32d9c126aaecc9df05c6) prioritizes matching transfer roles and covers dot continuations. The unchanged sets now deliver 36/36 and 16/16, with competing passages still present. See [HANDOFF](HANDOFF.md) for limitations.

- LR02–03, 20 Dec. [8a96e8d](https://github.com/nothingsuspiciousright/Starlight-Constellations/commit/8a96e8de29b370de9d3afb0cb17d7e7f8a098653) checks competing archive details under one and three slots, including dot continuations. Three-slot variant counts fell from 72 to zero on focused examples and other excerpts from 32 to 18 on a separate set, preserving target delivery. See [HANDOFF](HANDOFF.md) for remaining limits.

- LR04, 20 Dec. [855d18f](https://github.com/nothingsuspiciousright/Starlight-Constellations/commit/855d18f0ed4de834ed098abf632edaaa1008a10d) checks explicit recap details and uses the affected original when a conflict is detected. A local transport test verified one Chronicle request with 27 recaps and three originals. Existing stories and volumes are unchanged.

- LR04, 20 Dec. [7c66f57](https://github.com/nothingsuspiciousright/Starlight-Constellations/commit/7c66f57a35176b4a7357cd3320f67485c2993a8c) puts optional Chronicle notes before the literary recap. The reader also hides standalone technical markers in older recaps. Verify interrupted metadata and recap continuations together in the next replay.

### Working target through 29 December 2026

Aim for a reproducible release candidate on the working branch. Dates are planning targets in Moscow time. Reproduce defects early, keep the final day free for fixes and retests. Record missing external evidence explicitly.

| Target dates | Work and concrete result |
| --- | --- |
| 19–20 Dec | LR02 and early LR05 triage. Reproduce character cards that occasionally do nothing when tapped using existing cards with and without imported chats. Check catalog, linked story and profile separately. Replay one complete memory cycle with a malformed candidate, a hidden thought, a changed swipe and an interrupted save. |
| 21–22 Dec | LR02–03. Use nonprivate equivalents of the second lesson and indirect place cue. Check that a prior success changes the next scene without inventing mastery, an old fact can surface without its name, current and past states remain distinct and another character learns no secret. Record the actual final prompt under budget pressure. |
| 23–24 Dec | LR04. Replay missing and interrupted recaps locally. Trace the streamed response, finish reason, continuation, selected swipe and saved recap. Verify the next turn and volume source after reload. |
| 25–26 Dec | LR05 and Starbridge. Measure long-chat behavior on Android when available. Verify phone-to-phone move, interruption, recovery and data continuity on two same-version installations when available. Start device checks earlier when possible. |
| 27–28 Dec | LR06–07. Update compatibility evidence for STscript, macros, regex, tokenizer and transport. Verify backup, restoration, updater failure and rollback on disposable copies. |
| 29 Dec | LR07. Recheck the candidate revision, review failures and skipped tests, record open risks and freeze the candidate only if supported by evidence. Leave 30 Dec outside the critical path. |

Additional scope after stabilization, if separately approved — local conversation import into Assistant with roles, dates, branches and available attachments. This remains separate from character archive import. Personal context can only be reconstructed from supplied data.

### Next work, in order

| ID | Work | Acceptance / status |
| --- | --- | --- |
| LR01 | Reconcile current branch head, recent commits, CI and acceptance register | Completed 19 Dec against 8c9ea87. Recheck on the release candidate. |
| LR02 | Memory lifecycle and temporal continuity (FA03) | Verify Chronicle, Genesis, Anima, evidence audit, quarantine/recovery, changed swipes, hidden knowledge, historical vs current states, branch isolation and adaptive budget. No silent loss. |
| LR03 | Long-context literary benchmark (FA04) | Continue 10k progression and 30k benchmark work; inspect continuity, recall and state changes, not just token growth. Target 100k context; reserve 8k for output where configured. Real paid tests only with explicit approval and available provider. |
| LR04 | Recap reliability | Check content, missing recaps and incomplete responses with local fixtures and finish diagnostics. Provider-specific investigation and cache stability remain deferred. |
| LR05 | Android and UI regression (FA05) | Preserve compact silver UI, daily controls, hidden advanced settings, and real-device responsiveness. Collect reproducible defects; no unnecessary redesign. |
| LR06 | STscript and compatibility (FA06) | Audit approved scope, classify supported/deferred behavior; pinned fixtures for Semi-strict, macros, regex including U+2800, tokenizer and transport. No blanket parity claim. |
| LR07 | Release readiness (FA07) | Current green CI, backup/restore, updater rollback, documentation and compatibility matrix. No tag or main merge until gates are accepted. |

### Owner-approved future package · ✧ Starbridge (2026-12-18)

First functional increment implemented at owner request on 2026-12-18. Keep the stabilization queue above unchanged. Real Android-to-Android acceptance remains open (see HANDOFF).

- **One-step move to a new phone:** in the source Starlight, choose «Переехать»; on a fresh, running Starlight installation, choose «Принять» and pair via QR/one-time code. Restore the complete usable instance, not just its stories. No manual reconstruction of settings or re-entering API keys.
- **Full instance snapshot:** all libraries (including trash, IDs and relationships), stories/branches/swipes, selected variants, Chronicle/Genesis/Anima and their immutable evidence and references, memory settings, character/Assistant/persona/Facet definitions and portraits, media, lorebooks, presets, regex, modules, UI/appearance, browser-local preferences, selected workspace/story, and all provider connections **including their actual API credentials**, selections and model parameters. Explicitly distinguish rebuildable caches from required data; report any unsupported or device-specific component.
- **Credential portability is mandatory for full migration**, owner-approved for this private project. Pairing/initiating the full move is the single consent; do not require per-key confirmation or omit credentials silently. Transfer directly over a protected session or in a portable encrypted archive; do not put keys in Git, logs, plaintext manifests or unrelated network requests. Re-import into the target credential store, remapping any provider credential references without changing their intended connections.
- Local Wi-Fi/hotspot as primary transport, versioned portable `.starlight` archive as offline fallback; Bluetooth/system sharing is optional if supported by the platform. No cloud account or relay required. Stream large archives, display progress, resume interrupted transfers, verify integrity before activation, and retain the source unchanged.
- On a fresh target, activate the restored snapshot atomically; on a non-empty target offer safe replacement with rollback or conflict-aware merge (no silent overwrites). Reuse backup/restore and integrity verification where feasible.
- Acceptance: Android/Termux to Android/Termux on two real devices, fresh installation, large library, interruption/retry, migration across supported schema versions, complete semantic equality including credentials and chosen models, and a successful first generation using the moved connection (real paid calls only with explicit approval). A user can open the same story and continue without recreating connections or memory.

### Permanent working rules

- Prefer coherent batches and targeted regressions; do not weaken tests to obtain green CI.
- Preserve original stories, variants, evidence and hidden-knowledge boundaries. Never silently truncate mandatory memory.
- Keep canon protection enabled; ordinary long-RP controls compact, advanced controls behind disclosure.
- No new memory architecture or unrelated feature expansion during stabilization without owner approval.
- No credentials, private stories or raw private prompts in Git. No automatic paid calls.
- At the end of each coherent batch, update HANDOFF with branch, commit, changed files, tests actually run/results, open defects and exact next action. Update Final Ascension/TODO when evidence or acceptance changes; update this roadmap when priorities change.
- On resuming a new chat: read this section, Final Ascension and latest HANDOFF; verify current branch head and CI; continue first unresolved item. Historical checkpoints must not override the owner-confirmed working branch.

**Next action** — LR06/LR07. Verify pinned compatibility and update/backup/restore evidence, obtain an inspectable green CI for the exact candidate, and keep the native two-phone transfer and actual provider tests marked external until available.

---

**Current checkpoint (2026-12-13):** [Final Ascension](docs/FINAL-ASCENSION.md) is the active acceptance queue. Earlier milestones and checklist entries below are historical; implemented features are not automatically accepted.

> Every story is a star. Every world, a constellation.

A local-first, mobile-first workspace for long-form literary AI roleplay. An independent implementation, built for long stories and safe migration rather than feature parity at any cost.

**Current functional development:** P09.8c / v0.5.0-dev.9 on `dev/first-light-0.0.2` (2026-12-07). This is not a beta or a full compatibility release. The milestone table below is the original architectural roadmap; the active delivery queue and evidence below take precedence for current progress.

| Milestone | Target series | Goal | Status |
| --- | --- | --- | --- |
| Foundation | 0.0.x | Principles, architecture, repository, reference design | Started |
| First Light | 0.0.x | Continuous reader for 3,000+ messages, bounded rendering, random access, lazy swipes | Prototype |
| Library Orbit | 0.1.x | Safe library, lossless import/export, transactional storage, branch identity and backups | Planned |
| Reading Constellation | 0.1.x | Novel-like reading, bookmarks, typography, search and saved positions | Planned |
| Spectrum | 0.2.x | Prompt engine, presets, lorebooks, streaming, composer and usage diagnostics | Planned |
| Memory Era | 0.3.x | Chronicle, Genesis, Anima, context budgets and evidence-aware continuity | Planned |
| Identity & Luminance | 0.4.x | Facets, world dossiers, collections, advanced Observatory and quality-of-life tools | Planned |
| Constellations Beta | 0.5.x | Verified migration, recovery, mobile UX and real-device performance | Planned |

Version ranges are planning targets, not deadlines or guarantees.

## ✧ Current delivery queue — 2026-12-07

Owner-confirmed continuation after the previous development chat. The canonical detailed development-state journal is [HANDOFF.md](HANDOFF.md); [TODO.md](TODO.md) retains the full acceptance criteria and [release packages](docs/RELEASE-PACKAGES.md) the implementation history. Read these together when resuming in a new chat. Update HANDOFF and TODO at each coherent package; update this roadmap when the queue or scope changes. Do not duplicate the state journal in a second file.

| Package | Current status | Remaining delivery scope |
| --- | --- | --- |
| P09.8c — Silver Lorebooks II | First stateful increment implemented; validation and parity open | Sticky/Cooldown/Delay, weighted inclusion groups, character filters, global/character/chat/embedded scope; validate exact ST round-trip and activation behavior in both directions. |
| Chronicle · Linguistic Intelligence | Phase I implemented; validation pending | Audit existing Chronicle linguistic resources, morphology, semantic relations and retrieval; port licensed resources with lazy local loading, bounded memory, multilingual tests and explicit fallbacks. |
| P09.9 — Migration Studio | Preflight started | Copy-based import of chats/swipes, characters, personas, media/background images, presets, regex, lorebooks, API profiles and Chronicle/Genesis/Anima/Identity Registry/Summary. Owner excludes themes, custom CSS, appearance preferences and all other extension data. Read-only file inventory first; transactional import and full compatibility pending. |
| P10 — Narrative Magic | Planned | Arcana Fate Deck, Diverse Origin, Corvus, Mens Sana and remaining approved native narrative mechanics; preserve all earlier requirements. |
| P11 — Luminance & Atmosphere | Planned | Scene Finder, Quick Erase, Inline Edit, Golden Swipe, Quote Garden, Margin Notes, Draft Keeper, Reading Ribbon, Clean Copy, reply-to, reactions, sounds, weather and all previously approved native quality-of-life features. |
| P12 — Constellations Beta | Planned | Integrated testing, security, recovery, Android/Termux and Windows performance, migration and compatibility gates, final transition readiness. |

### Resume checkpoint

- Functional base commit [3cdd906](https://github.com/nothingsuspiciousright/Starlight-Constellations/commit/3cdd906354c996050bc460d98496dd4c57ba64e0): cartographer marginalia, per-swipe actual generation timing, empty-chat opening control, latest-story navigation and first stateful World Info runtime present.
- [CI 47742710168](https://github.com/nothingsuspiciousright/Starlight-Constellations/actions/runs/47742710168): core and Windows smoke passed; 119/120 browser tests passed. Desktop library import/read test timed out waiting for message body; mobile equivalent passed. Investigate/reproduce before claiming a fix or full green CI. Do not weaken the assertion to conceal a failure.
- P09.8c next actions: verify timer lifecycle (preview, successful commit, retry, undo, swipe and branch), group and filter behavior, exact native/ST export-import fixtures, unknown tag handling, unsupported-field preservation and ordering. Explicitly document intentionally different transactional behavior; do not claim 1:1 compatibility without pinned-version evidence.
- Original linguistic pack was reported in HANDOFF as 145 MB uncompressed; do not bundle/eagerly load it into the browser. Confirm resource licensing, version, lazy loading, memory bounds and retrieval quality.
- No real Android performance or complete provider/compatibility/recovery gate has been established by the current CI. No live ST sync, no writes into an active ST data directory, no primary library migration yet. Keep main and existing updater branch stable.

### Permanent standards

- **Starlight Velvet:** soft responsive transitions, no disruptive flashes, reduced-motion support, restrained effects.
- **Silver Thread:** consistently thin silver scrollbars and cohesive glass/filigree visual language.
- **Mobile First:** Android/Termux is a first-class target; physical-device gates remain mandatory.
- **Native First:** cohesive built-in mechanics, independent implementation, no conflicting extension dependency.
- **Memory Integrity:** never silently discard story events, evidence, hidden-knowledge permissions, branches or variants; protect source originals and report unsupported behavior.

## Release principles

- Read all history without rendering all history.
- Keep original data, display transforms and model context independent.
- Preserve every original message, swipe, unknown field and branch during migration.
- Keep credentials on the local server and bind to loopback by default.
- Prioritize measured responsiveness, correctness and recovery over visual effects.
- Write an independent implementation; credit NexusTavern's architectural inspiration without transplanting code.

## Project navigation

- [Development roadmap](docs/DEVELOPMENT-ROADMAP.md): acceptance criteria and technical checklist.
- [First Light](docs/FIRST-LIGHT.md): current prototype and limitations.
- [UI reference](design/reference/README.md): design language, attribution and usage.
- [Original reference stylesheet](design/reference/starlight-echo-tarot.css): archived visual reference, **not** runtime CSS.

## Mandatory native mechanics

All 15 selected source mechanics are required built-in capabilities for the full beta, not external installation requirements. See [Native mechanics register](docs/NATIVE-MECHANICS.md) for source links, subsystem ownership, milestone targets and acceptance tests.

- [St-Scene-Finder](https://github.com/nothingsuspiciousright/St-Scene-Finder) — Library / Scene Finder (0.1.x → 0.4.x)
- [ST-facets](https://github.com/nothingsuspiciousright/ST-facets) — Identity / Persona (0.2.x → 0.4.x)
- [Recap-Chronicle](https://github.com/nothingsuspiciousright/Recap-Chronicle) — Memory / Chronicle, Genesis, Anima (0.3.x)
- [ST-Gemini-cache](https://github.com/nothingsuspiciousright/ST-Gemini-cache) — Observatory / Provider Layer (0.2.x → 0.4.x)
- [ST-Palimpest](https://github.com/nothingsuspiciousright/ST-Palimpest) — Memory / Manual Memory Book (0.2.x → 0.3.x)
- [ST-Recap-Savings](https://github.com/nothingsuspiciousright/ST-Recap-Savings) — Observatory / Context Engine (0.2.x → 0.3.x)
- [ST-extension-order](https://github.com/nothingsuspiciousright/ST-extension-order) — Settings / Workspace (0.1.x → 0.4.x)
- [ST-counter](https://github.com/nothingsuspiciousright/ST-counter) — Reader / Observatory (0.0.x → 0.2.x)
- [ST-Diverse-Origin](https://github.com/nothingsuspiciousright/ST-Diverse-Origin) — Narrative / Opening Engine (0.2.x)
- [ST-Arcana-Fate-Deck](https://github.com/nothingsuspiciousright/ST-Arcana-Fate-Deck) — Narrative / Arcana (0.2.x → 0.4.x)
- [ST-weather-effects-extension](https://github.com/nothingsuspiciousright/ST-weather-effects-extension) — Atmosphere / Visual (0.4.x)
- [ST-incognito-mode](https://github.com/nothingsuspiciousright/ST-incognito-mode) — Privacy / Presentation (0.1.x → 0.4.x)
- [ST-ambient-soundscape](https://github.com/nothingsuspiciousright/ST-ambient-soundscape) — Atmosphere / Audio (0.4.x)
- [ST-Corvus-Dark-Academia-Engine](https://github.com/nothingsuspiciousright/ST-Corvus-Dark-Academia-Engine) — Narrative / Corvus + Atmosphere (0.3.x → 0.4.x)
- [SillyTavern-PicturePrompt](https://github.com/RetroVioletRed/SillyTavern-PicturePrompt/tree/main) — Identity / Celestial Gallery / Multimodal Prompt Engine (0.2.x → 0.4.x); independently designed native equivalent.

## Mandatory core requirements

[Core Requirements](docs/CORE-REQUIREMENTS.md) defines baseline functionality (C01–C11): storage/history, reader, characters/personas, lorebook activation, Prompt Manager, independent display/prompt regex, macros/commands, chat/branching, provider settings, workspace and recovery. Full beta requires both the core acceptance gates and the 15 native mechanics. Compatibility claims require pinned-version fixtures and tests.

**Appearance Studio (required):** native customizable background and panel blur, typography, spacing, colors, transparency, layout and saved theme profiles with live preview. Basic controls in Reading Constellation (0.1.x), full studio in Identity & Luminance (0.4.x); see [Core Requirements](docs/CORE-REQUIREMENTS.md).

## Implementation queue

[Master TODO](TODO.md) consolidates the approved roadmap and requirements into ordered tasks with stable IDs, dependencies and release gates. Start with First Light reader hardening; all later functionality remains in scope.

## Spectrum · STscript — approved 2026-12-10

See [the owner-approved 17-package programme](docs/stscript-roadmap.md) for scope, delivery evidence and exclusions.
