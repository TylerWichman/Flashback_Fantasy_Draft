import { teamLabel } from "@/lib/bots";
import { assignDisplayLineup } from "@/lib/rosterAssign";
import { buildAvailableWindow } from "@/lib/availableWindow";
import DraftBoardGrid from "./DraftBoardGrid";
import type { AdvanceResponse, BoardResponse, DailyPuzzle, Player } from "@/lib/types";

// SPEC.md Section 15 (revised): grid-style draft board (center) + a
// 5-player available window (bottom) + my team (side panel), all backed by
// the existing /api/board + /api/draft/advance data.
export default function DraftBoard({
  puzzle,
  board,
  draftState,
  humanPicks,
  onPick,
}: {
  puzzle: DailyPuzzle;
  board: BoardResponse;
  draftState: AdvanceResponse;
  humanPicks: string[];
  onPick: (playerId: string) => void;
}) {
  const playersById: Record<string, Player> = {};
  board.players.forEach((p) => (playersById[p.player_id] = p));

  const draftedIds = new Set(draftState.picks.map((p) => p.player_id));
  const available = board.players.filter((p) => !draftedIds.has(p.player_id));
  const isHumanOnClock = !draftState.is_complete && draftState.on_the_clock === puzzle.human_slot;
  const myRoster = assignDisplayLineup(humanPicks, playersById);
  const windowRows = isHumanOnClock ? buildAvailableWindow(available, humanPicks, playersById) : [];

  return (
    <div className="mx-auto flex min-h-screen w-full min-w-0 max-w-6xl flex-col gap-4 p-4">
      <div>
        <p className="text-sm text-zinc-500">
          {puzzle.date} · {puzzle.season} season · you are drafting from slot {puzzle.human_slot}
        </p>
        <p className="font-medium">
          {draftState.is_complete
            ? "Draft complete"
            : `Round ${draftState.round}, pick ${draftState.overall_pick} — ${
                isHumanOnClock ? "you're on the clock" : `${teamLabel(draftState.on_the_clock!, puzzle.human_slot)} is picking…`
              }`}
        </p>
      </div>

      <DraftBoardGrid
        picks={draftState.picks}
        humanSlot={puzzle.human_slot}
        playersById={playersById}
        onTheClock={draftState.on_the_clock}
        currentRound={draftState.round}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_260px]">
        {isHumanOnClock && (
          <div className="rounded border">
            <h2 className="border-b bg-zinc-100 px-3 py-2 text-sm font-medium dark:bg-zinc-900">
              Available players
            </h2>

            {/* Desktop/tablet: full table, unchanged. */}
            <table className="hidden w-full text-left text-sm sm:table">
              <thead>
                <tr className="text-zinc-400">
                  <th className="px-3 py-2">ADP</th>
                  <th className="px-3 py-2">Player</th>
                  <th className="px-3 py-2">Pos</th>
                  <th className="px-3 py-2">Team</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {windowRows.map(({ player, urgent }) => (
                  <tr key={player.player_id} className="border-t">
                    <td className="px-3 py-2">{player.adp.toFixed(1)}</td>
                    <td className="px-3 py-2">
                      {player.name}
                      {urgent && (
                        <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                          need {player.position}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">{player.position}</td>
                    <td className="px-3 py-2">{player.team}</td>
                    <td className="px-3 py-2">
                      <button
                        className="rounded bg-black px-3 py-1 text-xs text-white dark:bg-white dark:text-black"
                        onClick={() => onPick(player.player_id)}
                      >
                        Draft
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Mobile: compact card rows instead of a 5-column table. */}
            <ul className="sm:hidden">
              {windowRows.map(({ player, urgent }) => (
                <li
                  key={player.player_id}
                  className="flex items-center justify-between gap-2 border-t px-3 py-2 first:border-t-0"
                >
                  <span className="w-9 shrink-0 text-xs text-zinc-400">{player.adp.toFixed(1)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{player.name}</span>
                    <span className="block text-xs text-zinc-400">
                      {player.position} · {player.team}
                      {urgent && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                          need {player.position}
                        </span>
                      )}
                    </span>
                  </span>
                  <button
                    className="shrink-0 rounded bg-black px-3 py-1.5 text-xs text-white dark:bg-white dark:text-black"
                    onClick={() => onPick(player.player_id)}
                  >
                    Draft
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="rounded border">
          <h2 className="border-b bg-zinc-100 px-3 py-2 text-sm font-medium dark:bg-zinc-900">My team</h2>
          <ul>
            {myRoster.map((row, i) => {
              const player = row.playerId ? playersById[row.playerId] : null;
              return (
                <li key={i} className="flex justify-between border-t px-3 py-1.5 text-sm first:border-t-0">
                  <span className="w-14 text-zinc-400">{row.slot}</span>
                  <span className={`flex-1 truncate ${player ? "" : "text-zinc-300 dark:text-zinc-700"}`}>
                    {player ? player.name : "—"}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
