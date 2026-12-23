# Literary Benchmark · Termux

Separate synthetic test, no story or profile writes. Uses the actual Spectrum compiler, native gateway and existing Auditor packet/application. Default dry-run compiles all prompts without API calls. Live run uses an explicit endpoint and model route; it does not extract your browser's encrypted saved credentials. Supply key via environment only. High reasoning, 100k context, 48k output cap (override 8192–64000). No automatic retry. At most 20 requests (1 quiet scene, 10 successive thaw turns, 8 independent paired samples, 1 injected-conflict audit). Real requests cost API tokens; actual costs depend on provider and reasoning. All live RP samples use the same synthetic preset; blind comparison uses the same cue and recent tail with a short handcrafted brief instead of compiled memory. Multi-turn thaw holds the initial durable memory and appends generated history; it does not simulate automatic volume creation, so this is not an end-to-end Chronicle lifecycle test. Injected audit candidate is a deliberate regression probe; it is not generated extraction. No literary grading is claimed automatically.

```sh
npm run literary:benchmark
# Set your exact proxy root and native model base, e.g. use the catalog's selected Gemini route.
read -r -p 'Proxy endpoint: ' STARLIGHT_ENDPOINT
read -r -p 'Native Gemini base: ' STARLIGHT_NATIVE_BASE
read -r -s -p 'API key: ' STARLIGHT_API_KEY; echo
export STARLIGHT_ENDPOINT STARLIGHT_NATIVE_BASE STARLIGHT_API_KEY
npm run literary:benchmark -- --live --output=48000
unset STARLIGHT_API_KEY
```

Default model gemini-4-neon, protocol gemini, Semi-strict transport. Change STARLIGHT_MODEL, STARLIGHT_PROTOCOL or STARLIGHT_PROMPT_MODE if needed. The report directory is private (0700, JSON files 0600). Prompt and actual gateway payload files contain only synthetic text, not credentials. `blind-review.json` is for the independent reviewer; keep `blind-key.json` separate. `report.json` preserves diagnostics and errors; full prompts/answers and audit verdict are separate. A stopped run is partial, not a pass. No live paid generation is invoked by CI.

## Reuse active profile without entering a key

Restart Starlight after updating and refresh the browser. Open Connections and press Literary Benchmark · текущий профиль. Confirm the single paid run. The active saved profile supplies its actual model, endpoint, route and key binding; the server resolves the stored key internally. No reveal, export or credential report. Benchmark overrides High, stream and 48k output, disables media/search, and uses Semi-strict if profile inherits a preset (the fixture has its own preset). Progress appears in Connections and Termux; closing the request or Stop cancels further calls, with partial reports retained. Run only after dry-run/CI validation. The CLI remains available for explicit routes.

## Android Downloads

On Termux, grant storage access once with `termux-setup-storage`. Completed and stopped runs (including free dry runs) automatically copy a timestamped report JSON into `~/storage/downloads` or `/storage/emulated/0/Download` when available. Live runs also export a separate review JSON containing synthetic answers and audit verdicts. The blind mapping, raw wire and prompts stay in the private run directory. Failure to write shared storage never invalidates the private report. Explicit custom output directories used by tests do not export by default.
