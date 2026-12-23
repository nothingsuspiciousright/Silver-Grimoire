# Migration acceptance — release candidate checklist

## Verified synthetic results

Baseline 752189cff5ebdf70188441f2397fcfa22f9b46e1, CI run 47763697612:
- All four jobs passed (core, browser, Windows smoke, migration-scale).
- 3,188 synthetic stories, 500 messages each, 1,594,000 messages in total, 4,432,334,396 source bytes.
- Preflight 14.342 s, migration 65.843 s, catalog 0.058 s, exhaustive search 15.720 s, materialize three stories 0.593 s, integrity 11.419 s, selection 0.018 s.
- Sampled peak RSS 186,564,608 bytes (approximately 178 MiB). Runner measurements, not guaranteed device performance.
- Full backup/restore passed on 96-story, 5,760-message synthetic fixture. Large fixture backup not executed due to CI disk limits.

Follow-up f27503198053000ea6702fb36cd80a4341837f9f, run 47763990399: actual supervised HTTP restart in both directions, active-library backup selection and small backup/restore passed; browser 143/144, mobile demo open failed. Subsequent weather change introduced two test-navigation failures. Fixes in this candidate still require full CI; do not treat as a stable release before verification.

## Real device acceptance (no destructive operations)

1. Stop ST writes and Starlight generation; keep a separate original backup. Start with a small copy of the phone's ST data profile, not the live source. Retain the original directory throughout.
2. Run Migration Studio preflight. Compare counts, candidate sizes, unsupported/deferred files, and available space. Do not ignore errors or inadequate capacity. Export legacy memory explicitly if desired.
3. Create lazy snapshot. Check completion report and full issue list. Run SHA-256 verification before switching. Select the migrated library and check the new instance at the same address.
4. Compare representative stories: very short and long, swipes, portraits, persona/facet mapping, lorebooks, presets, backgrounds, exact message text, and original exports. Check that memory remains off pending review and examine imported volumes, epochs and evidence candidates. Re-enter API credentials only if needed. No automatic provider calls are part of acceptance.
5. Interrupt a separate throwaway migration, restart, and repeat preflight/migration. Check that completed copies are reused and no duplicate stories appear.
6. Stop the server, back up the active library via BAT/CLI and restore to a fresh directory. Confirm SHA-256 and representative stories. Use explicit data root for isolated restore. Return to the original library and verify that it remains separate.
7. Only after phone checks succeed, repeat on the PC copy. A multi-GB backup/restore requires extra disk space. Keep source and snapshot independently until manually satisfied.

## Known limitations

No full legacy extension-state replay, no automatic live merge, shared browser preferences, per-library server credentials; unsupported memory data stays in raw exports. Source provenance does not prove semantic accuracy. CI does not simulate physical Android power loss, actual phone performance, or every real source format. No data deletion as part of acceptance.

## Owner real-PC milestone (2026-12-07)

Owner reported snapshot creation with 3154 imported stories, then successful SHA-256 audit of 4133 files. An imported story was opened and displayed. Remaining source inventory exclusions and further validation are recorded in HANDOFF.md; this is a partial real-PC acceptance, not full G2 or Android acceptance.
