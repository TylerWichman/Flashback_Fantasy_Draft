// In-browser port of the backend engine (backend/app/engine/*.py). The whole
// game is a pure function of (season, human_slot, human_picks), so it runs
// entirely client-side against the static season bundles served from GitHub
// Pages -- no server to cold-start. Every function mirrors its Python
// counterpart step for step (including iteration order and float math), so
// results are identical to what the old FastAPI backend returned.

import { deterministicRng, round2 } from "./pyrandom";
import type {
  AdvanceResponse,
  BoxScoreEntry,
  DraftPick,
  OptimalResult,
  Player,
  Position,
  ResultStage,
  SimulateResponse,
  StandingsRow,
  WindowRow,
} from "../types";

export type StatLine = Record<string, number>;
export type WeeklyStats = Record<string, Record<number, StatLine>>;
export interface SeasonBundle {
  season: number;
  players: Player[]; // JSON insertion order -- matters for ADP tie-breaks
  playersById: Record<string, Player>;
  weeklyStats: WeeklyStats;
}

type SlotType = Position | "FLEX" | "BENCH";
type PosCounts = Partial<Record<Position, number>>;

const POSITIONS: Position[] = ["QB", "RB", "WR", "TE"];
const FLEX_ELIGIBLE = new Set<Position>(["RB", "WR", "TE"]);
export const LEAGUE_SIZE = 10;
const ROSTER_SIZE = 12;
const ROUNDS = ROSTER_SIZE;

// ---------------------------------------------------------------- scoring

// Stat lines are immutable once loaded, and the optimal-lineup search
// rescores the same lines thousands of times -- cache by object identity.
const scoreCache = new WeakMap<StatLine, number>();

export function scoreWeek(s: StatLine | undefined): number {
  if (!s) return 0;
  const cached = scoreCache.get(s);
  if (cached !== undefined) return cached;
  const g = (k: string) => s[k] ?? 0;
  let points = 0;
  points += g("receptions") * 1.0;
  points += g("rushing_yards") / 10.0;
  points += g("receiving_yards") / 10.0;
  points += g("rushing_tds") * 6.0;
  points += g("receiving_tds") * 6.0;
  points += g("passing_yards") / 25.0;
  points += g("passing_tds") * 4.0;
  points -= g("passing_interceptions") * 2.0;
  const fumblesLost = g("rushing_fumbles_lost") + g("receiving_fumbles_lost") + g("sack_fumbles_lost");
  points -= fumblesLost * 2.0;
  const result = round2(points);
  scoreCache.set(s, result);
  return result;
}

// --------------------------------------------------------------- schedule

export function maxWeek(season: number): number {
  return season >= 2021 ? 18 : 17;
}

export function playoffWeeks(season: number): [number, number, number] {
  const mw = maxWeek(season);
  return [mw - 2, mw - 1, mw];
}

export function regularSeasonWeeks(season: number): number[] {
  const po = new Set(playoffWeeks(season));
  const weeks: number[] = [];
  for (let w = 1; w <= maxWeek(season); w++) if (!po.has(w)) weeks.push(w);
  return weeks;
}

function roundRobinRounds(leagueSize = LEAGUE_SIZE): [number, number][][] {
  const teams = Array.from({ length: leagueSize }, (_, i) => i + 1);
  const fixed = teams[0];
  let rotating = teams.slice(1);
  const rounds: [number, number][][] = [];
  for (let r = 0; r < leagueSize - 1; r++) {
    const order = [fixed, ...rotating];
    const half = Math.floor(leagueSize / 2);
    const pairs: [number, number][] = [];
    for (let i = 0; i < half; i++) pairs.push([order[i], order[leagueSize - 1 - i]]);
    rounds.push(pairs);
    rotating = [rotating[rotating.length - 1], ...rotating.slice(0, -1)];
  }
  return rounds;
}

export function generateRegularSeasonSchedule(season: number): Record<number, [number, number][]> {
  const rounds = roundRobinRounds();
  const schedule: Record<number, [number, number][]> = {};
  regularSeasonWeeks(season).forEach((week, i) => {
    schedule[week] = rounds[i % rounds.length];
  });
  return schedule;
}

// ----------------------------------------------------------- roster rules

const DEDICATED_MINIMUMS: Record<Position, number> = { QB: 1, RB: 2, WR: 2, TE: 1 };
const FLEX_POOL_TOTAL = 8;
const WINDOW_SIZE = 5;
const URGENCY_SLACK_THRESHOLD = 2;

const cnt = (c: PosCounts, p: Position) => c[p] ?? 0;

function minRemainingNeeded(c: PosCounts): number {
  const qb = Math.max(0, DEDICATED_MINIMUMS.QB - cnt(c, "QB"));
  const rb = Math.max(0, DEDICATED_MINIMUMS.RB - cnt(c, "RB"));
  const wr = Math.max(0, DEDICATED_MINIMUMS.WR - cnt(c, "WR"));
  const te = Math.max(0, DEDICATED_MINIMUMS.TE - cnt(c, "TE"));
  const flexNeeded = Math.max(0, FLEX_POOL_TOTAL - (cnt(c, "RB") + cnt(c, "WR") + cnt(c, "TE")));
  return qb + Math.max(flexNeeded, rb + wr + te);
}

function isLegalPick(c: PosCounts, remaining: number, cand: Position): boolean {
  const total = POSITIONS.reduce((s, p) => s + cnt(c, p), 0);
  if (total >= ROSTER_SIZE) return false;
  const next = { ...c, [cand]: cnt(c, cand) + 1 };
  return remaining - 1 >= minRemainingNeeded(next);
}

function legalPositions(c: PosCounts, remaining: number): Set<Position> {
  return new Set(POSITIONS.filter((p) => isLegalPick(c, remaining, p)));
}

function urgentPositions(c: PosCounts, remaining: number): Position[] {
  const slack = remaining - minRemainingNeeded(c);
  if (slack > URGENCY_SLACK_THRESHOLD) return [];
  return POSITIONS.filter((p) => cnt(c, p) < DEDICATED_MINIMUMS[p]);
}

const byAdp = (a: Player, b: Player) => a.adp - b.adp; // Array.sort is stable, like Python's

function buildAvailableWindowRows(available: Player[], c: PosCounts, remaining: number): WindowRow[] {
  const legal = legalPositions(c, remaining);
  const legalCandidates = available.filter((p) => legal.has(p.position)).sort(byAdp);
  const shown = new Set<string>();
  const rows: WindowRow[] = [];
  for (const pos of urgentPositions(c, remaining)) {
    if (rows.length >= WINDOW_SIZE) break;
    const best = legalCandidates.find((p) => p.position === pos && !shown.has(p.player_id));
    if (best) {
      rows.push({ player: best, urgent: true });
      shown.add(best.player_id);
    }
  }
  for (const p of legalCandidates) {
    if (rows.length >= WINDOW_SIZE) break;
    if (shown.has(p.player_id)) continue;
    rows.push({ player: p, urgent: false });
    shown.add(p.player_id);
  }
  return rows;
}

// ------------------------------------------------------------------- bots

const BOT_WINDOW_SIZE = 3;

function pickForBot(
  available: Player[],
  c: PosCounts,
  remaining: number,
  season: number,
  humanSlot: number,
  botSlot: number,
  overallPick: number
): Player {
  const legal = legalPositions(c, remaining);
  const candidates = available.filter((p) => legal.has(p.position));
  if (!candidates.length) throw new Error("No legal candidates available — roster construction is broken");
  const window = candidates.sort(byAdp).slice(0, BOT_WINDOW_SIZE);
  const weights = window.map((_, i) => 1.0 / (i + 1));
  const rng = deterministicRng(season, humanSlot, botSlot, overallPick, "standard");
  return rng.weightedChoice(window, weights);
}

// ------------------------------------------------------------------ draft

export class DraftError extends Error {}

function snakeOrder(): number[] {
  const order: number[] = [];
  for (let r = 0; r < ROUNDS; r++) {
    const seq = Array.from({ length: LEAGUE_SIZE }, (_, i) => i + 1);
    if (r % 2 === 1) seq.reverse();
    order.push(...seq);
  }
  return order;
}

interface DraftResult extends AdvanceResponse {
  window: WindowRow[];
}

export function advanceDraft(
  bundle: SeasonBundle,
  humanSlot: number,
  humanPicks: string[],
  pickWindows?: Player[][]
): DraftResult {
  const { season, players, playersById } = bundle;
  const drafted = new Set<string>();
  const posCounts: Record<number, PosCounts> = {};
  const picksMade: Record<number, number> = {};
  for (let s = 1; s <= LEAGUE_SIZE; s++) {
    posCounts[s] = {};
    picksMade[s] = 0;
  }
  const picks: DraftPick[] = [];
  let cursor = 0;

  const order = snakeOrder();
  for (let i = 0; i < order.length; i++) {
    const overallPick = i + 1;
    const slot = order[i];
    const round = Math.floor((overallPick - 1) / LEAGUE_SIZE) + 1;
    const remaining = ROUNDS - picksMade[slot];
    const available = players.filter((p) => !drafted.has(p.player_id));

    let player: Player;
    let isHuman: boolean;
    if (slot === humanSlot) {
      if (cursor >= humanPicks.length) {
        return {
          picks,
          is_complete: false,
          on_the_clock: humanSlot,
          overall_pick: overallPick,
          round,
          window: buildAvailableWindowRows(available, posCounts[slot], remaining),
        };
      }
      if (pickWindows) {
        pickWindows.push(buildAvailableWindowRows(available, posCounts[slot], remaining).map((r) => r.player));
      }
      const pid = humanPicks[cursor++];
      if (drafted.has(pid)) throw new DraftError(`Player ${pid} already drafted`);
      const p = playersById[pid];
      if (!p) throw new DraftError(`Unknown player_id ${pid}`);
      player = p;
      isHuman = true;
    } else {
      player = pickForBot(available, posCounts[slot], remaining, season, humanSlot, slot, overallPick);
      isHuman = false;
    }

    drafted.add(player.player_id);
    posCounts[slot][player.position] = cnt(posCounts[slot], player.position) + 1;
    picksMade[slot] += 1;
    picks.push({ slot, round, overall_pick: overallPick, player_id: player.player_id, is_human: isHuman });
  }

  return { picks, is_complete: true, on_the_clock: null, overall_pick: null, round: null, window: [] };
}

// ------------------------------------------------------------- simulation

type Lineup = Map<string, SlotType>; // insertion order matters, like the Python dict

const DEDICATED_ORDER: Position[] = ["QB", "RB", "RB", "WR", "WR", "TE"];

function assignStartingLineup(draftOrder: string[], byId: Record<string, Player>): Lineup {
  const assignment: Lineup = new Map();
  const remaining = [...draftOrder];
  for (const pos of DEDICATED_ORDER) {
    const idx = remaining.findIndex((pid) => byId[pid].position === pos);
    if (idx >= 0) {
      assignment.set(remaining[idx], pos);
      remaining.splice(idx, 1);
    }
  }
  let flexNeeded = 3;
  for (const pid of [...remaining]) {
    if (flexNeeded === 0) break;
    if (FLEX_ELIGIBLE.has(byId[pid].position)) {
      assignment.set(pid, "FLEX");
      remaining.splice(remaining.indexOf(pid), 1);
      flexNeeded--;
    }
  }
  for (const pid of remaining) assignment.set(pid, "BENCH");
  return assignment;
}

function scoreTeamWeek(
  lineup: Lineup,
  week: number,
  stats: WeeklyStats,
  byId: Record<string, Player>
): [number, BoxScoreEntry[]] {
  const starters: string[] = [];
  const bench: string[] = [];
  for (const [pid, slot] of lineup) (slot === "BENCH" ? bench : starters).push(pid);
  const played = (pid: string) => stats[pid]?.[week] !== undefined;
  const usedSubs = new Set<string>();
  let total = 0;
  const box: BoxScoreEntry[] = [];

  for (const pid of starters) {
    const slot = lineup.get(pid)!;
    if (played(pid)) {
      const pts = scoreWeek(stats[pid][week]);
      box.push({ player_id: pid, slot, points: pts, subbed: false });
      total += pts;
      continue;
    }
    const eligible = slot === "FLEX" ? FLEX_ELIGIBLE : new Set([slot as Position]);
    const sub = bench.find((c) => !usedSubs.has(c) && eligible.has(byId[c].position) && played(c));
    if (sub !== undefined) {
      usedSubs.add(sub);
      const pts = scoreWeek(stats[sub][week]);
      box.push({ player_id: sub, slot, points: pts, subbed: true, replaced: pid });
      total += pts;
    } else {
      box.push({ player_id: pid, slot, points: 0, subbed: false, dnp: true });
    }
  }
  return [round2(total), box];
}

interface SeasonSim {
  weekly_scores: Record<number, Record<number, number>>;
  box_scores: Record<number, Record<number, BoxScoreEntry[]>>;
  standings: StandingsRow[];
  playoff_seeds: number[];
  playoff_results: SimulateResponse["playoff_results"];
  lineups: Record<number, Record<string, string>>;
}

function simulateSeason(bundle: SeasonBundle, rosters: Record<number, string[]>): SeasonSim {
  const { season, weeklyStats: stats, playersById: byId } = bundle;
  const slots = Object.keys(rosters).map(Number);
  const lineups: Record<number, Lineup> = {};
  for (const s of slots) lineups[s] = assignStartingLineup(rosters[s], byId);

  const weekly: Record<number, Record<number, number>> = {};
  const boxes: Record<number, Record<number, BoxScoreEntry[]>> = {};
  for (let week = 1; week <= maxWeek(season); week++) {
    weekly[week] = {};
    boxes[week] = {};
    for (const s of slots) {
      const [pts, box] = scoreTeamWeek(lineups[s], week, stats, byId);
      weekly[week][s] = pts;
      boxes[week][s] = box;
    }
  }

  const record: Record<number, { wins: number; losses: number; points_for: number }> = {};
  for (const s of slots) record[s] = { wins: 0, losses: 0, points_for: 0 };
  const reg = generateRegularSeasonSchedule(season);
  for (const week of regularSeasonWeeks(season)) {
    for (const [a, b] of reg[week]) {
      const sa = weekly[week][a];
      const sb = weekly[week][b];
      record[a].points_for += sa;
      record[b].points_for += sb;
      if (sa > sb) {
        record[a].wins++;
        record[b].losses++;
      } else if (sb > sa) {
        record[b].wins++;
        record[a].losses++;
      }
    }
  }

  const standings = slots
    .map((slot) => ({ slot, ...record[slot] }))
    .sort((x, y) => y.wins - x.wins || y.points_for - x.points_for);
  const seeds = standings.slice(0, 6).map((r) => r.slot);

  const po = playoffWeeks(season);
  const win = (week: number, a: number, b: number) => (weekly[week][a] > weekly[week][b] ? a : b);
  const r1: [number, number][] = [
    [seeds[2], seeds[5]],
    [seeds[3], seeds[4]],
  ];
  const w36 = win(po[0], ...r1[0]);
  const w45 = win(po[0], ...r1[1]);
  const semiPairs: [number, number][] = [
    [seeds[0], w45],
    [seeds[1], w36],
  ];
  const semiWinners = semiPairs.map(([a, b]) => win(po[1], a, b));
  const [fa, fb] = semiWinners;
  const champion = win(po[2], fa, fb);

  const lineupsOut: Record<number, Record<string, string>> = {};
  for (const s of slots) lineupsOut[s] = Object.fromEntries(lineups[s]);

  return {
    weekly_scores: weekly,
    box_scores: boxes,
    standings,
    playoff_seeds: seeds,
    playoff_results: {
      round1: { "3v6": r1[0], "4v5": r1[1], winners: { "3v6": w36, "4v5": w45 } },
      semis: { pairs: semiPairs, winners: semiWinners },
      final: { pair: [fa, fb], champion },
    },
    lineups: lineupsOut,
  };
}

function playoffOutcome(slot: number, seeds: number[], pr: SimulateResponse["playoff_results"]): ResultStage {
  if (!seeds.includes(slot)) return "missed_playoffs";
  if (slot === pr.final.champion) return "champion";
  if (pr.final.pair.includes(slot)) return "runner_up";
  if (pr.semis.pairs.some((p) => p.includes(slot))) return "lost_semis";
  return "lost_round1";
}

// ---------------------------------------------------------------- optimal

const ROSTER_TEMPLATE: [string, Set<Position> | null][] = [
  ["QB", new Set<Position>(["QB"])],
  ["RB", new Set<Position>(["RB"])],
  ["RB", new Set<Position>(["RB"])],
  ["WR", new Set<Position>(["WR"])],
  ["WR", new Set<Position>(["WR"])],
  ["TE", new Set<Position>(["TE"])],
  ["FLEX", FLEX_ELIGIBLE],
  ["FLEX", FLEX_ELIGIBLE],
  ["FLEX", FLEX_ELIGIBLE],
  ["BENCH", null],
  ["BENCH", null],
  ["BENCH", null],
];

function seasonPoints(pid: string, stats: WeeklyStats): number {
  let total = 0;
  for (const line of Object.values(stats[pid] ?? {})) total += scoreWeek(line);
  return round2(total);
}

interface Edge {
  to: number;
  cap: number;
  cost: number;
  flow: number;
}

class MinCostFlow {
  graph: number[][];
  edges: Edge[] = [];
  constructor(private n: number) {
    this.graph = Array.from({ length: n }, () => []);
  }
  addEdge(u: number, v: number, cap: number, cost: number) {
    this.graph[u].push(this.edges.length);
    this.edges.push({ to: v, cap, cost, flow: 0 });
    this.graph[v].push(this.edges.length);
    this.edges.push({ to: u, cap: 0, cost: -cost, flow: 0 });
  }
  minCostFlow(s: number, t: number, maxFlow: number): number {
    let sent = 0;
    while (sent < maxFlow) {
      const dist = new Array<number>(this.n).fill(Infinity);
      const inQueue = new Array<boolean>(this.n).fill(false);
      const prev = new Array<number>(this.n).fill(-1);
      dist[s] = 0;
      const queue = [s];
      inQueue[s] = true;
      while (queue.length) {
        const u = queue.shift()!;
        inQueue[u] = false;
        for (const eid of this.graph[u]) {
          const e = this.edges[eid];
          if (e.cap - e.flow <= 0) continue;
          const nd = dist[u] + e.cost;
          if (nd < dist[e.to] - 1e-9) {
            dist[e.to] = nd;
            prev[e.to] = eid;
            if (!inQueue[e.to]) {
              queue.push(e.to);
              inQueue[e.to] = true;
            }
          }
        }
      }
      if (dist[t] === Infinity) break;
      let push = maxFlow - sent;
      for (let v = t; v !== s; v = this.edges[prev[v] ^ 1].to) {
        const e = this.edges[prev[v]];
        push = Math.min(push, e.cap - e.flow);
      }
      for (let v = t; v !== s; v = this.edges[prev[v] ^ 1].to) {
        this.edges[prev[v]].flow += push;
        this.edges[prev[v] ^ 1].flow -= push;
      }
      sent += push;
    }
    return sent;
  }
}

function computeOptimalRoster(pickWindows: Player[][], stats: WeeklyStats): [string[], Record<string, number>] {
  const nPicks = pickWindows.length;
  const nSlots = ROSTER_TEMPLATE.length;
  const distinct = new Map<string, Player>();
  for (const w of pickWindows) for (const p of w) distinct.set(p.player_id, p);
  const ids = [...distinct.keys()];
  const index = new Map(ids.map((pid, i) => [pid, i]));
  const values = new Map(ids.map((pid) => [pid, seasonPoints(pid, stats)]));

  const PICK_BASE = 1;
  const PLAYER_BASE = PICK_BASE + nPicks;
  const SLOT_BASE = PLAYER_BASE + 2 * ids.length;
  const SINK = SLOT_BASE + nSlots;
  const mcmf = new MinCostFlow(SINK + 1);

  for (let i = 0; i < nPicks; i++) mcmf.addEdge(0, PICK_BASE + i, 1, 0);
  for (const [, idx] of index) mcmf.addEdge(PLAYER_BASE + 2 * idx, PLAYER_BASE + 2 * idx + 1, 1, 0);
  pickWindows.forEach((w, i) => {
    for (const p of w) mcmf.addEdge(PICK_BASE + i, PLAYER_BASE + 2 * index.get(p.player_id)!, 1, 0);
  });
  const BENCH_TIEBREAK_WEIGHT = 1e-6;
  ROSTER_TEMPLATE.forEach(([slotType, eligible], si) => {
    const slotNode = SLOT_BASE + si;
    mcmf.addEdge(slotNode, SINK, 1, 0);
    const weight = slotType === "BENCH" ? BENCH_TIEBREAK_WEIGHT : 1.0;
    for (const [pid, idx] of index) {
      if (eligible === null || eligible.has(distinct.get(pid)!.position)) {
        mcmf.addEdge(PLAYER_BASE + 2 * idx + 1, slotNode, 1, -values.get(pid)! * weight);
      }
    }
  });

  mcmf.minCostFlow(0, SINK, Math.min(nPicks, nSlots));

  const roster: (string | null)[] = new Array(nSlots).fill(null);
  for (let si = 0; si < nSlots; si++) {
    for (const eid of mcmf.graph[SLOT_BASE + si]) {
      const e = mcmf.edges[eid];
      if (e.cap === 0 && e.flow < 0) {
        roster[si] = ids[Math.floor((e.to - PLAYER_BASE - 1) / 2)];
        break;
      }
    }
  }
  const draftRound: Record<string, number> = {};
  for (let i = 0; i < nPicks; i++) {
    for (const eid of mcmf.graph[PICK_BASE + i]) {
      const e = mcmf.edges[eid];
      if (e.cap === 1 && e.flow > 0) {
        draftRound[ids[Math.floor((e.to - PLAYER_BASE) / 2)]] = i + 1;
        break;
      }
    }
  }
  return [roster.filter((p): p is string => p !== null), draftRound];
}

function* combinations<T>(arr: T[], k: number, start = 0, acc: T[] = []): Generator<T[]> {
  if (acc.length === k) {
    yield [...acc];
    return;
  }
  for (let i = start; i < arr.length; i++) {
    acc.push(arr[i]);
    yield* combinations(arr, k, i + 1, acc);
    acc.pop();
  }
}

function refineForTruePoints(roster: string[], bundle: SeasonBundle): string[] {
  const byId = bundle.playersById;
  const byPos: Partial<Record<Position, string[]>> = {};
  for (const pid of roster) (byPos[byId[pid].position] ??= []).push(pid);
  const qbs = byPos.QB ?? [];
  const rbs = byPos.RB ?? [];
  const wrs = byPos.WR ?? [];
  const tes = byPos.TE ?? [];
  if (qbs.length < 1 || rbs.length < 2 || wrs.length < 2 || tes.length < 1) return roster;

  const weeks = regularSeasonWeeks(bundle.season);
  const truePoints = (order: string[]) => {
    const lineup = assignStartingLineup(order, byId);
    let total = 0;
    for (const w of weeks) total += scoreTeamWeek(lineup, w, bundle.weeklyStats, byId)[0];
    return total;
  };

  let bestPoints = -1;
  let bestOrder = roster;
  for (const qb of qbs) {
    for (const rbPair of combinations(rbs, 2)) {
      const remRb = rbs.filter((r) => !rbPair.includes(r));
      for (const wrPair of combinations(wrs, 2)) {
        const remWr = wrs.filter((w) => !wrPair.includes(w));
        for (const te of tes) {
          const flexPool = [...remRb, ...remWr, ...tes.filter((t) => t !== te)];
          if (flexPool.length < 3) continue;
          for (const trio of combinations(flexPool, 3)) {
            const starters = new Set([qb, ...rbPair, ...wrPair, te, ...trio]);
            const order = [qb, ...rbPair, ...wrPair, te, ...trio, ...roster.filter((p) => !starters.has(p))];
            const pts = truePoints(order);
            if (pts > bestPoints) {
              bestPoints = pts;
              bestOrder = order;
            }
          }
        }
      }
    }
  }
  return bestOrder;
}

// ------------------------------------------------------- top-level "API"

export function simulate(bundle: SeasonBundle, humanSlot: number, humanPicks: string[]): SimulateResponse {
  const result = advanceDraft(bundle, humanSlot, humanPicks);
  if (!result.is_complete) throw new DraftError("Draft is not complete yet");

  const rosters: Record<number, string[]> = {};
  for (let s = 1; s <= LEAGUE_SIZE; s++) rosters[s] = [];
  for (const p of result.picks) rosters[p.slot].push(p.player_id);

  const sim = simulateSeason(bundle, rosters);
  const resultStage = playoffOutcome(humanSlot, sim.playoff_seeds, sim.playoff_results);

  const pickWindows: Player[][] = [];
  advanceDraft(bundle, humanSlot, humanPicks, pickWindows);
  const [rawOptimal, draftRound] = computeOptimalRoster(pickWindows, bundle.weeklyStats);
  const optimalPicks = refineForTruePoints(rawOptimal, bundle);
  const optSim = simulateSeason(bundle, { ...rosters, [humanSlot]: optimalPicks });
  const optStanding = optSim.standings.find((s) => s.slot === humanSlot)!;

  const humanPickByRound: Record<number, number> = {};
  for (const p of result.picks) if (p.is_human) humanPickByRound[p.round] = p.overall_pick;

  const optimal: OptimalResult = {
    roster: optimalPicks,
    replaces: optimalPicks.map((pid) => ({
      round: draftRound[pid],
      overall_pick: humanPickByRound[draftRound[pid]],
    })),
    lineup: optSim.lineups[humanSlot],
    record: { wins: optStanding.wins, losses: optStanding.losses },
    points_for: optStanding.points_for,
    made_playoffs: optSim.playoff_seeds.includes(humanSlot),
    champion: optSim.playoff_results.final.champion === humanSlot,
    result_stage: playoffOutcome(humanSlot, optSim.playoff_seeds, optSim.playoff_results),
  };

  return { ...sim, result_stage: resultStage, optimal } as SimulateResponse;
}

// Port of app/daily.todays_puzzle. Uses the UTC date, as the Render server did.
export function todaysPuzzle(seasons: number[], today = new Date()) {
  const date = today.toISOString().slice(0, 10);
  const human_slot = deterministicRng(date, "daily_slot").randint(1, LEAGUE_SIZE);
  const season = deterministicRng(date, "daily_season").choice(seasons);
  return { date, season, human_slot };
}
