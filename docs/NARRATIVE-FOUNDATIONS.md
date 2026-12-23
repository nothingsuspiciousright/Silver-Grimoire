# P02 — Narrative Foundations · v0.1.1-dev.1

## Storage ADR (provisional until device measurements)

Use Node filesystem, immutable imported JSONL, content-addressed message objects and append-only revision manifests for editable stories. No runtime npm dependency or database binary. SQLite remains a candidate for searchable indexes or future manifest compaction if measured filesystem costs are too high. This is a separate working layer, not a change to the original archive. Current deployment assumes one local server writer.

- `entries/<sha256>/original.jsonl`: byte-identical imported source; P01 metadata state unchanged.
- `objects/<sha256>.json`: immutable original record or changed record, checked on reads. Identical bodies deduplicated.
- `stories/<uuid>/0000000000.json` and later versions: story title, parent revision/message provenance, source SHA, header object, ordered row references with stable message and swipe IDs, undo/redo stacks.
- Branches/clones have independent story IDs and reference existing objects. Edits write only changed record objects plus a new full reference manifest; unchanged records are not rewritten. Stable inherited row/swipe IDs preserve lineage, with story ID as namespace.
- Server serializes mutations per story, checks expected revision, stages and syncs files before rename. Abandoned temporary files are ignored. Orphan objects may remain after failure; no garbage collection until reference audit and backup policy. No promise of power-loss durability or multi-process locking.
- Original export remains byte exact. Working JSONL export preserves unchanged line bytes except BOM/line endings/blank lines; edited records are serialized using JS JSON, preserving ordinary unknown fields but not guaranteed exact numeric representation of out-of-range numbers in edited rows. Imported metadata is not interpreted as native identity or memory.
- Limits: 64 MiB projected JSONL, 16 MiB record, 20,000 rows. First message required; deleting last row refused. No empty story support yet. No group chats.

## User workflow

Library → Working stories → New story (name + first narrator message), or original entry → Working copy. The imported archive remains separate and can still be read/exported. Composer saves messages manually as user or narrator, with per-story browser-local draft. No generation/API. Message actions: edit raw text, add alternate, select previous/next variant persistently, delete with confirmation, branch through that message. Toolbar: rename, clone, undo/redo, export current revision, refresh. Branch inherits the current saved active swipes and prefix, not future messages. New edits invalidate redo, not older revision files. UI currently opens a whole bounded JSONL snapshot and reindexes after mutation, so huge-history edits need further optimization; incremental reader integration remains an open performance task. Working story list is not yet integrated with P01 collection/filter/archive/pagination; list is separate.

## Backups and recovery

P01 backup/restore now includes published story manifests and object files in addition to original archives and catalog revisions. Stop server before backup. Restore into new directory, then inspect using STARLIGHT_DATA. Old P01 backups remain readable. Checksums cover objects and copied files; full referential integrity audit, power-loss fault injection and actual owner restore rehearsal remain pending. Browser-local drafts/settings/reading positions not included. Do not use any primary RP library yet.

## Tests

Unit scenarios: create/edit/append/swipe selection/branch/clone/delete, conflict, multiple undo/redo, restart, original preservation, backup/restore of working data, ignored partial manifest, corruption refusal. Browser scenario: manual creation, editing, alternate selection, undo/redo, branch, per-story draft. New CI must be checked before declaring success. Android/Termux measurement and user recovery check still mandatory for G1/G2.

## Next

Review P02 CI, fix regressions, test on synthetic 3k/10k and actual phone, exercise backup/restore with copies. Remaining P02: empty chats, incremental reads/updates, catalog integration and stronger crash/referential integrity checks. After acceptance, P03 Identity & Worlds. Character cards, native persona/facets, lore and media are not implemented here.


P02 owner reports successful manual use. CI 47702808282 core/Windows and both narrative browser workflows passed; 38/40 browser overall. Two old library status selectors failed despite successful SHA result; fixed in P03. Remaining acceptance gates open.
