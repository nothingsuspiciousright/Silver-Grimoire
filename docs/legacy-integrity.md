# Mirror · Legacy Integrity
Read-only, offline CLI. Node 22+. No chat text, names, file paths, unknown keys, hashes, credentials or values are emitted. File IDs are sequential within one traversal; finding samples are capped at 20 line indices per fixed rule/scope. Unknown keys are counted as "other". INFO is an observation, WARN a possible compatibility issue, ERROR a structural invalidity. A finding is not proof of different prompt interpretation. Valid headerless JSONL, braille spacing, role runs, and name changes are allowed observations. Files over the per-record 16 MiB bound are flagged, not silently parsed. Symlinks are skipped.
 
    node scripts/legacy-integrity.mjs /path/to/chat.jsonl
    node scripts/legacy-integrity.mjs /path/to/chats > /path/outside/chats/legacy-audit.json
    node scripts/legacy-integrity.mjs --compare /path/original.jsonl /path/export.jsonl
    node --test test/legacy-integrity.test.js test/tokenized-compile.test.js test/memory.test.js

Pair comparison matches nonblank records by position, not by inferred identity; insertions can shift subsequent pairs. It compares parsed values, ignoring EOL and key order, and flags duplicate keys as unreadable. Unknown fields are not claimed unsupported. Tag/macro scans are lexical heuristics, not a full HTML parser or macro interpreter. Token cache values are inventoried but not treated as current provider counts.

Differential engine: reuse the existing 20 recorded neutral SillyTavern HTTP fixtures via test/silly-compatibility.test.js. Seven additional synthetic legacy scenarios run against an isolated real SillyTavern checkout, using the existing loopback-only fixture harness (see docs/silly-compatibility.md):

    node scripts/audit-silly.mjs /path/to/reference/SillyTavern --legacy

This requires the pinned reference checkout, its dependencies and Playwright/Chromium. No production chat or API credentials are used. A failed comparison establishes a fixture mismatch, not its cause. New scenarios have no recorded reference results yet. The separate test/final-compatibility.test.js compares the local Gemma message-count formulas and exercises budget and recap boundaries; no assertion of equal counts is made. The CLI is not yet connected to Migration Studio's visual UI.

In the live legacy run, TOKEN-AUDIT reports the actual SillyTavern tokenizer endpoint's per-message counts on its assembled messages, a Starlight local recount when the local pack is available, and Starlight's recorded compiler budget. These are not a trace of every SillyTavern allocation decision, and differing assembled arrays must not be compared as if they were aligned.
