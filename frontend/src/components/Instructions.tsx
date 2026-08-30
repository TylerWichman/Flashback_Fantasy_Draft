"use client";

const STEPS = [
  "Same season and slot for all users.",
  "Draft your team, 5 players shown at a time.",
  "Season plays out with real stats.",
  "Top 6 make playoffs. See if you would've won it all.",
  "See your optimal draft.",
  "Play again for unlimited bonus rounds.",
];

export default function Instructions({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="pop-in flex max-h-[85vh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-lg bg-white p-6 text-left dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-xl font-bold">How to play</h2>
        <ul className="flex flex-col gap-2 text-sm text-zinc-600 dark:text-zinc-300">
          {STEPS.map((step, i) => (
            <li key={i} className="flex gap-2">
              <span className="text-zinc-400">•</span>
              <span>{step}</span>
            </li>
          ))}
        </ul>
        <button
          className="mt-2 self-center rounded-full bg-black px-8 py-2.5 text-sm font-semibold text-white transition hover:scale-105 dark:bg-white dark:text-black"
          onClick={onClose}
        >
          Let&apos;s go
        </button>
      </div>
    </div>
  );
}
