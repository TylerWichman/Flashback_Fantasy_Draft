"use client";

import { useCallback, useEffect, useState } from "react";
import { getWindow } from "@/lib/api";
import { teamLabel } from "@/lib/bots";
import { messageForError } from "@/lib/errors";
import { assignDisplayLineup } from "@/lib/rosterAssign";
import DraftBoardGrid from "./DraftBoardGrid";
import type { AdvanceResponse, BoardResponse, DailyPuzzle, Player, WindowRow } from "@/lib/types";

const RECENT_PICKS_SHOWN = 6;

// SPEC.md Section 15 (revised): grid-style draft board (center) + a
// 5-player available window (bottom) + my team (side panel), all backed by
// the existing /api/board + /api/draft/advance data.
export default function DraftBoard({
  puzzle,
  board,
  draftState,
  humanPicks,
  onPick,
  disabled = false,
}: {
  puzzle: DailyPuzzle;
  board: BoardResponse;
  draftState: AdvanceResponse;
  humanPicks: string[];
  onPick: (playerId: string) => void;
  disabled?: boolean;
}) {
  const [showFullBoard, setShowFullBoard] = useState(false);
  const [windowRows, setWindowRows] = useState<WindowRow[]>([]);
  const [windowError, setWindowError] = useState<string | null>(null);

  const playersById: Record<string, Player> = {};
  board.players.forEach((p) => (playersById[p.player_id] = p));

  const isHumanOnClock = !draftState.is_complete && draftState.on_the_clock === puzzle.human_slot;
  const myRoster = assignDisplayLineup(humanPicks, playersById);
  const recentPicks = [...draftState.picks].sort((a, b) => b.overall_pick - a.overall_pick).slice(0, RECENT_PICKS_SHOWN);
  const windowLoading = isHumanOnClock && windowRows.length === 0 && !windowError;

  // The 5-player window is computed server-side (app/engine/roster_rules.
  // build_available_window_rows, via /api/window) rather than re-derived
  // here, so there's one source of truth for draft legality/urgency.
  const loadWindow = useCallback(() => {
    setWindowRows([]);
    setWindowError(null);
    if (!isHumanOnClock) {
      return;
    }
    let cancelled = false;
    getWindow(puzzle.season, puzzle.human_slot, humanPicks)
      .then((res) => {
        if (!cancelled) setWindowRows(res.rows);
      })
      .catch((e) => {
        if (!cancelled) setWindowError(messageForError(e));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHumanOnClock, puzzle.season, puzzle.human_slot, humanPicks.length]);

  useEffect(() => {
    const cancel = loadWindow();
    return cancel;
  }, [loadWindow]);

  return (
    <div className="mx-auto flex min-h-screen w-full min-w-0 max-w-6xl flex-col gap-4 p-4">
      <div>
        <p className="text-sm text-zinc-500">
          {puzzle.date} · {puzzle.season} · Team {puzzle.human_slot}
        </p>
        <p className="font-medium">
          {draftState.is_complete
            ? "Draft complete"
            : `Round ${draftState.round}, Pick ${draftState.overall_pick} — ${
                isHumanOnClock ? "your pick" : `${teamLabel(draftState.on_the_clock!, puzzle.human_slot)} picking…`
              }`}
        </p>
      </div>

      {/* Desktop/tablet: the full 10-column grid, always visible, unchanged. */}
      <div className="hidden sm:block">
        <DraftBoardGrid
          picks={draftState.picks}
          humanSlot={puzzle.human_slot}
          playersById={playersById}
          onTheClock={draftState.on_the_clock}
          currentRound={draftState.round}
        />
      </div>

      {/* Mobile: a 10-column grid doesn't fit a phone screen without constant
          side-scrolling, so the default view is a compact recent-picks list
          instead -- the full grid is still there, just opt-in behind a
          toggle, for anyone who wants to see the whole board. */}
      <div className="sm:hidden">
        {!showFullBoard ? (
          <div className="rounded border">
            <div className="flex items-center justify-between border-b bg-zinc-100 px-3 py-2 dark:bg-zinc-900">
              <h2 className="text-sm font-medium">Recent picks</h2>
              <button className="text-xs text-zinc-500 underline" onClick={() => setShowFullBoard(true)}>
                Full board
              </button>
            </div>
            {recentPicks.length === 0 ? (
              <p className="px-3 py-3 text-sm text-zinc-400">None yet.</p>
            ) : (
              <ul>
                {recentPicks.map((pick) => {
                  const player = playersById[pick.player_id];
                  return (
                    <li
                      key={pick.overall_pick}
                      className={`flex items-center justify-between gap-2 border-t px-3 py-2 text-sm first:border-t-0 ${
                        pick.slot === puzzle.human_slot ? "bg-blue-50/60 dark:bg-blue-950/40" : ""
                      }`}
                    >
                      <span className="w-24 shrink-0 whitespace-nowrap text-xs text-zinc-400">
                        R{pick.round} · {teamLabel(pick.slot, puzzle.human_slot)}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{player?.name}</span>
                      <span className="shrink-0 text-xs text-zinc-400">{player?.position}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <button className="self-start text-xs text-zinc-500 underline" onClick={() => setShowFullBoard(false)}>
              Hide
            </button>
            <DraftBoardGrid
              picks={draftState.picks}
              humanSlot={puzzle.human_slot}
              playersById={playersById}
              onTheClock={draftState.on_the_clock}
              currentRound={draftState.round}
            />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_260px]">
        {isHumanOnClock && (
          <div className="rounded border">
            <h2 className="border-b bg-zinc-100 px-3 py-2 text-sm font-medium dark:bg-zinc-900">
              Available players
            </h2>

            {windowError && (
              <p className="flex items-center justify-between gap-2 px-3 py-3 text-sm text-red-600">
                {windowError}
                <button className="underline" onClick={loadWindow}>
                  Retry
                </button>
              </p>
            )}
            {!windowError && windowLoading && windowRows.length === 0 && (
              <p className="px-3 py-3 text-sm text-zinc-400">Loading…</p>
            )}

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
                        className="rounded bg-black px-3 py-1 text-xs text-white disabled:opacity-40 dark:bg-white dark:text-black"
                        onClick={() => onPick(player.player_id)}
                        disabled={disabled}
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
                    className="shrink-0 rounded bg-black px-3 py-1.5 text-xs text-white disabled:opacity-40 dark:bg-white dark:text-black"
                    onClick={() => onPick(player.player_id)}
                    disabled={disabled}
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
