import Footer from "./Footer";

export default function FrontPage({
  onPlay,
  loading,
  error,
}: {
  onPlay: () => void;
  loading: boolean;
  error: string | null;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center">
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-5xl font-extrabold tracking-tight">Win the Ring</h1>
        <p className="max-w-sm text-zinc-500 dark:text-zinc-400">
          Draft a real historical NFL season against 9 bots. Same season, same slot, same board for everyone
          today.
        </p>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          className="mt-4 rounded-full bg-black px-10 py-4 text-lg font-semibold text-white transition hover:scale-105 disabled:opacity-50 dark:bg-white dark:text-black"
          onClick={onPlay}
          disabled={loading}
        >
          {loading ? "Loading…" : "Play"}
        </button>
      </div>
      <Footer />
    </div>
  );
}
