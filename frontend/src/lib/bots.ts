// Every non-human seat is the same standard bot (SPEC.md Section 5, revised) —
// no personality flavor to look up, just label by draft slot. v1.4 Section 21:
// team-facing labels are numeric ("Team N") everywhere, not "Slot N"/"Bot N".
export function teamLabel(slot: number, humanSlot: number): string {
  return slot === humanSlot ? "You" : `Team ${slot}`;
}
