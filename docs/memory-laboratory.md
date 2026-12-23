# Memory laboratory

Run the deterministic laboratory without any provider or credentials:

```sh
node --test test/memory-lab*.test.js
```

It is also included in the regular test glob. Cases are synthetic, never copied
from private user histories. The narrative devices are general inspirations:
[dramatic irony and plot twists](https://en.wikipedia.org/wiki/Plot_twist),
[mistaken identity](https://en.wikipedia.org/wiki/Mistaken_identity_(plot_device)),
[unreliable narration](https://en.wikipedia.org/wiki/Unreliable_narrator),
[time loops](https://en.wikipedia.org/wiki/Time_loop).

## Invariants

- A narrator's access, a guessed cause, object possession, and an NPC's
  demonstrated awareness are different claims. An unrelated witness must not
  gain permissions from a shared source, and a legitimate witness must not
  lose access merely because the owner of another object is unclear.
- A revision, fork, selected variant, explicit branch, dream, or flashback
  cannot silently replay an incompatible source, relationship link, or answer.
- An exact original quotation is necessary evidence, not a semantic guarantee.
  Multiple people sharing a name do not become one entity.
- An unresolved question is not a plot instruction. A later sourced answer
  resolves it only in the appropriate timeline.
- Beliefs, evolving motives, object associations, and exact writing retain
  attribution and temporal scope, not universal truth or consent.
- Compaction, retrieval, budgets, optional graph recall, and cache reuse must
  keep authority and audience boundaries. Invalid old links remain inspectable
  in storage but are not rendered as reviewed connections.

The awareness matrix enumerates 540 combinations of cast, physical item,
projection mode, source order, selective disclosures, invalid operations,
timelines, and proof mutations. Other lab modules exercise disk-backed
Chronicle approval, Genesis/Anima, Mirror, Nomina, Psyche, Metamorphosis,
Palimpsest, Lacuna, Echoes, Relicarium, Divergence, graph and archive retrieval,
Elastic and a local Awakening mock. An in-process completion stub captures
actual outgoing HTTP request bodies and checks normal generation and
regeneration. No external service is contacted.

This laboratory tests application invariants and actual compiled/wire payloads,
not whether arbitrary language models correctly interpret every literary scene.
Expand fixtures when a new story pattern is identified; always assert both
non-disclosure and legitimate availability.

### Personae: portrait continuity

`test/memory-lab-personae.test.js` exercises a 180-turn separation and reunion,
three generations of one appearance facet, distinct relationship counterparts,
two player perspectives, 96 combinations of source/observer/privacy validity,
and the ordinary compiler's system messages. The pending-profile hand must
never reintroduce an older unreviewed value after a newer reviewed one,
show contradictory alternatives as current, or freeze a trait that later
returns to a previously observed value. Retrieval works before a canonical
Nomina pair exists using bounded, collision-aware search spellings; these are
not identity merges or permission grants. No model API is used. The synthetic
auditor verdicts represent the intended decisions, not a benchmark of actual
model reasoning.

### Cache-boundary laboratory

`test/memory-lab-cache.test.js` checks the compiler and actual native/OpenAI
wire adapters against a long (~84k estimated input tokens) synthetic story,
including live Personae, exact ECHO document recall, retrieved reference
documents, depth-4 author note, a new user turn, and regeneration. It
also exercises the real generation entry point with an in-process provider
stub. Chronicle's unanchored dynamic projections stay after retained history;
recap and prompt-regex depth account for the pending user turn consistently.
With unchanged preset, static archive, settings and retained-history horizon,
the new turn in the depth-4 fixture preserves 139 of 143 old history positions.
Provider prefix bytes are a reproducible local measure, not a cache-hit or
billing guarantee. A deliberate archive compression, budget/horizon change,
dynamic early lore or preset macro, provider post-processing, or switching
model/endpoint can change earlier units; do not freeze these semantics just
to manufacture a larger cache hit.

### World Pulse: bounded contextual hand

`test/world-pulse-pressure.test.js` exercises a 24k shared memory budget,
hundreds of old knowledge records, actual archive/compiler selection and a
mixed 186-record distribution. Once World Pulse alone exceeds a 55% planning
share, independent older knowledge and obsolete private versions with
source-validated archive coverage may rotate out of the projection. This
share is a planning target, not a new hard cap: genuine current states,
open duties, unarchived or ambiguous records remain mandatory even if they
exceed it. Direct contextual cues, bilingual retrieval and recency determine
which archived records return. A superseded version cannot replace its
latest active row, and another branch stays historical, not current
knowledge. Current journal replay, selected swipe, all source records and
audience anchors remain unchanged. Later disclosure, restriction,
correction, and branch return are tested against exact original records.
No extra model requests are made. The synthetic measurements verify the
compiler and evidence boundaries, not a provider's narrative interpretation.
