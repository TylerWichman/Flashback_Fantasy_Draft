# Daily Fantasy Draft Game — Spec v1.3

Supersedes v1's three era bands. Revised after a data-availability spike against
nflverse (see `data_spike/`) confirmed no weekly NFL data exists anywhere in that
pipeline before 1999. Revised again after checking the Fantasy Football
Calculator ADP API directly: real PPR ADP is only reliable from **2010**
onward (2006–2007 have no usable ADP at all; 2008–2009 only have non-PPR ADP,
which doesn't match this game's scoring format). v1 now targets two even,
fully-reliable 8-year bands instead of three uneven ones.

## 1. Concept

A daily, public-facing web game in the spirit of daily-puzzle games like 82-0,
built around fantasy football knowledge and nostalgia. Every player on a given
day is handed the same historical NFL season and the same draft slot in a
10-team mock draft. They draft against 9 personality-driven bots using
period-accurate preseason ADP, then the game simulates the season using real
historical weekly stats. The season year is known before the draft, so the
whole test is: do you actually know how that season's ADP order played out in
reality?

## 2. Core Format

| Setting | Value |
|---|---|
| League size | 10 teams (1 human, 9 bots) |
| Scoring | Standard PPR (1pt/reception, 1pt/10 rush-rec yds, 6pt rush/rec TD, 1pt/25 pass yds, 4pt pass TD, -2 INT, -2 fumble lost) |
| Starting lineup | 1 QB, 2 RB, 2 WR, 1 TE, 3 FLEX (RB/WR/TE only) |
| Bench | 3 spots |
| Total roster | 12 players |
| Draft type | Snake draft, draft-and-hold (no trades, no waivers, no in-season moves) |
| Draft pace | Untimed |
| Playoffs | Top 6 seeds, standard bracket, byes for top 2 seeds |
| Bench auto-sub | Only when a rostered starter has zero recorded participation that week (DNP/inactive/bye) — see Section 5 |

## 3. Playable years (revised, single pool as of v1.3)

Both pre-1999 (no weekly data at all) and 1999–2009 (no reliable PPR ADP) are
cut from v1. Verified directly against the FFC ADP API: 2006–2007 return no
usable data, 2008–2009 only have non-PPR ADP (wrong scoring format for this
game). Real, format-matched PPR ADP is reliable from 2010 onward, so v1's
full playable range is **2010–2025** (16 years).

v1.2 originally split this range into two player-selectable "era bands"
(Early 2010–2017 / Modern 2018–2025), motivated by a data-fidelity
difference within the range: snap counts only exist from 2013+, so
DNP detection for 2010–2012 relies on stat-row presence + roster status
rather than snap counts. **v1.3 dropped the band split as a player-facing
concept** — there's one combined game, and the daily season is drawn from
the full 2010–2025 pool. The stat-row-presence DNP heuristic already covers
the whole range (validated in the data spike, see Section 6), so the
narrower 2010–2012 signal was never a playability gap, just a fidelity note.

Daily year selection: random pick from the full built-season pool each day
— not curated per band anymore, since Section 10's gap check already
confirmed every year 2010–2025 is playable on its own.

## 4. Daily Mechanic

Each calendar day, the game locks in:
- One randomized season, drawn from the full 2010–2025 pool
- One randomized draft slot (1–10)
- Same board, same ADP, same bots, same schedule for every player that day —
  this is what makes results comparable and shareable.

## 5. Draft Engine

**Board:** Sortable/filterable player list; recommendations and slot
eligibility always respect actual roster fit (no QB into FLEX, no phantom
fills at maxed-out positions).

**ADP data:** Real historical preseason PPR ADP from Fantasy Football
Calculator for every in-scope year (2010+) — no fallback rankings needed
anywhere in v1's scope.

**Bots (revised, standard drafters as of this revision):** v1 originally
shipped 9 fixed personality archetypes (Reacher, Zero-RB Disciple, Rookie
Hound, etc.), each a multiplier on top of an ADP-rank-weighted baseline.
In practice the multipliers were too weak to overcome that baseline outside
the top couple of ADP ranks, so bots almost never contested anything below
the very top of the board — the human could sit on value picks with no real
risk of losing them, which undercut the whole point of the game (there was
no pressure to act on ADP knowledge). Replaced with a single standard bot
used in every non-human seat: at each pick, take one of the top 3 remaining
legal-eligible players by ADP, weighted toward the best (weights `1/rank`
within that window) but with real odds on 2nd/3rd. Verified against a full
mock draft: draft order tracks true ADP rank almost monotonically (typical
picks land within 1–3 ADP ranks of "next best available"), so any player
near the top of the board is a realistic threat to be gone by your next
turn. No named personalities/flavor text anymore — bots are labeled by
draft slot only ("Bot 4").

All bots respect roster-construction legality regardless of pick weighting.

## 6. Simulation Engine

- Rosters lock after the draft; game replays the real season week-by-week
  using actual historical stat lines, standard PPR scoring.
- **Bench auto-sub logic (validated via data spike):**
  - Primary signal: absence of a stat row for that player in `load_player_stats`
    for a week the player's team had a game = DNP → auto-sub triggers.
    Verified against Saquon Barkley's 2020 ACL tear (zero rows weeks 3–17,
    matching real-world absence exactly).
  - Corroborating signal (2002+): `load_rosters_weekly.status = RES` (or
    other long-term-unavailable status) confirms multi-week absences.
  - Bye weeks: always trigger auto-sub, detected from the schedule, no player
    data needed.
  - A player who suits up and produces nothing (0 catches, 0 yards) is **not**
    auto-subbed — confirmed the stat-row-presence signal preserves this
    distinction (verified against known zero-target special-teamers who still
    show a row).
  - Known residual risk: a skill player who dresses but records literally zero
    offensive/ST plays would falsely read as DNP. Rare; accepted for v1;
    revisit if it shows up in QA.
- Weekly matchups: fixed round-robin schedule template, generated once per
  day, identical for every player who drafted that day — not tied to the real
  NFL schedule (unnecessary, since the whole day's simulation is already
  deterministic and identical for everyone who plays that day).
- Playoffs: final 3 calendar weeks of the season, era-scaled (weeks 16–18 for
  17-game seasons 2021+, weeks 15–17 for 16-game seasons before that).
  Corrected from the original v1 answer (14–16), which assumed a 16-week
  calendar with no bye — every season actually in v1's scope (2010+) already
  has a bye week, so the real calendar runs 17 (2010-2020) or 18 (2021+)
  weeks; confirmed directly against `load_schedules` (reg_week_max = 17/18).
  Do not "fix" this back to 14–16.
- Output: final standings, playoff results, weekly box scores, points vs.
  ADP-slot for the human's team. No boom/bust grading labels — raw results
  only.

## 7. Data Sources (confirmed via spike)

| Data | Source | Coverage |
|---|---|---|
| Weekly player stats (PPR-ready) | nflreadpy `load_player_stats` | 1999–2025 |
| Schedules / bye weeks | nflreadpy `load_schedules` | 1999–2026 |
| Roster status (long-term availability) | nflreadpy `load_rosters_weekly` | 2002–2025 |
| Injury reports | nflreadpy `load_injuries` | 2009–2025 |
| Snap counts | nflreadpy `load_snap_counts` | 2013–2025 |
| Real PPR ADP | Fantasy Football Calculator API | 2010–present (verified directly; 2006-2007 have no data, 2008-2009 are non-PPR only) |

Spike scripts live in `data_spike/` in this repo for reference.

## 8. Explicitly Out of Scope for v1

- Trades, waivers, in-season lineup changes
- Boom/bust grading labels
- Draft pick timer
- Multiplayer/friend lobbies (Phase 2)
- Pre-2010 seasons (no weekly data before 1999; no reliable PPR ADP before
  2010 — either would be a separate data-acquisition effort)

## 9. Phase 2 (Stashed)

Friend lobby mode: 2–10 real players join the same draft/season instance in
place of some or all bots. Same underlying engine, lobby/matchmaking layer on
top.

## 10. Data QA (completed)

Full gap check run across all 16 candidate years (2010–2025) before build start:

- **ADP**: real FFC data exists for every year. 2012 is thin (93 ranked
  players, only 9 TEs) and 2022 is second-thinnest (157). Handled by the
  existing undrafted-player fallback rule (`ADP = max_observed_adp + 1`,
  ranked by that season's actual PPR points) — not a new mechanism, just
  leaned on harder in these two years.
- **Weekly stats**: clean every year — 32 teams, 0% null receptions, correct
  week counts (17 wks through 2020, 18 wks 2021+).
- **Schedules**: one real anomaly. In 2022, Buffalo and Cincinnati each show
  only 16 games — this is the actual cancelled Week 17 Bills-Bengals game
  (Damar Hamlin incident), not a data bug. Requires bye/DNP detection to read
  each team's actual per-team game list from `load_schedules` rather than
  assuming a constant week count — already the correct design, not a special
  case.
- **Roster status / injuries / snap counts**: fully populated every year in
  range, no gap years.

Conclusion: 2010–2025 data is confirmed reliable. Clear to begin building.

## 11. Remaining Open Items

- Bot name finalization (placeholders locked for now)
- Wider QA pass on the DNP row-presence heuristic during implementation

---

# Frontend/UX Addendum (v1.3)

Supersedes nothing in §1–§11 above except era bands (§3), which this
addendum's front-page design (§13) prompted dropping as a player-facing
concept — see the revised §3 for what changed and why it's safe. Draft
engine, simulation engine, roster rules, scoring, and data sourcing are
untouched. This addendum otherwise adds product naming and the full
frontend/UX layer, which v1.2 did not specify beyond "single-page flow."

## 12. Product Name

The game is named **Draftdle**.

- Wordmark used in the header/title everywhere the app is player-facing
  (browser tab title, front page, share text).
- Internal code/repo names are unaffected by this — display-name change
  only, not a rename of the repo, package, or API.

## 13. Front Page

Goal: super simple, single focal action.

- One screen, minimal chrome. Draftdle wordmark/logo, one line of subtext
  (season/slot are still hidden at this point — nothing here reveals them),
  and one large Play button centered on the page.
- No era-band picker, no navigation, no settings visible on first load.
  (Resolved in v1.3: era selection is removed from the product entirely,
  not just hidden — Section 3 dropped the Early/Modern split, so there is
  nothing to pick. Play is the only control on this screen.)
- No player data, board, or any game state loads before Play is pressed.

## 14. Reveal Animation

Triggered immediately on pressing Play, before the draft board appears.

- Sequence: season year revealed first, then the human's draft slot
  (1–10), in an animated reveal (e.g. slot-machine roll, flip-card, or
  fade/scale-in — exact motion style is an implementation choice, not a
  spec requirement).
- Purely presentational: the underlying `/api/daily` call and its returned
  season/slot (v1.2 §4) are unchanged — the animation dramatizes an
  already-resolved, deterministic result, it does not add randomness or
  client-side selection.
- Skippable/short enough not to block repeat daily play; should not be a
  barrier for players returning day after day.

## 15. Draft Board Screen (revised: grid board + 5-player window)

Replaces the current plain draft UI with a layout resembling mainstream
fantasy draft tools (ESPN/Sleeper/Yahoo-style), all still backed by the
existing `/api/board` and `/api/draft/advance` endpoints (v1.2 §5) — no
new draft logic or backend legality changes, presentation plus one new
client-side visibility rule (below).

| Pane | Content |
|---|---|
| Draft board grid (main/center) | A real draft-board grid: one column per draft slot, one row per round, each pick popping into its cell the instant `/api/draft/advance` resolves it. The human's column stays highlighted for the whole draft so their picks are always easy to track at a glance. |
| Available players (bottom) | **Only 5 players shown at a time** — deliberately, to stop the player from scrolling the entire remaining board and planning arbitrarily far ahead. This is the main difficulty lever of this revision. |
| My team (side panel) | Live view of the human's current roster build: Starters (QB/RB/RB/WR/WR/TE), Flex (3 slots), Bench (3 slots) — fills in as picks are made. |

**The 5-player window isn't just "top 5 by ADP."** Two rules, both derived
client-side from data already in `/api/board` + the pick history (no new
backend endpoint, same reasoning as Sections 16/17's client-side reuse of
`/api/simulate`):

1. **Legal-only.** The window is filtered to positions that are still legal
   picks (same roster-construction math as `roster_rules.py`, ported to the
   frontend). A player who'd make the roster impossible to complete never
   appears — the 5-slot restriction can never accidentally lock someone out
   of a full roster.
2. **Urgency pinning.** If a dedicated position (QB/RB/RB/WR/WR/TE) is
   still short of its minimum and remaining picks are getting tight (slack
   ≤ 2), the best-ADP-legal player at that position is pinned into the
   window even if they're far outside the ADP top 5 — tagged with a "need
   {POS}" badge. This is what stops a run of good WRs from silently
   crowding out the RB or TE you still need; early-to-mid draft, when
   there's slack, the window is just plain top-5-by-ADP as before.

A player disappears from the "available" window and appears on the grid +
(if drafted by the human) the "my team" panel the moment their pick
resolves — no separate refresh step. No new backend data is needed for any
of this: `is_complete`, `on_the_clock`, `overall_pick`, `round`, and
`picks` from `/api/draft/advance`, plus the existing `/api/board` player
pool, are sufficient to drive the grid, the windowing, and the urgency
check.

## 16. Season Simulation — Animated Playthrough

Replaces a static final-standings-only reveal (v1.2 §6 "Output") with an
animated week-by-week playthrough, still using the same `/api/simulate`
response — a presentation layer over existing data, not a new simulation
mode.

- After the draft completes, the app animates through the regular season:
  each week, the human's matchup score and their current opponent's score
  tick up point-by-point (or in short animated bursts) rather than
  appearing instantly.
- A live standings table updates alongside the week-by-week playback, so
  the player can watch their record and playoff positioning develop over
  the course of the animated season, not just see it at the end.
- Since the full season result is already computed server-side in one
  `/api/simulate` call (v1.2 §6), this is a client-side animated reveal of
  data that already exists in the response — no new backend endpoint or
  incremental/streaming simulation is required.

## 17. Playoffs — Prompt, Bracket, and Championship

- When the animated regular season reaches its final week, the app checks
  the human's standing against the existing top-6-seed cutoff (v1.2 §2,
  §6) and prompts the player directly: did you make the playoffs or not —
  shown as a clear pass/fail moment, not buried in the standings table.
- If the human made the playoffs: an animated bracket appears, advancing
  through each round (byes for top-2 seeds per v1.2 §6) with each matchup
  animated in turn, using the same simulated results already returned by
  `/api/simulate` — no new matchups are generated for this, it's a
  visualization of results the backend already computed.
- If the human becomes champion: a championship ring appears/animates in
  as the celebratory payoff at the end of the bracket sequence.
- If the human did not make the playoffs: the prompt still resolves
  cleanly (no bracket, no ring) — the season/results screen should still
  give a satisfying wrap-up (final standings, points vs. ADP-slot per
  v1.2 §6) even without a playoff appearance.

## 18. Explicitly Unchanged

Everything in v1.2 continues to hold as-is under this addendum, with the
one exception of era bands (§3, dropped as a player-facing concept — see
above):

- Daily mechanic, draft engine, roster rules, scoring, simulation logic,
  DNP/bench-auto-sub logic, data sources, and data QA findings (§1–§11) are
  not modified by anything in this addendum. (Bot personalities specifically
  were later replaced by a standard-bot revision, unrelated to this
  addendum — see §5.)
- No new API endpoints are required for anything in §13–§17 — all of it is
  achievable as client-side presentation over the existing `/api/daily`,
  `/api/board`, `/api/draft/advance`, and `/api/simulate` responses.

## 19. Open Items From This Addendum (resolved during implementation)

- ~~Where era-band selection lives on the front page~~ — moot: Section 3
  dropped era bands as a player-facing concept entirely, so there's no
  selector to place anywhere. Front page is Play-only.
- ~~Animation library/technique~~ — decided: plain CSS transitions/keyframes,
  no new frontend dependency (Framer Motion etc. not needed for this scope).
- ~~Bot-vs-bot matchups animate too, or human-only~~ — decided: human's own
  matchup only animates point-by-point; other matchups and the standings
  table update instantly behind it each week.
- Attribution footer (nflverse CC-BY 4.0, Fantasy Football Calculator) —
  implemented: small footer with links on the front page and results
  screen.
