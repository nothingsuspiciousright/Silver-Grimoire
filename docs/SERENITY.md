# Starlight · Serenity — stabilization

Baseline: experiment/silly-streaming, 96ebc8994134ec2ea99399b67e49da52d68c458e, CI 48998705086 all green. Lunar Cache local synthetic benchmark: 29 comparisons, mean identical serialized-block prefix 0 → 3610 bytes (0 → 64 blocks). Not a provider cache measurement.

## Priorities
- S1: audit evidence adequacy and bounded exact source delivery; no automatic paid retry, no weakening proof or knowledge boundaries.
- S2: durable autonomy, restart/reload and partial-job consent; test interrupted generation and auxiliary jobs.
- S3: real provider usage and Android/Termux acceptance; compare cache usage and costs separately from local estimates.
- S4: backup/restore and long-history release gates, refresh outdated documentation after evidence.

First increment: bounded exact middle passages using known registry aliases and claim terms as retrieval hints. Original offsets and text unchanged; absence of a match is not evidence of absence. Existing full/compact budget fitter and proof validation remain mandatory. No new provider calls or re-audit of existing records. CI and real-story acceptance pending.

## Silent Autonomy I
Server-side durable metadata-only guards for automatic extraction signatures and paid audit consent, written before requests. Partial audit, crash, timeout and browser replacement do not authorize a new automatic audit. Explicit general audit can resume; complete saved results release the hold. Existing browser guards remain conservative for older attempts. New guard data is outside story revisions, so undo/branch navigation cannot roll it back. Local checkpoint recovery for Chronicle volumes is unchanged. CI and real-device acceptance pending.

## Silent Autonomy II — restart reconciliation
The review response now exposes only active planned extraction keys already claimed on disk. The browser skips those offers and presents explicit manual retry, even with fresh localStorage. A manually initiated planned extraction also claims its source before the paid call. Opening memory and polling an active remote memory job can reconcile a newer saved revision with the current story using read-only refresh, never replaying the request. Unknown or stale revisions still fail closed. Existing interruption checkpoints and audit consent are unchanged. Tests cover restart, independent work and browser reset; device acceptance pending.
