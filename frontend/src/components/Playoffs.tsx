"use client";

import { useMemo, useState } from "react";
import { playoffWeeks } from "@/lib/schedule";
import { teamLabel } from "@/lib/bots";
import ChampionshipRing from "./ChampionshipRing";
import type { BoardResponse, BoxScoreEntry, SimulateResponse } from "@/lib/types";

type Stage = "miss" | "prompt" | "round1" | "semis" | "final" | "eliminated" | "champion" | "runnerup";

interface Matchup {
  id: string;
  a: number;
  b: number;
  week: number;
  winner: number;
}

// v1.4 Section 22: a persistent bracket (all rounds visible, filled in as
// they resolve) replaces the old one-stage-at-a-time text screens. Only the
// human's own matchup in the active round gets a day-by-day, click-through
// reveal built from the box scores already computed by /api/simulate --
// mirroring the existing "human-only animates" rule from SeasonPlayback
// (SPEC.md Section 19) -- every other simultaneous matchup resolves
// instantly so the bracket stays informative without forcing clicks through
// games the player has no stake in. Elimination (in any round, including
// the championship) and winning it all each get a dedicated dramatic beat
// instead of silently falling through to ResultsSummary.
export default function Playoffs({
  season,
  humanSlot,
  sim,
  board,
  onDone,
}: {
  season: number;
  humanSlot: number;
  sim: SimulateResponse;
  board: BoardResponse;
  onDone: () => void;
}) {
  const madePlayoffs = sim.playoff_seeds.includes(humanSlot);
  const poWeeks = playoffWeeks(season);
  const r1 = sim.playoff_results.round1;
  const semis = sim.playoff_results.semis;
  const final = sim.playoff_results.final;
  const champion = final.champion;

  const playersById: Record<string, { name: string }> = {};
  board.players.forEach((p) => (playersById[p.player_id] = p));

  const matchups = useMemo<Record<string, Matchup>>(
    () => ({
      round1_46: { id: "round1_46", a: r1["4v5"][0], b: r1["4v5"][1], week: poWeeks[0], winner: r1.winners["4v5"] },
      round1_36: { id: "round1_36", a: r1["3v6"][0], b: r1["3v6"][1], week: poWeeks[0], winner: r1.winners["3v6"] },
      semis_top: { id: "semis_top", a: semis.pairs[0][0], b: semis.pairs[0][1], week: poWeeks[1], winner: semis.winners[0] },
      semis_bottom: { id: "semis_bottom", a: semis.pairs[1][0], b: semis.pairs[1][1], week: poWeeks[1], winner: semis.winners[1] },
      final: { id: "final", a: final.pair[0], b: final.pair[1], week: poWeeks[2], winner: champion },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [byes1, byes2] = sim.playoff_seeds.slice(0, 2);
  const humanHasByeR1 = !([matchups.round1_46.a, matchups.round1_46.b, matchups.round1_36.a, matchups.round1_36.b].includes(humanSlot));
  const humanR1Matchup = [matchups.round1_46, matchups.round1_36].find((m) => m.a === humanSlot || m.b === humanSlot) ?? null;
  const humanSemisMatchup = [matchups.semis_top, matchups.semis_bottom].find((m) => m.a === humanSlot || m.b === humanSlot)!;

  const initialStage: Stage = !madePlayoffs ? "miss" : "prompt";
  const [stage, setStage] = useState<Stage>(initialStage);
  const [revealCount, setRevealCount] = useState(0);
  const [eliminatedIn, setEliminatedIn] = useState<Matchup | null>(null);
  const [championBeat, setChampionBeat] = useState(0);

  function entriesFor(matchup: Matchup): (BoxScoreEntry & { team: "a" | "b" })[] {
    const a = (sim.box_scores[matchup.week]?.[matchup.a] ?? []).filter((e) => !e.dnp).map((e) => ({ ...e, team: "a" as const }));
    const b = (sim.box_scores[matchup.week]?.[matchup.b] ?? []).filter((e) => !e.dnp).map((e) => ({ ...e, team: "b" as const }));
    return [...a, ...b].sort((x, y) => y.points - x.points);
  }

  function humanWon(matchup: Matchup): boolean {
    return matchup.winner === humanSlot;
  }

  // Whether a given matchup's result should be shown yet -- derived purely
  // from `stage` (and, for the human's own active matchup, `revealCount`)
  // rather than stored separately, since every result is already known from
  // `sim`; only the reveal to the *player* is staged. Only ever queried
  // while stage is "round1"/"semis"/"final" (the Bracket isn't rendered
  // outside that range), so those are the only cases that matter.
  function isRevealed(matchup: Matchup): boolean {
    const involvesHuman = matchup.a === humanSlot || matchup.b === humanSlot;
    const matchupRound: "round1" | "semis" | "final" =
      matchup.id === "round1_46" || matchup.id === "round1_36" ? "round1" : matchup.id === "final" ? "final" : "semis";

    if (stage === matchupRound) {
      return !involvesHuman || revealCount >= entriesFor(matchup).length;
    }
    const order = ["round1", "semis", "final"];
    return order.indexOf(stage) > order.indexOf(matchupRound);
  }

  function advanceFromPrompt() {
    setStage("round1");
  }

  function afterRound1() {
    if (humanHasByeR1) {
      setStage("semis");
      return;
    }
    if (humanWon(humanR1Matchup!)) {
      setStage("semis");
    } else {
      setEliminatedIn(humanR1Matchup);
      setStage("eliminated");
    }
  }

  function afterSemis() {
    if (humanWon(humanSemisMatchup)) {
      setStage("final");
    } else {
      setEliminatedIn(humanSemisMatchup);
      setStage("eliminated");
    }
  }

  function afterFinal() {
    if (humanWon(matchups.final)) {
      setStage("champion");
    } else {
      setStage("runnerup");
    }
  }

  function handleDetailedClick(matchup: Matchup, onResolved: () => void) {
    const entries = entriesFor(matchup);
    if (revealCount < entries.length) {
      setRevealCount((c) => c + 1);
      return;
    }
    setRevealCount(0);
    onResolved();
  }

  function advance() {
    if (stage === "miss" || stage === "prompt") {
      if (stage === "miss") {
        onDone();
        return;
      }
      advanceFromPrompt();
      return;
    }

    if (stage === "round1") {
      if (humanHasByeR1) {
        afterRound1();
        return;
      }
      handleDetailedClick(humanR1Matchup!, afterRound1);
      return;
    }

    if (stage === "semis") {
      handleDetailedClick(humanSemisMatchup, afterSemis);
      return;
    }

    if (stage === "final") {
      handleDetailedClick(matchups.final, afterFinal);
      return;
    }

    if (stage === "eliminated") {
      onDone();
      return;
    }

    if (stage === "runnerup") {
      onDone();
      return;
    }

    if (stage === "champion") {
      if (championBeat < 2) {
        setChampionBeat((b) => b + 1);
      } else {
        onDone();
      }
      return;
    }
  }

  function MatchupCard({ matchup, placeholder }: { matchup: Matchup | null; placeholder: string }) {
    if (!matchup) {
      return <div className="rounded border border-dashed px-3 py-2 text-xs text-zinc-400">{placeholder}</div>;
    }
    const isResolved = isRevealed(matchup);
    const involvesHuman = matchup.a === humanSlot || matchup.b === humanSlot;
    return (
      <div
        className={`rounded border px-3 py-2 text-sm ${involvesHuman ? "border-blue-400 dark:border-blue-700" : ""}`}
      >
        {[matchup.a, matchup.b].map((slot) => (
          <div
            key={slot}
            className={`flex justify-between gap-3 ${isResolved && matchup.winner === slot ? "font-bold" : isResolved ? "text-zinc-400" : ""}`}
          >
            <span>
              {teamLabel(slot, humanSlot)}
              {slot === humanSlot ? " (you)" : ""}
            </span>
            <span className="tabular-nums">{isResolved ? sim.weekly_scores[matchup.week][slot].toFixed(1) : "—"}</span>
          </div>
        ))}
      </div>
    );
  }

  function ByeCard({ slot }: { slot: number }) {
    return (
      <div className={`rounded border border-dashed px-3 py-2 text-sm ${slot === humanSlot ? "border-blue-400 dark:border-blue-700" : ""}`}>
        <div className="flex justify-between gap-3">
          <span>
            {teamLabel(slot, humanSlot)}
            {slot === humanSlot ? " (you)" : ""}
          </span>
          <span className="text-xs text-zinc-400">bye</span>
        </div>
      </div>
    );
  }

  function Bracket() {
    const semisTopReady = isRevealed(matchups.round1_46);
    const semisBottomReady = isRevealed(matchups.round1_36);
    const showFinal = stage === "final" || stage === "champion" || stage === "runnerup";

    return (
      <div className="grid w-full max-w-3xl grid-cols-1 gap-6 text-xs sm:grid-cols-3 sm:gap-4">
        <div className="flex flex-col gap-3">
          <p className="text-center font-medium text-zinc-500">Round 1</p>
          <ByeCard slot={byes1} />
          <MatchupCard matchup={matchups.round1_46} placeholder="" />
          <MatchupCard matchup={matchups.round1_36} placeholder="" />
          <ByeCard slot={byes2} />
        </div>
        <div className="flex flex-col gap-3 sm:justify-center sm:gap-8">
          <p className="text-center font-medium text-zinc-500">Semifinals</p>
          <MatchupCard matchup={semisTopReady ? matchups.semis_top : null} placeholder="TBD" />
          <MatchupCard matchup={semisBottomReady ? matchups.semis_bottom : null} placeholder="TBD" />
        </div>
        <div className="flex flex-col gap-3 sm:justify-center sm:gap-4">
          <p className="text-center font-medium text-zinc-500">Championship</p>
          <MatchupCard matchup={showFinal ? matchups.final : null} placeholder="TBD" />
        </div>
      </div>
    );
  }

  function DetailedReveal({ matchup }: { matchup: Matchup }) {
    const entries = entriesFor(matchup);
    const shown = entries.slice(0, revealCount);
    const runningA = shown.filter((e) => e.team === "a").reduce((s, e) => s + e.points, 0);
    const runningB = shown.filter((e) => e.team === "b").reduce((s, e) => s + e.points, 0);
    const done = revealCount >= entries.length;

    return (
      <div className="flex w-full max-w-md flex-col gap-3">
        <div className="flex items-center justify-center gap-6 text-2xl font-bold tabular-nums">
          <span className={done && matchup.winner === matchup.a ? "" : done ? "text-zinc-400" : ""}>{runningA.toFixed(1)}</span>
          <span className="text-sm font-normal text-zinc-400">
            {teamLabel(matchup.a, humanSlot)} vs {teamLabel(matchup.b, humanSlot)}
          </span>
          <span className={done && matchup.winner === matchup.b ? "" : done ? "text-zinc-400" : ""}>{runningB.toFixed(1)}</span>
        </div>
        <div className="flex flex-col-reverse gap-1">
          {shown.map((e, i) => (
            <div
              key={i}
              className={`pop-in flex justify-between rounded px-2 py-1 text-sm ${i === shown.length - 1 ? "bg-zinc-100 dark:bg-zinc-900" : ""}`}
            >
              <span>
                {playersById[e.player_id]?.name ?? e.player_id}
                {e.subbed ? " (sub)" : ""} · {e.slot}
              </span>
              <span className="tabular-nums">{e.points.toFixed(1)}</span>
            </div>
          ))}
        </div>
        {done && (
          <p className="text-center font-medium">
            {matchup.winner === humanSlot ? "You win." : `${teamLabel(matchup.winner, humanSlot)} wins.`}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen w-full cursor-pointer select-none flex-col items-center gap-6 p-4 text-center" onClick={advance}>
      {stage === "miss" && (
        <div className="pop-in flex flex-1 flex-col items-center justify-center gap-2">
          <p className="text-3xl font-bold">Missed the playoffs</p>
          <p className="text-zinc-500">{teamLabel(humanSlot, humanSlot)} didn&apos;t crack the top 6.</p>
        </div>
      )}

      {stage === "prompt" && (
        <div className="pop-in flex flex-1 flex-col items-center justify-center gap-2">
          <p className="text-3xl font-bold">You made the playoffs!</p>
        </div>
      )}

      {(stage === "round1" || stage === "semis" || stage === "final") && (
        <>
          <Bracket />
          <div className="flex flex-1 flex-col items-center justify-center gap-4 pt-4">
            {stage === "round1" && humanHasByeR1 && (
              <p className="text-lg font-medium">Your team has a first-round bye.</p>
            )}
            {stage === "round1" && !humanHasByeR1 && <DetailedReveal matchup={humanR1Matchup!} />}
            {stage === "semis" && <DetailedReveal matchup={humanSemisMatchup} />}
            {stage === "final" && <DetailedReveal matchup={matchups.final} />}
          </div>
        </>
      )}

      {stage === "eliminated" && eliminatedIn && (
        <div className="pop-in flex flex-1 flex-col items-center justify-center gap-3">
          <p className="text-3xl font-bold">Eliminated</p>
          <p className="text-zinc-500">
            {eliminatedIn.id.startsWith("round1")
              ? "Lost in the first round of the playoffs."
              : "Lost in the semifinals."}
          </p>
          <p className="text-xl font-bold tabular-nums">
            {sim.weekly_scores[eliminatedIn.week][eliminatedIn.a].toFixed(1)} — {sim.weekly_scores[eliminatedIn.week][eliminatedIn.b].toFixed(1)}
          </p>
        </div>
      )}

      {stage === "runnerup" && (
        <div className="pop-in flex flex-1 flex-col items-center justify-center gap-3">
          <p className="text-3xl font-bold">So close.</p>
          <p className="text-zinc-500">You made the championship game, but lost.</p>
          <p className="text-xl font-bold tabular-nums">
            {sim.weekly_scores[matchups.final.week][matchups.final.a].toFixed(1)} —{" "}
            {sim.weekly_scores[matchups.final.week][matchups.final.b].toFixed(1)}
          </p>
        </div>
      )}

      {stage === "champion" && (
        <div className="pop-in flex flex-1 flex-col items-center justify-center gap-4">
          {championBeat === 0 && <p className="text-2xl font-medium">Championship point...</p>}
          {championBeat === 1 && (
            <>
              <ChampionshipRing season={season} size={180} />
              <p className="text-4xl font-extrabold">Champion!</p>
            </>
          )}
          {championBeat >= 2 && (
            <>
              <ChampionshipRing season={season} size={120} />
              <p className="text-2xl font-bold">{teamLabel(humanSlot, humanSlot)} won it all.</p>
              <div className="flex flex-col gap-1 text-sm text-zinc-500">
                {!humanHasByeR1 && humanR1Matchup && (
                  <p>
                    Round 1: won {sim.weekly_scores[humanR1Matchup.week][humanSlot].toFixed(1)} —{" "}
                    {sim.weekly_scores[humanR1Matchup.week][humanR1Matchup.a === humanSlot ? humanR1Matchup.b : humanR1Matchup.a].toFixed(1)}
                  </p>
                )}
                {humanHasByeR1 && <p>Round 1: bye</p>}
                <p>
                  Semifinal: won {sim.weekly_scores[humanSemisMatchup.week][humanSlot].toFixed(1)} —{" "}
                  {sim.weekly_scores[humanSemisMatchup.week][humanSemisMatchup.a === humanSlot ? humanSemisMatchup.b : humanSemisMatchup.a].toFixed(1)}
                </p>
                <p>
                  Championship: won {sim.weekly_scores[matchups.final.week][humanSlot].toFixed(1)} —{" "}
                  {sim.weekly_scores[matchups.final.week][matchups.final.a === humanSlot ? matchups.final.b : matchups.final.a].toFixed(1)}
                </p>
              </div>
            </>
          )}
        </div>
      )}

      <p className="pb-4 text-xs text-zinc-400">Tap to continue</p>
    </div>
  );
}
