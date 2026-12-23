// Selected immutable source integrity. Missing/empty legacy swipes are
// not evidence of a competing selected text. An explicit mismatch or a
// nonempty selected variant contradicting mes invalidates that row.
export const selectedEvidenceRow=r=>!!r&&r.worldPulseSwipeMismatch!==true&&(!Array.isArray(r.swipes)||!r.swipes.length||r.swipes[r.swipe_id??0]===r.mes);
