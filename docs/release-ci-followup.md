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
