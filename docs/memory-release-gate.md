# Memory release gate — single feature completion

No new memory subsystems are in scope. Finish the existing Chronicle / Genesis / Anima lifecycle.

Acceptance requires actual passing tests, not just implementation:

- [ ] Standard launch and update; all memory browser modules served; actual original macro runtime and dependency checks do not break memory compilation.
- [ ] Shared settings survive reload, chat switch, cancellation and failed API requests; independent Summary/Chronicle modes retain their settings and data.
- [ ] From ordinary RP turns, prepare a volume from eligible messages, preserve protected recent tail, compress, apply, extract and audit using the selected profile and consent settings. Multi-batch success drains pending candidates; failure or cancellation retains recoverable state without repeated paid requests.
- [ ] Source hashes, edits, swipes, branches, undo, volume deletion and stale checkpoint recovery preserve exact evidence and do not silently certify stale records.
- [ ] Genesis and Anima automatic audit preserves historical state and explicit hidden permissions; ambiguous records remain quarantined without mandatory manual review.
- [ ] Epoch compression, full archive retention, recall and final budget accounting never displace protected history or erase original material.
- [ ] Backup / restore round trip including shared settings, evidence, epochs and jobs.
- [ ] Long-history performance with a synthetic multi-thousand-message chat; Android/device and selected-provider acceptance remain separately recorded, without sending private stories to developer tooling.

Current increment: targeted partial-audit continuation and scope guards. Unit fixtures authored; pure helper checked in isolation. Full Node/browser run not yet executed. No claim of a finished release until the applicable gates pass.

### Completed checkpoint recovery
Implemented local recovery of completed unedited checkpoints using the existing auto-apply setting, without any new provider request. Interrupted/truncated output remains in the checkpoint and requires continuation; protected epochs remain review-only. Existing source/revision checks remain mandatory. Pure recovery selection fixture passed; a service restart regression was added for CI. The full release gate is not yet certified.

### Acceptance run 48588766818
Linux core: 658 passed, 2 failed, 33 skipped. Strict native macro/STscript suite: 47 passed, 0 failed. Migration-scale passed. The two core failures were the missing optional tokenizer pack in CI and a stale injected-counter fixture expecting the 5% implicit reserve removed deliberately in commit `13ed124`. CI now installs the pinned tokenizer pack before core tests on Linux and Windows; the fixture asserts the existing context-minus-output policy, without changing compiler allocation. A fresh full run is requested; no release certification until its results are known.
