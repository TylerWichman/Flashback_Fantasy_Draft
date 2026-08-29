"use client";

const STEPS = [
  {
    title: "Same game for everyone",
    body: "Every day, everyone gets the same real NFL season and the same draft spot. Nobody picks their own.",
  },
  {
    title: "Draft your team",
    body: "You'll pick 12 players against 9 computer teams. You only get to see 5 players at a time, so you have to make quick calls instead of planning everything out ahead.",
  },
  {
    title: "Watch the season play out",
    body: "Once your team is set, you'll watch the whole season happen using real stats from that year.",
  },
  {
    title: "Chase the ring",
    body: "Finish in the top 6 and you're in the playoffs. Win it all and you get the ring.",
  },
  {
    title: "See how you could've done",
    body: "After it's over, we'll show you the best team you could've drafted from the players you actually saw, and which of your picks it would've swapped out.",
  },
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
        <ul className="flex flex-col gap-3 text-sm">
          {STEPS.map((step, i) => (
            <li key={i} className="flex gap-2">
              <span className="text-zinc-400">•</span>
              <span>
                <span className="font-medium">{step.title}:</span>{" "}
                <span className="text-zinc-500 dark:text-zinc-400">{step.body}</span>
              </span>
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
