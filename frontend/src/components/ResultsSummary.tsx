import ChampionshipRing from "./ChampionshipRing";
import Footer from "./Footer";
import type { BoardResponse, ResultStage, SimulateResponse } from "@/lib/types";

const SLOT_ORDER = ["QB", "RB", "RB", "WR", "WR", "TE", "FLEX", "FLEX", "FLEX", "BENCH", "BENCH", "BENCH"];

function actualOutcome(stage: ResultStage): string {
  switch (stage) {
    case "champion":
      return "You won it all.";
    case "runner_up":
      return "You made the championship game, but lost.";
    case "lost_semis":
      return "You lost in the semifinals.";
    case "lost_round1":
      return "You lost in the first round of the playoffs.";
    case "missed_playoffs":
      return "You missed the playoffs.";
  }
}

function optimalOutcome(stage: ResultStage): string {
  switch (stage) {
    case "champion":
      return "The optimal team would have won it all.";
    case "runner_up":
      return "The optimal team would have made the championship game, but lost.";
    case "lost_semis":
      return "The optimal team would have lost in the semifinals.";
    case "lost_round1":
      return "The optimal team would have lost in the first round of the playoffs.";
    case "missed_playoffs":
      return "The optimal team would still have missed the playoffs.";
  }
}

// SPEC.md Section 17: the wrap-up screen shown regardless of whether the
// human made the playoffs — final standings (which also carries points vs.
// draft-slot per v1.2 §6, since slot and points_for sit side by side here).
//
// Also surfaces the "optimal roster" reveal: the best legal team that could
// have been drafted from what was actually on the board at each of the
// human's picks (see backend/app/engine/optimal.py), replayed through the
// same season simulation for a directly comparable record/points line.
export default function ResultsSummary({
  sim,
  humanSlot,
  season,
  board,
  onPlayAgain,
  playAgainDisabled = false,
}: {
  sim: SimulateResponse;
  humanSlot: number;
  season: number;
  board: BoardResponse;
  onPlayAgain: () => void;
  playAgainDisabled?: boolean;
}) {
  const champion = sim.playoff_results.final.champion;
  const humanStanding = sim.standings.find((row) => row.slot === humanSlot)!;

  const playersById: Record<string, { name: string; position: string }> = {};
  board.players.forEach((p) => (playersById[p.player_id] = p));

  // Labeled by roster slot (QB/RB/.../BENCH) using the original template
  // position, then reordered by round so the list reads like an actual
  // draft recap (the order you'd have picked them in) rather than grouped
  // by position -- the refine-for-true-points pass can swap which specific
  // players land in a dedicated slot vs. FLEX, which is exactly why the
  // round numbers don't come pre-sorted from the backend.
  const optimalRows = sim.optimal.roster
    .map((playerId, i) => ({
      slot: SLOT_ORDER[i] ?? sim.optimal.lineup[playerId],
      player: playersById[playerId],
      replaces: sim.optimal.replaces[i],
    }))
    .sort((a, b) => a.replaces.round - b.replaces.round);

  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-6 p-4">
      <h1 className="text-2xl font-bold">Final Standings</h1>
      <table className="w-full max-w-md text-left text-sm">
        <thead>
          <tr className="text-zinc-400">
            <th className="px-3 py-2">Team</th>
            <th className="px-3 py-2">Record</th>
            <th className="px-3 py-2">Points</th>
          </tr>
        </thead>
        <tbody>
          {sim.standings.map((row) => (
            <tr key={row.slot} className={row.slot === humanSlot ? "font-bold" : ""}>
              <td className="px-3 py-2">
                <span className="inline-flex items-center gap-1.5">
                  Team {row.slot} {row.slot === humanSlot ? "(you)" : ""}
                  {row.slot === champion && <ChampionshipRing season={season} size={22} spin={false} />}
                </span>
              </td>
              <td className="px-3 py-2">
                {row.wins}-{row.losses}
              </td>
              <td className="px-3 py-2">{row.points_for.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-zinc-500">{actualOutcome(sim.result_stage)}</p>

      <div className="w-full max-w-md rounded border">
        <h2 className="border-b bg-zinc-100 px-3 py-2 text-sm font-medium dark:bg-zinc-900">
          The optimal team you could have drafted
        </h2>
        <p className="px-3 pt-2 text-xs text-zinc-500">
          Best legal roster from exactly the 5 options you were actually shown at each of your
          picks — everything else about the draft (bot picks, schedule) stays the same.
        </p>
        <ul className="px-3 py-2 text-sm">
          {optimalRows.map((row, i) => (
            <li key={i} className="flex items-center justify-between gap-2 border-t py-1 first:border-t-0">
              <span className="w-14 shrink-0 text-zinc-400">{row.slot}</span>
              <span className="flex-1 truncate">{row.player?.name ?? "—"}</span>
              <span className="shrink-0 text-right text-xs text-zinc-400">
                Round {row.replaces.round}, Pick {row.replaces.overall_pick}
              </span>
            </li>
          ))}
        </ul>
        <div className="flex justify-between border-t px-3 py-2 text-sm font-medium">
          <span>
            {sim.optimal.record.wins}-{sim.optimal.record.losses}, {sim.optimal.points_for.toFixed(1)} pts
          </span>
          <span className="text-zinc-500">
            you went {humanStanding.wins}-{humanStanding.losses}, {humanStanding.points_for.toFixed(1)} pts
          </span>
        </div>
        <p className="px-3 pb-3 text-xs text-zinc-500">{optimalOutcome(sim.optimal.result_stage)}</p>
      </div>

      <button
        className="rounded-full bg-black px-8 py-3 text-sm font-semibold text-white transition hover:scale-105 disabled:opacity-50 dark:bg-white dark:text-black"
        onClick={onPlayAgain}
        disabled={playAgainDisabled}
      >
        Play again
      </button>
      <p className="text-xs text-zinc-400">Unlimited bonus rounds — a new random season and slot each time.</p>

      <Footer />
    </div>
  );
}
