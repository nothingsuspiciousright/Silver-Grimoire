# Starlight · Silver Foundation

Experimental integration branch: `experiment/silly-streaming`. Base: `dev/first-light-0.0.2` at e4b47b4c61ec83c4d4496df579e0d4cf6f1d9104. The development and a-la-silly branches are not modified by this experiment.

## Roadmap

| Phase | Scope | Status |
| --- | --- | --- |
| Silver Nexus | Upstream event bus, generation and revision lifecycle | Implemented; browser acceptance pending |
| Anima · World Pulse | Restore original live journal and dynamic chapter candidates | First native integration; runtime acceptance pending |
| Silver Regex | Original regex evaluator, global/preset/character scope with existing worker isolation | Implemented; runtime acceptance pending |
| Silver Lore | Original World Info scanning, timed effects, groups and native scope integration | Implemented; runtime acceptance pending |
| Silver Spectrum | Original prompt/message collections and token-budget architecture | Integrated; runtime acceptance pending |
| Silver Gateway | Original Custom router, wire capture, original native prompt converters and native response validation | Integrated transport/converters; full original native handler parity and runtime acceptance pending |
| Silver Constellations | Native extension registry, context API and ordered cancellation hooks | Integrated for trusted registered modules; runtime acceptance pending |

## Silver Nexus · first integration

Original upstream AGPL-3.0 code: `public/silly-eventemitter.js` and `public/silly-events.js` (only the latter's import path is adapted). Source blob IDs are retained in the file headers. `public/nexus.js` is the Starlight-specific lifecycle adapter.

| Event | Emission |
| --- | --- |
| APP_INITIALIZED, APP_READY | Browser shell initialization, with upstream late-subscriber replay |
| CHAT_CHANGED | Working story opened or cleared |
| GENERATION_STARTED | Before local generation fetch, after local eligibility checks |
| starlight:prompt-prepared | Server request metadata received, after compilation; no raw prompt or API key |
| STREAM_TOKEN_RECEIVED | Accumulated text from an actual streaming-mode delta; not emitted in nonstream mode |
| starlight:generation-committed | Valid server saved acknowledgment received |
| GENERATION_STOPPED | Aborted run without a known saved acknowledgment |
| GENERATION_ENDED | UI generation has settled, regardless of outcome |
| starlight:generation-settled | Outcome, story/revision, adoption state and model |

These are browser-local events, not an exactly-once server event log. If the connection closes before acknowledgment, the browser cannot assert whether the server committed. Existing Recovery Vault and revision checks remain authoritative. The custom committed and settled hooks are separate from SillyTavern's mutable prompt hooks. Upstream event-name definitions do not imply that all upstream events or argument contracts have been implemented.

Quick Replies is the first subscriber to the settled hook. It retains the original guard: only an adopted, successfully committed generation in the same active story/revision and with the automation enabled can launch the after-answer script. No new third-party extension loading or mutable prompt interception is introduced.

The original DOM events and existing storage, compiler, memory, provider selection, and reader modules remain intact. The current SSE streaming experiment remains in place. Future phases should be reviewed and tested against the base before any merge. Avoid putting slow work inside awaited per-token listeners. Never pass API keys or complete connection objects to the event bus.

## Acceptance

`node --test test/nexus.test.js test/silly-streaming.test.js`

The Nexus tests cover upstream listener ordering and priority, startup replay, successful lifecycle ordering, repeated terminal calls, cancellation, failure, and nonstream behavior. The complete Node and browser suites must be run before treating the branch as stable. No claim of arbitrary SillyTavern extension compatibility is made.

## Anima · World Pulse

The modules under `lib/world-pulse/` derive from `Recap-Chronicle`. Starlight maintains its own generation guidance in `anima.mjs`. The adapter checks source IDs, hashes and exact normalized recap quotations when projecting volume records. A journal entry remains provisional and cannot overwrite reviewed Evidence.

World Pulse activates with Chronicle and Anima when the shared World Pulse switch is on (the default). The compiler reserves space for the main instructions. It includes chapter hints and their ACK instructions together only when they fit. ACK records review of a hint. It grants no approval or character knowledge.

A significant discovery can trigger a delta on its own, including in a simultaneous scene. For example, two observers may learn about a signal and a possible explanation from a log. The model should use separate `ADD` operations of kind `knowledge`, preserve the explanation as a theory and list only the confirmed holders of each claim. If a third person later learns where the signal came from, `REVEAL` adds them only to the matching row. If they learn just part of a row, keep that part separate to protect the remaining information.

The model emits one optional `SC_WORLD_DELTA` comment after any `SC_MEMORY` notes and immediately before the final `<en>` recap. World Pulse reads the selected raw replies and strips the journal from ordinary assistant history and rendered text. Regeneration excludes the discarded reply. The client makes no extra generation request and does not infer a missing delta from recap prose.

Only a completed, correctly placed delta with a valid recap can enter the journal. Storage regexes that rewrite or delete technical blocks can still affect replay. Inspect `memory.worldPulse` for journal diagnostics. These checks cannot verify the meaning of every operation. Evidence requires its own review. The original checkpoint UI and migration of standalone legacy checkpoint exports remain unsupported. Legacy candidate IDs may differ from IDs based on volume records.

Run `node --test test/world-pulse.test.js` to validate the example against the journal parser, check delivery and audience changes with a mock provider, and exercise replay, chapter review, rollback and stale source exclusion. Live model compliance still needs a provider run.

## Silver Regex

`public/silly-regex-engine.js` vendors the upstream compiled pattern LRU (1,000 entries), regexFromString, sanitizeRegexMacro, replacement evaluator and trim filter. Provenance is pinned to Git blob IDs. The evaluator is wrapped in a worker-local dependency factory with optional trace, invalid-pattern and replacement-size hooks. The original storage and phase selection adapter remains in `public/regex-core.js`; existing ordinary, prompt and display callers use the new evaluator. Existing workers, timeouts, size bounds and display guards remain in place.

The native scope adapter now applies global, preset and explicitly enabled character scripts in upstream SCRIPT_TYPES order in compiler, ordinary storage and display workers. Regex Studio supports editing, importing/exporting, reordering and autosaving character scripts in card revisions, with an explicit per-character permission (off by default). The arbitrary 200-script UI ceiling is removed; existing storage byte limits and worker bounds remain. Starlight retains its own UI, storage, macro environment and native display policy; this is functional integration of the evaluator and scopes, not a claim of complete SillyTavern extension parity. Unknown regex flags follow the upstream parser's fallback rather than inventing new behavior. Existing raw patterns and imported rules are not rewritten.

Test command: `node --test test/silver-regex.test.js`. Twenty-four isolated assertions on published source passed (imports/exports adapted to the JS isolate); the complete Node and browser suites remain pending. Do not infer full parity from this test.

Memory integration roadmap: [Eternal Memory · Infinity](ETERNAL-MEMORY-INFINITY.md).

## Silver Lore

`lib/silver-lore-engine.js` ports the actual SillyTavern staging World Info source (blob `e83bf5d1253d7517192ba471258572cdd35c53af`): WorldInfoBuffer, WorldInfoTimedEffects, regex and decorator parsing, inclusion-group filters and the original checkWorldInfo activation loop. The former independent evaluator in Spectrum is replaced by a call to this engine. The native bridge in `lib/silver-lore.js` adapts entry dialects, sources, scopes, revisions, tokenizer, deterministic random selection and injection positions.

Supported: primary and secondary keyword logic, regex keys, whole-word and case controls, scan fields, generation and character filters, constant entries, decorators, recursion and delayed levels, minimum activation depth expansion, weighted groups and priority overrides, group scoring, sticky/cooldown/delay, budget and ignoreBudget, all eight native injection positions, global/character/persona/chat and embedded card books. Prompt Inspector shows original engine identity, scan loop count and budget overflow. Persona scope is saved in identity revisions. Global scan controls are shared and automatically saved.

The engine runs synchronously inside the existing bounded compiler worker. Preview evaluates an isolated copy of timed metadata; only successful generation commits effects. Entry identity remains source/signature bound; overlapping group removal, sticky-vs-cooldown and accepted-only recursion are guarded. Native duplicate-content suppression happens before token allocation. World Info regex follows the upstream prompt-only call and per-entry injection depth. Existing stored books are not rewritten; default insertion strategy remains evenly by order to avoid an unrequested preference change.

Not whole-extension parity: DOM/editor/storage remain Starlight's, content macro substitution uses the native environment and final Spectrum expansion, deterministic probability replaces browser Math.random, revision changes keep existing Starlight invalidation rules, and extension mutation callbacks are not exposed inside the synchronous scan. Vector Storage and automationId-driven external extension workflows are separate from core World Info and remain unsupported, visibly marked. Source does not guarantee identical payloads for every imported ST configuration. No provider calls were needed for the local activation tests.

Tests: `node --test test/silver-lore.test.js`. Seven published test bodies (31 assertions) passed in the isolated JavaScript runner using JSON-only structuredClone and hash-equality shims. Full Node/browser/Termux and actual provider integration were not run: the execution container cannot resolve GitHub. Do not call the branch production-verified before those tests.

## Silver Spectrum

The actual upstream Prompt, PromptCollection, Message (text constructor and getTokens), MessageCollection, ChatCompletion and budget error classes are vendored in `lib/silver-spectrum-engine.js`, pinned to the source blob IDs of PromptManager.js and openai.js. The native adapter `lib/silver-spectrum.js` uses the original collection and budget operations in production compilation, not just in tests. RP and assistant compilation reserve mandatory costs, allocate a contiguous recent history suffix through the original budget manager, allocate optional recall afterwards and serialize assembled messages through the original collection. Native source metadata, empty text preservation, token measurement, protected Chronicle minimum, lore positions, depth assembly, context/output settings and transport post-processing are retained. Overflow previews remain inspectable and blocked by the existing compiler checks.

This is a transfer of the collection/budget architecture, not the whole SillyTavern browser PromptManager or populateChatCompletion algorithm. Native preset ordering and marker expansion, history projection, memory protection, macro expansion, media handling and provider formatting remain Starlight's. No automatic changes to prompt content or user presets. No new API calls. The original browser async tokenizer/media methods and squash implementation are excluded in favor of native services. Further exact host behavior differences should be addressed with payload fixtures, not by claiming universal byte parity.

Tests: `node --test test/silver-spectrum.test.js`. Thirteen assertions on the published engine and adapter passed in an isolated JS runner. The native compiler integration test and the full Node/browser suite are not executed in that runner.

## Silver Gateway

The provider separation in upstream SillyTavern `src/endpoints/backends/chat-completions.js` (blob `22b0f92ecdfc8a72efc04f5cec5c87b78ee70e99`) is the architectural reference. The actual existing Starlight transport implementations are extracted into dedicated modules, rather than importing the Express router and its browser/session/account dependencies:

- `lib/gateway/index.js`: explicit dispatcher, common prompt post-processing and payload preview.
- `lib/gateway/openai.js`: OpenAI-compatible request/JSON/SSE handling, usage and existing Cognitive Tools contract.
- `lib/gateway/gemini.js`: native Google request/JSON/SSE handling.
- `lib/gateway/anthropic.js`: native Anthropic request/JSON/SSE handling.
- `lib/gateway/native.js`: shared native conversation/media conversion.
- `lib/gateway/transport.js`: existing bounded upstream SSE parser, error sanitization and provider outcome classification.

The existing `generation.js` public exports are preserved. RP, auxiliary jobs and local swipe preview use one dispatcher. Generation orchestration, model catalog, credentials, Observatory, Recovery Vault and revision-safe commits remain native. No changes to provider options, safety settings, structured refusal or block handling, retries, output limits, or prompt content. Unknown protocol names fail explicitly instead of silently falling through. OpenAI-compatible providers continue to use the existing compatible adapter; unsupported provider-specific APIs are not added.

This is architectural integration, not a verbatim port of all upstream specialized provider handlers. The existing request and response wire contract is deliberately preserved. Sixteen old/new comparisons passed in an isolated JS runner with mocked fetch, JSON reader, SSE frames and unchanged dependency helpers: three supported protocols, both streaming and JSON, and existing error/outcome handling. Added `node --test test/silver-gateway.test.js` for real Node Response/SSE fixtures, cancellation and dispatch. Full Node/browser/real-provider tests have not run; no external API request was made.

### Original Custom router integration
The pinned source, worker and adapter from a-la-silly are reused in this branch. The original router is unmodified at c96a1d0c6a8fccf458591829146f9df4acea4d9f (AGPL). Install its locked dependencies separately. Express is loaded from that dependency tree, so root macro dependencies stay unchanged. Opt in explicitly with `STARLIGHT_GATEWAY=silly-custom npm start`. This selects the original Custom router for ordinary RP OpenAI-compatible generation, while assistant, auxiliary, Gemini and Anthropic requests keep their existing adapters. No fallback or retry to a different protocol. No change to safety settings or refusal validation. Unknown fields fail explicitly instead of being silently dropped. Cognitive tools are not supported by this route. Observatory records the actual outgoing HTTP body via worker-local instrumentation, never the pre-router request as a wire capture. Actual upstream router/worker execution remains unverified here; the Node fixtures exercise a local mock provider when dependencies are installed. Native upstream handlers are not enabled: their nonstreaming response wrappers omit finish/usage metadata and the Gemini handler uses a fixed safety policy rather than the existing profile setting. A native port must preserve these contracts before it is enabled.

### Observatory · actual Custom wire
`lib/upstream-wire-capture.js` instruments Node HTTP/HTTPS request write/end in the private Worker before upstream modules load. Only the exact configured POST destination is observed. The finished request body is sent over the Worker message channel; request headers and URLs are not included. The original body and socket operation are unchanged. An 8 MiB limit and configured-key check (including JSON-escaped strings) cause unavailable capture rather than truncated or redacted bytes labeled as exact. The parent waits for audit publication before returning the local response. Failed or cancelled generations finish any already captured audit. Only metadata is persisted; the latest exact payload remains process-local under the existing Observatory rules. The local preview remains pre-router and is explicitly not a wire capture. Actual original-router integration test compares the captured bytes with those received by a mock provider for both JSON and SSE. Local Node 22.16 HTTP checks of the capture implementation passed for single write, split bytes, configured key suppression, and oversized body suppression. Full pinned-router integration remains unexecuted in this environment.

## Silver Constellations

The native extension registry in `public/constellations-core.js` uses the upstream manifest ordering comparator and ordered generation-interceptor loop from SillyTavern `public/scripts/extensions.js` (blob `f4a5131a0db1982e1865df5aa980984ed4b95f1d`), adapted to Starlight's revisioned architecture. It validates manifests, sorts loading order, resolves dependency order, rejects cycles and missing/disabled dependencies, isolates settings by module ID, activates/disposes modules, unregisters tracked event listeners, and exposes failure status.

`public/constellations.js` exposes `registerExtension(manifest, activate)`, `getContext()`, `initializeExtensions()` and the generation-interceptor runner. Context includes current story/revision, character ID, message count, generation busy state, upstream event bus and explicit revision-checked asynchronous JSONL snapshot reads (16 MiB bound). There is no writable global chat array, credential exposure or hidden rewriting of provider requests. Interceptors receive a copy of native generation metadata, context setting, cancellation callback and generation type; they execute in manifest order before the generation POST. Immediate cancellation stops the loop; asynchronous hook waits are limited to 1.5 seconds, but this cannot preempt synchronous JavaScript or forcibly stop extension work. Only explicitly registered trusted code executes.

Example of a trusted bundled module:
```js
import {registerExtension} from './constellations.js';
registerExtension({
 id:'example', display_name:'Example', version:'1',
 loading_order:150, dependencies:[], defaultEnabled:false
}, api=>{
 api.on(api.getContext().eventTypes.CHAT_CHANGED, id=>console.debug('Chat changed'));
 return ()=>{/* dispose resources */};
});
```

Quick Replies after-answer automation now registers through this lifecycle; its existing user preference and revision/adoption guards are preserved. The shell initializes the registry before APP_INITIALIZED / APP_READY. Settings contains a Silver Constellations management card with persistent browser-local enable switches. The API is native, not a drop-in replacement for SillyTavern's entire extension loader, DOM, mutable chat, extension prompt API or third-party extension ecosystem. Arbitrary external manifest/JS discovery and loading are not implemented. No automatic remote script execution. Compatibility must be adapted and tested per extension.

Tests: `node --test test/silver-constellations.test.js`. Four published registry test bodies, 19 assertions, passed in an isolated JavaScript runner with timer and abort stubs; browser/real timeout and end-to-end application tests have not been executed.

## Silver Nexus · revision lifecycle

The original upstream EventEmitter remains the event bus; host hardening makes unavailable browser storage nonfatal and uses a prototype-free event dictionary. `public/nexus.js` now publishes compact immutable notifications of acknowledged mutations and separates committed revision from adopted browser view. Supported mutation families: generation, append, edit, swipe/alternate, deletion, branch/clone/create, undo/redo, memory changes, prompt/variable/identity changes, recent-regex reapply, script changes and recovered fragments. Known message indices are mapped to upstream message events; unknown indices and unsupported operations do not fabricate specific edits. Memory notifications indicate that memory may need re-evaluation rather than asserting that a fact or volume changed. Commit notifications deduplicate monotonically by story revision within a bounded browser-local cache. No story text or credentials are included in the new revision notifications.

`narrative.js` connects these notifications to acknowledged mutations, generation saves and adopted revisions. Observatory refresh follows view/adoption and generation-settlement events. Chronicle offers subscribe to the idle-story lifecycle, retaining the reader-ready hook. Quick Replies remains a registered native extension. The native server's authoritative revision checks, generation persistence and memory processing are unchanged.

The revision publisher is a browser notification queue, not a durable server event journal, cross-tab synchronization mechanism or delivery guarantee for disconnected clients. The existing generation event sequence is independent of the queued revision notifications. DOM-specific reader/layout events remain native. Arbitrary SillyTavern extension compatibility is outside the agreed scope. Tests: seven cases / 31 assertions executed against published source in an isolated JavaScript runner; full Node and browser acceptance not run.

### Native provider converters
The pinned upstream `convertClaudeMessages` and `convertGooglePrompt` from SillyTavern `src/prompt-converters.js` (blob `85ca1339e98425bfd3e05bb9d5570899d6436477`) are now used in the production Gemini and Anthropic adapters, in `lib/gateway/silly-native-converters.js`. The host allocates fresh validated message objects before calling the mutating converters, preserves explicit interleaved-system adaptation requirements, rejects unsupported roles/tools/media, retains the compiled trailing role and does not synthesize thought signatures. Upstream same-role merging, name conversion and inline image representation now apply. Claude's image relocation to a user turn has an index correction for trailing assistant messages. Native safety configuration, authentication, request options, raw-response parsing and error handling remain Starlight's; no alternate route is attempted after an error or block. The original native Express handlers are not enabled wholesale, since their nonstreaming wrappers discard response metadata. This is a converter port rather than a claim of native-handler identity.

The published converter code passed 15 isolated checks covering role merge, source immutability, explicit role adaptation, unsupported remote media, inline images, system-only rejection and trailing-role/image handling. Added these cases to `test/silver-gateway.test.js`. The local container has Node 22.16 but cannot resolve github.com; full checkout and full integration tests could not be executed. 

## Silver Foundation · unified acceptance
Gateway completion and full Foundation acceptance are now one work package. The original Custom router and native converters must pass the same gate as Spectrum, Lore, Regex, Streaming, Nexus, Constellations and the existing memory/recovery regression suite. No third-party SillyTavern extension runtime is in scope. Native Express handler replacement is not yet complete; raw response metadata and provider error/block contracts must be preserved before any replacement is accepted.

Baseline GitHub Actions run [48618267820](https://github.com/nothingsuspiciousright/Starlight-Constellations/actions/runs/48618267820): 49 passed, 1 failed, 0 skipped. Original pinned router, real mock HTTP/SSE and byte-exact capture passed; timed World Info preview failed because Sticky and Cooldown were recorded simultaneously. The single-phase native timer contract is restored (Sticky first, Cooldown on expiration), including normalization of previously overlapping timer records. The unified workflow checks installed pinned dependencies, focused integration and full Node regression tests. Browser and device acceptance remain separate evidence requirements; no real provider calls or credentials are used in CI.

### Acceptance repair (run 48618872535)
Focused Foundation: 84/84, no skips. Full discovery: 701 pass, 34 fail, 34 skip. Node accidentally discovered 25 upstream Jest suites in vendor; root test discovery now uses the native test directory, keeping the original router integration fixtures in that directory. The tokenizer pack is installed explicitly. Native Lore exact-budget accounting now charges each delivered entry once (including recursion), keeps default priority by entry order and retains sticky/recursion trace. World Pulse projection preserves mismatch diagnostics, and its prompt tokens are reported separately from archive tokens. The Gemini regression fixture now asserts the exact merged text produced by the pinned converter, while retaining explicit adaptation and usage assertions. No native test was removed. Full regression confirmation pending.

Run 48619618680: focused suite 84/84, tokenizer installation successful. Full regression did not execute: Node 22 treats the bare `test` argument as a module, not a discovery directory. The root command now explicitly uses the quoted `test/**/*.test.js` glob. Verified glob semantics locally on Node 22.16 with top-level and nested fixtures and a deliberately failing vendor fixture; only the two native tests executed and passed. Full regression result remains pending.

## Ascension acceptance gate
Baseline run [48620018716](https://github.com/nothingsuspiciousright/Starlight-Constellations/actions/runs/48620018716) passed: focused 84/84; full native regression 708 passed, 0 failed, 34 skipped. Ascension adds explicit original Macro Engine tests (startup cannot fall back in this job), installs the pinned CST parser and requires it, and runs the existing desktop/mobile Chromium regression suite plus a real browser-to-original-Custom-worker loopback fixture. The new fixture checks committed revision, exact Observatory wire capture, Nexus settlement, and Recovery Vault after an incomplete stream without committing an incomplete answer. Tests are local, not live provider requests. Browser evidence is still pending. Full native Gemini/Anthropic Express handlers are not replaced by this change; native adapters continue to preserve provider responses, metadata and settings. Android/Termux physical-device acceptance remains outstanding.

Ascension run 48621139831: 84 focused and 708 portable regression tests passed; pinned CST 3/3 passed. Original Macro Engine: 178/179, no skips. The sole failure was an inconsistent synthetic systemPrompt fixture: character override disabled, but the fixture expected an unrelated active prompt instead of the configured default. Checked the exact pinned upstream instruct-macros.js: default is correct when character preference is disabled. Corrected the fixture and added explicit default/override/empty override/disabled cases; no production macro behavior changed. Browser results remain pending.

Browser baseline run 48621139831: 262 passed, 50 failed across desktop and mobile; original Custom end-to-end 2/2 passed. The 25 distinct failing scenarios were traced to ambiguous menu-close locators, current chat-card structure, moved preset shortcut, added new-chat header control, renamed in-dialog character editor shortcut, Orbit auto-close on navigation, and the reading-ribbon action menu. Updated the affected test interactions and assertions to the actual current UI. No test removed, no production layout changed, no timeouts relaxed. Full browser confirmation pending; newly exposed failures may still need fixes.

## Final Foundation changes
The original Custom router remains pinned and opt-in; the native Gemini/Anthropic converters are reused, while native response transport is consolidated without replacing provider JSON/SSE with lossy upstream response wrappers. Gemini adjacent text no longer moves across images. New fixtures cover incomplete streams, malformed JSON, ordered media and no retry. `npm run gateway:install` initializes the tracked pinned checkout and installs production dependencies without lifecycle scripts; `gateway:verify` checks the exact commit, clean tracked source, router blob and Express dependency. Explicit Custom launcher startup refuses a missing/mismatched installation rather than silently falling back. The updater rejects changes to the pinned gitlink/.gitmodules before advancing HEAD, requiring the documented manual update in that case. A clean-checkout deployment job is included. Native handlers retain original provider response semantics; no claim of identical full upstream Express handlers or physical Android testing. Final browser/deployment results pending.

User-requested diagnostic controls: master Chronicle pause is per-chat, suppresses all memory projection (including legacy summary macros) without deleting records or shared preferences. Legacy off chats retaining Chronicle archive/draft migrate to paused unless explicitly Summary-only. Recap-only history compression and Regex remain separate. Smooth Streaming is a persisted browser-global display preference, enabled by default; the original SSE parser continues receiving actual events without waiting for animation. The bounded visual presenter flushes on saved acknowledgement, never invents text, and respects reduced motion. This does not change provider chunking or provider finish reasons.
