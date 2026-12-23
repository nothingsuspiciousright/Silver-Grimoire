# ✧ Eternal Memory · Infinity
## Integration roadmap: Sola Chronicle + Starlight

Goal: preserve Starlight's server-side revision/source integrity, storage, compiler and autonomous audit, and reuse mature original Recap-Chronicle algorithms rather than rebuilding them. Target: reliable multi-thousand-message stories, bounded prompt size where possible, and measured performance on Termux. Protected knowledge is never silently dropped. No claim of unlimited context or perfect retrieval.

### 0. Baseline and migration contract
- Pin upstream source blobs and retain provenance. Compare the same deterministic chat fixtures, token budgets, active branches, and selected swipes before each change.
- Preserve original messages, volumes, selected variants, hashes and knowledge scopes. New indexes are derived and rebuildable. Existing revisions and exports remain readable. Never regenerate old memory merely to migrate.
- Record latency, peak heap, memory tokens, prompt tokens, API calls, source coverage, recall@k, false matches and branch/permission violations. Use synthetic fixtures (1k, 3k, 10k, 30k messages); separate real-model validation from local tests.

### 1. Infinite Ledger · durable segmented storage
- Separate verified facts, candidates, quarantine, evidence chains, entities, links and volume/epoch manifests from the growing revision memory document. Immutable source-addressed records and revision-bound manifests; atomic publication with recovery after interruption.
- Paginate/query indexes instead of loading full ledger. Preserve legacy IDs and audit decisions; migrate locally with checksums and rollback. Do not simply remove current 500 fact/volume, 200 candidate, 1,000 link and 2M-character guards; replace them with bounded per-page/per-job limits.
- Acceptance: interrupted migration/restart, concurrent writes, fork/undo, deletion and stale source checks; no lost records.

### 2. Incremental Anima · World Pulse
- Retain the vendored original replay, Aeterna hints and ACK semantics. Restore prefix/checkpoint cache; then apply only new committed rows to cached state, keyed by story, revision and selected source prefix.
- On edit, deletion, swipe, undo or branch, replay from nearest valid checkpoint; no state from discarded variants. Preserve archived/superseded hidden facts and their original holders.
- Connect journal annotations with native Evidence through a revision-safe reconciliation layer. ACK is review, not approval. Exact source quotations alone do not prove semantic claims or disclosure; quarantine conflicting or unsupported state, never overwrite verified records blindly.
- Import original checkpoint exports only after source verification. Keep live journal protected from destructive regex while retaining explicit raw editing.
- Acceptance: incremental result equals full replay, no cross-branch knowledge leaks, no duplicate states, no extra ordinary-turn model request.

### 3. Incremental Astral Index
- Reuse the original Atlas posting-list update strategy, source identity, bilingual keys and cache guards. Maintain persistent per-chat indexes over volume passages, facts, entities, evidence, relationships and temporal events.
- Update only changed documents; revision manifests invalidate stale postings. Bounded queries, paging, lazy loading, rebuild after corruption. Global cross-chat search must not inject unrelated stories into generation.
- Acceptance: incremental and full rebuild results agree after edit/delete/branch; report latency, index size and cache hit rate.

### 4. Continuum + Hierarchical Navigator
- Port original protected occurrence/source coverage, hierarchy and extractive archive projections from navigator.mjs, projection.mjs, hierarchy.mjs and continuum.mjs, adapting the native volume/epoch contracts.
- Keep exact protected excerpts, hidden facts and later explicit resolutions; recent history and current state stay mandatory. Old ordinary detail stays retrievable. Fit optional chapters and recall by measured token budget; return diagnostics if the protected minimum does not fit.
- Acceptance: all mandatory source coverage preserved, budget accurate, no silent clipping, full-source fallback when an archive is stale.

### 5. Mnemonic Symphony + Narrative Resonance
- Port original ranking/fusion, multilingual precision, cognition, entity matching and temporal/directional signals where not already present. Preserve native evidence guards and original local-only ranking.
- Compare against current recall ranker on held-out bilingual queries, adversarial same-name/branch cases, and directional retrieval. Treat confidence as heuristic, not a probability; weak associations may remain in author search without automatic injection.
- Acceptance: measured retrieval improvement without degraded source/permission correctness; no added provider calls.

### 6. Epistemic Graph + Memory Reconciliation
- Reuse explicit learned/forgot/corrected-belief/revised-belief/world-state transitions with source references and chronology. Keep objective state, reported claims, beliefs and knowledge distinct.
- Integrate with native evidence chain, lifecycle and Astral Auditor. Resolve duplicate/superseded claims only with explicit later proof; retain historic evidence, unresolved conflicts and permissions.
- Acceptance: exact/partial disclosure, same-name identities, alternate timelines, corrections and stale-source scenarios.

### 7. Infinity Benchmark and rollout
- Compare original extension, current Starlight baseline and each integrated milestone on equivalent fixtures. Measure compiler and index phases separately; mobile real-device latency and memory measured independently.
- Run full Node/browser regression tests and normal RP proxy integration, including streaming, recovery, imports and raw export. Document limitations, not just pass counts.
- Roll out behind reversible switches after migration checks; no merge to main dev before acceptance.

## Ordering with Silver Foundation
Current branch: experiment/silly-streaming. Preserve Silver Nexus and World Pulse. Continue Silver Regex now; Infinity is a separate roadmap, not a completed migration. Coordinate subsequent memory milestones with Silver Lore/Spectrum to avoid simultaneous compiler rewrites. Each phase has its own commits and tests, and no existing evidence or archive is deleted merely for optimization.

## Infinite Ledger · implementation checkpoint
- New memory-bearing revisions use disk schema 2 and reference a content-addressed ledger manifest. Logical memory schema remains 1. Older revisions stay unchanged and are read directly; the first subsequent native mutation publishes the new format. Older app builds do not accept schema 2: use a pre-upgrade backup for a downgrade, not an old binary against new revisions.
- Collections (facts, candidates, quarantine, audit, checkpoints, entities, links, volumes, epochs, capsules, questions and version lists) are immutable pages of up to 64 records and normally at most 512 KiB; one larger record may occupy its own page within the existing 16 MiB object limit. Content hashes deduplicate unchanged pages across revisions and stories. All objects are published before the revision file. Failed writes can leave unreferenced immutable objects but cannot publish a partial revision. No automatic deletion of shared objects.
- Native record-count and aggregate serialized-memory cutoffs are removed; batch, record, source, token and request bounds remain. Audit history and extraction checkpoints are no longer silently trimmed. Previous audit entries already dropped by the old format cannot be recovered from its latest state, but old revisions remain available.
- Story listings, snapshots, reader access and exports need only a compact memory preview. The revision-pinned local memory-page endpoint reads a bounded collection window without loading the other collections. The existing full-state memory API and compiler compatibility adapter still materialize the logical ledger; converting those consumers to index-directed retrieval belongs to subsequent work and is not yet complete. No claim of constant memory usage for all operations. The pre-existing 20,000 message and 64 MiB story bounds remain.
- Existing backup inventory includes the same object namespace; validation additionally verifies that every packed revision has its complete referenced manifest/header/pages in the backup. No API calls or regenerated Chronicle text are needed for native migration. Original Sola import retains its separate source validation, candidate conversion and report semantics.
- Tests: `node --test test/infinite-ledger.test.js` covers large collections, page order/bounds, page reuse, failed writes, corruption, native legacy conversion, optimistic concurrency, revision-pinned reads, restart, undo/redo and backup restore. Full acceptance requires green CI and subsequent real-device/load tests.
