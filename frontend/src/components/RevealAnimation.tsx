"use client";

import { useEffect, useState } from "react";
import type { DailyPuzzle } from "@/lib/types";

// SPEC.md Section 14: purely presentational reveal of an already-resolved
// /api/daily result (season, then slot). Skippable by tapping anywhere so
// it never becomes a barrier to repeat daily play.
export default function RevealAnimation({ puzzle, onDone }: { puzzle: DailyPuzzle; onDone: () => void }) {
  const [showSlot, setShowSlot] = useState(false);

  useEffect(() => {
    const t1 = setTimeout(() => setShowSlot(true), 900);
    const t2 = setTimeout(onDone, 2400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [onDone]);

  return (
    <div
      className="flex min-h-screen cursor-pointer select-none flex-col items-center justify-center gap-6"
      onClick={onDone}
    >
      <p className="text-sm text-zinc-500">{puzzle.date}</p>
      <div className="reveal-in text-7xl font-extrabold">{puzzle.season}</div>
      <div className="h-10">
        {showSlot && (
          <div className="pop-in text-2xl">
            You&apos;re drafting from <span className="font-bold">slot {puzzle.human_slot}</span>
          </div>
        )}
      </div>
      <p className="mt-4 text-xs text-zinc-400">Tap to skip</p>
    </div>
  );
}
