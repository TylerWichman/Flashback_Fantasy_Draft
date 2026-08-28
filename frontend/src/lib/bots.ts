// Every non-human seat is the same standard bot (SPEC.md Section 5, revised) —
// no personality flavor to look up, just label by draft slot.
export function teamLabel(slot: number, humanSlot: number): string {
  return slot === humanSlot ? "You" : `Bot ${slot}`;
}
