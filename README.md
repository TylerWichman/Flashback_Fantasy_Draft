# Flashback Fantasy Draft

**[Play it here](https://tylerwichman.github.io/Flashback_Fantasy_Draft/)**

A daily fantasy football draft puzzle. Every player gets the same real historical
NFL season and the same draft slot, snake-drafts a 12-man roster against 9 bots
using real 2010–2025 ADP data, then watches the season play out week by week —
real stats, real scoring, real playoffs — to see who wins the ring.

## How it works

- **One puzzle a day.** The season and your draft slot are both resolved
  server-side from the calendar date, so everyone playing that day sees the
  same board.
- **Draft.** A snake draft against 9 standard bots, with a 5-player available
  window (legal picks only, urgent roster needs pinned) instead of the full
  board — you can't just plan 50 picks ahead.
- **Simulate.** The completed roster plays a full regular season using real
  weekly stat lines, with bench auto-substitution on true DNP weeks, then a
  6-team playoff bracket (byes for the top 2 seeds).
- **Optimal roster reveal.** After the season, see the best legal team you
  could have drafted from exactly the 5 options you were actually shown at
  each pick — and where each of those players would have replaced one of
  your real picks (round + overall pick number) — replayed through the same
  season simulation for a directly comparable result.

## Tech stack

- **Backend:** FastAPI (Python), stateless — the entire draft and season
  simulation are pure functions of `(season, human_slot, human_picks)`,
  recomputed fresh on every request.
- **Frontend:** Next.js 16 (App Router, Turbopack) + TypeScript + Tailwind.
- **Data:** real NFL play-by-play/stat data via
  [nflverse](https://nflverse.nflverse.com/) and historical ADP via
  [Fantasy Football Calculator](https://fantasyfootballcalculator.com/),
  pulled once by a local ETL pipeline into static per-season JSON bundles —
  the deployed app never calls either service live.

## Running locally

**Backend** (from `backend/`):
```bash
python -m venv venv
venv\Scripts\activate      # or `source venv/bin/activate` on macOS/Linux
pip install -r requirements.txt
uvicorn app.main:app --port 8000
```

**Frontend** (from `frontend/`):
```bash
npm install
npm run dev
```

Then open `http://localhost:3000`. The frontend expects the backend at
`http://localhost:8000` by default (`NEXT_PUBLIC_API_BASE` in
`frontend/.env.local`), and the backend's CORS allow-list defaults to
`http://localhost:3000` (override via the `FRONTEND_ORIGIN` env var).

`scripts/dev-reset.ps1` (Windows) kills anything stuck on those ports and
relaunches both in fresh windows.

## A few interesting technical decisions

- **Deterministic daily puzzle.** Season/slot are derived from the date, and
  every bot decision is seeded from `(season, human_slot, bot_slot,
  overall_pick)` — the whole draft and season replay identically from just
  the human's pick history, with no server-side session state at all.
- **DNP detection.** A player is treated as having played a given week only
  if a real stat-line row exists for them that week; validated against
  Saquon Barkley's 2020 season-ending injury (zero rows for the weeks he
  missed) and known zero-target special-teamers (a real "played but did
  nothing" week is never mistaken for a DNP).
- **Optimal-roster reveal via min-cost flow.** Reconstructing "the best
  team you could have drafted" is a bipartite matching problem between your
  12 real pick-windows and the 12 roster-template slots (QB/RB/RB/WR/WR/TE/
  FLEX×3/BENCH×3), where a player can only fill a slot they're
  position-eligible for and a pick-window they actually appeared in. Solved
  with a small min-cost max-flow rather than a greedy heuristic, so it's a
  true optimum, not an approximation.

## Data attribution

Historical stats via [nflverse](https://nflverse.nflverse.com/) (CC-BY 4.0).
ADP via [Fantasy Football Calculator](https://fantasyfootballcalculator.com/).
