# ✧ Silver Grimoire — changelog

First public beta. Keep backups and try it on a separate library before moving important stories.

## 0.5.0-beta.1 — 2026-12-24

### Reader and library

- Mobile-first virtual reader with bounded rendering, compact celestial controls, configurable typography, weather, and independent global/story appearance. Moon Garden reuses the Plain Doll’s pale moon, white petals and silver mist in May–August or explicitly summer scenes with moonlight, evening, twilight or night (including compatible festival/fair/hanami scenes); it has its own preview and toggle, and bounded stillframes.
- Scene Finder: incremental local indexing, results grouped by related chat branches, deduplicated shared messages, cancellable searches, progress, and transparent damaged-history diagnostics with original-file export.
- Cleaner character and persona libraries, contextual message actions, and compact headers. Lunar Bookmarks retain multiple favorite scenes; Reading Ribbon stores one reading position per story and is edited only in book mode. Choose V or the Plain Doll as the home guardian; their greetings and correspondence are independent while the letter collection is retained.

### Living story memory

- Chronicle volumes, Genesis/Anima evidence, World Pulse, Psyche, ECHO, Nomina, Lacuna and Personae cooperate under a shared context budget with source and knowledge-boundary tracking.
- Branch-aware restoration of the common past after a time jump, distinct retained knowledge, and preservation of unchanged events where the evidence supports them (the “Burger Effect”).
- Improved causal and cross-language retrieval with optional local semantic tools; confirmed facts remain distinct from suspicions and restricted audiences.
- Simple Chronicle mode offers a single bounded volume/audit cycle, while the advanced view remains available. Unresolved evidence and partial operations are not silently promoted or retried forever.

### Generation, import and recovery

- Background generation and saved responses, immediate explicit stop with operation-scoped, expiring reader notifications, Recovery Vault for interrupted fragments, and guarded Continue/swipe behavior.
- SillyTavern-style JSONL, V2 card and preset import, supported prompt macros/STscript, regex and model connection options. The compatibility scope is documented in [the comparison guide](docs/silly-compatibility.md).
- Spectrum in Silver Control Atlas groups advanced macros, variables, Quick Replies, STscript, library and cognitive tools. Quick Replies are opt-in; enabling them restores the small ✧ control beside the composer.
- Observatory and Prompt View explain downloadable and copyable diagnostic reports, distinguish recorded requests from current previews and identify reports that may contain private story material.
- Settings Checkpoint now keeps three library-wide snapshots and a separate pre-restore safety copy, available even from home; existing per-story snapshots are preserved while their shared settings are projected into the new history. Restoring never writes individual story revisions. Backup Manager and Starbridge preserve local state and support guarded migrations. Updater checks active operations and avoids replacing a running writer; verified npm lockfile changes and flat pinned overrides use isolated npm ci with rollback on failure.

### Installation and documentation

- Silver Grimoire is part of the Starlight Constellations ecosystem. Bilingual [quick start](docs/QUICKSTART.md) / [руководство](docs/QUICKSTART.ru.md), original astrolabe emblem, architecture, compatibility and release evidence.
- Fresh-install walkthrough verified with a local mock provider, desktop/mobile Chromium, imported V2 card, selected ST preset, saved reply, and reopen without a duplicate request. No real provider charges.
- Runtime dependency updates (Moment 2.31.0 and lodash-es 4.18.1), a reproducible npm lockfile, and 0 known vulnerabilities reported by the runtime npm audit. Earlier local full test run: 1628 passed, 38 skipped, 0 failed, with the pinned tokenizer resources installed. All 534 bundled linguistic files passed byte verification. Licensing/provenance review is separate from feature tests. See [release acceptance](docs/FINAL-ASCENSION.md).
- The pre-versioning [integration CI](https://github.com/nothingsuspiciousright/Silver-Grimoire/actions/runs/51640876299) passed upstream, browser and deployment jobs, including the Starbridge restart/rollback regression. The beta candidate is independently gated on the same full suite.

### Known limits

- Individual native chat import: 20,000 messages and 64 MiB. Searching many chats does not remove this per-file limit.
- Supported SillyTavern features are not universal extension parity. The direct wire comparison covers specified scenarios, not every model or extension.
- Real-provider cache behavior, billing, generation quality and policy behavior are not guaranteed by local diagnostics or synthetic benchmarks.
- Physical Android long-session performance, native Windows/Termux installation and migration, and power-loss behavior need separate verification beyond browser emulation and local fault injection.
- The [third-party notices](THIRD_PARTY_NOTICES.md#linguistic-resource-clarification-24-december-2026) record the official RuWordNet CC BY-SA 4.0 statement, attribution, adaptations and remaining ambiguity regarding the 2021 SQLite export. This is not a blanket legal clearance. Optional local linguistic resources are not required for basic operation.
- Back up existing data before updating. Original malformed history files are kept intact for diagnosis rather than silently reconstructed.
