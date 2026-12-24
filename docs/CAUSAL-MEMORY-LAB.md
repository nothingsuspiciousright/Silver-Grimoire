# Causal memory lab

Run `node scripts/causal-memory-lab.mjs` (or `--estimate` without the local tokenizer). Two independent fictional archives, 840 messages each, 11 volumes and 212 facts per world. Gold causes, intermediate events and consequences are hundreds of messages apart. The test uses actual evidence-packet preparation, source verification, audit import, reviewed-link validation, archive projection and prompt compilation. Gold verdicts are deterministic simulations, not calls to a language model. No paid or remote inference is required.

## Results (Gemma / SentencePiece local token counter)

| Metric | Before | After |
|---|---:|---:|
| Target assertions delivered, aggregate over 20 queries | 17/44 | 28/44 |
| Earlier causes offered to auditor | 0/4 | 4/4 |
| Reviewed causal links accepted | 0/4 | 4/4 |
| Budget overruns / blocked requests / belief promoted to fact | 0/0/0 | 0/0/0 |

At 24k, same-language retrieval delivered all 16/16 targets; at 6k, 12/16. Cross-language retrieval without a running semantic service was 0/12. The fallback estimate has different budget behavior; test assertions intentionally cover only stable invariants and backward queries. A separate deterministic test injects a valid dense hit for an individual fact inside a reviewed chain, verifies that the whole chain is selected, and verifies rejection of a stale digest. This proves routing, not cross-language semantic quality.

Both worlds preserved exact restricted audiences, added the recipient only after disclosure, revoked disclosure on a swipe, attributed historical belief, excluded future facts, invalidated links when source proof changed, and left stored memory unchanged.

The auditor now matches eligible older assertions and exact quotes using conservative lexical forms and checks chronology before ranking/capping. Final evidence still requires source validation; graph links are not inferred from similarity. The composer carries the strongest real member retrieval signal to the indivisible reviewed group without summing member scores or increasing its budget. No permission propagation, no widened budget, no added provider calls. Remaining work: measure actual multilingual E5/BGE retrieval and reduce same-language misses under the 6k budget without displacing mandatory state.

## Multilingual retrieval follow-up

Use `node scripts/causal-memory-lab.mjs --dense` with the local E5 endpoint; add `--bge` for the local BGE reranker. The `--holdout` question set contains harder paraphrases and irrelevant controls, and `--challenge` contains another set of questions not used to tune the diversity guard. Each wording is tested at 6k and 24k, so these are paired budget observations, not independent stories. No remote LLM is involved. The harness also accepts real inference callbacks for offline ONNX evaluation and records actual admitted candidate IDs and rankings.

Actual CPU inference used intfloat/multilingual-e5-small ONNX qint8 (model SHA-256 `dd476dd0c2514e9b9be83aeb3853fac0763e0bdf4a71645407587d77c48a2d88`), and onnx-community/bge-reranker-v2-m3-ONNX int8 (model SHA-256 `912fc1215c2dbff6499700534bd8d31253af01573861abbfc43afd1fab6cce5d`). Mean-pooled normalized E5 embeddings and BGE raw logits were supplied to the actual Awakening and compiler. Test callbacks memoized exact model inputs; these are model-quality tests, not Android latency claims. The local Gemma tokenizer measured the delivered memory. GGUF backend numerics may differ.

| Suite | E5 only | E5 + ordinary BGE | Guarded diverse BGE |
|---|---:|---:|---:|
| Original, all fact targets | 44/44 | — | 44/44 |
| Original, cross-language targets only | 12/12 | — | 12/12 |
| Hard paraphrases | 16/32 | 18/32 | 32/32 |
| Fresh challenge | — | 18/24 | 24/24 |

Two hundred almost identical archive entries with trailing administrative sequence numbers can occupy all 24/48 BGE candidate positions. In the hard paraphrases, a Russian question about the English archive sometimes ranked the relevant assertion below 200. A narrowly guarded diversity pass keeps two representative candidates per repeated public event template only when such a template occupies at least half of the ordinary window. A newly admitted out-of-window record requires two logits of contrast against the evaluated median, rather than the ordinary 0.5. It stays within the existing 24/48 model-pair cap, requires the canonical verified assertion digest, and does not merge facts, widen the memory budget, or alter knowledge. An explicit numeric query and numeric identities inside event prose retain the ordinary ranking. Restricted, uncertain and stateful records are not grouped. An unguarded experiment retrieved 32/32 too, but produced two spurious chain projections on unrelated cues; the guard removed these in the hard set.

The fresh challenge still had two spurious chain projections (the same English medical question in the Russian archive at two budgets), also present with ordinary BGE and caused by the existing E5 fallback after BGE abstained. This is a relevance miss, not a false assertion or audience leak. Do not claim perfect generalization: two fictional archives with repeated distractors are a targeted stress test, not a representative multilingual corpus. More diverse narrative archives and the actual phone backend remain valuable independent tests.

Final rerun on the guarded implementation: 100/100 required assertions across 60 query/budget combinations (30 wordings), including 56/56 across the harder sets. Two pre-existing irrelevant chain projections, zero newly introduced ones, zero budget overruns, zero belief promotions. All 12 causal-link checks were accepted (four per suite), with restricted-audience and source-revocation invariants intact. Local suite: 1568 passed, 0 failed, 38 skipped.
