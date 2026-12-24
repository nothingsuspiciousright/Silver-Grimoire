# Temporal rewind laboratory
Synthetic, provider-free regression (`node --test test/temporal-rewind.test.js`).

Two distinct operations must remain distinct:
- Creating a story branch from an old message uses the real revision store, restores the exact selected prefix, and inherits only verified prefix memory. The discarded continuation remains in the original story. A new original scene may establish a traveler's attributed memory of another history, privately and without making it true again.
- An in-story named World Pulse branch starts empty by design; return to an existing branch restores that branch's own journal. A newly played reset must explicitly establish its physical state, duties and knowledge. It does **not** infer an anchor from the fictional clock or copy all prior knowledge. Mixed transition rows are not proof of current state.

The laboratory asserts:
1. Previously, even an exact original quotation from an abandoned branch could be used by World Pulse ADD, UPDATE, REVEAL, or ACK to establish current information in another world. The test reproduced this on ADD; the fix checks evidence against the current named branch, rejects mixed transition sources, and preserves transaction atomicity.
2. The old world and the new world retain different clock readings, item conditions, duty status and secret audiences upon switching back and forth.
3. A traveler's explicitly narrated private recollection is an attributed belief, not a current objective fact or shared knowledge. This uses existing memory syntax with no new layer or API call.
4. Cold and cached journal replay agree for invalid proofs, valid local proofs, returns, and ambiguous multiple switches.
5. A real revision-store prefix fork inherits the earlier volume but not a later volume; the actual generation entry point (in-process stub) sends the earlier physical state, open duty, private recollection, and no abandoned future signal. The original story is untouched.

This is a deterministic source/compilation test, not a real model's ability to interpret prose, find a rewind anchor, or honor knowledge boundaries in generated dialogue. No private player material or paid calls.
