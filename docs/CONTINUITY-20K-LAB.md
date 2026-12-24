# Continuous history laboratory · 20,000 messages

Opt-in stress and integrity check, not part of the ordinary CI suite. Run from the project directory:

```sh
node scripts/continuity-20k-lab.mjs
# smaller smoke test with actual local JSONL storage and revision operations
node scripts/continuity-20k-lab.mjs 2000 --disk
# optional full-size storage exercise (more I/O)
node scripts/continuity-20k-lab.mjs 20000 --disk
```

The default fixture is 20,000 alternating user/narrator messages (up to the supported story row ceiling), with a 24,000-token memory budget, 100,000-token context and 15,000-token response reserve. It starts from empty Chronicle memory and feeds growing selected prefixes to the production automatic draft planner. Every completed 200-message volume passes through the real source validation, generated-apply action and independent scripted candidate audit; the model responses are authored synthetic fixtures, never provider calls. World Pulse accumulates hundreds of old knowledge records alongside an open private duty and three distinct private clues. An explicit alternate timeline starts and ends inside the continuous story. The real compiler is exercised at six checkpoints and with final exact and bilingual questions about events from three widely separated ages and the oldest public event.

Hard checks include actual budget and blocked status, selected variant integrity, journal validity, active branch isolation, unchanged open duty, exact known-holder lists when a private clue is recalled, no discarded or rejected facts in delivery, old selected-swipe change and original edit invalidation, explicit rebuild of the affected source volume, and nonmutation of the base fixture. The final retrieval counts separately measure whether the crafted target text is present in the delivered memory; they are not model answer accuracy scores. A nonempty `hardFailures` list sets a failing exit code; assertions also signal failed source operations. Temporary data is removed in a `finally` block.

`--disk` additionally imports the complete synthetic JSONL through the actual Library and Narrative stores, reads the real stored source references, and verifies real historical variant selection, edit, and undo revisions. The archive planner still receives progressively growing prefixes, and Chronicle state actions still run against an isolated in-memory state rather than saving every archive operation as a Narrative disk revision. The default 20k test measures compiler and memory-action behavior; disk materialization, long-term disk growth, Android responsiveness, real provider tokenization/cache, model extraction/answer quality, and epoch distillation are not established by that default run. The corpus is deterministic and deliberately compact; the eight targeted questions are not a general recall benchmark.

Output is JSON lines labeled `CHECKPOINT`, `PROBE`, and `SUMMARY` (with `DISK_IMPORT` when requested). Token counts use the actual compiler's local UTF-8 estimate, not provider usage. Timing and RSS reflect the local test process and are machine-dependent; compile timings include compilation and small report construction overhead.

## Integrated verification

The final integrated release-lab rerun completed all 20,000 rows and **99** automatic volume drafts, applies and scripted audits, with **102** reviewed facts and **19,800** covered rows. All six checkpoints were unblocked; the two named timelines remained distinct with zero journal errors. At the terminal checkpoint, memory used **23,704 / 24,000** estimated tokens and total input used **46,656 / 85,000**. World Pulse's estimated original projection was 52,880 tokens; the selected base used 9,307, with 11,630 delivered after contextual selection. The 640 deferred active and 42 deferred historical records were retained, not deleted. All eight final queries delivered the actual target in memory, including all six private exact/bilingual clues with their correct holder lists. Maximum memory use across those probes was 23,734. Oldest target: 19,980 messages back. Historical swipe change and edit invalidated the stale archive; rebuilding the affected volume recalled the edited fact, and the original base remained unchanged. No hard failures.

This integrated run peaked at approximately 579 MiB RSS on a cloud host, with measured probe compilation/report generation up to 523 ms. A separate 2,000-row `--disk` smoke passed actual JSONL import, selected source revision changes and undo, as well as eight target recalls. These are local synthetic measurements, not Android benchmarks and not real API cost measurements.
