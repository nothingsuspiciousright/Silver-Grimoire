# ✧ Living World Trials II · Hall of Mirrors

Run `node --test test/living-world-mirrors.test.js`.

Fixed 810 archive documents: 18 authored target events, 72 near-miss distractors, 720 background documents. 36 labelled queries (detail-rich and paraphrase/cross-language), three unanswerable probes. Confounders include reversed ownership, similar names, near-identical objects, currencies, room numbers, negation, dream versus waking reality, polysemy, and public aliases. Labels are exact source passages, not mere word overlap.

Compare identical server query expansion and index across baseline, literal BM25F and bilingual BM25F. Report recall@1/3/10/220, MRR, first-place decoy rate, missing targets, tied score ranges, per-query wins/losses, index bytes, build time and ranking median/p95. Ranking order rotates per query to mitigate warm-up bias. The unanswerable probes report shortlist output, not false asserted memories.

Scope: this is a **shortlist** benchmark with fixed synthetic archive texts, not an LLM or full memory lifecycle benchmark. The first Living World trial remains the compiler/lifecycle gate. Do not tune weights to this held-out set; create a separate development set and a fresh held-out suite for any tuning. Quality is diagnostic on the first run; structural invariants are mandatory. No network, real chat, API use or new production behavior.
