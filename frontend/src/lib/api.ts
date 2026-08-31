import type {
  AdvanceResponse,
  BoardResponse,
  DailyPuzzle,
  ScheduleResponse,
  SimulateResponse,
  WindowResponse,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000";

export async function getDaily(): Promise<DailyPuzzle> {
  const res = await fetch(`${API_BASE}/api/daily`);
  if (!res.ok) throw new Error("Failed to load today's puzzle");
  return res.json();
}

export async function getSeasons(): Promise<number[]> {
  const res = await fetch(`${API_BASE}/api/seasons`);
  if (!res.ok) throw new Error("Failed to load seasons");
  const data = await res.json();
  return data.seasons;
}

export async function getBoard(season: number, humanSlot: number): Promise<BoardResponse> {
  const res = await fetch(`${API_BASE}/api/board?season=${season}&human_slot=${humanSlot}`);
  if (!res.ok) throw new Error("Failed to load draft board");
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
  if (!res.ok) throw new Error("Failed to advance draft");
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
  if (!res.ok) throw new Error("Failed to load available players");
  return res.json();
}

export async function getSchedule(season: number): Promise<ScheduleResponse> {
  const res = await fetch(`${API_BASE}/api/schedule?season=${season}`);
  if (!res.ok) throw new Error("Failed to load schedule");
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
  if (!res.ok) throw new Error("Failed to simulate season");
  return res.json();
}
