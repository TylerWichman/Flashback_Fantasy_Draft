"use client";

import { useEffect, useRef, useState } from "react";
import { LEAGUE_SIZE } from "@/lib/constants";
import type { ScheduleResponse, SimulateResponse } from "@/lib/types";

interface Row {
  wins: number;
  losses: number;
  points_for: number;
}

function emptyStandings(): Record<number, Row> {
  const s: Record<number, Row> = {};
  for (let slot = 1; slot <= LEAGUE_SIZE; slot++) s[slot] = { wins: 0, losses: 0, points_for: 0 };
  return s;
}

// Given a week's pairings, find who `slot` is playing that week.
function opponentForWeek(schedule: Record<number, [number, number][]>, week: number, slot: number): number | null {
  const pairs = schedule[week];
  if (!pairs) return null;
  for (const [a, b] of pairs) {
    if (a === slot) return b;
    if (b === slot) return a;
  }
  return null;
}

// SPEC.md Section 16: animated week-by-week regular-season playthrough over
// the already-computed /api/simulate response. Only the human's own
// matchup score ticks up live; other matchups resolve instantly into the
// live standings table each week (decided in SPEC.md Section 19).
export default function SeasonPlayback({
  humanSlot,
  sim,
  schedule: scheduleData,
  onDone,
}: {
  humanSlot: number;
  sim: SimulateResponse;
  schedule: ScheduleResponse;
  onDone: () => void;
}) {
  const weeks = scheduleData.regular_season_weeks;
  const schedule = scheduleData.schedule;

  const [weekIndex, setWeekIndex] = useState(0);
  const [standings, setStandings] = useState<Record<number, Row>>(emptyStandings());
  const [humanDisplay, setHumanDisplay] = useState(0);
  const [oppDisplay, setOppDisplay] = useState(0);
  const skipped = useRef(false);

  const week = weeks[weekIndex];
  const oppSlot = opponentForWeek(schedule, week, humanSlot)!;
  const humanFinal = sim.weekly_scores[week][humanSlot];
  const oppFinal = sim.weekly_scores[week][oppSlot];

  function applyWeek(w: number, s: Record<number, Row>): Record<number, Row> {
    const next = { ...s };
    for (const [a, b] of schedule[w]) {
      const sa = sim.weekly_scores[w][a];
      const sb = sim.weekly_scores[w][b];
      next[a] = { ...next[a], points_for: next[a].points_for + sa };
      next[b] = { ...next[b], points_for: next[b].points_for + sb };
      if (sa > sb) {
        next[a] = { ...next[a], wins: next[a].wins + 1 };
        next[b] = { ...next[b], losses: next[b].losses + 1 };
      } else if (sb > sa) {
        next[b] = { ...next[b], wins: next[b].wins + 1 };
        next[a] = { ...next[a], losses: next[a].losses + 1 };
      }
    }
    return next;
  }

  useEffect(() => {
    if (skipped.current) return;
    const start = performance.now();
    const duration = 600;
    let raf = 0;
    let holdTimer: ReturnType<typeof setTimeout> | undefined;

    function tick(now: number) {
      const t = Math.min(1, (now - start) / duration);
      setHumanDisplay(Math.round(humanFinal * t));
      setOppDisplay(Math.round(oppFinal * t));
      if (t < 1) {
        raf = requestAnimationFrame(tick);
        return;
      }
      setStandings((s) => applyWeek(week, s));
      holdTimer = setTimeout(() => {
        if (skipped.current) return;
        if (weekIndex < weeks.length - 1) {
          setWeekIndex((i) => i + 1);
        } else {
          onDone();
        }
      }, 500);
    }

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      if (holdTimer) clearTimeout(holdTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekIndex]);

  function skipToEnd() {
    skipped.current = true;
    // Regular-season final standings are exactly sim.standings — the
    // backend only computes that array over the regular-season schedule.
    const final: Record<number, Row> = {};
    sim.standings.forEach((r) => (final[r.slot] = { wins: r.wins, losses: r.losses, points_for: r.points_for }));
    setStandings(final);
    setHumanDisplay(sim.weekly_scores[weeks[weeks.length - 1]][humanSlot]);
    onDone();
  }

  const rankedSlots = Object.entries(standings)
    .map(([slot, row]) => ({ slot: Number(slot), ...row }))
    .sort((a, b) => b.wins - a.wins || b.points_for - a.points_for);

  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-8 p-4">
      <p className="text-sm text-zinc-500">
        Week {week} of {weeks.length}
      </p>

      <div className="flex items-center gap-10">
        <div className="text-center">
          <p className="text-sm text-zinc-500">You (Team {humanSlot})</p>
          <p className="score-bump text-5xl font-bold tabular-nums" key={`h-${weekIndex}`}>
            {humanDisplay}
          </p>
        </div>
        <p className="text-2xl text-zinc-400">vs</p>
        <div className="text-center">
          <p className="text-sm text-zinc-500">Team {oppSlot}</p>
          <p className="score-bump text-5xl font-bold tabular-nums" key={`o-${weekIndex}`}>
            {oppDisplay}
          </p>
        </div>
      </div>

      <table className="w-full max-w-md text-left text-sm">
        <thead>
          <tr className="text-zinc-400">
            <th className="px-2 py-1">Team</th>
            <th className="px-2 py-1">Record</th>
            <th className="px-2 py-1">Points</th>
          </tr>
        </thead>
        <tbody>
          {rankedSlots.map((row) => (
            <tr key={row.slot} className={row.slot === humanSlot ? "font-semibold" : ""}>
              <td className="px-2 py-1">
                Team {row.slot} {row.slot === humanSlot ? "(you)" : ""}
              </td>
              <td className="px-2 py-1">
                {row.wins}-{row.losses}
              </td>
              <td className="px-2 py-1">{row.points_for.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <button className="text-xs text-zinc-400 underline" onClick={skipToEnd}>
        Skip to end
      </button>
    </div>
  );
}
