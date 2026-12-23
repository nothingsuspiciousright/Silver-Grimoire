# ✧ Release packages — functional delivery queue

Owner request 2026-12-06: deliver coherent functional packages rather than frequent tiny user-facing updates. Each package has a usable workflow, regression evidence, one primary integration commit where practical, and updated TODO/HANDOFF. Internal fixes may be needed for correctness; do not declare a release stable until tests and relevant device gates pass. This schedule groups, not replaces, [Master TODO](../TODO.md), [core requirements](CORE-REQUIREMENTS.md) and [native mechanics](NATIVE-MECHANICS.md). Version numbers follow actual implementation rather than promises.

| Package | Scope | Acceptance |
| --- | --- | --- |
| P01 Library Orbit | Catalog, metadata revisions, tags, collections, favorites, recent, archive/restore, checksum, offline backup/restore; basic title/tag search | Preserve exact originals; test conflict, restart, backup and restoration. |
| P02 Narrative Foundations | Storage ADR, stable chat/message/swipe/branch IDs, editable revisions, create/edit/delete/undo, alternatives, branch/clone, drafts, restore and recovery | Copy-only migration, no loss, no stale writes; G1/G2 device and recovery gates before primary data use. |
| P03 Identity & Worlds | Character cards V2/V3, persona editor/lock, Facets, alternate greetings, individual scenario, assets/thumbnails, Celestial Gallery, lorebook editor/import/export | Preserve unknown fields and per-chat identity; correct assets and export. |
| P04 Celestial Manuscript | Safe Markdown, RU/EN, statblocks, mobile_header, reasoning, transitions, diary/letter/note, U+2800, opening drop cap, display regex, book mode | No original mutation; virtualization and anchor regressions; safe fallback. |
| P05 Silver Grimoire & Horizon | Library home, RP layout, optional desktop workspace, Astral Orbit, complete Appearance Studio, local themes/profiles, mobile ergonomics | Review phone widths, orientation, keyboard, reduced motion and performance. |
| P06 Spectrum Engine | Presets, Prompt Manager, prompt regex, macros, Author's Note, lore activation, budget/roles/depth, snapshot and preview | Golden ST fixtures and explicit compatibility matrix; no hidden duplicate injections. |
| P07 First Generation | OpenAI-compatible custom API, profiles, model settings, stream/stop/retry/continue/regenerate, media capability and permission, provider adapters | Mock and opt-in real tests; cancellation and stale-chat safety. |
| P08 Observatory | Counter, Recap Savings, Gemini Cache diagnostics, Prefix Guardian, exact payload inspection, usage, quota | Distinguish estimates/provider usage; no extra paid requests or credential leaks. |
| P09 Memory Era | Chronicle, Genesis, Anima, Palimpest, tomes/epochs, bilingual entities, secrets, provenance, memory budget and migration | Test missing recaps, alternate timelines, source coverage, permissions and dedup. |
| P10 Narrative Magic | Arcana Fate Deck, Diverse Origin, Corvus | One-turn/first-turn constraints, state isolation, optional visuals/audio and retry policy. |
| P11 Luminance & Atmosphere | Full Scene Finder (including message-level AND and branch grouping), bookmarks, Quick Erase, Inline Edit, Quick Replies/slash, Golden Swipe, Quote Garden, Margin Notes, Draft Keeper, Reading Ribbon, Clean Copy, reply/reactions, weather/audio, Incognito and panel order | All native mechanics covered, no idle resource churn; test real device. |
| P12 Constellations Beta | Full import/export/migration, security, backups, compatibility, integrated tests, Android/Termux and Windows performance, installer/docs | All core/native gates with evidence or explicitly agreed exceptions. |

No ST-style group chats. Multiple NPCs within one ordinary story remain supported. Mobile first; routine manual testing on Windows, real Android gates remain mandatory. No migration of live ST data.

P01 v0.1.0-dev.2: owner smoke reported successful; CI 47702043337 core/browser/Windows passed. P02 v0.1.1-dev.1: functional working-story preview, tests pending; remaining gates and limitations in NARRATIVE-FOUNDATIONS.md. P03 next after P02 verification. Keep existing dev branch for BAT compatibility. Full Scene Finder is not equivalent to current title/tag search.

P03 v0.1.2-dev.1: native identity, local media, lorebooks and owner-requested backgrounds preview implemented; CI pending. P02 owner smoke successful, 38/40 browser passed (two ambiguous library selectors corrected). P04 next after review. See IDENTITY-WORLDS.md for limitations.


P04 v0.1.3-dev.1: native manuscript display, book mode, display regex preview implemented; CI pending. P03 core/Windows and 42/44 browser passed; background slider test locator corrected. P05 next after review.

P04 additionally includes explicit demo seeding for owner visual testing (3 stories, character/persona/facet/lore data, gallery emblems); no existing library overwritten.

P05 v0.1.4-dev.1: visual family, native story portraits, expanded Appearance Studio and theme profiles implemented; new CI pending. P04 fully green (50 browser tests + 8 benchmarks, core and Windows). P06 Spectrum Engine next after review.

P06 v0.2.0-dev.1: local Spectrum compiler preview, preset import/editor, story settings, lore/macros/regex subsets, allocation and inspector. CI pending. P07 after review of actual preset payload and compatibility gaps.

P07 v0.3.0-dev.1: First Generation OpenAI-compatible adapter and preview, atomic successful persistence, optional explicit media, volatile keys; CI and owner real provider smoke pending. P08 next after review.

P08 v0.4.0-dev.1: Observatory, numeric audit and payload inspection, passive caching, allocated savings, compact Prompt Manager. CI pending. P09 Memory Era follows verification.

P09.1 v0.5.0-dev.1: local review-first memory foundation, exact source hashes, protected tail, manual archives and evidence, shared budget and archive savings. See MEMORY-ERA.md; full P09 scope remains open, CI pending.

P09.2 v0.5.0-dev.2: native Summary overlay, explicit isolated auxiliary draft requests and chronology-correct archive placement; CI 47727308217 all jobs passed. P09 remains open.

P09.3 v0.5.0-dev.3: independent native Palimpest workflow, rolling source snapshots, server-side checkpoint/resume and injection settings, responsive character catalogue; CI 47729330395 passed. Full P09 semantic graph and migration remain open.

Owner clarification 2026-12-07: P09.4–P09.7 complete automation, Genesis/Anima, semantic memory and stabilization. P09.8 Regex/Preset/World Info Compatibility includes full detailed ST lorebook editing and bidirectional file round-trip with equivalent activation; no live synchronization. P09.9 Migration Studio performs staged import from copies before P10. P12 retains final migration, security, compatibility and device gates. See TODO WI01–WI06.

P09.8 owner refinement: ST-style compact Preset Scripts inside Prompt Engine, central Regex & Macros showing globals and the current active preset, independent scope switches, copy/move both ways, native global ST JSON import/export and a bounded same-engine tester. See TODO RX01–RX06. This is planned scope, not an implemented feature.

P09.5 v0.5.0-dev.5: independent Genesis/Anima, isolated evidence extraction, ASK, candidate edit/review and source checkpoints, bilingual registry proposals and explicit current-state slot replay; CI pending. P09.6 semantic graph and P09.7 validation still open.

P09.6 v0.5.0-dev.6 first increment: reviewed Stable Memory and Deep Archive, local bilingual retrieval, source-bound relation review and opt-in branch inheritance; CI pending. Automatic capsule generation/audit and richer semantic/epoch architecture remain open.

P09.7 v0.5.0-dev.7: first stabilization increment, archive fallback continuity gate, protected-tail budgeting, diagnostics and synthetic context matrix. CI pending; full semantic quality and real-device gates remain open.

P09.8a v0.5.0-dev.8: first native Regex Studio and shared prompt/display projection. CI pending; full ST and Sola fixture parity not yet established. World Info next increment.

P09.8b v0.5.0-dev.9: first detailed World Info editor and native stateless activation expansion; regex visual refinements and universal thin scrollbars. CI pending. Full ST behavioral and round-trip parity remains an acceptance gate.

P09.8c — native stateful World Info, inclusion groups, explicit identity filter mapping and global/character/chat/embedded scopes. Transactional timer semantics intentionally differ from ST's mutation at scan time. Remaining exact parity tests and migration work tracked in TODO. CI pending.

Owner scope update 2026-12-07: visual Narrative Orbits is optional/deferred; branching and provenance stay. Stability Release precedes P10. Quick Erase and Inline Edit belong to P11 (TODO ID16a/b).
