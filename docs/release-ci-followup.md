# Release check follow-up — 24 December 2026

Snapshot audited: development commit `185786ccd55a5ec28cc8c778961c5621b4fd0101`, identical source tree to main preview `e53dfc5837f67196aec43e722e38a4ebd42dbf18`. No production RP source or real user data was used, and no paid provider request was sent.

## Full CI is not green

[GitHub Actions run 51464145867](https://github.com/nothingsuspiciousright/Starlight-Constellations/actions/runs/51464145867) completed with:

- Deployment (original gateway install and verification): pass.
- Full regression: 1,466 pass, 26 fail, 35 skipped out of 1,527. Original macro test suite and original CST parser checks pass.
- Browser regression: 480 pass, 12 fail out of 492. The separate Ascension original Custom integration passes.

The previous 335/335 was a **targeted partial-checkout** result, not a claim of full-suite success. This run uses an exact checkout and should be the release baseline. The two new property-test diagnostics are separate, not included in the 26 existing failures.

## Independent CI triage

A separate exact first-party checkout ran all 17 test files containing the 26 red Node assertions: 165 pass / 26 fail (191 tests total). Local Node 24 and the existing dependencies differ from the CI Node 22 environment, but all 26 failures reproduced.

Nine failure cases were independently shown to be outdated *fixtures*, not failed production assertions:

- Four auxiliary tests had simulated snapshots without `volumes` / `questions`, fields now present on real memory snapshots. Restored the complete empty collections.
- Three transport/recovery and compact-audit tests were blocked before their intended assertions by the enlarged fixed guidance and conservative byte/character-counting fixture. A 32k **fixture-only** allowance lets the existing exact-source, interruption, restore, and 2,000-character packet assertions run. Existing small-context rejection tests remain unchanged.
- The updater's fake dialog lacked its real browser `dataset` property. Adding it preserved all original lifecycle assertions.
- The current Psyche generation prompt has four parseable examples, while the Chronicle prompt has two. Test the complete explicit expected lists for each instead of insisting that both contain exactly the original two examples.

The updated five test files ran 76/78; the two remaining auditor failures are deliberately left red. No product budget, prompt, permission, or code changed.

Three browser scenarios (six failures across desktop + mobile) used obsolete selectors / routes: the panel is now titled “Summary”, home catalog requests use `/api/stories/recent`, and the home is immediately visible while requests are held rather than marked `home-pending`. The revised tests still assert mount success, real failed-request notification/retry, no whole-screen loader during a deliberately delayed request, and no loader open/close cycle. They passed 6/6 on actual Chromium (desktop + Pixel 7 emulation).

The six remaining CI browser failures occurred only in the mobile project: the four real local-provider detached/stopped generation cases and two memory catalog API cases (Lacuna/Psyche). All six scenarios run in both desktop and mobile on a clean local server (12/12 passed) without altering their tests. That observation suggests suite-order/shared server state or environment sensitivity; it does **not** prove that the complete browser suite is fixed. Reproduce the full CI ordering and inspect response/receipt traces before closing these issues.

## Remaining core failures

Seventeen original failures still require individual review; the test-only changes above must not be mistaken for fixes to them. In particular, Nomina author-spelling correction can retain an earlier scene's alias after promotion to a global canonical spelling (see `test/nomina.test.js`, earlier-fork correction). The implementation comment explicitly promises not to inherit scene aliases but the following code copies alias arrays and alias proofs. Treat distinct canonical spelling and source-owned aliases as separate lifecycles; do not indiscriminately delete valid aliases or grant future characters knowledge.

Other remaining areas: Veil candidate restriction and audience evidence, graph link/retrieval, older Psyche schema replay and ledger integrity, Chronos proof-position attribution, Eternal Doctrine exact rules, context layer selection and mandatory overflow, Palimpsest association grounding, recap-depth behavior, first-turn annotation contract and Eclipse historical audiences. Some may be intended contract changes, but no assertion is weakened here to make them pass.

## New independent property lab

[Seeded memory invariants](release-generative-invariants.md) — 1,728 compiled-current journal prefix comparisons, 233 past selected-row edits, 72 audited named-branch transitions and 12 audited source edit/undo cycles. All three positive properties pass. Two known residual problems are explicit TODO diagnostics in ordinary mode; strict mode runs them as failing assertions and exits 1:

1. Both auxiliary extraction and Chronicle requests carry off-branch `priorAnimaLastKnown` state after returning to a named timeline.
2. Lacuna misses an exact original answer in a resumed named branch.

These do not invalidate the ordinary generation branch-routing results. They show that auxiliary request routing and question lifecycles need the same validated branch semantics.

See also [the repeated direct SillyTavern audit](release-direct-compatibility.md). The approval of a stable release remains open; no stable tag, main update or production code was included in this test/documentation increment.

## Final 16 first-party failures (baseline d9fc203f)

GitHub Actions run [51471245681](https://github.com/nothingsuspiciousright/Starlight-Constellations/actions/runs/51471245681) reproduced the previously identified 16 remaining Node failures. It reported 1,488 successes, 16 failures, 35 skips, no TODO. All 16 were then investigated against the exact source snapshot.

One was a production defect: **Veil public-to-restricted repair** was permitted to add a holder to an already nonempty proposed audience. Correction can establish an entirely unspecified audience from exact independent original proof, but it can only narrow a nonempty proposed audience. The audit instruction and enforcement now agree. The positive existing unspecified-audience repair and negative invented/missing-source proofs remain tested.

The other 15 assertions had not been updated to the stronger current contracts. Rather than suppressing them, the fixtures and assertions now exercise:

- reviewed graph links with current source rows, relation quotations, endpoint fingerprints, actual review actions, and missing, edited, reversed, or unsigned source rejection;
- Chronos and Eclipse with real original permission quotations, active source positions, no inferred/backdated acquisition, and independent historic audiences;
- Palimpsest with explicit earlier object references, the actual source, same timeline, correct holder and no transfer of awareness;
- legacy Psyche schema and ledger authentication before source-only recovery, exact recovered records, immutable original, and rejection when the saved ledger is forged;
- Living Composer with a genuinely non-fitting Foundation record, a fitting scene-independent backfill control, exact deduplication, and genuine mandatory-budget overflow that blocks instead of widening the budget;
- the actual wire-depth recap cutoff (including submitted draft versus saved user message), independent archive protection, and the current separate annotation and character-knowledge instructions.

Local integration of these changes ran the full `npm test` (Node 24, pinned SillyTavern submodule and verified tokenizer pack installed): **1,504 passed, zero failed, 35 skipped, zero TODO out of 1,539**. The syntax checks and bundled-file verification also completed. The configured production memory budget, source and privacy proof requirements, and cache depth were not weakened. This is a local result; the final GitHub Actions run must independently confirm Node 22 and the full browser suite.

The 35 default-suite skips are gated original macro engine/CST cases, not hidden memory regressions. The separate required engine checks were run too: original native macro/STscript suite **180/180**, installed original CST adapter **3/3**, no skips in either. The pinned router installation verified; module graph audit reported 550 files, 1,530 static edges, zero errors and zero cycles.

### Browser-order failures

The six previous mobile-only failures were reproducible by deliberately seeding the shared test server with a prior preset whose history marker was missing and a Chronicle global protected-tail setting of 8. The four real-provider cases made no upstream call because Prompt Inspector correctly blocked missing history; the two catalog cases correctly failed with HTTP 400 because their tiny volume-draft fixture was inside the inherited protected tail. This was test server state contamination, not a fixable model/provider defect or a reason to bypass compiler safeguards.

Only these six real-server tests now opt into an isolated Playwright baseURL fixture. Each starts the real production server against a fresh disposable library on a dynamically allocated loopback port, then terminates the child and removes temporary data even on failure. Existing UI, provider, exact result and timeout assertions remain unchanged. The intentionally contaminated shared server is not modified by the isolated test cases. This is test harness isolation, not a production change.

Contamination-seeded verification with the original macro engine: **8/8 desktop and 8/8 Pixel 7 emulation** (the six previously failing cases plus seed and shared-state postcheck in each run); no temporary isolated library roots remained. The full GitHub browser suite still needs confirmation after publication.

After integrating the storage-fault repairs and installing the optional CST parser, the full local `npm test` was repeated: **1,514 passed / 0 failed / 33 skipped / 0 TODO of 1,547** (the eight new storage regressions and two now-enabled CST cases). All bundled-file and syntax checks finished successfully.
