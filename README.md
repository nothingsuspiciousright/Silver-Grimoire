<p align="center"><img src="docs/assets/silver-astrolabe.svg" width="112" height="112" alt="Silver Grimoire astrolabe"></p>

# ✧ Silver Grimoire

*Part of the Starlight Constellations ecosystem.*

[Official project and brand policy](TRADEMARKS.md) · Independent forks are welcome under AGPLv3; please identify them accurately.

*Every story is a star. Every world, a constellation.*

**A local-first AI roleplay and literary storytelling workspace, designed for stories that last.** Built for Android + Termux from the beginning, with a full desktop interface. Starlight brings the chat reader, character library, SillyTavern-compatible prompt tools, and source-aware long-term memory into one application.

**Public beta · v0.5.0-beta.1 · Node.js 22+ · AGPL-3.0-only**

> Silver Grimoire is a public beta under active stabilization, not a certified stable release. Keep backups and try it on a copy of your library first. The `main` branch carries the tested beta; ongoing development takes place on [`dev`](https://github.com/nothingsuspiciousright/Silver-Grimoire/tree/dev).

[Quick start](docs/QUICKSTART.md) · [Быстрый старт](docs/QUICKSTART.ru.md) · [How it works](docs/ARCHITECTURE.md) · [SillyTavern compatibility](#sillytavern-compatibility) · [Offline test laboratory](docs/release-laboratory.md) · [Current release gates](docs/FINAL-ASCENSION.md)

## Why Starlight?

A long roleplay is more than a list of messages. Characters change, objects move between owners, promises become overdue, secrets acquire new witnesses, private jokes gain meaning, and discarded swipes belong to a different possible story. A plain summary cannot reliably distinguish all of those things.

Starlight makes narrative continuity a responsibility of the application as well as the model: it preserves the original story, records derived memories with their sources, and selects useful context for the next scene. You keep control of the history, presets, provider, context budget, and which memories are in play.

### What you can do

- **Read and write in comfort.** A mobile-first silver celestial interface, literary formatting, book mode, configurable appearance, compact message actions, swipe variants, branches and local Scene Finder. Hidden technical notes do not interrupt the prose and can be inspected separately.
- **Build a living world.** Chronicle volumes, verified facts, character development, current world state, remembered phrases, unresolved questions, names and evolving NPC profiles participate in a single prompt pipeline.
- **Bring your own models and presets.** OpenAI-compatible chat completion and native Gemini/Anthropic routes, adjustable sampling, lorebooks, macros, regex, Quick Replies, supported STscript commands and inspectable requests.
- **Work on long stories.** Bounded rendering, lazy swipe loading, indexed recall, configurable memory and response budgets, automatic protection of recent history. Exact originals remain available when an important recap is missing or disputed.
- **Leave a generation running.** The local server owns active generation independently of the browser tab. Return to a saved reply or recover an interrupted fragment. The stop control remains explicit; duplicate job IDs are guarded even across server restart. Termux and the provider connection must still be running for a request to finish.
- **Keep your library yours.** Local storage, server-side connection credentials, backups, revision-aware editing and JSONL import/export. Migration works from a separate copy, not a shared writable SillyTavern data directory.

## How memory works

Starlight separates **what happened**, **what is true now**, **what someone knows**, and **what matters to this particular scene**.

**Memory is more than retrieval.** A conventional RAG-style retrieval layer can find text that resembles the current scene, but similarity alone does not establish whether that text describes a current fact, a past state, a character's belief, a private conversation, or an abandoned timeline. Silver Grimoire treats retrieval as a way to find evidence, not as a verdict about what is true.

Each reviewed memory has a narrative context: its source and selected revision, its place in the timeline, current or historical status, established audience, and relevant connections to other records. If a character once held a key and later handed it over, both events remain meaningful; the former possession is history, the latter is the current state, and neither proves who witnessed the transfer. The compiler can retrieve the old state when the story calls for it without presenting it as present reality.

Local semantic search, verified evidence and the stateful memory layers work together within a shared context budget. See the [reproducible offline comparison and causal-link ablation](https://github.com/nothingsuspiciousright/Silver-Grimoire/blob/d103768dced89682264726aad0cc6ba2c83e1ad8/benchmarks/memory-comparison-2026-12-24/README.md) for measured trade-offs, initial misses and the subsequent historical-state repair. These tests assess delivered evidence, not guaranteed reasoning by a language model.

| Layer | Responsibility |
| --- | --- |
| Chronicle | Source-bound volumes of past scenes; searchable archive instead of ever-growing raw prompt history. |
| Genesis / Anima | Reviewed events, facts and evolving states, with evidence, time and character knowledge. |
| World Pulse | Current world state: locations, possessions, obligations, discoveries, relationships and changes. Replayed from the selected story variants. |
| Psyche / Metamorphosis / Palimpsest | A character's attributed inner world, development and owner-specific associations over time, without treating speculation as fact. |
| ECHO / Nomina | Exact meaningful quotations, shared jokes, alternate names and nicknames, with source and audience where established. |
| Personae | Incremental character profiles from the story, including appearance, behaviour and relationship perspectives. Unlearned details stay unknown. |
| Lacuna | Open questions, checked against later evidence; resolved and obsolete questions can move into an archive instead of accumulating forever. |
| Evidence / Mirror / Astral Auditor | Source and audience verification, candidate review and recovery; unsupported claims can remain quarantined. |
| Living Memory / Semantic Navigator | Select relevant verified records, archive passages and eligible world-state history within a shared budget. Optional local linguistic/semantic tools enhance retrieval. |

The memory systems are **not independent chat extensions that all inject their own unrestricted prompts**. They share source identity, eligibility checks and context allocation. Current obligations and critical state are protected; old, less relevant records can leave the prompt without being deleted from storage.

At each turn the compiler uses the selected swipes, active branch, persona, preset, lorebooks and relevant memory. Generated prose and reserved annotations can update local state. Volume creation and semantic auditing use the configured auxiliary workflow; ordinary recall and annotation replay do not call a second model on every turn.

The model may still misunderstand a fact, write a weak scene or ignore an explicit knowledge boundary. Starlight gives it evidence and constraints; it does not promise perfect model compliance.

For the request lifecycle, cache strategy, failure behaviour and module boundaries, see [Architecture](docs/ARCHITECTURE.md).

## SillyTavern compatibility

Starlight is an **independent client with a deliberate compatibility layer**, not a skin for SillyTavern and not a claim of universal extension compatibility.

| Area | Implemented scope / evidence |
| --- | --- |
| Chat and identity data | SillyTavern JSONL histories and swipes, character/persona and lorebook workflows; original import preserved, unsupported fields or formats handled according to the migration contract. |
| Presets and prompt assembly | ST prompt ordering, depth, roles, macros, World Info/lorebooks, prompt regex and sampling settings in supported configurations. The ST-preset processing mode aims to reproduce the selected ST request rather than the native default. |
| Request parity | A pinned **real SillyTavern server** and Starlight produced byte-identical JSON bodies, method and path in **20 selected Custom Chat Completions scenarios** on a local HTTP provider. Fixed responses were saved equivalently. [Reproduction and boundaries](docs/silly-compatibility.md). |
| Macros 2.0 | The pinned upstream engine is integrated, selected automatically after a startup self-test; portable Spectrum fallback is available. The reference registry covers 93 built-ins and 31 aliases, with representative tests. [Macro details](docs/macros-compatibility.md). |
| STscript / Quick Replies | Upstream language parser, closures, pipes and scoped variables, adapted to the Starlight host with supported commands, script preview, dialogues, selected story actions and explicitly enabled automation. [Supported scope](docs/stscript-compatibility.md). |
| Providers | OpenAI-compatible and native routes, JSON and SSE. Latest lab tested 30 successful simulated configurations and eight expected pre-transport rejects. [Lab](docs/release-laboratory.md). |

Compatibility is tested at the **outbound HTTP boundary**, not merely by importing a preset or comparing a browser-side array. This does not establish parity for every third-party extension, browser-host command, text-completion route, multimodal configuration, or provider. Native Starlight memory can intentionally change the prompt when enabled.

## Run locally

New here? Follow the [Quick start](docs/QUICKSTART.md) or [руководство на русском](docs/QUICKSTART.ru.md), from installation to your first saved reply.

Requirements: Git, Node.js **22 or newer**, npm and a modern browser. A configured provider is needed for AI generation, but not for reading, searching, editing or building a local prompt preview.

```sh
git clone https://github.com/nothingsuspiciousright/Silver-Grimoire.git
cd Silver-Grimoire
npm ci --omit=dev --ignore-scripts --no-audit --no-fund
npm start
```

To follow ongoing development instead of the main snapshot, clone with `--branch dev`. If you already track the former `experiment/silly-streaming` branch, see the [one-time branch migration](docs/UPDATER.md#development-branch-rename).

Open **http://127.0.0.1:8787**. On Android run the commands inside Termux; on Windows the included `Start-Starlight.bat` launcher is another option. The launcher can install missing pinned runtime dependencies; the optional original SillyTavern gateway has its own setup and verification. No API key is needed for the test laboratory.

On Termux, the launcher requests the app-wide Android wake lock once, with a bounded wait. The stability report records whether the request succeeded, failed or was unavailable; success does not guarantee that Android keeps the process scheduled. Disable the request with `STARLIGHT_TERMUX_WAKE_LOCK=off npm start`. Because the lock is shared with other Termux sessions, Starlight never releases it automatically. Run `termux-wake-unlock` when you no longer need it (this can affect other background Termux services).

1. Set up a connection and select a model in Connections.
2. Create a story or import a **copy** of a JSONL chat. Configure the character, persona, and preset.
3. Choose memory settings appropriate to the story and available context. Use Observatory to preview the prompt before a paid request.
4. Back up before changing versions. [Migration Studio](docs/MIGRATION-STUDIO.md) and [Updater](docs/UPDATER.md) describe the guarded workflows.

The default server is local; selected prompt content is sent to the configured model provider when you generate. Local-first does not mean the selected remote model runs offline. Provider charges and caching depend on that provider.

## What has actually been tested?

A clean checkout of the preceding development preview was installed using the documented commands. Two independent desktop/mobile Chromium walkthroughs imported a V2 card and an ST preset, configured a loopback model through the UI, sent and saved a real reply, and reopened it without duplicate requests. Native Windows and Termux were not separately executed in those walkthroughs.

The [offline release laboratory](docs/release-laboratory.md) (24 December 2026) uses disposable synthetic stories, local mock providers and actual compilation/recovery paths, not private user stories.

| Test | Result | Qualification |
| --- | --- | --- |
| Dense long-story recall | 18/18 target World Pulse records across 1k, 3k and 10k-message fixtures; 23,996 maximum measured memory tokens under 24k configured budget | Six bilingual queries per size; correct recorded audiences, not model reasoning. |
| Reader performance | 20k-row JSONL opened in 1.39 s desktop / 1.25 s Pixel 7 emulation; cold jumps p95 69/56 ms | Shared cloud host, headless Chromium; not a physical Android phone. |
| Cross-layer correctness | Seven reproduced issues across timelines, ECHO, macros and recovery repaired; 335/335 available local Node tests and 12 targeted browser checks passed after integration | Local checkout subset, not the entire CI suite. |
| ST compatibility | 20 selected direct reference-server matches; 30 successful simulated protocol configurations | Distinct earlier direct comparison and latest offline simulator; not actual provider billing or universal parity. |

Install the pinned optional tokenizer pack with `npm run tokenizer:install` before reproducing the full test suite. Reproduce with `npm test`, `node scripts/release-stress-lab.mjs --dense --strict 1000 3000 10000`, and the commands in the lab report. The [SillyTavern differential harness](docs/silly-compatibility.md#воспроизведение) uses a pinned upstream checkout and local fixture server.

### Known limits and release priorities

The pre-versioning integration run passed all three jobs ([GitHub Actions](https://github.com/nothingsuspiciousright/Silver-Grimoire/actions/runs/51640876299)). This beta is subject to the same full regression gate; passing tests do not establish universal compatibility or production readiness.

- The beta's individual chat import currently has a **20,000-row / 64 MiB limit**. Larger synthetic memory workloads are not proof of larger file import support.
- Physical Android RAM, battery, thermal behavior, keyboard and long-session measurements remain gates for a stable release. Desktop/mobile emulation is not a device benchmark.
- Real-model narrative quality, previously unseen plots, actual provider caching and billing need separate evaluation. Local prefix stability cannot guarantee remote cache hits.
- Compatibility is extensive but scoped: not all STscript host commands, third-party extensions or settings are supported.
- Source-grounding and privacy depend on the evidence present. A genuinely mandatory memory set can exceed its budget; Starlight reports this instead of silently deleting protected information or increasing the configured limit. Some cross-layer edge cases remain tracked.
- Release packaging, migration and third-party rights review remain distinct from passing the local tests.

## Documentation

- [Architecture and request lifecycle](docs/ARCHITECTURE.md) — a current map, rather than the original prototype plan.
- [Offline release laboratory](docs/release-laboratory.md) · [Final Ascension acceptance](docs/FINAL-ASCENSION.md) · [Handoff journal](HANDOFF.md) — measured evidence, limitations and development history.
- [Prompt engine](docs/SPECTRUM-ENGINE.md) · [Observatory](docs/OBSERVATORY.md) · [Local tokenizer](docs/LOCAL-TOKENIZER.md) — compilation and diagnostics.
- [Memory Era](docs/MEMORY-ERA.md) · [Psyche design](docs/ETERNAL-MEMORY-PSYCHE.md) · [Memory release gate](docs/memory-release-gate.md) — detailed historical specifications; later implementation supersedes earlier milestones.
- [Identity and Worlds](docs/IDENTITY-WORLDS.md) · [Narrative Foundations](docs/NARRATIVE-FOUNDATIONS.md) · [Celestial Manuscript](docs/CELESTIAL-MANUSCRIPT.md) · [Mobile-first policy](docs/MOBILE-FIRST.md).
- [Roadmap](ROADMAP.md) · [Core requirements](docs/CORE-REQUIREMENTS.md) · [Development roadmap](docs/DEVELOPMENT-ROADMAP.md) · [Historical TODO](TODO.md) — planned and historical items, not a feature checklist for the current build.

For the beta changes and limitations, see the [changelog](CHANGELOG.md).

## Credits and license

Created by [nothingsuspiciousright](https://github.com/nothingsuspiciousright). Inspired by [NexusTavern](https://github.com/EatsMoss/NexusTavern) (paged reading and server architecture) and [SillyTavern-PicturePrompt](https://github.com/RetroVioletRed/SillyTavern-PicturePrompt/tree/main) (visual references). Starlight's original application is independent; integrated SillyTavern components retain upstream authorship and license notices. See also [design reference credits](design/reference/README.md).

Special thanks to [Rivelle](https://github.com/RivelleDays/SillyTavern-MoonlitEchoesTheme) for Moonlit Echoes and its visual inspiration, and to [Pyrxpia](https://github.com/Pyrxpia), creator of [Sola (Flame / Kindling)](https://pyrxpia.github.io/sola-hub/) for inspiration behind the structured scene-header format.

Original project code is licensed under [GNU AGPLv3](LICENSE) (AGPL-3.0-only). See [COPYRIGHT](COPYRIGHT.md) and [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES.md) for attribution, upstream components and remaining third-party rights review.

*Made for the small details that make fictional worlds feel alive.*
