# Indirect literary motif recall laboratory

This free experiment runs the actual context compiler on three independently fictional stories, 208 messages each, with identical 1,600-token memory budgets. It compares ordinary archival recall against explicitly source-bound Genesis candidates containing the stated meaning of a consequential symbol or gesture. The candidate is scripted and approved by the existing evidence validator, not extracted or judged by a live model. No original is changed; no provider requests are made.

| Test | Archive only | Source-bound reviewed attribution |
|---|---:|---:|
| Direct recall | 2/3 | 3/3 |
| Indirect recall | 1/3 | 2/3 |
| Unrelated motif matches | 0/3 | 0/3 |
| Invalidated source resurfacing | 0/3 | 0/3 |
| Correct restricted audience | 3/3 | 3/3 |

The last cross-language paraphrase remains difficult. Lowering an unrelated global threshold merely to pass this query is not justified. Direct questions may still include genuinely similar archival distractors. The ordinary protected passage is deliberately not opened merely because a lexical match occurs; the existing original/source and knowledge checks remain in force.

In the normal extraction/audit instructions, a consequential explicit association can now be expressed as a source-backed, attributed historical event, linking the symbol/gesture and the explicitly stated meaning in the same record. Unexpressed interiority remains in Psyche; no new semantic subsystem, model call, budget expansion or inferred audience is introduced.

Run:
- `node scripts/indirect-motif-lab.mjs`
- `node scripts/indirect-motif-lab.mjs --reviewed`
- `node --test test/indirect-motif-lab.test.js`

These results do not establish live-model extraction accuracy or universal paraphrase recall.
