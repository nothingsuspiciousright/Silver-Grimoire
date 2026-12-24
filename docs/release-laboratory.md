# Offline release laboratory — 2026-12-24

Baseline: experiment/silly-streaming at 8272ec3b02f8b2c47126bfe5b0a58006ef9b55f8, followed by the focused World Pulse ranking repair accompanying this report. No paid API requests, real user story data, or production library changes. All provider responses were synthetic or loopback fixtures.

## Reproduce

    node scripts/release-stress-lab.mjs 1000 3000 10000
    node scripts/release-stress-lab.mjs --dense --strict 1000 3000 10000
    node --test test/release-cross-layer.test.js test/release-compat.test.js test/release-fault.test.js test/world-pulse-pressure.test.js
    STARLIGHT_STRICT_RELEASE=1 node --test test/release-cross-layer.test.js
    npx playwright test release-reader-file-benchmark.spec.mjs release-native-reader-benchmark.spec.mjs

The stress script prints one JSON object per fixture. Browser benchmarks measure rather than assert absolute latency; the known 20k import ceiling is an expected rejection. The TODO regressions remain visible and are not passes; strict cross-layer mode deliberately fails on known defects.

## Long-story recall and budgeting

Synthetic closed recaps, original-source records, archive volumes, active journal, private audiences, Personae/ECHO/Psyche annotations, local bilingual retrieval, a pending duty and a substantial fixed preset. All runs used 100k context, 15k reserved output, 24k shared memory, depth 4. Three landmarks at widely spaced positions were queried in English and Russian. Success checks compiled content and correct World Pulse ID/holders, not simply a name. No actual LLM reasoning or local embedding model is verified.

| Messages | Dense active journal | Baseline target text /6 | Baseline operational row /6 | Corrected operational row /6 | Max memory (corrected) |
|---:|---:|---:|---:|---:|---:|
| 1,000 | 128 | 6 | 6 | 6 | 23,979 |
| 3,000 | 378 | 4 | 0 | 6 | 23,996 |
| 10,000 | 1,253 | 4 | 0 | 6 | 23,996 |

No blocked requests or journal errors, no budget overflow, pending duty and sources retained. Moderate 1k/3k/10k: 18/18 operational rows and correct audiences. Corrected dense 3k/10k: 12/12. Aggregate background score had drowned out the primary cue; repair weights the newest direct cue and rarity of lexical/concept matches in the current candidate pool. A new regression test checks bilingual retrieval against long generic distractor context.

Corrected dense compile on shared cloud host: 3k 572–840 ms; 10k ~1.84–2.09 s (six queries each). Process RSS reached ~603 MiB at 10k in the sequential benchmark including fixtures, caches and earlier runs, not real Android memory; worth profiling. Physical layer totals also classify archive cards serialized within the verified block as verified. Hand diagnostics count selected cards correctly, but the displayed breakdown could mislead users.

## Cross-layer correctness: outstanding defects

2 positive tests pass and 4 defects reproduce under strict mode. Actual volume application, candidate audit with predetermined synthetic verdicts, source selection and compiled prompt.

1. **P1 — branch state isolation.** On explicit World Pulse branch switch, reviewed Anima can still assert main-branch custody as current.
2. **P1 — branch return.** Alternate-timeline Anima's same state slot can overwrite main-branch current custody upon return; World Pulse restores correctly. Use a common validated named-branch mapping before Anima slot projection, rather than copying state across branches.
3. **P2 — Personae branch return.** Existing reviewed portrait does not return on explicit named-branch restoration. Keep named branch identity and conservative unknown/dream segments distinct.
4. **P2 — quote audience.** A private World Pulse ADD in the same turn can clear candidate ECHO audience even when the exact quote explicitly identifies both interlocutors. Preserve declared private candidates for original-proof audit; never infer permission from a different journal row.

## Fault tolerance

22/22 targeted Chromium desktop/mobile cases passed: generation, detachment, cancellation, candidate repair, updater confirmation, reload and session pin. Updater responses were stubbed; no remote update. Three new real subprocess/HTTP cases passed: SIGKILL/durable checkpoint, EOF/changed revision copy-only, backup validation/restoration. Two defects reproduced:

5. **P1 — recovery vs active generation.** Restoring an earlier fragment during another job advances revision. The second response is preserved in Vault but provider request is wasted and cannot be directly applied. Add a shared same-story mutation reservation for generation start and restore.
6. **P1 — restart idempotency.** Explicit replay of same interrupted job ID with refreshed instance pin and unchanged revision can call provider again because receipts are process-local. Ordinary browser reopen does not send anything. Persist a bounded, nonsecret started-ID receipt before transmission.

No source history loss observed. Existing 98/101 targeted Node result includes three prior 10k Evidence extraction budget fixture failures. The final available local full suite (partial checkout) had 312 pass, 7 TODO, 4 fail: those three plus one character-measured 24k archive section-fitting fixture, also reproduced on the exact pre-ranking baseline. None is a new regression in this lab.

## Compatibility and local caching

Existing portable-mode 96/96 passed. Original macro engine 92/96: two diagnostic wording differences correctly blocked bad input; one intentional random-reroll expectation mismatch; one genuine defect:

7. **P1 — macro comment side effects.** Inline and scoped comments can execute nested variable writes, including global variables; unsupported nested macros in comments can block generation. Portable mode leaves comments inert.

New matrix: 30/30 simulated successful provider calls (OpenAI/Gemini/Anthropic × five processing modes × JSON/SSE), 8 expected unsupported native-role combinations rejected before transmission. Chronicle send/swipe preserved >85% serialized prefix in 12 valid mapped configurations; this is not a provider cache-hit guarantee. An additional legacy recap-depth inconsistency occurs on send/swipe with Chronicle off. Full upstream SillyTavern router/deps unavailable in the local checkout; no direct ST end-to-end equivalence, actual provider cache or comparative billing claim.

## Reader and working-story performance

Headless Chromium shared cloud host. Mobile is Pixel 7 emulation, not physical Android. Actual JSONL file paths rather than Playwright memory buffers. 14 successful checks including expected limits.

| JSONL rows | Desktop open | Mobile open |
|---:|---:|---:|
| 1,000 | 155 ms | 246 ms |
| 10,000 | 410 ms | 246 ms |
| 20,000 | 1.39 s | 1.25 s |

At 20k, cold jump p95 69/56 ms desktop/mobile, warm 20/15 ms, swipes 27/29 ms; 7–13 rendered rows and cache ≤96. Main-page CDP heap 6.1/5.6 MiB after navigation, excluding workers/native. Occasional cold-jump outlier 513 ms (10k desktop). Native working-story 10k import 185/219 ms, materialization 2.32/2.69 s, opening ~1.15/1.06 s.

8. **Explicit limit:** local reader/server storage enforce 20k rows and 64 MiB; 30k compact 1.25 MB JSONL receives HTTP 413 even below byte limit. Do not market 30k import compatibility as tested. Native opening reconstructs/transfers full JSONL despite bounded DOM. Real Android resource use and comparative SillyTavern performance remain open.

## Release gate

Branch contamination, comment side effects and avoidable duplicate provider spending are release blockers. Avoid global memory disable or silently raising the budget. Expand this lab when other failures are found. Real-model narrative A/B and physical Android tests remain necessary; synthetic correctness cannot prove that a language model will obey every provided constraint.

## Remediation after the laboratory — 2026-12-24

All seven original TODO regressions have been converted into ordinary tests:

- Selected valid World Pulse transactions route reviewed facts and Personae into their own named timeline before current-state grouping. Returning restores that branch's own state. Mixed transition sources cannot establish current truth; retained narrative archive/Psyche context is explicitly historical and not a disclosure. Original proofs and stored records remain intact.
- A privately declared ECHO audience is retained only as an independent original-proof audit candidate; contradictory public markers do not borrow World Pulse holders.
- Same-story recovery restore and generation start acquire mutually exclusive synchronous reservations. A base-scoped exclusive, durable provider-start receipt prevents reuse of the same job ID across process restart, including before the first token. Receipt retention and limitations: see generation-recovery-receipts.md.
- Original and portable macro comments skip argument evaluation and nested control delimiters; hidden variable writes and inner conditional delimiters no longer escape the comment. Malformed/unterminated scopes fail closed. Original random remains intentionally nondeterministic.
- The three transport tests now reserve enough fixture context to reach their actual assertions with the conservative tokenizer fallback; a separate explicit tiny-context test verifies refusal before transmission. The archive rotation fixture still fits either exact card, not both. No application budget has been enlarged and no proof validation relaxed.

The dense 3k/10k replay after integrating branch/recovery changes still returned all 12 target rows with original holders within 24k. The prior report's seven failures are historical findings, not current TODO status. Physical Android, real provider/model A/B, the explicit 20k import limit, and old auxiliary Anima hints/Lacuna continuity across named-branch returns are separate remaining evaluation items.

## Independent follow-up on the public preview

The public-preview source tree (`185786c`, identical to main merge `e53dfc5`) received a second offline validation pass:

- [Seeded memory invariants](release-generative-invariants.md): 1,728 oracle comparisons on actual compiled journal state, 72 audited branch transitions, 12 source edit/undo checks; two explicit residual diagnostics remain red in strict mode.
- [Direct SillyTavern compatibility recheck](release-direct-compatibility.md): the pinned real reference server was run again, not just the mock-protocol matrix.
- [Full CI and follow-up triage](release-ci-followup.md): full upstream/browser outcomes, independently reproduced red assertions, verified fixture drift, and remaining blockers.

The full regression run remains red. This increment adds tests and corrects validated obsolete test fixtures only; no production logic, memory budget, user data, paid API calls or release tags were changed.

## Storage fault laboratory (after d9fc203f)

A deliberately damaged synthetic library reproduced a real integrity gap: the current story remained readable after the deletion of a row object referenced by an older immutable revision, but the previous backup writer and verifier reported success. That could hide an already damaged undo history. `library-backup.js` now checks the content-addressed header and message row references for **every** immutable schema 1/2 story revision against the checksummed backup inventory, in addition to the existing Infinite Ledger checks. Both backup creation and restoration reject an incomplete historical inventory; no original bytes are modified, and complete legacy backups remain readable.

Reproduce with `node --test test/storage-fault.test.js` (8 passing cases on Linux). Tests use real stores in disposable directories and inject targeted ENOSPC after a partial write or copy, interrupt an import, kill a synthetic child process immediately before and after atomic revision publication, corrupt an object, and attempt restoration from a damaged historical backup. They verify that failed publication/restore cannot replace the prior history or active library, retries succeed, and existing valid backups remain recoverable. Integrated backup/ledger subset: 12/12. These are simulated disk failures and process crashes, not proof of physical power-loss durability. An ignored temporary file can remain after SIGKILL before rename; automatic orphan cleanup is not part of this change. No real disk was filled and no user's data or external model was involved.
