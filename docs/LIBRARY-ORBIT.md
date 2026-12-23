# Library Orbit · storage spike v0.1.0-dev.1

## Decision (provisional)
Keep immutable original JSONL files on the local Node server, content-addressed by SHA-256. A directory per original contains original.jsonl and meta.json. Publish by renaming a staging directory on the same filesystem after writing, syncing and validating both files. Existing original is not overwritten; duplicate bytes collapse to one entry and preserve the original import name. Metadata listing is derived from these directories, not a second canonical database. SQLite remains a candidate for searchable indexes and editable revisions, subject to Windows/Termux measurement. This is a read-only import spike, not the final storage ADR.

Default data root: .starlight-data next to server.js, excluded from Git. Override STARLIGHT_DATA with an absolute path for tests or storage on another disk. Never point it at a live ST directory. Close server before copying the whole data directory for a manual backup. Atomic directory publication is not a proof of power-loss durability; abandoned incoming directories are ignored and may require manual cleanup after stopping server. No automatic deletion.

64 MiB total file, 16 MiB per record, 20,000 messages. Strict JSON/UTF-8 validation; malformed records and explicit group metadata rejected, no silent repair. Headerless group archives may be indistinguishable from normal JSONL; full group detection remains unverified. Unknown fields and original bytes preserved. Original export returns exact bytes for an unmodified stored file; size checked on read, SHA verified on duplicate import, not on every export. No editing, deleting, branch ancestry inference, favorites or character-card import yet. Catalog reads only metadata, but scans every directory per query; evaluate at hundreds/thousands of chats. Opening an imported copy currently fetches the complete bounded blob once to the browser before worker indexing; range reads and persistent offset index remain future work.

Local HTTP only: loopback bind, strict host check, same-origin import + custom header, no CORS, fixed API routes and validated SHA identifiers. No cloud requests. This is not a multi-user authentication boundary or encryption. Local users/processes with filesystem access can access original stories.

## Verification
Unit tests: lossless import, duplicate, restart, failed import, concurrent duplicate and checksum conflict. Browser tests: actual import/catalog/reload/read/export and refusal of missing-origin import. New CI evidence required. Actual Windows/Android storage durability and large catalog performance are pending. First Light Android gate remains open; this is a parallel provisional storage spike, not approval of G1 or a full migration.


## P01 management · v0.1.0-dev.2

Catalog state is separate from original metadata: display title, collection, tags, favorite, archived, lastOpened and integer revision. Append-only state revisions use staged file write + rename; in-process per-entry serialization and optimistic revision check (409 on stale mutation). One local server writer only; not a multi-process database. Archive is reversible and does not delete bytes. Search matches metadata, not scenes. Verify SHA reads original bytes explicitly. Existing dev.1 entries require no conversion. Catalog still scans metadata files and state names; compaction and indexed catalogue pending.

### Offline backup and restore

Close every Starlight server before using Backup-Starlight.bat. Default output .starlight-backups/backup-TIMESTAMP, ignored by Git. It copies original JSONL, immutable meta and published state revisions, verifies SHA-256 of every file and writes manifest.json last. Incoming staging files are not included. It fails on corrupted originals, unexpected entries or changes detected during backup. Restore-Starlight.bat asks for the backup directory and a NEW destination; manifest and copies are checked and existing directories are refused. To inspect restored data, stop the normal server and set STARLIGHT_DATA to the new directory in a separate terminal before npm start. Do not replace the live directory automatically. Backups exclude browser preferences and reading positions; no credentials included. Keep a separate copy on another disk. Interrupted operations can leave incomplete folders: backup without manifest is not restorable; never use an incomplete restore. This is not a guarantee of filesystem power-loss durability.

Tests added for stale revision conflicts, archive, tag/favorite filters, integrity, exact restored bytes, refusal to overwrite and tampered backups. New CI pending.


P02 extends backups to working story manifests and message objects. See [Narrative Foundations](NARRATIVE-FOUNDATIONS.md); original archives remain immutable. P01 CI 47702043337 core/browser/Windows successful; actual Android and owner recovery rehearsal still open.
