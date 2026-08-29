"use client";

import { useEffect, useRef } from "react";
import { LEAGUE_SIZE } from "@/lib/schedule";
import { ROSTER_SIZE } from "@/lib/rosterRules";
import { teamLabel } from "@/lib/bots";
import type { DraftPick, Player } from "@/lib/types";

const TOTAL_ROUNDS = ROSTER_SIZE; // one pick per team per round

// SPEC.md Section 15 revision: a real draft-board grid (ESPN/Sleeper/Yahoo
// style) instead of a scrolling text feed — one column per draft slot, one
// row per round, each pick popping into its cell the moment it resolves.
// The human's column stays highlighted for the whole draft.
export default function DraftBoardGrid({
  picks,
  humanSlot,
  playersById,
  onTheClock,
  currentRound,
}: {
  picks: DraftPick[];
  humanSlot: number;
  playersById: Record<string, Player>;
  onTheClock: number | null;
  currentRound: number | null;
}) {
  const slots = Array.from({ length: LEAGUE_SIZE }, (_, i) => i + 1);
  const rounds = Array.from({ length: TOTAL_ROUNDS }, (_, i) => i + 1);

  const bySlotRound = new Map<string, DraftPick>();
  for (const p of picks) bySlotRound.set(`${p.round}_${p.slot}`, p);

  const humanColRef = useRef<HTMLTableCellElement>(null);

  // On narrow screens the 10-column grid needs horizontal scrolling -- bring
  // the human's own column into view automatically rather than making them
  // hunt for it among the other 9 on mount.
  useEffect(() => {
    humanColRef.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, []);

  return (
    <div className="min-w-0 overflow-x-auto rounded border">
      <table className="w-full border-collapse text-center text-xs">
        <thead>
          <tr>
            <th className="w-10 border-b bg-zinc-100 px-1 py-1.5 dark:bg-zinc-900">Rd</th>
            {slots.map((slot) => (
              <th
                key={slot}
                ref={slot === humanSlot ? humanColRef : undefined}
                className={`min-w-[92px] border-b border-l px-1 py-1.5 font-medium ${
                  slot === humanSlot
                    ? "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200"
                    : "bg-zinc-100 dark:bg-zinc-900"
                }`}
              >
                {teamLabel(slot, humanSlot)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rounds.map((round) => (
            <tr key={round}>
              <td className="border-b bg-zinc-50 px-1 py-1.5 text-zinc-400 dark:bg-zinc-950">{round}</td>
              {slots.map((slot) => {
                const pick = bySlotRound.get(`${round}_${slot}`);
                const player = pick ? playersById[pick.player_id] : null;
                const isOnClock = !pick && onTheClock === slot && currentRound === round;
                return (
                  <td
                    key={slot}
                    className={`border-b border-l px-1 py-1.5 align-middle ${
                      slot === humanSlot ? "bg-blue-50/60 dark:bg-blue-950/40" : ""
                    }`}
                  >
                    {player ? (
                      <div key={pick!.overall_pick} className="pop-in leading-tight">
                        <div className="truncate font-medium">{player.name}</div>
                        <div className="text-[10px] text-zinc-400">
                          {player.position} · {player.team}
                        </div>
                      </div>
                    ) : isOnClock ? (
                      <span className="inline-block animate-pulse text-zinc-400">on the clock</span>
                    ) : (
                      <span className="text-zinc-300 dark:text-zinc-700">—</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
