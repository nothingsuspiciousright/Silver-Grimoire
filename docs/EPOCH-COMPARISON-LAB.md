# Epoch comparison laboratory

## What is being measured

A matched, local before/after compilation of the **same 1,608-message fictional story**. Ten approved volumes cover the first 1,600 messages; the last eight messages remain ordinary recent history. The program creates volumes and bundled source-bound evidence through `memoryAction`, applies the same independent scripted verdicts, then groups the existing volumes into two epochs, drafts and approves the first protected epoch, and uses the automatic generated-apply action on the second. It never calls an LLM, never sends a request to a provider and never writes user data.

The scripted synthesis deliberately excludes four unreviewed historical details. Those details must be located in the retained child volumes rather than smuggled into a new summary. Probes include a private knowledge claim with exact confirmed holders, exact spoken words, fulfilled and open promises, changed relationships, one resolved and one open Lacuna thread, rare objects, sensory details, an indirect paraphrase and an unrelated question. We score literal delivery of each independently specified target into the actual compiler's memory text, not whether a subsequent language model might answer correctly. For the open thread, either the original explaining the unresolved event or its exact open question qualifies.

Both arms use the same source rows, settings, persona, memory budget, output reserve, and default preset. `--noisy` substitutes a separate repetitive recent foreground scene in both arms to test background-cue competition. This deliberately difficult second condition is not a regression caused by epochs when both arms miss the same target.

## Recorded run

Estimated input-token saving is a range across the 12 queries; the local default estimator is not provider billing.

| Current scene | Memory budget | Before target delivery | After target delivery | Estimated input saved |
|---|---:|---:|---:|---:|
| Distinct | 24,000 | 11/11 | 10/11 | 7,552–8,488 |
| Distinct | 12,000 | 11/11 | 10/11 | 3,999–4,935 |
| Repetitive | 24,000 | 6/11 | 6/11 | 7,613–8,278 |
| Repetitive | 12,000 | 6/11 | 6/11 | 4,062–4,724 |

The single extra miss after compression is an indirect paraphrase of the old ceramic chess piece. An explicit query using its rare descriptive terms retrieves it in both arms in the distinct-scene condition. In the repetitive-scene condition, five archive-only requests miss in both arms, including direct retrieval of otherwise unique words; repeated current-scene cues compete with retrieval. That is a concrete remaining weakness, not evidence that the original information was destroyed. The six verified targets (promise, fulfilment, private claim, quotation, relationship and answered question) are delivered in both conditions.

No source was lost: child volumes, facts, question records and their source identities remained identical across application; compilation did not mutate memory. The confirmed private audience remained `Inez, Omar`, and the epoch retained its labelled protected original. The verified lifecycle and open/resolved question counts remained identical. Replacing the source of the private assertion invalidated its old epoch and removed that assertion from the derived memory prompt. Neither arm exceeded the configured memory budget or blocked compilation, and neither injected the invented negative-query item. These are fixture-level checks of storage and prompt assembly, not a guarantee of model behaviour or arbitrary semantic recall.

## Reproduce

```sh
node scripts/epoch-comparison-lab.mjs
node scripts/epoch-comparison-lab.mjs --noisy
node --test test/epoch-comparison-lab.test.js
```

The independent integration test asserts source retention, protected audiences, lifecycle, budget, exact quote delivery on its relevant query, and all six ledger targets. It records misses without requiring the current miss pattern to persist if retrieval improves.

For already-approved epochs in another story, `compareEpochProjection({rows,memory,settings,preset,persona,character,draft,counter})` from `scripts/epoch-projection-compare.mjs` makes a **counterfactual** baseline by removing only `distillation` from cloned epoch records. The ordinary compiler then projects the retained child volumes under the same settings. The helper returns the component-level estimates and both compiled prompts. It does not reconstruct an actual earlier generation, alter the input, access files or contact a provider. The integration test verifies that this counterfactual matches the real pre-approval snapshot on the fixture. For private analysis, callers should keep compiled prompt data local and report only aggregates.

## Foreground archive ranking follow-up

The compiler now obtains an independent bounded rank from the current foreground cue rather than letting repeated recent prose dominate its historical candidate ranking. An independent content match is required for priority (two distinct lexical/linguistic anchors or an exact typed number); unsupported foreground cues keep the previous scene/continuity ranking. The existing Navigator gates, exact offsets, protected passages, pressure-hand caps and recall token/count limits are unchanged. No additional provider request is used; the foreground Navigator pass is local and bounded.

Matched repeat of the original synthetic lab:

| Current scene | Memory budget | Before target delivery | After target delivery | Estimated input saved |
|---|---:|---:|---:|---:|
| Distinct | 24,000 | 11/11 | 10/11 | 7,275–8,488 |
| Distinct | 12,000 | 11/11 | 10/11 | 3,722–4,935 |
| Repetitive | 24,000 | 10/11 | 10/11 | 7,275–8,384 |
| Repetitive | 12,000 | 10/11 | 10/11 | 3,722–4,831 |

The noisy condition improves from 6/11 to 10/11 in both representations. The remaining indirect chess-piece question still misses in both noisy arms and in the compressed distinct arm; exact rare object, scent and route cues are delivered. No audience, stale-state, fabricated negative target or budget violation was observed. This does not prove arbitrary paraphrase or model-answer accuracy, and does not remove the underlying difference between an uncompressed source and its lossy synthesis.
