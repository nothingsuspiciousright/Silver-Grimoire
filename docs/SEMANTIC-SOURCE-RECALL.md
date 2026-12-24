# Astral Awakening: verified source recall

Awakening already compares a current scene cue against reviewed Genesis/Anima assertions through an optional local multilingual E5 index. A summary can omit the words or nuance that a later player cue refers to. The existing Mapping search is now connected to the optional Awakening path: an exact original quotation can supply a second retrieval view of the same reviewed fact.

- Ordinary E5 and, when enabled, BGE complete first. A source lookup cannot erase a completed result or prevent ordinary compilation.
- The source index reuses the completed assertion vectors and verifies the active source hashes and literal quotes. The source view cannot introduce a new assertion, widen knowledge permissions, or serialize a raw quotation into the prompt. The existing compiler still decides delivery and preserves its configured token budget.
- Mapping preserves the original E5 shortlist and admits at most three extra source-only candidates. If BGE has completed, source-only additions compete for ordinary context space outside its first-priority shortlist; BGE's accepted hits are retained.
- The local source passage cache is independently content-addressed and bound to the verified local embedding model. Completed batches are checkpointed after interruption; a cold source index is not a prerequisite for the original retrieval. The source refinement has a bounded window within Awakening's existing deadline. If the local model or persistent cache is unavailable for a large index, it defers rather than triggering a repeated archive scan.
- Observatory shows source refinement status, cache hits/new passages, and admitted source-view rank/similarity. No source text or plaintext query is written to the vector cache or immutable search diagnostics. Vectors are disposable and never constitute memory or evidence.

## Free evaluation

The synthetic bilingual comparison can run on the existing loopback E5 installation:

```sh
node scripts/semantic-source-lab.mjs
node --test test/astral-awakening.test.js test/semantic-resonance.test.js test/semantic-cache.test.js
```

The first command requires a running local E5 embedding server (port 18765); it does not download models or call a paid provider. It builds eight independently written story cases and 200 distractors; it checks actual compiled prompts, audience labels, and a 4,500-token memory budget. Using quantized multilingual-e5-small (ONNX, CPU), fact-only retrieval delivered 5/8 targets and source mapping 8/8. This is a synthetic regression, not a universal recall guarantee.

A separate private literary evaluation used 1,515 message chunks, 96 extractive volumes, 584 reviewed assertions, and 36 frozen questions (12 direct, 12 paraphrases, 12 held-out paraphrases). The compiler used the same 24,000-token memory budget throughout. Ordinary retrieval delivered 22/36, existing E5 29/36, and the integrated E5 source refinement 32/36 (12/12 direct, 11/12 paraphrases, 9/12 held-out); no previously delivered E5 target was lost in the integrated run. Five delivered restricted targets retained their audiences, and four earlier cutoffs excluded future target facts. The literary material is private and is not included in this repository. The extractive volumes and audit decisions are deterministic stand-ins; no claim is made about a real LLM's extraction or prose.

A 584-assertion + 585-source passage cold run completed in approximately 4.3 s on the test cloud CPU. Once warm, local search took roughly 0.1–0.35 s per query for the same index with no new passage embeddings. Model identity was injected for the local ONNX harness; the native local server identity check, physical Android performance and actual BGE quality were not measured by this experiment. BGE preservation and source cache reuse/failure are covered by deterministic unit tests. The result demonstrates a retrieval improvement without a new model or subsystem; it does not establish perfect recall.
