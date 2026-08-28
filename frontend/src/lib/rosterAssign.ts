import type { Player, Position } from "./types";

// Mirrors backend/app/engine/simulation.py assign_starting_lineup, for
// display purposes only during the live draft ("My team" panel, SPEC.md
// Section 15). Draft-and-hold means earlier picks fill dedicated slots
// first, then FLEX, then bench — this is display-only; the backend
// computes the real lineup independently at /api/simulate time using the
// identical deterministic algorithm, so the two can never disagree.

export type DisplaySlot = "QB" | "RB" | "WR" | "TE" | "FLEX" | "BENCH";

const DEDICATED_ORDER: DisplaySlot[] = ["QB", "RB", "RB", "WR", "WR", "TE"];
const FLEX_ELIGIBLE = new Set<Position>(["RB", "WR", "TE"]);
const FLEX_SLOTS = 3;
const BENCH_SLOTS = 3;

export interface RosterRow {
  slot: DisplaySlot;
  playerId: string | null;
}

export function assignDisplayLineup(
  draftOrder: string[],
  playersById: Record<string, Player>
): RosterRow[] {
  const remaining = [...draftOrder];
  const bySlot: Record<DisplaySlot, string[]> = { QB: [], RB: [], WR: [], TE: [], FLEX: [], BENCH: [] };

  for (const slotType of DEDICATED_ORDER) {
    const idx = remaining.findIndex((pid) => playersById[pid]?.position === slotType);
    if (idx !== -1) {
      bySlot[slotType].push(remaining[idx]);
      remaining.splice(idx, 1);
    }
  }

  for (let i = 0; i < remaining.length && bySlot.FLEX.length < FLEX_SLOTS; ) {
    const pid = remaining[i];
    if (FLEX_ELIGIBLE.has(playersById[pid]?.position)) {
      bySlot.FLEX.push(pid);
      remaining.splice(i, 1);
    } else {
      i++;
    }
  }

  bySlot.BENCH = remaining;

  const rows: RosterRow[] = [];
  const layout: { slot: DisplaySlot; count: number }[] = [
    { slot: "QB", count: 1 },
    { slot: "RB", count: 2 },
    { slot: "WR", count: 2 },
    { slot: "TE", count: 1 },
    { slot: "FLEX", count: FLEX_SLOTS },
    { slot: "BENCH", count: BENCH_SLOTS },
  ];
  for (const { slot, count } of layout) {
    for (let i = 0; i < count; i++) {
      rows.push({ slot, playerId: bySlot[slot][i] ?? null });
    }
  }
  return rows;
}
