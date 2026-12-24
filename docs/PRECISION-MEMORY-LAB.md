# Astral Awakening precision laboratory

A free, synthetic, source-bound test of retrieval and final prompt delivery, not a test of generated prose. Three fictional worlds have 27 questions and 25 target assertions; an independently authored theatre holdout has seven questions and ten targets. Each world includes 96 unrelated/topic-adjacent records and a real Chronicle volume. The runner builds verified memory using the actual evidence action, compiles the prompt, and tests future states, replaced sources, audience labels, source retention and a 4,000-token memory budget.

## Results

Actual local multilingual E5 and BGE models were evaluated on an isolated, network-disabled laboratory host. No paid provider calls. The counts below describe the compiled context, not a claim that an LLM will obey its knowledge restrictions.

| Main suite | Targets delivered | Distractor admissions | Foreground hits on negative queries |
|---|---:|---:|---:|
| Ordinary | 20/25 | 0 | 0 |
| E5 | 25/25 | 11 | 9 |
| Original E5 + BGE | 23/25 | 8 | 3 |
| E5 + BGE with conservative compound ranking | 24/25 | 8 | 3 |

| Independent holdout | Targets delivered | Distractor admissions | Foreground hits on negative queries |
|---|---:|---:|---:|
| Ordinary | 6/10 | 0 | 0 |
| E5 | 9/10 | 1 | 9 |
| E5 + BGE with conservative compound ranking | 9/10 | 1 | 2 |

All measured audience and stale-state errors were zero; future and replaced-source checks passed, source state remained unchanged, and memory stayed at or below 4,000 tokens. Some protected narrator-facing distractors remain in the prompt with their explicit knowledge boundaries. Counts of foreground hits do not establish answerability. The old role on the holdout is still missed; one main target is also missing. These are limitations, not successes.

## Decision

The broad union of E5 and BGE admissions recovered 25/25 main targets but increased holdout negative-query hits from 2 to 9. It was rejected. Instead, already-admitted exact-identity, exact-source matches may retain their earlier E5 rank for an explicit multi-part question concerning a recognized unambiguous entity. This does not add a candidate, change its BGE score, bypass evidence, enlarge the budget or call another model. This is a bounded ranking change, not a universal natural-language question parser.

## Reproduce

- `node scripts/precision-memory-lab.mjs --offline` runs the deterministic ordinary arm without any model.
- `node scripts/precision-memory-lab.mjs --offline --heldout` runs the independent ordinary arm.
- Remove `--offline` to use the supported local E5/BGE endpoints (check readiness first). Numerical results may vary by weights, runtime and quantization. No paid provider is configured by the lab.
- `node --test test/precision-memory-lab.test.js test/astral-awakening.test.js` checks the deterministic integration and ranking guardrails.

Synthetic source records and questions are in `scripts/precision-worlds.json` and `scripts/precision-compound-heldout.json`.
