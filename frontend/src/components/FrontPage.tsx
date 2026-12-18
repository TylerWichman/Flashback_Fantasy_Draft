"use client";

import { useEffect, useState } from "react";
import Footer from "./Footer";
import Instructions from "./Instructions";
import PixelFootballLoader from "./PixelFootballLoader";
import { warmUp } from "@/lib/api";

const SEEN_INSTRUCTIONS_KEY = "ringchasing_seen_instructions";

export default function FrontPage({
  onPlay,
  loading,
  loadingMessage,
  error,
}: {
  onPlay: () => void;
  loading: boolean;
  loadingMessage?: string;
  error: string | null;
}) {
  const [showInstructions, setShowInstructions] = useState(false);

  useEffect(() => {
    warmUp();
  }, []);

  useEffect(() => {
    if (!localStorage.getItem(SEEN_INSTRUCTIONS_KEY)) {
      setShowInstructions(true);
    }
  }, []);

  function closeInstructions() {
    localStorage.setItem(SEEN_INSTRUCTIONS_KEY, "1");
    setShowInstructions(false);
  }

  return (
    <div className="flex min-h-screen flex-col items-center">
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-5xl font-extrabold tracking-tight">Flashback Fantasy Draft</h1>
        <p className="max-w-sm text-zinc-500 dark:text-zinc-400">
          Draft a historical NFL season against 9 bots. See how you would&apos;ve done.
        </p>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          className="mt-4 rounded-full bg-black px-10 py-4 text-lg font-semibold text-white transition hover:scale-105 disabled:opacity-50 dark:bg-white dark:text-black"
          onClick={onPlay}
          disabled={loading}
        >
          {loading ? loadingMessage ?? "Loading…" : "Play"}
        </button>
        <button
          className="text-xs text-zinc-400 underline"
          onClick={() => setShowInstructions(true)}
        >
          How to play
        </button>
      </div>
      {showInstructions && <Instructions onClose={closeInstructions} />}
      {loading && <PixelFootballLoader message={loadingMessage} />}
      <Footer />
    </div>
  );
}
