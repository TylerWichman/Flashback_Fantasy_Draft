import type { Player } from "./types";
import { legalPositions, posCountsFromPicks, urgentPositions, ROSTER_SIZE } from "./rosterRules";

export const WINDOW_SIZE = 5;

export interface WindowRow {
  player: Player;
  urgent: boolean; // pinned because a needed dedicated position is running low on slack
}

// SPEC.md Section 15 revision: only 5 players are ever shown at once (no
// scrolling the whole board), so the human can't just plan 50 picks ahead.
// To keep that restriction from accidentally locking someone out of a
// legal roster, this window (a) only ever shows legal picks, and (b) pins
// the best-ADP option at any dedicated position that's running low on
// slack, even if it isn't top-of-board overall.
export function buildAvailableWindow(
  available: Player[],
  humanPickIds: string[],
  playersById: Record<string, Player>
): WindowRow[] {
  const posCounts = posCountsFromPicks(humanPickIds, playersById);
  const remainingPicks = ROSTER_SIZE - humanPickIds.length;
  const legal = legalPositions(posCounts, remainingPicks);

  const legalCandidates = [...available].filter((p) => legal.has(p.position)).sort((a, b) => a.adp - b.adp);

  const urgent = urgentPositions(posCounts, remainingPicks);
  const shown = new Set<string>();
  const rows: WindowRow[] = [];

  for (const pos of urgent) {
    if (rows.length >= WINDOW_SIZE) break;
    const best = legalCandidates.find((p) => p.position === pos && !shown.has(p.player_id));
    if (best) {
      rows.push({ player: best, urgent: true });
      shown.add(best.player_id);
    }
  }

  for (const p of legalCandidates) {
    if (rows.length >= WINDOW_SIZE) break;
    if (shown.has(p.player_id)) continue;
    rows.push({ player: p, urgent: false });
    shown.add(p.player_id);
  }

  return rows;
}
