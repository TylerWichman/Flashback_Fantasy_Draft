export type Position = "QB" | "RB" | "WR" | "TE";

export interface DailyPuzzle {
  date: string;
  season: number;
  human_slot: number;
}

export interface Player {
  player_id: string;
  name: string;
  position: Position;
  team: string;
  adp: number;
  is_rookie: boolean;
  years_exp: number;
}

export interface DraftPick {
  slot: number;
  round: number;
  overall_pick: number;
  player_id: string;
  is_human: boolean;
}

export interface BoardResponse {
  season: number;
  human_slot: number;
  players: Player[];
}

export interface AdvanceResponse {
  picks: DraftPick[];
  is_complete: boolean;
  on_the_clock: number | null;
  overall_pick: number | null;
  round: number | null;
}

export interface StandingsRow {
  slot: number;
  wins: number;
  losses: number;
  points_for: number;
}

export type ResultStage = "missed_playoffs" | "lost_round1" | "lost_semis" | "runner_up" | "champion";

export interface OptimalResult {
  roster: string[]; // player_ids, ordered QB/RB/RB/WR/WR/TE/FLEX/FLEX/FLEX/BENCH/BENCH/BENCH
  draft_labels: string[]; // "round.pick" per roster entry, e.g. "1.1", "2.10" -- same order as roster
  lineup: Record<string, string>; // player_id -> slot type (QB/RB/WR/TE/FLEX/BENCH)
  record: { wins: number; losses: number };
  points_for: number;
  made_playoffs: boolean;
  champion: boolean;
  result_stage: ResultStage;
}

export interface SimulateResponse {
  weekly_scores: Record<number, Record<number, number>>;
  standings: StandingsRow[];
  playoff_seeds: number[];
  playoff_results: {
    round1: { "3v6": number[]; "4v5": number[]; winners: { "3v6": number; "4v5": number } };
    semis: { pairs: number[][]; winners: number[] };
    final: { pair: number[]; champion: number };
  };
  result_stage: ResultStage;
  optimal: OptimalResult;
}
