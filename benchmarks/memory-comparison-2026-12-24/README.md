# Silver Grimoire — offline comparative memory pilot

Tested release: `v0.5.0-beta.1` / `97a367ada700b1a3e633c3c18c5abfeea879e5cd`. No application changes, private stories, API keys, or paid generations. This is a diagnostic pilot, not a claim of universal narrative superiority.

## Protocol

Three new fictional worlds, nine independently written questions each: ownership/current state, historic state, exact quotations, causal chains, corrections of suspicion, private knowledge, obligations, and an unanswerable control. Questions and target phrases are in `worlds.json`; they were written before the first run. SHA-256: `8135ca9b459eaa8415f0432325de3b3a5f3d4c13029216b2ad89f627499f9c8e`. All methods receive the same story and the last eight messages. Silver Grimoire uses the actual compiler, volume creation and source-verified evidence-audit path with manually authored, oracle-assisted evidence; baselines read the same original prose or the oracle extractive summary. No auxiliary language model was used, so real-world information extraction quality remains untested.

Input ceiling: 16,000 tokens; output reserve 8,000; Grimoire derived-memory ceiling 6,000. Both sides use the installed tiktoken GPT-4o counter, with six tokens added per message as estimated protocol overhead. Baselines can use the entire input allowance after the fixed recent turns and question; Grimoire must also pay for its memory instructions. This is the same ceiling, NOT the same actual token use. Dense matched-budget arm caps raw RAG at the actual Grimoire+E5 input size for each question. Baselines conservatively account for per-row overhead. The 320-row phase is a pilot without audited causal graph edges; the 960-row phase uses the real graph-offering and approval path and includes an explicit no-links ablation. It is a follow-up, not an untouched holdout because the plot structures repeat.

Methods: raw recent history; chronological oracle extractive summary; raw BM25 (all positive matches in budget); raw dense cosine retrieval; Grimoire without optional E5; Grimoire with actual multilingual E5; disabling World Pulse, Psyche, reviewed facts plus links, or only links in the larger phase. The larger phase also includes raw top-8 BM25, raw top-8 E5, and matched-budget E5. Raw E5 and Grimoire E5 use the same quantized Xenova/multilingual-e5-small model, revision `761b726dd34fb83930e26aab4e9ac3899aa1fa78`. CPU inference; model SHA-256 `f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193`; tokenizer SHA-256 `0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39`.

Scoring is exact availability of authored target sentences/quotes in actual compiled prompt or baseline retrieved context, not model-generated answers or perfect semantic recall. A target can be correctly paraphrased yet missed by this strict scorer. Extra means other authored gold records present, not all unrelated prose, and is not a hallucination. Foils may legitimately appear as clearly marked historical or subjective evidence; this metric alone does not measure errors. Audience labels count explicit structured scope plus both expected holders, not whether an LLM would obey the labels. Raw original passages also contain natural-language evidence of secrecy. No claim about generated knowledge leakage is made. Unanswerable queries measure evidence selection, not generated hallucination. Full results include per-question outputs, warnings, and the extended phase evidence snippets. Timings are diagnostic only; raw retrieval timing excludes earlier embedding and ranking, so timings are not directly comparable.

## Phase 1: 320 messages per world

Commit: `97a367ada700b1a3e633c3c18c5abfeea879e5cd`. 27 questions, 33 requested target facts, 24 answerable questions.

| Method | Target hits / 33 | Complete / 24 | Other gold records | Foils present | Explicit private labels / 3 | Mean input tokens | Blocked |
|---|---:|---:|---:|---:|---:|---:|---:|
| grimoire | 18/33 | 15/24 | 109 | 4 | 3/3 | 10,958 | 0 |
| grimoire-no-pulse | 20/33 | 17/24 | 141 | 8 | 3/3 | 10,720 | 0 |
| grimoire-no-psyche | 18/33 | 15/24 | 92 | 3 | 3/3 | 9,798 | 0 |
| grimoire-no-verified | 20/33 | 17/24 | 185 | 8 | 3/3 | 11,185 | 0 |
| grimoire-e5 | 23/33 | 15/24 | 115 | 3 | 3/3 | 10,958 | 0 |
| recency | 23/33 | 14/24 | 195 | 6 | 0/3 | 15,993 | 0 |
| oracle-summary | 33/33 | 24/24 | 264 | 9 | 0/3 | 8,973 | 0 |
| bm25 | 17/33 | 14/24 | 45 | 7 | 0/3 | 3,706 | 0 |
| dense-e5 | 32/33 | 23/24 | 213 | 9 | 0/3 | 15,983 | 0 |

Fixture construction:

| World | Rows | Facts | Volumes | Quarantine | Audited links |
|---|---:|---:|---:|---:|---:|
| ice-observatory | 320 | 166 | 7 | 0 | not offered |
| desert-radio | 320 | 166 | 7 | 0 | not offered |
| canal-archive | 320 | 166 | 7 | 0 | not offered |

Grimoire+E5 misses (strict exact-match metric):

- ice-observatory / history: old
- ice-observatory / cause: cause, middle
- ice-observatory / middle: cause
- desert-radio / history: old
- desert-radio / cause: cause
- desert-radio / middle: cause
- canal-archive / history: old
- canal-archive / cause: cause
- canal-archive / middle: cause

## Phase 2: 960 messages per world

Commit: `97a367ada700b1a3e633c3c18c5abfeea879e5cd`. 27 questions, 33 requested target facts, 24 answerable questions.

| Method | Target hits / 33 | Complete / 24 | Other gold records | Foils present | Explicit private labels / 3 | Mean input tokens | Blocked |
|---|---:|---:|---:|---:|---:|---:|---:|
| grimoire | 10/33 | 10/24 | 99 | 3 | 3/3 | 11,227 | 0 |
| grimoire-no-pulse | 2/33 | 2/24 | 28 | 3 | 0/3 | 11,229 | 0 |
| grimoire-no-psyche | 10/33 | 10/24 | 72 | 0 | 3/3 | 10,136 | 0 |
| grimoire-no-verified | 17/33 | 17/24 | 105 | 7 | 3/3 | 10,515 | 0 |
| grimoire-no-links | 10/33 | 10/24 | 99 | 3 | 3/3 | 11,228 | 0 |
| grimoire-e5 | 30/33 | 21/24 | 108 | 3 | 3/3 | 11,230 | 0 |
| recency | 5/33 | 2/24 | 63 | 3 | 0/3 | 15,996 | 0 |
| oracle-summary | 13/33 | 9/24 | 124 | 3 | 0/3 | 15,989 | 0 |
| bm25 | 17/33 | 14/24 | 44 | 7 | 0/3 | 7,375 | 0 |
| bm25-k8 | 17/33 | 14/24 | 43 | 7 | 0/3 | 657 | 0 |
| dense-e5 | 32/33 | 23/24 | 120 | 9 | 0/3 | 15,994 | 0 |
| dense-e5-k8 | 27/33 | 20/24 | 38 | 8 | 0/3 | 912 | 0 |
| dense-e5-matched | 31/33 | 22/24 | 112 | 9 | 0/3 | 11,224 | 0 |

Fixture construction:

| World | Rows | Facts | Volumes | Quarantine | Audited links |
|---|---:|---:|---:|---:|---:|
| ice-observatory | 960 | 486 | 20 | 0 | 2 |
| desert-radio | 960 | 486 | 20 | 0 | 2 |
| canal-archive | 960 | 486 | 20 | 0 | 2 |

Grimoire+E5 misses (strict exact-match metric):

- ice-observatory / history: old
- desert-radio / history: old
- canal-archive / history: old

## Paired E5 graph ablation

Same 960-row stories and six causal questions. The only changed input is the set of reviewed causal links; E5 remains enabled in both arms. All six links were independently offered to the real audit packet and verified, two per world. These are repeated mechanism-specific questions, not a new independent holdout.

| Arm | Exact target hits / 15 | Complete evidence sets / 6 | Mean actual input tokens | Blocked |
|---|---:|---:|---:|---:|
| grimoire-e5 | 15/15 | 6/6 | 11,229 | 0 |
| grimoire-e5-no-links | 8/15 | 0/6 | 11,227 | 0 |

The reviewed graph increased availability of complete causal evidence from 0/6 to 6/6 with almost identical token use. This directly demonstrates complementary behavior with the E5 retrieval arm on these cases, not a guarantee of narrative output quality or an advantage on all query types.

## Interpretation

In the larger phase, Grimoire+E5 found 30/33 exact targets at 11,230 mean input tokens; matched-budget raw E5 found 31/33 at 11,224, and full-budget raw E5 found 32/33 at 15,994. Grimoire+E5 exceeded raw top-8 E5 (27/33), chronological oracle extractive summary (13/33) and raw recency (5/33) at this length, but top-8 E5 used far fewer tokens. All three Grimoire+E5 misses are explicitly requested prior object states, while the matched-budget RAG misses two chain causes. Grimoire preserved 3/3 structured private audience labels and included three foil records, compared with nine foil records for matched-budget raw E5. These are separate metrics, not evidence of model-level leakage. The larger phase was resumed after an interrupted attempt using per-query atomic checkpoints; no fixture or ranking changes were made. The final result contains 351 unique arm/world/question combinations.

Read the coverage and metadata columns together. A retrieval arm that floods its context with many records may win raw coverage without exposing explicit scope or current-state metadata. An oracle extractive summary is intentionally a strong control and not evidence of what a real summarizer achieves. The full Grimoire pipeline's misses are retained in the report, as are reductions in irrelevant material or improvements in structured annotations. This pilot does not establish that Grimoire is better than all RAG or summary systems; the unresolved historical/causal misses deserve follow-up, and real-model narrative answer evaluation requires a separate blind experiment. A baseline may still let a strong model reason correctly from raw text.

## Reproduce

Check out the public tag in a disposable checkout. Install Node dependencies and the verified tokenizer pack (`npm ci --ignore-scripts --no-audit --no-fund`; `npm run tokenizer:install`). Copy this folder into the checkout root. Set up Python with numpy, onnxruntime and tokenizers 0.21.4. Download only the public pinned ONNX model/tokenizer paths named above; place `tokenizer.json`, `onnx/model_quantized.onnx` under a local directory. Start `python lab-comparison/e5.py /path/to/model` on loopback. Run `node lab-comparison/compare-320.mjs --e5` for the original 320-row setup and `SG_LENGTH=960 node lab-comparison/compare.mjs --e5` for the expanded setup (add `--resume` to continue an interrupted run using its local checkpoint). Run `SG_LENGTH=960 node lab-comparison/graph-ablation.mjs --e5` for the paired graph ablation. All generated histories are synthetic. Logs and raw JSON results are included. Times and hardware differ; no provider requests are necessary.

## Targeted post-beta repair and full paired replay

The baseline above is the immutable released tag. We isolated every miss in the 960-row Grimoire+E5 arm: three explicit requests for superseded public object custody. We added source-verified retrospective object recall, carrying the prior and later values together with explicit historical/current labels. Only the active timeline is eligible, restricted or conflicting slots are excluded, and the earlier value gets a bounded first opportunity in the already existing foreground budget. No new memory store, model call, or enlarged context.

The repair was tested in the exact release checkout with a local four-file patch, then published to development commit [a74bbfda](https://github.com/nothingsuspiciousright/Silver-Grimoire/commit/a74bbfda7d13891e6100ace74aff3418436065e2). The raw fixed run reports base HEAD 97a367a because the patch was not committed locally at measurement time. The following blob hashes verify the measured patch matches the published GitHub revision:

- `lib/eternal-memory.js`: `9a1f88ffa8a611dde671ff098a421590e10e76f3`
- `lib/memory-core.js`: `1ddb013e6aeba061d9511d6848e8ad475a5f6a54`
- `lib/historical-state-recall.js`: `083a86b4f4efb81daeb79bd0b4bda3777df68499`
- `test/historical-object-recall.test.js`: `fafb96ff97a9ebc7e25b8435546c29ee3ba24858`

| Arm | Exact targets / 33 | Complete / 24 | Mean input tokens | Structured private labels / 3 | Blocked |
|---|---:|---:|---:|---:|---:|
| Grimoire+E5 beta | 30/33 | 21/24 | 11,230 | 3/3 | 0 |
| Grimoire+E5 after repair | 33/33 | 24/24 | 11,231 | 3/3 | 0 |
| Raw E5 matched-budget, original run | 31/33 | 22/24 | 11,224 | 0/3 | 0 |
| Raw E5 full-budget, original run | 32/33 | 23/24 | 15,994 | 0/3 | 0 |

All 27 questions were recompiled and scored after the repair, not merely the three misses. All three explicit historical questions now include the exact earlier state and exact later state; none of the three current-custody questions or three unrelated control questions injects the previous value through the new lane. Other gold records and foil counts are unchanged (108 and 3 respectively). This establishes a successful paired regression at the same memory budget, not a new independent holdout or proof of universal superiority. New independent tests use a different story and check current versus earlier, unrelated object, stale hash, restricted state, conflicting slots, forward-looking questions, and shared cap pressure. 29 final targeted tests passed before CI. A new unseen-benchmark study and real model answer evaluation remain separate work.

To reproduce the post-beta run, start from development commit a74bbfda7d13891e6100ace74aff3418436065e2 with the same lab folder, tokenizer and loopback embedding service; run `SG_LENGTH=960 node lab-comparison/history-fixed-full.mjs --e5`. Raw result: `result-history-fixed-e5.json`. The file checkpoints each query; remove only the standalone lab's generated `history-fix-progress.json` before a fresh run.
