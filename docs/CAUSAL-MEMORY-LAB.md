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
