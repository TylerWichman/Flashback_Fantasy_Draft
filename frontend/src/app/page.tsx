"use client";

import { useState } from "react";
import { advanceDraft, getBoard, getDaily, getSchedule, getSeasons, simulate } from "@/lib/api";
import { LEAGUE_SIZE } from "@/lib/constants";
import { messageForError } from "@/lib/errors";
import DraftBoard from "@/components/DraftBoard";
import FrontPage from "@/components/FrontPage";
import Playoffs from "@/components/Playoffs";
import ResultsSummary from "@/components/ResultsSummary";
import RevealAnimation from "@/components/RevealAnimation";
import SeasonPlayback from "@/components/SeasonPlayback";
import type { AdvanceResponse, BoardResponse, DailyPuzzle, ScheduleResponse, SimulateResponse } from "@/lib/types";

type Phase = "front" | "reveal" | "draft" | "sim" | "playoffs" | "results";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function Home() {
  const [phase, setPhase] = useState<Phase>("front");
  const [loading, setLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("Loading…");
  const [error, setError] = useState<string | null>(null);
  const [retryAction, setRetryAction] = useState<(() => void) | null>(null);

  const [puzzle, setPuzzle] = useState<DailyPuzzle | null>(null);
  const [board, setBoard] = useState<BoardResponse | null>(null);
  const [draftState, setDraftState] = useState<AdvanceResponse | null>(null);
  const [humanPicks, setHumanPicks] = useState<string[]>([]);
  const [simResult, setSimResult] = useState<SimulateResponse | null>(null);
  const [scheduleData, setScheduleData] = useState<ScheduleResponse | null>(null);
  const [isSubmittingPick, setIsSubmittingPick] = useState(false);

  // The backend is a free-tier host that spins down when idle -- the very
  // first request after that can fail outright ("Failed to fetch") rather
  // than just arrive slowly while it wakes up. Retry a few times, silently,
  // before ever surfacing an error for what's usually a few-second hiccup.
  async function handlePlay() {
    setError(null);
    setLoading(true);
    setLoadingMessage("Loading…");
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const p = await getDaily();
        setPuzzle(p);
        setPhase("reveal");
        setLoading(false);
        return;
      } catch (e) {
        if (attempt === 4) {
          setLoading(false);
          setError("Couldn't reach the server. It may be waking up from being idle -- please try again.");
          setRetryAction(() => handlePlay);
          return;
        }
        setLoadingMessage("Waking up the server…");
        await sleep(3000);
      }
    }
  }

  // Unlimited bonus rounds after the daily puzzle: a fresh random
  // season + slot each time, replayed through the exact same flow. The
  // official daily puzzle itself is untouched -- this only ever fires from
  // the results screen's "Play again" button.
  async function handlePlayAgain() {
    if (loading) return;
    setError(null);
    setLoading(true);
    setLoadingMessage("Loading…");
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const seasons = await getSeasons();
        const season = seasons[Math.floor(Math.random() * seasons.length)];
        const human_slot = Math.floor(Math.random() * LEAGUE_SIZE) + 1;
        setPuzzle({ date: "Bonus round", season, human_slot });
        setHumanPicks([]);
        setBoard(null);
        setDraftState(null);
        setSimResult(null);
        setScheduleData(null);
        setPhase("reveal");
        setLoading(false);
        return;
      } catch (e) {
        if (attempt === 4) {
          setLoading(false);
          setError("Couldn't reach the server. It may be waking up from being idle -- please try again.");
          setRetryAction(() => handlePlayAgain);
          return;
        }
        setLoadingMessage("Waking up the server…");
        await sleep(3000);
      }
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
      setError(messageForError(e));
      setRetryAction(() => handleRevealDone);
    }
  }

  // Guards against spamming the Draft button: humanPicks is captured by
  // closure here, so two overlapping calls before the first one's state
  // update lands would both build nextPicks from the same stale array and
  // submit conflicting picks to the backend. Ignoring re-entrant calls (and
  // disabling the buttons in the UI while one is in flight) closes that gap.
  async function handlePick(playerId: string) {
    if (!puzzle || isSubmittingPick) return;
    setIsSubmittingPick(true);
    const nextPicks = [...humanPicks, playerId];
    setHumanPicks(nextPicks);
    try {
      const d = await advanceDraft(puzzle.season, puzzle.human_slot, nextPicks);
      setDraftState(d);
      if (d.is_complete) {
        const [sim, schedule] = await Promise.all([
          simulate(puzzle.season, puzzle.human_slot, nextPicks),
          getSchedule(puzzle.season),
        ]);
        setSimResult(sim);
        setScheduleData(schedule);
        setPhase("sim");
      }
    } catch (e) {
      setError(messageForError(e));
      setRetryAction(() => () => handlePick(playerId));
    } finally {
      setIsSubmittingPick(false);
    }
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-4 text-center">
        <p className="text-red-600">{error}</p>
        <button
          className="text-sm underline"
          onClick={() => {
            setError(null);
            retryAction?.();
          }}
        >
          Try again
        </button>
      </div>
    );
  }

  if (phase === "front") {
    return <FrontPage onPlay={handlePlay} loading={loading} loadingMessage={loadingMessage} error={error} />;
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
        disabled={isSubmittingPick}
      />
    );
  }

  if (phase === "sim" && puzzle && simResult && scheduleData) {
    return (
      <SeasonPlayback
        humanSlot={puzzle.human_slot}
        sim={simResult}
        schedule={scheduleData}
        onDone={() => setPhase("playoffs")}
      />
    );
  }

  if (phase === "playoffs" && puzzle && simResult && board && scheduleData) {
    return (
      <Playoffs
        season={puzzle.season}
        humanSlot={puzzle.human_slot}
        sim={simResult}
        board={board}
        schedule={scheduleData}
        onDone={() => setPhase("results")}
      />
    );
  }

  if (phase === "results" && puzzle && simResult && board) {
    return (
      <ResultsSummary
        sim={simResult}
        humanSlot={puzzle.human_slot}
        season={puzzle.season}
        board={board}
        onPlayAgain={handlePlayAgain}
        playAgainDisabled={loading}
      />
    );
  }

  return null;
}
