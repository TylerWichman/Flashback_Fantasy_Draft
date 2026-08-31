import { ApiError } from "./api";

// Surfaces a 429 from a rate-limited endpoint (/api/draft/advance,
// /api/simulate, /api/window) as an actionable, specific message instead
// of the generic cold-start-hiccup copy those places otherwise show.
export function messageForError(e: unknown): string {
  if (e instanceof ApiError && e.status === 429) {
    return "You're picking a little too fast — wait a few seconds and try again.";
  }
  return String(e);
}
