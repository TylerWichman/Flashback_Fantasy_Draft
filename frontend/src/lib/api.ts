import type {
  AdvanceResponse,
  BoardResponse,
  DailyPuzzle,
  ScheduleResponse,
  SimulateResponse,
  WindowResponse,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000";

// Carries the HTTP status code through every failed API call, so callers
// can tell a 429 (rate limited -- keep picking, just slow down) apart from
// any other failure (server error, network blip, cold-start hiccup).
export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function checkOk(res: Response, message: string): Promise<void> {
  if (!res.ok) throw new ApiError(res.status, message);
}

// Fire-and-forget ping sent as soon as the front page mounts, so the
// free-tier backend starts waking up while the visitor is still reading
// the title, instead of only once they press Play.
export function warmUp(): void {
  fetch(`${API_BASE}/api/seasons`).catch(() => {});
}

export async function getDaily(): Promise<DailyPuzzle> {
  const res = await fetch(`${API_BASE}/api/daily`);
  await checkOk(res, "Failed to load today's puzzle");
  return res.json();
}

export async function getSeasons(): Promise<number[]> {
  const res = await fetch(`${API_BASE}/api/seasons`);
  await checkOk(res, "Failed to load seasons");
  const data = await res.json();
  return data.seasons;
}

export async function getBoard(season: number, humanSlot: number): Promise<BoardResponse> {
  const res = await fetch(`${API_BASE}/api/board?season=${season}&human_slot=${humanSlot}`);
  await checkOk(res, "Failed to load draft board");
  return res.json();
}

export async function advanceDraft(
  season: number,
  humanSlot: number,
  humanPicks: string[]
): Promise<AdvanceResponse> {
  const res = await fetch(`${API_BASE}/api/draft/advance`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ season, human_slot: humanSlot, human_picks: humanPicks }),
  });
  await checkOk(res, "Failed to advance draft");
  return res.json();
}

export async function getWindow(
  season: number,
  humanSlot: number,
  humanPicks: string[]
): Promise<WindowResponse> {
  const res = await fetch(`${API_BASE}/api/window`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ season, human_slot: humanSlot, human_picks: humanPicks }),
  });
  await checkOk(res, "Failed to load available players");
  return res.json();
}

export async function getSchedule(season: number): Promise<ScheduleResponse> {
  const res = await fetch(`${API_BASE}/api/schedule?season=${season}`);
  await checkOk(res, "Failed to load schedule");
  return res.json();
}

export async function simulate(
  season: number,
  humanSlot: number,
  humanPicks: string[]
): Promise<SimulateResponse> {
  const res = await fetch(`${API_BASE}/api/simulate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ season, human_slot: humanSlot, human_picks: humanPicks }),
  });
  await checkOk(res, "Failed to simulate season");
  return res.json();
}
