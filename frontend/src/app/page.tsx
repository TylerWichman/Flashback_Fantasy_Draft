"use client";

import { useState } from "react";
import { advanceDraft, getBoard, getDaily, simulate } from "@/lib/api";
import DraftBoard from "@/components/DraftBoard";
import FrontPage from "@/components/FrontPage";
import Playoffs from "@/components/Playoffs";
import ResultsSummary from "@/components/ResultsSummary";
import RevealAnimation from "@/components/RevealAnimation";
import SeasonPlayback from "@/components/SeasonPlayback";
import type { AdvanceResponse, BoardResponse, DailyPuzzle, SimulateResponse } from "@/lib/types";

type Phase = "front" | "reveal" | "draft" | "sim" | "playoffs" | "results";

export default function Home() {
  const [phase, setPhase] = useState<Phase>("front");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [puzzle, setPuzzle] = useState<DailyPuzzle | null>(null);
  const [board, setBoard] = useState<BoardResponse | null>(null);
  const [draftState, setDraftState] = useState<AdvanceResponse | null>(null);
  const [humanPicks, setHumanPicks] = useState<string[]>([]);
  const [simResult, setSimResult] = useState<SimulateResponse | null>(null);

  async function handlePlay() {
    setError(null);
    setLoading(true);
    try {
      const p = await getDaily();
      setPuzzle(p);
      setPhase("reveal");
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleRevealDone() {
    if (!puzzle) return;
    try {
      const [b, d] = await Promise.all([
        getBoard(puzzle.season, puzzle.human_slot),
        advanceDraft(puzzle.season, puzzle.human_slot, []),
      ]);
      setBoard(b);
      setDraftState(d);
      setPhase("draft");
    } catch (e) {
      setError(String(e));
    }
  }

  async function handlePick(playerId: string) {
    if (!puzzle) return;
    const nextPicks = [...humanPicks, playerId];
    setHumanPicks(nextPicks);
    try {
      const d = await advanceDraft(puzzle.season, puzzle.human_slot, nextPicks);
      setDraftState(d);
      if (d.is_complete) {
        const sim = await simulate(puzzle.season, puzzle.human_slot, nextPicks);
        setSimResult(sim);
        setPhase("sim");
      }
    } catch (e) {
      setError(String(e));
    }
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-4 text-center">
        <p className="text-red-600">{error}</p>
        <button className="text-sm underline" onClick={() => setError(null)}>
          Dismiss
        </button>
      </div>
    );
  }

  if (phase === "front") {
    return <FrontPage onPlay={handlePlay} loading={loading} error={error} />;
  }

  if (phase === "reveal" && puzzle) {
    return <RevealAnimation puzzle={puzzle} onDone={handleRevealDone} />;
  }

  if (phase === "draft" && puzzle && board && draftState) {
    return (
      <DraftBoard
        puzzle={puzzle}
        board={board}
        draftState={draftState}
        humanPicks={humanPicks}
        onPick={handlePick}
      />
    );
  }

  if (phase === "sim" && puzzle && simResult) {
    return (
      <SeasonPlayback
        season={puzzle.season}
        humanSlot={puzzle.human_slot}
        sim={simResult}
        onDone={() => setPhase("playoffs")}
      />
    );
  }

  if (phase === "playoffs" && puzzle && simResult && board) {
    return (
      <Playoffs
        season={puzzle.season}
        humanSlot={puzzle.human_slot}
        sim={simResult}
        board={board}
        onDone={() => setPhase("results")}
      />
    );
  }

  if (phase === "results" && puzzle && simResult && board) {
    return <ResultsSummary sim={simResult} humanSlot={puzzle.human_slot} board={board} />;
  }

  return null;
}
