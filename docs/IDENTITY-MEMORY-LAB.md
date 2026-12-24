# Specific event identity · abstention follow-up

Run `node scripts/abstention-memory-lab.mjs --identity --dense --bge` for the two development archives; replace `--identity` with `--identity-holdout` for a third, later-authored world. These are separate from the earlier causal and abstention suites. The optional local endpoints are the same E5/BGE models specified in [Causal memory lab](CAUSAL-MEMORY-LAB.md). Real CPU inference used those exact ONNX model checksums; Gemma measured the delivered memory. No LLM/API requests, generated model answers, or user story data.

Three fictional archives total 1,440 rows and 75 source-verified facts, 12 reviewed three-event causal chains. They include distinct people with similar names, confirmed bilingual names/nicknames, repeated events in different named places and on different explicit ISO dates, independent ordinary facts, refutation requests about an actually documented event, and questions presupposing an undocumented event. Every chain is built using actual source references and reviewed link validation. Each wording is tested at 6k and 24k, so paired budget results are not independent narratives.

| Measure | Before | After |
|---|---:|---:|
| Required chains (development) | 24/24 | 24/24 |
| No-target questions without an extra chain | 6/24 | 24/24 |
| Extra chain projections | 98 | 0 |
| Stand-alone required assertion | 8/8 | 8/8 |
| Holdout required chains | — | 8/8 |
| Holdout no-target questions without extra chain | — | 8/8 |
| Holdout extra chains / stand-alone facts | — | 0 / 2 of 2 |
| Budget overruns / blocked / restricted-audience errors | 0/0/0 | 0/0/0 |

A strong semantic hit does not necessarily distinguish two nearly identical events. Further, a name or place alone can satisfy the previous two-term lexical rule and bring unrelated chains along.

A narrow optional-chain guard only applies to an explicit single-event question with local dense retrieval and actual lookalike reviewed public groups. A group must share at least two normalized assertion shapes with another group (verified names and exact ISO dates replaced by retrieval placeholders). This is an ephemeral index of pairs of shapes, not a merge or deduplication of underlying events. It requires a repeated competing identity or repeated, single documented date before deferring a chain; sparse groups, unique chains, comparisons, ambiguous/unregistered aliases, ordinary narrative cues, mandatory/restricted/stateful records and lexical-only retrieval retain their earlier behavior. Name-only lexical anchors no longer count as independent topic evidence in the contrasted groups. The existing validated Nomina names are used, with bounded collision-checked contiguous Russian oblique forms for multiword names. No new provider call, stored fact, audience change, or expanded budget. Tests also cover an unlabelled causal connection, two legitimate occurrences without a requested date, and ambiguous aliases.

Previous diverse abstention suite with real E5+BGE unchanged: 34/36 required, 32/44 clean no-target questions, 12 extra chains and 24/24 stand-alone targets. The new holdout was authored after the development fix, not used to tune it; it is a small targeted validation, not proof of generalization.

Limitations: this is an optional chain projection safeguard, not a general semantic identity resolver, a proof that an unrecorded event never happened, or a test of generated model answers. It does not remove ordinary archive context or alter any evidence. It does not infer identity from a pronoun, unknown epithet, role, unregistered location, or natural-language/partial date. Dissimilarly worded events, actor/recipient role reversal, broader natural-language time queries, and live Android backend validation remain independent cases.

Regression on the earlier three causal suites after this change (actual E5+BGE): 44/44, 32/32, 24/24; zero extra chains, blocked requests, budget overruns and belief promotions. All 12 reviewed causes retained. The complete local suite passed 1576 tests with 38 skipped, zero failures; the additional identity fixture smoke test also passed separately.
