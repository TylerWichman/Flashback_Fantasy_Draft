import type { Player, Position } from "./types";

// Ported from backend/app/engine/roster_rules.py — pure, deterministic
// roster-construction legality, safe to mirror client-side (same reasoning
// as lib/schedule.ts). Used to (a) hide picks that would make the human's
// roster impossible to complete, and (b) detect when a dedicated position
// is running low on remaining slack, so the 5-player window (SPEC.md
// Section 15 revision) can surface it before it becomes an emergency.

export const ROSTER_SIZE = 12;
const DEDICATED_MINIMUMS: Record<Position, number> = { QB: 1, RB: 2, WR: 2, TE: 1 };
const FLEX_POOL_TOTAL = 8; // 2 RB + 2 WR + 1 TE + 3 FLEX, all drawn from RB/WR/TE
const FLEX_ELIGIBLE = new Set<Position>(["RB", "WR", "TE"]);

export type PosCounts = Partial<Record<Position, number>>;

function minRemainingNeeded(posCounts: PosCounts): number {
  const qbNeeded = Math.max(0, DEDICATED_MINIMUMS.QB - (posCounts.QB ?? 0));
  const rbDed = Math.max(0, DEDICATED_MINIMUMS.RB - (posCounts.RB ?? 0));
  const wrDed = Math.max(0, DEDICATED_MINIMUMS.WR - (posCounts.WR ?? 0));
  const teDed = Math.max(0, DEDICATED_MINIMUMS.TE - (posCounts.TE ?? 0));

  const flexPool = (posCounts.RB ?? 0) + (posCounts.WR ?? 0) + (posCounts.TE ?? 0);
  const flexNeeded = Math.max(0, FLEX_POOL_TOTAL - flexPool);

  return qbNeeded + Math.max(flexNeeded, rbDed + wrDed + teDed);
}

function isLegalPick(posCounts: PosCounts, remainingPicks: number, candidate: Position): boolean {
  const total = Object.values(posCounts).reduce((a, b) => a + (b ?? 0), 0);
  if (total >= ROSTER_SIZE) return false;
  const next = { ...posCounts, [candidate]: (posCounts[candidate] ?? 0) + 1 };
  const remainingAfter = remainingPicks - 1;
  return remainingAfter >= minRemainingNeeded(next);
}

export function legalPositions(posCounts: PosCounts, remainingPicks: number): Set<Position> {
  const positions: Position[] = ["QB", "RB", "WR", "TE"];
  return new Set(positions.filter((p) => isLegalPick(posCounts, remainingPicks, p)));
}

export function posCountsFromPicks(playerIds: string[], playersById: Record<string, Player>): PosCounts {
  const counts: PosCounts = {};
  for (const pid of playerIds) {
    const pos = playersById[pid]?.position;
    if (!pos) continue;
    counts[pos] = (counts[pos] ?? 0) + 1;
  }
  return counts;
}

// A dedicated position is "urgent" once slack (remaining picks beyond the
// hard minimum requirement) drops to this threshold or below — that's when
// the 5-player window starts pinning it even if it's not top-of-board.
const URGENCY_SLACK_THRESHOLD = 2;

export function urgentPositions(posCounts: PosCounts, remainingPicks: number): Position[] {
  const slack = remainingPicks - minRemainingNeeded(posCounts);
  if (slack > URGENCY_SLACK_THRESHOLD) return [];
  const positions: Position[] = ["QB", "RB", "WR", "TE"];
  return positions.filter((p) => (posCounts[p] ?? 0) < DEDICATED_MINIMUMS[p]);
}

export { FLEX_ELIGIBLE };
