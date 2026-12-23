# Spectrum · STscript compatibility programme (owner-approved, 2026-12-10)

| Package | Status |
|---|---|
| Foundations | Original parser/closure runtime integrated; real Node validation pending |
| Command Atlas | Initial source inventory and interactive comparison |
| Quick Replies | v2 import plus explicitly typed script buttons connected to active story |
| Automata | Explicit after-answer trigger for script replies; no imported auto-execution; more events pending |
| Celestial Workshop | Sandbox editor, command catalogue, token highlight, completion, cancellation and command trace; stepping pending |
| Alchemist | Initial arithmetic, JSON/list sorting, length and literal text commands |
| Continuum | Revision-checked durable single-store commit; cross-store transaction pending |
| Oracle | Post-execution popup plus blocking single-choice buttons and input; advanced options pending |
| Scriptorium | Scoped closures, named script replies and closure serialization/deserialization; library import pending |
| World Weaver | Read active books and revision-checked selected field writes; create and fuzzy search pending |
| Narrative Director | Bounded queries and namespaced append/edit/swipe operations; remaining commands pending |
| Conductor | Namespaced local preset read/select; shared settings and model controls pending |
| Sentinel | Isolated worker, bounds, snapshot conflict, cancellation and one-use dialog tickets; full permissions pending |
| Script Migration | v2 QR import with explicit limitations; lossless roundtrip pending |
| Mirror Script | Neutral tests authored; CI dependency installation and strict native test entry added; actual CI results and upstream live comparison pending |
| Cognitive Tools | Initial opt-in non-streaming OpenAI function calling; read-only story metadata and document search, single tool round; native routes and richer tool registry pending |
| Celestial Library | Initial story-scoped TXT/Markdown attachments, lexical retrieval, spare-budget inclusion and backup; richer formats and semantic retrieval pending |

Excluded: TTS, Babel, Living Portraits, group chats. Extension SDK deferred. Normal roleplay is unchanged; no extra startup commands required for these UI additions. Imported scripts are inert until explicitly run. UI preview is not a real chat execution endpoint. No claim of full STscript compatibility.

## Stabilization freeze
No additional packages or new features are planned for this release. Normal launcher checks pinned runtime dependencies and attempts installation only when missing/mismatched, with lifecycle scripts disabled; failed installation preserves portable fallback. Candidate update smoke checks reuse installed dependencies where present. Existing updater refusal of changed dependency requirements remains intentional; an older checkout crossing that boundary still needs the ordinary manual fast-forward once. Parser named-argument EOF guard added. Full Node and browser validation remains outstanding; no stability certification yet.
