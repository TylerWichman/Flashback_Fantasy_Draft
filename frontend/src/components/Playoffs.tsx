"use client";

import { useEffect, useState } from "react";
import { playoffWeeks } from "@/lib/schedule";
import type { SimulateResponse } from "@/lib/types";

type Stage = "miss" | "prompt" | "round1" | "semis" | "final" | "champion";

// SPEC.md Section 17: pass/fail playoff prompt, then (if the human made it)
// an animated bracket through the same round1/semis/final results already
// returned by /api/simulate, ending in a championship ring if the human
// wins it. Tap-to-advance, matching RevealAnimation's skip pattern.
export default function Playoffs({
  season,
  humanSlot,
  sim,
  onDone,
}: {
  season: number;
  humanSlot: number;
  sim: SimulateResponse;
  onDone: () => void;
}) {
  const madePlayoffs = sim.playoff_seeds.includes(humanSlot);
  const [stage, setStage] = useState<Stage>(madePlayoffs ? "prompt" : "miss");
  const [byes1, byes2] = sim.playoff_seeds.slice(0, 2);
  const poWeeks = playoffWeeks(season);
  const champion = sim.playoff_results.final.champion;

  const nextStage: Record<Stage, Stage | null> = {
    miss: null,
    prompt: "round1",
    round1: "semis",
    semis: "final",
    final: champion === humanSlot ? "champion" : null,
    champion: null,
  };

  function advance() {
    const next = nextStage[stage];
    if (next) setStage(next);
    else onDone();
  }

  useEffect(() => {
    const t = setTimeout(advance, stage === "prompt" || stage === "miss" ? 1600 : 2400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  function Matchup({ a, b, week, winner }: { a: number; b: number; week: number; winner: number }) {
    return (
      <div className="flex items-center justify-center gap-4 text-lg">
        <span className={a === winner ? "font-bold" : "text-zinc-400"}>
          Slot {a} — {sim.weekly_scores[week][a].toFixed(1)}
        </span>
        <span className="text-sm text-zinc-400">vs</span>
        <span className={b === winner ? "font-bold" : "text-zinc-400"}>
          Slot {b} — {sim.weekly_scores[week][b].toFixed(1)}
        </span>
      </div>
    );
  }

  return (
    <div
      className="flex min-h-screen cursor-pointer select-none flex-col items-center justify-center gap-6 p-4 text-center"
      onClick={advance}
    >
      {stage === "miss" && (
        <div className="pop-in">
          <p className="text-3xl font-bold">Missed the playoffs</p>
          <p className="mt-2 text-zinc-500">Slot {humanSlot} didn&apos;t crack the top 6.</p>
        </div>
      )}

      {stage === "prompt" && (
        <div className="pop-in">
          <p className="text-3xl font-bold">You made the playoffs!</p>
        </div>
      )}

      {stage === "round1" && (
        <div className="pop-in flex flex-col gap-4">
          <p className="text-sm text-zinc-500">
            Round 1 — Slot {byes1} and Slot {byes2} have byes
          </p>
          <Matchup
            a={sim.playoff_results.round1["3v6"][0]}
            b={sim.playoff_results.round1["3v6"][1]}
            week={poWeeks[0]}
            winner={sim.playoff_results.round1.winners["3v6"]}
          />
          <Matchup
            a={sim.playoff_results.round1["4v5"][0]}
            b={sim.playoff_results.round1["4v5"][1]}
            week={poWeeks[0]}
            winner={sim.playoff_results.round1.winners["4v5"]}
          />
        </div>
      )}

      {stage === "semis" && (
        <div className="pop-in flex flex-col gap-4">
          <p className="text-sm text-zinc-500">Semifinals</p>
          {sim.playoff_results.semis.pairs.map(([a, b], i) => (
            <Matchup key={i} a={a} b={b} week={poWeeks[1]} winner={sim.playoff_results.semis.winners[i]} />
          ))}
        </div>
      )}

      {stage === "final" && (
        <div className="pop-in flex flex-col gap-4">
          <p className="text-sm text-zinc-500">Championship</p>
          <Matchup
            a={sim.playoff_results.final.pair[0]}
            b={sim.playoff_results.final.pair[1]}
            week={poWeeks[2]}
            winner={champion}
          />
        </div>
      )}

      {stage === "champion" && (
        <div className="pop-in flex flex-col items-center gap-3">
          <div className="text-7xl">💍</div>
          <p className="text-3xl font-bold">Champion!</p>
          <p className="text-zinc-500">Slot {humanSlot} earns the ring.</p>
        </div>
      )}

      <p className="text-xs text-zinc-400">Tap to continue</p>
    </div>
  );
}
