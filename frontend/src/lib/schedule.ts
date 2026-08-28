// Ported from backend/app/engine/schedule.py. Both the weekly matchup
// schedule and the playoff week numbers are pure functions of `season`
// alone (LEAGUE_SIZE is fixed at 10, the round-robin table has no random
// seed) — see SPEC.md Section 16, which relies on this being safely
// re-derivable client-side without a new endpoint. Keep in sync with the
// Python source if the league size or playoff format ever changes.

export const LEAGUE_SIZE = 10;

export function maxWeek(season: number): number {
  return season >= 2021 ? 18 : 17;
}

export function playoffWeeks(season: number): [number, number, number] {
  const mw = maxWeek(season);
  return [mw - 2, mw - 1, mw];
}

export function regularSeasonWeeks(season: number): number[] {
  const po = new Set(playoffWeeks(season));
  const weeks: number[] = [];
  for (let w = 1; w <= maxWeek(season); w++) {
    if (!po.has(w)) weeks.push(w);
  }
  return weeks;
}

function roundRobinRounds(leagueSize: number = LEAGUE_SIZE): [number, number][][] {
  const teams = Array.from({ length: leagueSize }, (_, i) => i + 1);
  const fixed = teams[0];
  let rotating = teams.slice(1);
  const rounds: [number, number][][] = [];
  const half = leagueSize / 2;

  for (let r = 0; r < leagueSize - 1; r++) {
    const order = [fixed, ...rotating];
    const pairs: [number, number][] = [];
    for (let i = 0; i < half; i++) {
      pairs.push([order[i], order[leagueSize - 1 - i]]);
    }
    rounds.push(pairs);
    rotating = [rotating[rotating.length - 1], ...rotating.slice(0, -1)];
  }
  return rounds;
}

export function regularSeasonSchedule(season: number): Record<number, [number, number][]> {
  const weeks = regularSeasonWeeks(season);
  const rounds = roundRobinRounds();
  const schedule: Record<number, [number, number][]> = {};
  weeks.forEach((week, i) => {
    schedule[week] = rounds[i % rounds.length];
  });
  return schedule;
}

// Given a week's pairings, find who `slot` is playing that week.
export function opponentForWeek(schedule: Record<number, [number, number][]>, week: number, slot: number): number | null {
  const pairs = schedule[week];
  if (!pairs) return null;
  for (const [a, b] of pairs) {
    if (a === slot) return b;
    if (b === slot) return a;
  }
  return null;
}
