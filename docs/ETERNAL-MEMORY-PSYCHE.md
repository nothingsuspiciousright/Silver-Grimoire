# ✧ Eternal Memory · PSYCHE
*The Things Left Unspoken — Ink remembers what words leave unspoken.*

Status: design and acceptance contract. Runtime implementation is not implied.
Target: experiment/silly-streaming. Compatible with München · 1921, Sola-Kindling Irony, and ordinary presets.

## Architecture and invariants
Extend Chronicle, Genesis, Anima, Veil, Evidence Chain, Astral Auditor and existing revision-bound indexes. Do not create a competing chronicle.
- No additional provider calls per ordinary RP turn; parse explicit deltas locally and batch semantic verification with existing auxiliary jobs and paid-call guards.
- No routine manual candidate approval. Quarantine unsupported/conflicting assertions, preserve the original source.
- Preserve old archives, exports, raw story rows, selected variants, branch boundaries and evidence hashes. No mandatory regeneration. Optional backfill is incremental, reversible, source-verified and explicitly initiated.
- Shared configurable memory budget and protected tail; diagnose overflow instead of silent clipping. Canon, provenance and knowledge protection always active.
- No compulsory degradation, recovery, romance, motif recurrence or revelation. Never assign unexpressed player-character interiority.
- Opening mobile header = opening scene; transitions = changes; standalone lower poses = final physical state; English recap = chronological turn record.

## I · The Inner World (Mnemosyne, Interiora, Parallax)
Read eligible raw selected assistant rows before prompt/display transformations. Recognize annotations only in the recognized English recap, not arbitrary story text, quoted imitations or user text. Support U+2800 while keeping exact raw evidence. Inspect the released preset and fixtures before freezing versioned syntax. Accept PRIVATE, BELIEF, UNRESOLVED, RESIDUE, UPDATE and supported HIDDEN wrappers. Malformed annotations generate diagnostics, never destroy recap content.
Normalize into atomic typed records: application-assigned stable ID, owner/entity, kind, assertion, exact source quote, row/variant/hash, timeline/scope, audience, evidence mode, lifecycle and source order. Do not trust model-supplied IDs or source metadata.
Separate observation, reported claim, subjective belief, private feeling, suppressed impulse, intention, action and persistent state. A recap annotation is an attributed narrator declaration; distinguish recap-only evidence from body evidence. Do not infer hidden motives from gestures or guesses. Distinguish unestablished motives from established secret ones.
Integrate durable changes into existing Anima slots and historical evidence into Genesis. Preserve historical records; update only with explicit later evidence. One feeling does not define a person permanently. Neither repetition nor absence proves escalation or recovery. Never merge same-name characters.
Replay/invalidate after edits, Continue, swipe selection, deletion, undo/redo, import and branching. Latest complete active variant replaces obsolete partial version; no duplicate or cross-branch state.

## II · The Things Left Unspoken (Palimpsest, Lacuna)
Store owner-specific, evidence-backed associations with objects, phrases, gestures, places, sensations, weather, rituals, music. Same motif may have different meanings for different people; ordinary snow may remain ordinary snow. Preserve dated changes and link to existing entities. Distinguish literary Palimpsest from existing Palimpest archive mode in schema.
Preserve unresolved questions separately from established but restricted facts. Never invent answers or force a revelation. State only the last verified psychological status if present state is unknown.
Preserve attribution, scope and permissions through Chronicle, epoch/capsule compression, archive recall and export/import. No automatic forgetting, emotional reset, compulsory deterioration or healing.

## III · Resonance
Use bounded, owner/branch-aware retrieval using actual active context, participants, causal relevance and established associations; single keyword matches are insufficient. Separate mandatory verified state from optional historical associations. Deduplicate against recent history and Anima. Do not force callbacks, confessions or flashbacks. Narrator access is never automatic NPC knowledge; prompt marking cannot guarantee model compliance.
Extend existing Astral Auditor to detect belief-to-fact, intent-to-action, transient-to-trait, fabricated motives, false resolution/escalation, audience leakage, stale evidence and branch mismatch. Local validation checks grammar, scope, exact source and deduplication; semantic checking reuses configured auxiliary auditing. Exact quotes alone do not prove an interpretation.

## IV · Munich Benchmark
Additive migration, revision-bound atomic publication, explicit rollback for schema changes. Simple default UI: psychological continuity, emotional motifs, psychological resonance. Protection always active; advanced diagnostics collapsed. Existing shared/global settings reused where possible.
Report accepted/quarantined/stale records, token cost, retrieval precision and runtime, with no claims of billing accuracy. Test malformed annotations, missing recap, U+2800, false quotes, same-name characters, hidden facts, false beliefs, ambiguous motives, explicit correction, ephemeral emotion, distinct owners, chronology, swipe/Continue/edit/delete/fork/undo, repeated compression and old exports.
Use synthetic long-history fixture München, 1921: a lost friend, two cups, a first snowfall, a mistaken interpretation of a smile, independent NPC intentions. Assert source fidelity, knowledge isolation, selective recall after 1k+ messages, absence of forced recurrence and parity of incremental/full replay. Test actual model behavior separately from deterministic compiler tests. No real-device or provider claims without measurement.

## Literary companion · München 1921
Dense psychological prose, with selective silence — not a sparse screenplay or constant ominous decoration. Narrative pressure lives between visible actions: private associations, incomplete reasoning, free indirect discourse, denial, conflicting desires, small memories and the gap between self-image and conduct. Let the narrator explore interiority when earned, without explaining every gesture or diagnosing everyone. A short isolated sentence works against sustained, flowing, psychologically textured passages; it must not become the default rhythm. Concrete light, weather, material texture and ordinary life counterpoint rather than dictate the psyche. Natural humor and sincere relief remain possible. No fixed melancholy, compulsive jealousy, mandatory tragedy, automatic romance or compulsory motif.
Example: a person living alone pours two cups by habit; remembers disliking the chipped second cup; wonders whether it is cold where the absent person went; dismisses the thought as absurd, yet fills the second cup and finds unexpected relief. The emotional pressure resides in the contradiction, not a string of camera shots or an explanation of grief.
Keep the new narrative modules separate from the memory contract. Do not change unrelated preset modules or output formatting merely to adjust literary voice.

## Homeostasis · recall economy

Compact common instructions with type-specific safeguards only when a selected record needs them. Repeated, exactly equivalent unkeyed declarations can share one optional recall representative; owner, subject, scope, disclosure, audience, association and kind must agree. Preserve all original observations and never infer a continuous state. Keyed arcs and threads keep their independent chronological semantics. No fuzzy semantic deletion. Diagnostics distinguish repeated observations, repeated arcs and budget deferrals. Psychological continuity is selective; no required annotation quota.

## Integrity · The Unbroken Thread

Native revision tests cover reload, clone, prefix fork, edit, undo/redo and historical Continue. The whole stored row hash is authoritative: changing a swipe or extending a row invalidates the old volume source; even choosing old text again does not silently certify a changed row hash. Undo restores the actual source revision. Legacy import reconstructs annotations from verified active recaps, not imported claims; reports annotation/warning counts, does not activate imported memory. Stale volumes remain recoverable but are excluded from Psyche recall until exact source validation or explicit archive rebuilding.

## Final Symphony · combined acceptance suite

Run `npm run psyche:symphony` for 1k, 3k and 10k synthetic messages (or supply an even message count after `--`). Includes actual compiler, Living Composer, verified object facets, an association that survives loss, repeated observations, restricted evidence, adversarial Mirror approval, branch isolation, disabled optional recall, and historical delivery confirmation using the OpenAI, Gemini and Anthropic payload constructors. No provider requests or real chats. All safety and functional criteria must pass; time and local token estimates are diagnostic, not phone latency or billed usage. The suite does not independently establish model prose quality or all possible semantic retrieval accuracy.

The combined wire fixture explicitly opts into native system-role adaptation for interleaved Chronicle blocks on Gemini and Anthropic. OpenAI preserves its system roles. No live connection defaults are modified.

## Chronos · temporal knowledge evidence

Verified restricted records expose source-bound awareness dates (not acquisition dates); legacy missing proof remains timing-unknown. Epoch and cold-epoch projections explicitly deny public knowledge by section placement. Future epoch generation avoids copying restricted claims from ordinary source sections. Drafts store exact six-word overlap warnings from protected excerpts and source-valid restricted evidence, without semantic claims; automatic epoch commit refuses a detected overlap. Explicit protected-epoch review remains mandatory. Old epoch text, signatures and protected bytes are not rewritten. No additional provider calls. Literal matching cannot detect every paraphrase or prove that an epoch preserves all permissions.

## Aegis I · source-bound protection partitions

New native epochs persist partitionVersion 2; signatures bind the partition format. Old groups, pending jobs and approved syntheses keep their original v1 protection. V2 only splits a v1 marked paragraph when all substantive lines are independent, explicitly numbered, source-cited single-line historical event bullets (optional leading dated heading). Retains every marked or additionally suspicious event verbatim, whole restricted sections and ambiguous/multiline material. No automatic public reclassification of a marked event; no deletion of source archives. Future Chronicle prompts request independent events with blank lines and separate restricted sections. This is structural economy, not semantic verification; unmarked confidential paraphrases remain a limitation and genuinely distinct protected material remains unbounded. No automatic migration or new API calls.

## Aegis II · exact protected projection economy (first step)

Living Homeostasis may omit byte-equivalent private projection records only when their complete substantive assertion, source, quotation, support, permissions, chronology, audit status and rendered line coincide, and neither record is linked. No equivalence inferred between different sources or audiences; no persistent mutation. Administrative identifiers and timestamps do not require duplicate prompt copies. Diagnostics separately count private duplicates. Compact Chronos projection guidance reduces instruction overhead; full synthesis rules remain. Cross-volume secret consolidation and selective private-detail recall are not yet implemented.

### Aegis II · exact cross-layer references

A strictly structured independent hidden bullet (`- HIDDEN [mN] [KNOWS: ["Name"]]: assertion`) in an actual retained protected epoch section can reference a mandatory active, source-verified Genesis record instead of repeating its identical full assertion. Requires exact text, exact named audience, same source hash and message position, primary same-source permission proofs for every holder, no uncertainty, links, state transitions, alternate scope or dependent prose. The projection changes only if measured token cost falls; old stored epochs and originals remain unchanged. Ambiguous/legacy narrative passages stay intact. No semantic merge, no private state suppression, no additional provider requests. Chronos lists only evidence-backed awareness dates; the shared verified header explicitly treats all omitted dates as unknown. This avoids per-record overhead that crowded out the foundation and recall in the 30k Infinity fixture. Regression results must be verified in CI.

## Aegis III · Deep Veil I — evidence cards

Only an explicitly separated single-line restricted primary evidence quotation in an actual cold epoch can cool. It must immediately follow an exact mandatory verified Genesis assertion, match its primary quote, source ID/hash, message position and confirmed audience, have all permission proofs at that source, be unlinked, have no uncertainty or state/alternate scope, and fit the configured recall budget when recalled in full. Keep the assertion and audience verbatim in the archive projection and verified core; add a short omission marker. Rank the exact quote by existing local continuity recall and compete within existing recall budget/count; selected excerpts carry the original assertion and permissions. No changes to stored archives, no new API calls. Warm epochs, ordinary prose, ambiguous/multiline secrets and unique assertions are never cooled by this stage. This deliberately does not solve unbounded accumulation of unique private claims. Existing volumes without the explicit format are unchanged. New Chronicle guidance only permits this format for already necessary supporting quotations, not additional facts.
