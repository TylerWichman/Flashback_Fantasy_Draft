// Everything runs in the browser now: the season bundles are static JSON
// files served by GitHub Pages alongside the app (copied in at build time by
// scripts/copy-data.mjs), and the draft/simulation engine is a TypeScript
// port of the old backend (see ./engine). There is no server to wake up --
// the only network cost is one ~65 KB (gzipped) fetch per season, cached
// for the rest of the session.
//
// These functions keep the same names and response shapes the old HTTP
// client had, so the components that call them didn't need to change.

import * as engine from "./engine";
import type { SeasonBundle, StatLine } from "./engine";
import type {
  AdvanceResponse,
  BoardResponse,
  DailyPuzzle,
  Player,
  ScheduleResponse,
  SimulateResponse,
  WindowResponse,
} from "./types";

const DATA_BASE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/data/seasons`;

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function fetchJson<T>(url: string, message: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new ApiError(res.status, message);
  return res.json();
}

let seasonsPromise: Promise<number[]> | null = null;
const bundlePromises = new Map<number, Promise<SeasonBundle>>();

export function getSeasons(): Promise<number[]> {
  seasonsPromise ??= fetchJson<{ seasons: number[] }>(`${DATA_BASE}/index.json`, "Failed to load seasons")
    .then((d) => d.seasons)
    .catch((e) => {
      seasonsPromise = null; // don't cache a failure
      throw e;
    });
  return seasonsPromise;
}

interface RawBundle {
  season: number;
  players: Record<string, Player>;
  weekly_stats: Record<string, Record<string, StatLine>>;
}

// Also used to warm the cache as soon as the season is known, so the data
// is usually already in memory by the time the reveal animation finishes.
export function loadSeason(season: number): Promise<SeasonBundle> {
  let p = bundlePromises.get(season);
  if (!p) {
    p = fetchJson<RawBundle>(`${DATA_BASE}/${season}.json`, "Failed to load season data")
      .then((raw) => {
        const players = Object.values(raw.players);
        return {
          season: raw.season,
          players,
          playersById: raw.players,
          weeklyStats: raw.weekly_stats as unknown as SeasonBundle["weeklyStats"],
        };
      })
      .catch((e) => {
        bundlePromises.delete(season);
        throw e;
      });
    bundlePromises.set(season, p);
  }
  return p;
}

// Fire-and-forget ping sent as soon as the front page mounts, so the
// free-tier backend starts waking up while the visitor is still reading
// the title, instead of only once they press Play.
export function warmUp(): void {
  fetch(`${API_BASE}/api/seasons`).catch(() => {});
}

export async function getDaily(): Promise<DailyPuzzle> {
  const puzzle = engine.todaysPuzzle(await getSeasons());
  void loadSeason(puzzle.season).catch(() => {}); // prefetch; errors resurface on real use
  return puzzle;
}

export async function getBoard(season: number, humanSlot: number): Promise<BoardResponse> {
  const bundle = await loadSeason(season);
  return { season, human_slot: humanSlot, players: [...bundle.players].sort((a, b) => a.adp - b.adp) };
}

function wrapDraftError(e: unknown): never {
  if (e instanceof engine.DraftError) throw new ApiError(400, e.message);
  throw e;
}

export async function advanceDraft(season: number, humanSlot: number, humanPicks: string[]): Promise<AdvanceResponse> {
  const bundle = await loadSeason(season);
  try {
    const { picks, is_complete, on_the_clock, overall_pick, round } = engine.advanceDraft(bundle, humanSlot, humanPicks);
    return { picks, is_complete, on_the_clock, overall_pick, round };
  } catch (e) {
    wrapDraftError(e);
  }
}

export async function getWindow(season: number, humanSlot: number, humanPicks: string[]): Promise<WindowResponse> {
  const bundle = await loadSeason(season);
  try {
    const r = engine.advanceDraft(bundle, humanSlot, humanPicks);
    if (r.is_complete || r.on_the_clock !== humanSlot) return { rows: [] };
    return { rows: r.window };
  } catch (e) {
    wrapDraftError(e);
  }
}

export async function getSchedule(season: number): Promise<ScheduleResponse> {
  return {
    season,
    league_size: engine.LEAGUE_SIZE,
    max_week: engine.maxWeek(season),
    playoff_weeks: engine.playoffWeeks(season),
    regular_season_weeks: engine.regularSeasonWeeks(season),
    schedule: engine.generateRegularSeasonSchedule(season),
  };
}

export async function simulate(season: number, humanSlot: number, humanPicks: string[]): Promise<SimulateResponse> {
  const bundle = await loadSeason(season);
  try {
    return engine.simulate(bundle, humanSlot, humanPicks);
  } catch (e) {
    wrapDraftError(e);
  }
}
