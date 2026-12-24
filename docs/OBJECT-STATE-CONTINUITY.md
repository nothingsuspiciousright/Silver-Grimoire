# Source-bound custody/location continuity

Distinct slot keys and audiences must not silently identify the same physical object. A reviewed object-state candidate may return an optional `objectSupersession:{from,proof:{message,quote}}` relation to a bounded, previously verified custody/location candidate offered in the normal audit packet. The same original scene must explicitly establish identity and an obsolete earlier value. Similar labels are shortlist hints only; contradictory identifying numbers are rejected. Ownership, existence and condition are not inferred from custody/location.

The server resolves the exact current primary evidence span, checks the earlier original quote and selected source references, and binds the earlier and later assertions by their fingerprints. An invalid or missing optional relation does not invalidate the candidate's independent review. The relation never grants knowledge, merges slots or rewrites prior records. During projection it applies only to verified records on the selected branch with matching source and assertion fingerprints. The previous value becomes **HISTORICAL LAST-KNOWN** with its original confirmed audience; the newer value retains its own audience. An archive or World Pulse repetition of the same earlier assertion is not independent later evidence.

World Pulse instructions ask the existing model to record a consequential item handoff separately from the surrounding task. When recipients differ, retain their dated last-known value without importing the new holder/location into the older audience.

Limitations: this is not a fuzzy identity resolver or an automatic rewrite of legacy archives. It can link a candidate to a previously reviewed exact-original state in the existing audit; it does not presume equivalence for two fresh candidates or a recap-only prior locator, or establish awareness from mere presence. Exact quotation checking establishes provenance, not independent semantic truth; the existing auditor must verify the actual handoff. It adds no provider call or memory budget expansion.

Reproduction uses only synthetic stories and a fixed local provider stub:
- `node --test test/object-state-continuity.test.js`
- `node --test --test-name-pattern='ordinary audit offers a bounded' test/generation.test.js`

The cases include consecutive handoffs, disjoint observers, two similar objects with different serials, missing/wrong proof, wrong source/fingerprint and abandoned narrative branches.
