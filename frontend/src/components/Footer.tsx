export default function Footer() {
  return (
    <footer className="mt-auto py-6 text-center text-xs text-zinc-400 dark:text-zinc-600">
      Historical stats via{" "}
      <a
        className="underline hover:text-zinc-600 dark:hover:text-zinc-400"
        href="https://nflverse.nflverse.com/"
        target="_blank"
        rel="noreferrer"
      >
        nflverse
      </a>{" "}
      (CC-BY 4.0) · ADP via{" "}
      <a
        className="underline hover:text-zinc-600 dark:hover:text-zinc-400"
        href="https://fantasyfootballcalculator.com/"
        target="_blank"
        rel="noreferrer"
      >
        Fantasy Football Calculator
      </a>
    </footer>
  );
}
