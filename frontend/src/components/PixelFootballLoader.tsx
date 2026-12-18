"use client";

import { useEffect, useState } from "react";

// Full-screen 8-bit loading screen, shown while the free-tier backend
// wakes up from idle. The ball is drawn as a grid of SVG rects with
// crispEdges rendering, and every animation runs on steps() timing so it
// moves in choppy, sprite-like jumps instead of smooth tweening.

// B = brown, D = dark brown (shading), W = white laces, . = empty
const FOOTBALL = [
  "....BBBB....",
  "..BBBBBBBB..",
  ".BBBWWWWWBB.",
  "BBBBWBWBWBBB",
  ".BBBBBBBBBD.",
  "..DBBBBBDD..",
  "....DDDD....",
];

const COLORS: Record<string, string> = {
  B: "#a0522d",
  D: "#6b3410",
  W: "#ffffff",
};

const MESSAGES = [
  "Waking the bots up",
  "Pulling the old game tape",
  "Sorting the draft board",
  "Lacing up the cleats",
];

function PixelFootball() {
  const px = 4;
  return (
    <svg
      width={FOOTBALL[0].length * px}
      height={FOOTBALL.length * px}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {FOOTBALL.flatMap((row, y) =>
        [...row].map((cell, x) =>
          COLORS[cell] ? (
            <rect key={`${x}-${y}`} x={x * px} y={y * px} width={px} height={px} fill={COLORS[cell]} />
          ) : null,
        ),
      )}
    </svg>
  );
}

export default function PixelFootballLoader({ message }: { message?: string }) {
  // Only appear if loading takes longer than a beat, so a warm server
  // doesn't flash the overlay for a few milliseconds.
  const [visible, setVisible] = useState(false);
  const [msgIndex, setMsgIndex] = useState(0);

  useEffect(() => {
    const show = setTimeout(() => setVisible(true), 350);
    const rotate = setInterval(() => setMsgIndex((i) => (i + 1) % MESSAGES.length), 2200);
    return () => {
      clearTimeout(show);
      clearInterval(rotate);
    };
  }, []);

  if (!visible) return null;

  const text = message && message !== "Loading…" ? message.replace(/…$/, "") : MESSAGES[msgIndex];

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 bg-[#0b0f1a] px-4 font-mono text-white"
    >
      <div className="pixel-field relative h-40 w-full max-w-md overflow-hidden border-4 border-white">
        {/* yard lines */}
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="absolute top-0 h-full w-1 bg-white/70" style={{ left: `${i * 16.66}%` }} />
        ))}
        {/* goal post */}
        <svg className="absolute right-2 bottom-4" width="32" height="96" shapeRendering="crispEdges" aria-hidden="true">
          <rect x="14" y="40" width="4" height="56" fill="#fde047" />
          <rect x="0" y="36" width="32" height="4" fill="#fde047" />
          <rect x="0" y="0" width="4" height="40" fill="#fde047" />
          <rect x="28" y="0" width="4" height="40" fill="#fde047" />
        </svg>
        {/* the ball: outer div moves left to right, inner div arcs up and down */}
        <div className="pixel-ball-x absolute bottom-4 left-0">
          <div className="pixel-ball-y">
            <PixelFootball />
          </div>
        </div>
      </div>

      <p className="text-lg font-bold tracking-[0.3em] uppercase">
        Loading<span className="pixel-blink">_</span>
      </p>
      <p className="text-sm tracking-widest text-zinc-400 uppercase">{text}...</p>
    </div>
  );
}
