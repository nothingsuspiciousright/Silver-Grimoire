# Seeded memory invariants, release branch 185786c

Base tested: `185786ccd55a5ec28cc8c778961c5621b4fd0101`. Relevant local production blobs were compared to the GitHub read-only file SHA at that exact commit and matched (memory-core, npc-profiles, echoes, narrative-distillation, evidence-service, memory-auxiliary, world-pulse/source-timeline, adapter, anima, evidence-core, spectrum-core, lacuna, nomina, psyche-marker-hints). No production files were changed by this study. All data are invented and no providers/model calls occur.

## Reproduce

- `node --test test/release-generative-invariants.test.js` — deterministic green properties, two explicit TODO diagnostics by default. These TODO results are **not** successes.
- `STARLIGHT_STRICT_GENERATIVE=1 node --test --test-name-pattern='auxiliary extraction|question closed' test/release-generative-invariants.test.js` — opt in to the known failure assertions.
- `node --test --test-name-pattern='audited three-world|selected-source mutations' test/release-generative-invariants.test.js` — review/audience and edit replay subsets.

## Model-based checks

1. Forty-eight seeded PRNG sequences (seeds 1–48, 36 snapshots each) yield **1,728 prefix comparisons**. Each step may append an event or edit an earlier selected variant. The independent intent-level reference reducer records current named timeline, active claim identity/value/audience/status/source and transaction-rejection count. It does not call or parse the journal implementation. The tested production path uses selected source filtering, World Pulse replay and real Spectrum ordinary-generation compiler; an independent parser compares the *current* (not historical) records in the actual outgoing system prompt. The operation vocabulary includes ADD, explicit disclosure, evidence-bound restriction, UPDATE/expected-text mismatch, DONE, REOPEN, valid/invalid atomic BRANCH, actual variant selection, inconsistent selected swipe, hidden row, user row, and source replacement. Random sequences include branch re-entry and edits to earlier events. This is a bounded model over these operations, not a proof of full journal semantics (DAY/expiry, ACK/checkpoint, review semantics, actual generated prose not included).
2. Twelve independently audited three-world fictional stories, six randomly chosen branch actions each: **72 outgoing compile assertions**. The same semantic slot, NPC identity and facet exist separately in each named branch. Audited distinct custody, Personae, ECHO dialogue and private Nomina observations must route to the correct branch; positive recall must occur for valid source state and alternate private facts may not appear as current reviewed evidence. After uncertain source mismatches the portrait fails closed until supported source evidence; no inference that a nickname is public. Real evidence batch and audit actions are used, with deterministic synthetic review verdicts based on authored prose.
3. Twelve audited selected-source replacement/undo scenarios: **12 mutation round trips**. A changed selected source cannot keep the old private quote/name/custody in reviewed projection; a changed current approved source blocks rather than silently claiming it remains valid; undo restores exact approved evidence. Original stored fact remains unchanged.

Measured coverage: 233 earlier edits among 1,728 snapshots. Final appended action choices: 731 primary, 252 actual alternate swipes, 248 mismatches, 237 hidden, 260 user. Generated operation counts (including deliberately ineligible choices): 358 switches, 574 adds, 223 updates, 117 disclosures, 111 restrictions, 117 completions, 112 reopenings, 116 null operations. Current branch distribution: main 966, north 383, south 379. Prefixes containing rejected transactions: 1,593; clean prefixes: 135. All 1,728 journal and compiled-output comparisons matched the oracle.

Final standard run: **3 passed, 0 failed, 2 TODO**, ~22 seconds. The strict diagnostic command exits **1**, with **2 failing** assertions (observed issues below).

## Two verified residual diagnostics

### A. Auxiliary Anima prior-state routing (current-state contamination risk)

**Seed 1**, source history: main m1 receives its own reviewed key custody, BRANCH north m2, north m3 receives a different reviewed custody, BRANCH south m4, south m5 receives another; after tail messages a valid BRANCH main returns and the user asks about the key. Every source is selected and auditable; no source/hash mismatch, no ambiguous identity. All facts share the same Anima state slot. Main and the alternate worlds need not share audiences.

Actual `buildEvidenceInput` and `buildAuxiliaryInput` (the same request builders used for ordinary evidence extraction and volume generation) both include **two off-branch reviewed assertions** in `priorAnimaLastKnown`:
- m3: Iris entrusted Mara with the reality1x1 key; HIDDEN, Mara/Iris.
- m5: Iris entrusted Orin with the reality1x2 key; HIDDEN, Orin/Iris.

Expected: zero off-branch prior states; only current named branch may provide a current-state comparison hint. The ordinary generation compiler passes the same branch-isolation expectation. This is a separate auxiliary-input bug: priorAnimaHints groups the candidate set by slot and audience without named source routing. The two callers currently keep only relevant prior fact rows, not a validated full selected-prefix branch mapping. It is possible for a later extractor to use incompatible prior-state hints; the test proves actual packet contamination, not that a real model will propagate it.

### B. Lacuna named return (conservative missed closure)

m1 main: “Iris asks who sent the unsigned letter.” (open question). m2 valid BRANCH north. m3 north ends. m4 valid BRANCH main. m5 original prose: “Orin admitted that he sent the unsigned letter.” Exact answer citation and source references are supplied to `applyQuestionUpdates`.

Expected: one closure, and question resolves in the resumed main timeline. Observed: zero closure applications; the question remains open. Lacuna uses uninterrupted segment identities, not the validated named-world mapping. This is a conservative false negative, **not** leakage or improper model inference. Same-segment closure works in existing acceptance tests. A repair would need independently validated named return semantics without relaxing unlabelled branch/dream or invalid selected-source protections.

## Other known exact-head CI findings, not newly generated here

The full exact-head CI has 26 unrelated/pre-existing red assertions reported by the release coordinator. In particular, Nomina author spelling promotion copies prior source-owned aliases and aliasProofs despite comments promising no scene inheritance; the existing earlier-fork correction test demonstrates a “Future” alias retained. The property tests here cover private names staying absent from unrestricted aliases; they do not certify author spelling migration or correct this known failure. Likewise the synthetic reviewer cannot establish actual model comprehension, literary roleplay quality, genuine provider cache hits or Android device behavior.
