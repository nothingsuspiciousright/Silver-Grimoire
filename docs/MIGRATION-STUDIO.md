# Migration Studio — isolated snapshot preview

**Local Wi-Fi receiver (TV1, development):** Migration Studio can generate a one-time QR invitation and authenticate an encrypted selected-profile upload. The independent SillyTavern sender is planned separately; the existing local-folder route remains available. Review the [protocol and safety contract](tavern-transfer-protocol.md).

This is a dev migration path, not a production-ready live merge. Close SillyTavern and use a separate copy of its user data. In Migration Studio choose the copy, select a profile, run **Проверить содержимое и хеши**, inspect the diagnostics, then **Создать отдельную библиотеку**. The second pass rejects a changed fingerprint (including settings), hashes each copied candidate, and publishes a new data root only after conversion and native original verification. Duplicate source bytes share the immutable original object, but each source path creates an independent working story. A successful repeat returns the same snapshot, without overwriting user edits. Unsupported/invalid files remain in the ST source and are reported; validated unconverted originals remain in migration-sources.

The snapshot is next to the active data root, under <active-root>.migrations/<fingerprint>. It is not selected automatically. Keep the existing instance and open the snapshot on another port:

PowerShell:
```powershell
$env:STARLIGHT_DATA = 'PATH FROM MIGRATION REPORT'
$env:PORT = '8788'
npm start
```

Termux:
```sh
STARLIGHT_DATA='PATH FROM MIGRATION REPORT' PORT=8788 npm start
```

Open http://127.0.0.1:8788. In its Migration Studio explicitly add migrated background/profile settings. This uses the new origin's browser storage and does not replace existing browser selections. API keys must be entered manually. To roll back, stop the snapshot instance and return to the original port/data root; do not delete the original. A crash may leave an unpublished .stage-* directory; do not start a server on it. It can be manually removed after confirming no migration is running. No automatic cleanup of unknown directories.

## Memory

The old Chronicle stores state in localStorage/IndexedDB, not only in ST files. In the **copy** of the ST user directory create `Starlight Memory/<character folder>/<chat filename without .jsonl>.json` using the original extension's Export memory for that exact chat. The adapter verifies its main-branch legacy message fingerprints, recap records, nonoverlap and protected tail before converting active volumes. Native Chronicle stays disabled; matching epoch child ranges are grouped, not semantically consolidated. Original structured ledgers, Genesis/Anima checkpoints, identity registry and drafts are preserved in that explicit export, not automatically transformed or activated. Source-signature formats other than the verified main-branch format are deferred; raw originals remain available. Latest per-message ST extra.memory is copied as an inactive manual Summary.

## Known boundaries

- Native mapping uses exact character folder/file, explicit persona/avatar and lorebook references, and a narrow allowlist for connection profiles. Ambiguous names are never guessed. ST field dialects and exact per-chat bindings need real fixture validation.
- Presets and supported global regex are copied; global rules and mapped story regex disabled pending review. Raw system/instruct/context/reasoning templates and unsupported bindings are not activated.
- Background images are copied into the asset store; browser bridge registers supported assets and only exact per-story background references. Other attachments are copied as supported image assets but original paths may not resolve in rendered chat. GIF/BMP/AVIF, groups, arbitrary files, themes/CSS, other extension state, and API secrets from settings are excluded/deferred.
- The preflight limits still apply (512 MiB/20k files); larger real libraries require a future partitioned migration protocol. No claim of full recovery under power loss, complete browser settings rollback, or complete ST parity. Test on copies and keep the original.

## Evidence review adapter

Verified main-branch legacy checkpoints and strictly source-attested ledger claims can now produce native review candidates, without enabling Evidence. Original holder lists are retained; all converted checkpoint facts are conservatively narrator-only and marked as historical observations with unverified current state. Changed IDs, unsupported transitions, complex temporal/scope metadata, unresolved/private/proposed aliases, and stale or ambiguous quotations are deferred. Public dual-name candidates require both names in the same cited raw source. No automatic approval or identity merging. Original exports remain authoritative for unsupported fields. Counts are included in the migration report. This is intentionally a partial adapter, not full semantic replay.

## Local folder picker

Choose **Выбрать папку** to browse the server's home directory, the Starlight checkout's parent, and Android shared storage if accessible. Standard SillyTavern sibling folders are suggested without recursive scanning. The picker lists directories only, does not upload files, and does not follow directory symlinks. Manual absolute paths remain available for other locations. For Termux sources, run Starlight in the same Termux environment; a Windows-hosted server cannot directly see Android private storage.

## Larger archive preflight

Content validation now streams up to 8 GiB across files, retains existing per-file and file-count limits, and reports files/bytes read through NDJSON progress. The server allows a 30-minute deep scan, cancellable from the UI. A complete fingerprint does not mean every file is a supported native candidate. Native snapshot publication is intentionally still capped at 512 MiB of candidates until resumable bulk migration is implemented. A conservative disk estimate (three source copies, 8 KiB per message, 128 MiB overhead) is reported and blocks snapshot creation when known free space is insufficient; it is not a storage guarantee. Real multi-gigabyte and Android tests remain outstanding.

## Lazy snapshot (preview)

The UI now creates lazy snapshots by default. Verified chat copies remain byte-for-byte in migration-sources; a small catalog holds independent stable IDs, bindings, message counts and timestamps. Native row objects and immutable library entries are created only when the user explicitly opens a story. First opening checks SHA-256 and preserves swipes, metadata and inactive legacy Summary; repeated opening uses the same native story. Unmaterialized stories are visible by title and character in existing story lists. Full-content search, paginated story rendering, resume of interrupted archive copying, legacy Chronicle/Evidence activation on lazy open and multi-process materialization coordination are not implemented yet. Old eager API remains for small fixtures. Lazy copy uses the 8 GiB validation budget and disk estimate, but must be tested on real large libraries before reliance.

## File-level resume (lazy snapshots)

Interrupted lazy copying keeps completed SHA-256-verified files in `.resume-<fingerprint>` beside the data root. A repeat with the same source fingerprint revalidates the source, rechecks each cached file, repairs corrupt regular checkpoints, and stages verified originals using local hardlinks where supported (verified copy fallback). Only complete files are reused; a partial file is restarted. Native identity/preset conversion and indexing restart from the beginning, not from a per-record checkpoint. After publication the temporary checkpoint directory is removed on a best-effort basis. An abrupt termination can leave `.stage-*` and `.part-*` leftovers; do not launch them as libraries. Use one server for a data root; simultaneous in-process copies of the same archive are blocked, cross-process coordination is not provided. The conservative free-space guard still applies on retries. Source ST is never changed. Snapshot request timeout is now 60 minutes; no guarantee for a particular large device. Real crash/Termux testing remains open.

## Lazy memory restoration

New lazy snapshots bind a legacy `sola-chronicle-memory-v1` export by exact chat-relative path and SHA-256. At first open, the verified adapter builds Chronicle volumes, epoch groups and review-only Evidence candidates in private state, then publishes them with story revision zero. Original exports remain unmodified. Chronicle, Summary, Genesis, Anima and stable memory are not automatically enabled. Unsupported transitions, private/proposed aliases, ambiguous evidence and other legacy metadata remain in the original file. A checksum or conversion failure leaves the chat usable with a deferred report; no partially converted legacy memory is published. Older lazy snapshots without this hash binding must be recreated for this adapter; already materialized stories are not retroactively rewritten. This is a conservative adapter, not full lossless replay of all legacy memory states.

## Seamless library selection

With `npm start` or the supported BAT launcher, Migration Studio lists committed sibling libraries. Select one explicitly to restart on the same port, with the original library intact; choose Original to return. Selection is a small atomic JSON pointer in `<base>.migrations/active-library.json`, not a merge or rename of the data directories. Invalid pointers fail closed at startup; preserve data and correct/remove only that pointer manually, or start with `STARLIGHT_LIBRARY_BASE_ONLY=1` for temporary original-root recovery (switching disabled under override). Stop all other server instances before switching; registered launcher checks cannot detect a manually launched node server. Browser appearance/profiles are shared by origin; server credentials remain per library, re-enter keys if needed. No automatic import/activation of browser data. Backups now include migration catalog, metadata and original copied sources; they do not include credentials. Restore to a new directory and use explicit STARLIGHT_DATA. Old backups made before this update omitted lazy originals. Real multi-GB backup/restore and supervised switch acceptance still needed.

## Archive integrity audit

New snapshots keep an independent SHA-256 manifest for every copied candidate and a complete issues JSON. Migration Studio's SHA-256 action streams an explicit cancellable audit without materializing chats. Reusing an existing snapshot with this manifest rechecks originals; backups refuse corrupt original sources rather than treating changed bytes as an authentic copy. Old snapshots without the manifest are reported as unavailable for original-integrity verification, not verified. The lazy indexing path now reads only the first JSONL record/header instead of parsing each chat twice. Integrity verification does not establish semantic completeness or validate unsupported source files that were never copied.

Browser bridge capacity: up to 512 saved backgrounds and 20,000 sparse story background mappings (subject to browser storage quota). Existing local story settings are not silently evicted when saving another theme. Sparse imported mappings inherit global appearance. Scene Finder pause retains completed responses and their cursor; the cancelled in-flight response is retried rather than counted as consumed.

## Stale browser tabs

The main HTML pins its server instance and sends it with same-origin API fetches. Browser fetches with stale or missing pins are rejected after restart, except read-only restart probes. A stale tab can retain its unsaved text and request a manual reload; no automatic reload is performed. Direct trusted local API clients without browser fetch metadata remain compatible; clients that supply a pin must match it. Static assets and browser localStorage remain shared by origin. This is a stale-document guard, not an authentication boundary or full multi-process locking mechanism.

## Hard process termination recovery

New migration attempts create unique process-owner markers and fingerprint-scoped staging directories. A concurrent live owner blocks another attempt for the same fingerprint. A retry removes only recognized staging directories belonging to dead PIDs and abandoned regular per-file partial copies for the same manifest. Verified complete checkpoints survive and native conversion restarts. PID reuse may conservatively leave abandoned stages or block a retry; old unnamed stages are not automatically removed. The guard assumes a single local host, not shared network storage. Tests spawn a separate Node process and forcibly kill it at copy and conversion boundaries. This does not simulate power loss, disk failure, or Android OS behavior directly.

## Synthetic scale acceptance

`npm run migration:stress -- --backup` runs a small end-to-end migration, paged catalog, exhaustive search, selective materialization, archive integrity, switching and backup/restore. `npm run migration:stress -- --large --backup` generates 3,188 independent synthetic chats of 500 messages each (over 4 GiB) and runs the same assertions. Uses an isolated temporary directory and deletes only that directory; no real user data. Reports phase wall times and sampled peak RSS (not a hard memory cap). The CI job runs the small case routinely and the full case for commits marked `[migration-scale]`. Large backup needs substantial free disk space. These fixtures do not establish coverage of every real ST format or mobile UI responsiveness.

Memory audit: source-excluded rows cannot authorize a legacy volume. Import reports count accepted/skipped epochs and give reasons for skipped ranges and epoch references. Epoch membership must be unique and ordered; ambiguous groups remain in the raw export. Name evidence must contain whole bilingual names, not prefixes, and unconfirmed or private aliases defer the entity. Source verification establishes provenance, not semantic correctness of a legacy generated volume. Full scale CI separates the large migration/search/integrity test from the small backup/restore test due to runner disk limits; a large backup remains an explicit local acceptance task.

## Final acceptance safeguards

The default backup CLI/BAT now resolves the selected library using the same persisted pointer as the server. An explicit source path still overrides that selection; an invalid pointer fails rather than silently backing up the wrong library. Stop all servers before backing up. `scripts/accept-migration-switch.mjs` exercises the real supervised same-port restart twice in a temporary synthetic library and checks stale API sessions and independent data. Linux CI runs it; real Windows and Termux switching remain device acceptance tasks.
