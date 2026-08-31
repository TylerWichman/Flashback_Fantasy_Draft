// Fixed league parameters (SPEC.md) -- plain constants, not derived logic,
// so kept as literals here rather than round-tripping to the backend for
// them. The actual schedule-generation and draft-window algorithms are NOT
// duplicated here -- see /api/schedule and /api/window.
export const LEAGUE_SIZE = 10;
export const ROSTER_SIZE = 12;
