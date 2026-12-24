# Abstention memory lab

Run `node scripts/abstention-memory-lab.mjs --dense --bge` using the existing local E5/BGE endpoints. Without these flags it exercises the lexical path; `--estimate` uses the fallback counter. In the reported run we supplied the actual offline ONNX E5 and BGE models described in [Causal memory lab](CAUSAL-MEMORY-LAB.md), with the Gemma tokenizer. No provider LLM, paid requests, or generated model answers.

Two new author-written fictional story archives (an English glassworks town and a Russian mountain settlement), 480 rows, 50 unique reviewed facts, six volumes and three independent three-event causal chains per world. Ordinary idle narrative between events is repeated but is not indexed as a fact. All 40 independent distractor assertions per world are distinct; many share entities, objects or concepts with the causal chains. Links are explicitly gold-reviewed against the actual selected originals, not simulated model reasoning. The compiler receives the original canonical memory and archives with actual proof validation.

Forty question wordings, each tested at 6k and 24k. Expected chains were fixed before running. Some questions with false premises about an actual event deliberately expect the relevant chain for refutation; unrelated questions and questions about stand-alone facts do not. A spurious chain means explicitly delivering a reviewed event chain outside that question's target, *not* a false assertion or a generated answer. Stand-alone target presence is measured across the memory payload, including compressed archive text.

| Measure | Before | After |
|---|---:|---:|
| Required whole chains | 34/36 | 34/36 |
| Unrelated/stand-alone questions with no extra chain | 24/44 | 32/44 |
| Questions containing extra chains | 26/80 | 12/80 |
| Total extra chains | 30 | 12 |
| Stand-alone required facts | 24/24 | 24/24 |
| Over budget, blocked, restricted audience errors | 0/0/0 | 0/0/0 |

The issue was unnecessary promotion of entire chains from background cues, weak E5 reserves and secondary BGE matches. For a single explicit question with local semantic results, the optional public reviewed chain now needs its own primary evidence: either two meaningful lexical anchors in the same verified fact, a foreground BGE admission within two logits of the strongest verified cross-encoder result, or a top-three sufficiently strong foreground E5 hit when no cross-encoder admission exists. A competing BGE match does not automatically promote a weak extra E5 seed into a full chain. No restrictions on ordinary narrative cues, multi-part questions, lexical-only runs, protected assertions, or knowledge are added. Nothing is removed from storage, and no new budget or inference request is introduced.

Six paired spurious-chain cases remain, generally involving the best semantic match itself being a wrong event. Fixing those by globally rejecting weak raw BGE logits risks missing genuine cross-language paraphrases and refutation evidence, so the guard intentionally does not claim perfect abstention. The two original misses remain (a question asserting a choir director had pneumonia); the source does not establish that diagnosis. Further independent corpus and phone-backend tests are needed.

Regression on the prior causal lab with the same actual local models: E5-only original set remains 44/44. E5+BGE on all three prior sets remains 100/100, and the two previously observed irrelevant chain projections in the fresh challenge are now zero. Both evaluations retained all source/audience checks and did not exceed their budgets.
