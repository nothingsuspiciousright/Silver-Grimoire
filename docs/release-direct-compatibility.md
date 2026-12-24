# Independent direct SillyTavern compatibility audit — 2026-12-24

This checks the real pinned SillyTavern application, not a reimplementation of its prompt manager. The test uses neutral synthetic dialogue, temporary local story stores and an HTTP loopback provider that always replies `The map is ready.` No external LLM/model service was called, and no provider billing occurred.

## Reproduction

- Starlight Constellations: `185786ccd55a5ec28cc8c778961c5621b4fd0101` (clean detached Git checkout).
- SillyTavern: `c96a1d0c6a8fccf458591829146f9df4acea4d9f`, browser-reported version `1.19.1 c96a1d0` (actual pinned Git submodule).
- Node.js `24.24.0`; Playwright `1.56.1`. Two independently launched standard audits used Chromium `158.0.8127.0` (Sparticuz headless) and Playwright Chromium Headless Shell `141.0.7390.37`.

```sh
git clone https://github.com/nothingsuspiciousright/Silver-Grimoire.git
cd Silver-Grimoire
git checkout --detach 185786ccd55a5ec28cc8c778961c5621b4fd0101
git submodule update --init --depth 1 vendor/sillytavern
npm install --ignore-scripts --no-audit --no-fund --no-save --package-lock=false @playwright/test@1.56.1
npm ci --prefix vendor/sillytavern --omit=dev --ignore-scripts --no-audit --no-fund
npx playwright install chromium
node scripts/audit-silly.mjs vendor/sillytavern
node scripts/audit-silly.mjs vendor/sillytavern --macro-engine
node scripts/install-tokenizers.mjs vendor/sillytavern
node scripts/audit-silly.mjs vendor/sillytavern --legacy
```

For a separately installed headless Chromium, set `CHROMIUM_PATH` to its executable. The last command intentionally reports one currently documented difference (below). The normal audit calls the actual SillyTavern browser `Generate()`; Starlight independently imports the fixtures, compiles the preset/history, sends the native request, and saves the reply. The local capture compares exact HTTP method, path, Accept, Content-Type and serialized request body, not just parsed approximate equality. It also compares pre-transport message arrays, returned/saved text and completion finish reason. Browser errors fail the audit.

## Result

| Suite | Result |
|---|---|
| Standard direct Custom Chat Completions, Chromium 158 | 20/20 passed, exit 0 |
| Standard direct Custom Chat Completions, Chromium 141 | 20/20 passed, exit 0 |
| Real upstream macro reference vs Starlight's portable macro implementation | 28/28 passed, exit 0 |
| Legacy history fixtures | 6/7 exact matches; one deliberate history-macro difference |

The 20 standard cases cover send, swipe (including the 22-to-2 message fixture), stream/nonstream, text-stream fallback, names, content squash, draft/identity/swipe macros, trigger modes, depth/ordered injection, strict/single/merge/semi processing, disabled markers and character formats. Example: `send` produces an identical 374-byte JSON body, SHA-256 `7e7b4a3423bfbeae03f5a91f15ff3f1fa25113ac5b4293fe9ca2dfac21fc020d`; `swipe-22` produces 636 identical bytes, SHA-256 `fffab96c98cbdd20e07ab386fb3e3a62936b3421770de688dc817b0aea42ad3f`. All 20 standard payload bytes matched in both independent runs; returned and persisted content checks passed with no browser errors.

The six passing legacy cases cover hidden/system messages, names, recap-like containers, unusual whitespace, swipe metadata and consecutive role runs. The seventh (`legacy-literal-macro`) reaches the real loopback provider in both clients but fails the exact-body assertion: archived dialogue `A card reads {{char}}.` becomes `A card reads Robin.` in SillyTavern, while Starlight preserves the literal `{{char}}`. Starlight intentionally does not execute macros embedded in historical dialogue. This is a compatibility boundary, not justification to automatically execute untrusted legacy text. Because the exact-body assertion fails, the later reply equality assertion for that case is not counted as passed.

## Token estimation comparison

The verified local tokenizer pack was installed from the pinned ST assets; the Gemma and Claude resources matched the pack's expected Git blob hashes (`14a242262f212c6e4e55913220f22c7d768e0524`, `fb5d912d786083a40f39777d88a0b07926c09aac`). The rerun used Gemma/SentencePiece locally, not the fallback byte estimate. Its six passing payloads and the one historical-macro difference were unchanged.

| Legacy case | ST pre-transport recount (+3) | Starlight pre-transport estimate | Starlight post-processing estimate |
|---|---:|---:|---:|
| hidden | 43 | 94 | 74 |
| names | 52 | 104 | 84 |
| containers | 75 | 126 | 106 |
| spacing | 44 | 95 | 75 |
| swipe metadata | 43 | 94 | 74 |
| role runs | 53 | 116 | 86 |
| literal macro (different payload) | 43 | 95 | 75 |

For five exact-match fixtures, every individual pre-transport message cost in Starlight is exactly ST's recount plus 6. The `names` fixture has one additional token difference; the `literal macro` case has one extra token in the differing historical message. The large difference in totals is therefore primarily the estimator's explicit six-token per-message overhead versus ST's recount plus three overall, not different generated wire text. Merging messages also reduces Starlight's post-processing estimate. These are local counters on short fixtures, **not** provider token usage, a full ST context-allocation trace, or evidence that the provider charges those numbers.

## Scope and limitations

A supplemental direct macro run used a temporary copy of the same audit harness with only the Starlight invocation changed from exported portable `macro()` to `evaluateOriginal()` in the vendored engine. The actual upstream browser macro engine was unchanged. All 28 fixtures passed again, with zero warnings; the temporary harness was removed. This checks the listed neutral macro fixtures, not exhaustive syntax, and does not claim upstream matches Starlight's intentional comment-safety corrections.

Exact transport parity for these cases does not establish parity for every preset, extensions/STscript, all tokenizer allocation modes, native provider routing, or real provider caching, authorisation, generation quality, or billing. Both clients used the same synthetic loopback response. This independent report is not a declaration that the entire release CI is green; separate regression and browser jobs must be examined on their own.

## Release recheck · current Silver Grimoire development branch (2026-12-24)

Rechecked revision `5ceb6cb08c9f1c9c80737b13d76d19f972269b35` runtime files against the published worktree and the same real upstream reference `c96a1d0c6a8fccf458591829146f9df4acea4d9f`. The 20 ordinary HTTP comparisons and 28 upstream macro comparisons still pass. Six of seven legacy fixtures match; literal historical macro preservation is the same deliberate exception. Local Gemma tokenizer measurements still use the native SentencePiece approximation, not billed token usage. The strict original macro/STscript suite ran 180 tests without skips; 71 additional focused regression tests passed. New `test/compat-cross-layer-wire.test.js` drives an imported ST preset and JSONL, persistent STscript variable, macro comments, U+2800 recap text, depth-sensitive prompt regex, display-only isolation, real local tokenizer, and send/swipe over a real HTTP loopback mock provider. It verifies original rows and stored swipes, no unexpected macro writes, and no paid model calls. Both the old and new GitHub HTTPS remotes resolved to the identical stable and working branch SHAs after the repository rename.

The desktop and mobile Chromium preset/Regex Studio and real browser-to-loopback wire suites passed 48/48.
