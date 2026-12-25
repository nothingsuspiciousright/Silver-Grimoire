# ✧ Inside Starlight Constellations

Current implementation overview · v0.5.0-beta.1 · December 2026

This document describes the public beta snapshot, not the early First Light prototype and not a promise of a stable release. Detailed design documents and journals may contain older specifications. Follow the linked implementation and executable tests for the current behaviour.

## 1. One local application, two boundaries

The browser is a responsive reader/editor; the Node.js server owns the story library, revision state, credentials, prompt compilation and provider transport. There is no dependency on the SillyTavern browser DOM. The project's native interface is distinct from the upstream-compatible language and transport components it integrates.

```mermaid
flowchart TD
  UI["Browser · reader, editor, Observatory"] --> Server["Local Node.js server"]
  Server <--> Store["Local library · originals, revisions, assets"]
  Store --> Sources["Selected story / revision / swipes"]
  Sources --> Replay["Chronicle, evidence and World Pulse replay"]
  Sources --> History["Recent history and recap projection"]
  Replay --> Select["Living Memory · eligibility and recall"]
  History --> Compiler["Spectrum · compile and budget"]
  Select --> Compiler
  Preset["Preset, persona, character, lorebooks, references"] --> Compiler
  Compiler --> Gateway["Gateway · protocol conversion"]
  Gateway <--> API["Configured model provider"]
  Gateway --> Save["Server-owned generation job / recovery"]
  Save --> Store
  Store --> UI
  Store --> Audit["Configured volume / audit workflow"]
  Audit --> Store
```

The diagram shows data flow and responsibility, not a literal function call graph. Auxiliary generation is optional/configured separately; the normal local selection path does not need another inference call.

Start at [server.js](../server.js), [generation.js](../lib/generation.js), the [Spectrum compiler](../lib/spectrum-core.js) and [narrative store](../lib/narrative-store.js).

## 2. Original story versus derived memory

**Original messages are the evidence.** A stored assistant message can contain prose, a literary recap, a pose/status block, and reserved hidden annotations. Display projection may omit technical notes or format the prose; the source row and its chosen variant remain available for inspection.

- Recent history retains actual dialogue and the current narrative situation. Eligible older rows can be represented by their recaps. Missing or detectably inconsistent recaps fall back to original text, within context limits.
- Chronicle volumes cover verified source ranges. Valid coverage displaces its corresponding old history from the ordinary prompt, not from disk. Edited, rejected, switched or stale sources cannot silently retain the authority of a verified current record.
- Derived facts have identities, evidence references and, where applicable, knowledge scopes, timeline or owner. Review candidates are not equivalent to approved facts. A quotation may prove that a sentence was spoken without proving a listener's knowledge of every fact mentioned in the narration.
- Memory and source selection use the current story revision and selected swipes. Named timeline replay separates current state from alternate history. Returning to an earlier branch can restore its own verified state or character profile; uncertain/mixed boundaries remain conservative.

Relevant implementation: [Chronicle service](../lib/chronicle-service.js), [memory core](../lib/memory-core.js), [stable memory](../lib/stable-memory.js), [knowledge projection](../lib/knowledge-projection.js), [named timeline mapping](../lib/world-pulse/source-timeline.mjs).

## 3. Separate responsibilities within memory

A single fictional event may have several useful representations. They must not become competing, contradictory authorities.

**Example:** In a railway story, Ada lends Ben a blue compass in a private conversation. They invent a joke about the compass having diplomatic immunity. Months later Ben loses it; a station clerk joins the story and learns that an object is missing, but not the private joke.

| Representation | What it should preserve |
| --- | --- |
| Chronicle | A dated account of the loan, the joke and the later loss, with source positions. |
| Genesis | The historical loan/transfer supported by its evidence. |
| Anima / Psyche / Metamorphosis | Ben's established beliefs and changes in his attachment, separated from anything merely guessed. |
| Palimpsest | The personal association between the compass and its shared joke, where supported by evidence. |
| World Pulse | The compass's current status and obligations that remain live. Its changed status does not erase the loan. |
| ECHO | The actual memorable words of the joke, with attribution and confirmed audience. |
| Nomina | Any established nickname or alternate form of address and, when available, who uses it. |
| Personae | A source-grounded profile of the clerk; appearances, tendencies and relationship-specific impressions develop only when learned or observed. |
| Lacuna | An unresolved question about the compass, closed or archived when later evidence makes it resolved or irrelevant. |

Memory selection should present the appropriate current and historical material without granting the clerk a private conversation they never heard. A callback to the joke should remain possible for the people who did hear it. The example is a design illustration, not a measured model-generation result.

### Who knows what?

The source and audience are separate dimensions. Private narration, private beliefs, observed actions, hearsay, explicit disclosure and public facts have different meanings. [Knowledge projection](../lib/knowledge-projection.js), [ECHO](../lib/echoes.js), [Personae](../lib/npc-profiles.js) and [World Pulse](../lib/world-pulse/adapter.mjs) cooperate with source validation. Mixed objective and subjective information must not make everyone in a scene omniscient.

This is a narrative knowledge contract, **not a security sandbox inside the language model**. Narrator-only material may be present with restrictions. Character-specific permissions can be wrong if evidence is ambiguous; a model can ignore correctly supplied permissions. The release lab tests the selected data and labels, not perfect fictional behaviour.

### How memory changes

Normal responses may include recognized `SC_MEMORY` and `SC_WORLD_DELTA` envelopes. They are hidden in the ordinary reading view, not discarded. Local parsers and replay operate on the selected source. Derived records can be verified, updated, deferred, superseded or quarantined; validated history remains available. Chronicle compression and evidence auditing have their own configured auxiliary lifecycle, with source/revision guards and recovery. Explicit auxiliary jobs and optional features that request the provider can have a cost.

Related code: [World Pulse core](../lib/world-pulse/core.mjs), [Psyche ledger](../lib/psyche-ledger.js), [Metamorphosis](../lib/metamorphosis.js), [Nomina](../lib/nomina.js), [Lacuna](../lib/lacuna.js), [Astral Auditor](../lib/astral-auditor.js).

## 4. Context selection and caching

Memory has finite space even when the disk archive grows much larger. The compiler determines the input capacity after reserving output, then uses actual token measurement or a documented estimator, depending on the available tokenizer. It protects the current narrative and genuinely mandatory memory, ranks eligible historical material, and selects complete useful records within the configured remaining budget. Optional material can be omitted from this request without removal from storage.

The World Pulse contextual hand can defer older source-covered knowledge and historical state under pressure, while preserving active obligations, current state, recent/unverified material and restrictive audience anchors. The Semantic Navigator and Astral retrieval layers rank passages using local evidence, lexical/concept and bilingual signals; optional local features can improve discovery. A direct new cue, rare terms and current scene relevance matter more than long generic background.

The compiler also tries to place changeable memory near the active end of the prompt and keep stable blocks reusable. Depth-based preset inserts, recap transitions, history trimming, stochastic macros, lorebook changes and revised memory can legitimately change a serialized prefix. The [Observatory](OBSERVATORY.md) distinguishes an estimated local prompt from a captured outgoing payload and provider-reported usage. Even an exact shared prefix does not prove a provider cache hit or a lower bill.

When protected material exceeds the chosen budget, the application reports pressure rather than silently deleting critical memory or raising the user's configured memory allocation. This can leave little or no room for optional archive recall. The [release lab](release-laboratory.md) documents both the pressure failure and the ranking repair.

Implementation: [World Pulse pressure hand](../lib/world-pulse/pressure-hand.mjs), [Semantic Navigator](../lib/semantic-navigator.js), [Astral Relevance](../lib/astral-relevance.js), [stable memory composer](../lib/stable-memory.js).

## 5. Compatible prompt and transport stack

Starlight supports both its own prompt assembly and ST-preset processing. The latter respects the compatible preset structure, role handling, message order/depth, sampling preferences, macros and lore activation instead of merely copying the visible prompt text. The runtime can use the pinned original upstream macro engine, with a portable fallback. The STscript implementation reuses the upstream language machinery but explicitly maps supported host actions to revision-aware local operations.

The provider layer translates the compiler's messages to the selected request protocol, handles JSON or SSE, and records the observed result. Provider route, not merely the model name, determines the wire format. The [direct ST comparison](silly-compatibility.md) records 20 selected byte-identical request cases through a live pinned reference server and a loopback provider. The newer [offline lab](release-laboratory.md) exercises more protocol/processing combinations with mock responses. These are separate validations. Neither establishes identical model output, all upstream extension behaviour or all provider-specific cache accounting.

Implementation: [Spectrum](../lib/spectrum-core.js), [Gateway](../lib/gateway/index.js), [upstream macros](../lib/vendor/silly-macros/UPSTREAM.md), [STscript integration notes](stscript-compatibility.md), [macro support contract](macros-compatibility.md).

## 6. Reliability, recovery and inspection

A generation job is owned by the server, so closing a browser tab isn't an instruction to cancel it. The browser can recover the state of an outstanding job or adopt its saved result. Explicit stop remains available. Connection or server failure may leave an interrupted fragment in the Recovery Vault. A failed generation is not silently bought again.

The current implementation reserves same-story restoration and generation against one another and persists a nonsecret, exclusive hash receipt before provider transmission to protect reuse of the same job ID after restart. This is a single-installation protection, not an exactly-once guarantee across remote providers or independent installations. A new explicit retry is a new request; it may cost money.

[Generation jobs](../lib/generation-jobs.js) · [Recovery Vault](../lib/recovery-vault.js) · [Receipt implementation and limits](generation-recovery-receipts.md)

Diagnostic tools remain intentionally visible in the beta. Observatory and Prompt Inspector let developers and players inspect assembled context, token allocations, memory eligibility, prefix changes, outgoing requests and usage reported by the provider. They are not a requirement for routine play and are not a substitute for a reliable automatic workflow. The local copy / export operations can include story content; inspect such files before sharing them.

## 7. Verification and what remains

The test laboratory uses synthetic histories, stable expected evidence, simulated errors and mock or loopback providers. It checks the actual compiled prompt, source retention, selected timeline, budget and outbound requests, not just individual helper functions. The latest seven reproduced defects were remedied and have executable regressions. See [the measured results](release-laboratory.md), including negative results and the post-fix recheck.

The next validation boundaries are physical Android performance, actual providers and cache billing, model narrative A/B studies, generalization to previously unseen stories, full migration/packaging and remaining cross-layer edge cases. The beta is useful for testing, but passing deterministic local checks does not establish those external properties.

[Current acceptance](FINAL-ASCENSION.md) · [Handoff](../HANDOFF.md) · [Memory release gate](memory-release-gate.md) · [Mobile test policy](MOBILE-FIRST.md)

## Branch policy

- `dev`: ongoing development, experiments, regression fixes and changes (renamed from `experiment/silly-streaming`).
- `archive/dev-first-light-0.0.2` and `archive/dev-eternal-memory-evidence-hardening`: preserved historical development branches.
- `main`: tested public beta, including diagnostic tooling; future release snapshots are promoted here after acceptance.
- The beta is a prerelease, not a stable release or a production-readiness claim. Existing installations of the renamed development branch need a [one-time tracking update](UPDATER.md#development-branch-rename); other installations stay on their chosen branch.
