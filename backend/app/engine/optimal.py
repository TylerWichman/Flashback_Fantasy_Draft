""""Optimal roster" reveal: given the exact 5-player window the human was
actually shown at each of their real picks (see roster_rules.
build_available_window -- same legal-only, top-ADP, urgency-pinned window
DraftBoard.tsx renders, not the full remaining board), what's the best
legal roster they could have drafted instead -- and what result would it
have gotten?

Bot picks are a pure function of the running draft history (see bots.py's
`deterministic_rng`), so they are held fixed exactly as they actually
happened; only the human's own choices are replayed hypothetically. Note
that because each window is only the top-ADP legal 5 (not "everyone still
undrafted"), a player passed over at pick i can re-enter a later window at
pick i+1 if the field ahead of them thins out -- windows are NOT nested the
way the full remaining-pool snapshots would be. The min-cost-flow
formulation below doesn't rely on any such nesting, though: it's a general
bipartite matching between the 12 pick-windows and the 12 roster-slot
templates (1 QB, 2 RB, 2 WR, 1 TE, 3 FLEX, 3 BENCH), where a player can only
be assigned to a pick-window they actually appeared in and a roster slot
their position is eligible for. Solved here with a small min-cost max-flow
(successive shortest augmenting paths).
"""

from dataclasses import dataclass
from itertools import combinations

from app.models import FLEX_ELIGIBLE, Player, Position
from app.engine.scoring import score_week
from app.engine.schedule import regular_season_weeks
from app.engine.simulation import assign_starting_lineup, score_team_week

ROSTER_TEMPLATE: list[tuple[str, set[Position] | None]] = (
    [("QB", {Position.QB})]
    + [("RB", {Position.RB})] * 2
    + [("WR", {Position.WR})] * 2
    + [("TE", {Position.TE})]
    + [("FLEX", FLEX_ELIGIBLE)] * 3
    + [("BENCH", None)] * 3  # None = any position
)


def season_points(player_id: str, weekly_stats: dict[str, dict[int, dict]]) -> float:
    weeks = weekly_stats.get(player_id, {})
    return round(sum(score_week(line) for line in weeks.values()), 2)


@dataclass
class _Edge:
    to: int
    cap: int
    cost: float
    flow: int = 0


class _MinCostFlow:
    """Bare-bones min-cost max-flow via successive shortest augmenting
    paths (Bellman-Ford/SPFA, since edge costs here are negative)."""

    def __init__(self, n: int):
        self.n = n
        self.graph: list[list[int]] = [[] for _ in range(n)]
        self.edges: list[_Edge] = []

    def add_edge(self, u: int, v: int, cap: int, cost: float) -> None:
        self.graph[u].append(len(self.edges))
        self.edges.append(_Edge(v, cap, cost))
        self.graph[v].append(len(self.edges))
        self.edges.append(_Edge(u, 0, -cost))

    def min_cost_flow(self, s: int, t: int, max_flow: int) -> int:
        flow_sent = 0
        while flow_sent < max_flow:
            dist = [float("inf")] * self.n
            in_queue = [False] * self.n
            prev_edge = [-1] * self.n
            dist[s] = 0.0
            queue = [s]
            in_queue[s] = True
            while queue:
                u = queue.pop(0)
                in_queue[u] = False
                for eid in self.graph[u]:
                    e = self.edges[eid]
                    if e.cap - e.flow <= 0:
                        continue
                    nd = dist[u] + e.cost
                    if nd < dist[e.to] - 1e-9:
                        dist[e.to] = nd
                        prev_edge[e.to] = eid
                        if not in_queue[e.to]:
                            queue.append(e.to)
                            in_queue[e.to] = True

            if dist[t] == float("inf"):
                break  # no more augmenting paths -- fewer than max_flow units feasible

            # bottleneck along the path (always 1 here, but general just in case)
            push = max_flow - flow_sent
            v = t
            while v != s:
                eid = prev_edge[v]
                push = min(push, self.edges[eid].cap - self.edges[eid].flow)
                v = self.edges[eid ^ 1].to
            v = t
            while v != s:
                eid = prev_edge[v]
                self.edges[eid].flow += push
                self.edges[eid ^ 1].flow -= push
                v = self.edges[eid ^ 1].to
            flow_sent += push

        return flow_sent


def compute_optimal_roster(
    pick_windows: list[list[Player]],
    weekly_stats: dict[str, dict[int, dict]],
) -> tuple[list[str], dict[str, int]]:
    """pick_windows[i] = players available at the human's (i+1)-th pick.
    Returns (roster, draft_round):
    - roster: the optimal 12 player_ids, ordered to match ROSTER_TEMPLATE
      (dedicated slots, then FLEX, then BENCH) so it can be fed straight
      into simulate_season's draft-order-based lineup assignment.
    - draft_round: player_id -> the round (1-indexed) the flow solution
      actually drew them from, i.e. which of the human's real turns you'd
      have needed to take them on -- since pick_windows[i] corresponds
      1:1 with round i+1 (the human picks exactly once per round)."""
    n_picks = len(pick_windows)
    n_slots = len(ROSTER_TEMPLATE)

    distinct_players: dict[str, Player] = {}
    for window in pick_windows:
        for p in window:
            distinct_players[p.player_id] = p
    player_ids = list(distinct_players.keys())
    player_index = {pid: i for i, pid in enumerate(player_ids)}
    values = {pid: season_points(pid, weekly_stats) for pid in player_ids}

    # Node layout: 0 = source, [1..n_picks] = pick-window nodes,
    # then one (in, out) pair per distinct player, then n_slots roster-slot
    # nodes, then sink.
    PICK_BASE = 1
    PLAYER_BASE = PICK_BASE + n_picks
    SLOT_BASE = PLAYER_BASE + 2 * len(player_ids)
    SINK = SLOT_BASE + n_slots
    n_nodes = SINK + 1

    mcmf = _MinCostFlow(n_nodes)
    source = 0

    for i in range(n_picks):
        mcmf.add_edge(source, PICK_BASE + i, 1, 0.0)

    for pid, idx in player_index.items():
        p_in, p_out = PLAYER_BASE + 2 * idx, PLAYER_BASE + 2 * idx + 1
        mcmf.add_edge(p_in, p_out, 1, 0.0)

    for i, window in enumerate(pick_windows):
        for p in window:
            idx = player_index[p.player_id]
            mcmf.add_edge(PICK_BASE + i, PLAYER_BASE + 2 * idx, 1, 0.0)

    # Value is credited on the player->slot edge, not the player's own edge,
    # and only for STARTING slots -- bench points never actually count
    # toward the simulated result (short of a rare DNP substitution), so a
    # bench assignment must not earn the same credit as a starting one, or
    # the solver is indifferent between "the better player starts" and "the
    # better player rides the bench" as long as both end up rostered
    # somehow. Bench edges get a tiny fraction of the value instead, purely
    # as a tiebreaker so leftover bench depth still favors the stronger
    # players once every starting slot is already optimally filled -- too
    # small to ever outweigh an actual starting-slot placement.
    BENCH_TIEBREAK_WEIGHT = 1e-6
    for slot_i, (slot_type, eligible) in enumerate(ROSTER_TEMPLATE):
        slot_node = SLOT_BASE + slot_i
        mcmf.add_edge(slot_node, SINK, 1, 0.0)
        is_bench = slot_type == "BENCH"
        for pid, idx in player_index.items():
            if eligible is None or distinct_players[pid].position in eligible:
                p_out = PLAYER_BASE + 2 * idx + 1
                weight = BENCH_TIEBREAK_WEIGHT if is_bench else 1.0
                mcmf.add_edge(p_out, slot_node, 1, -values[pid] * weight)

    target_flow = min(n_picks, n_slots)
    mcmf.min_cost_flow(source, SINK, target_flow)

    # Decode: for each roster slot (in template order), find which player's
    # edge carries flow into it -- visible as a used reverse edge (cap 0,
    # negative flow) among slot_node's incident edges.
    roster: list[str | None] = [None] * n_slots
    for slot_i, (_, eligible) in enumerate(ROSTER_TEMPLATE):
        slot_node = SLOT_BASE + slot_i
        for eid in mcmf.graph[slot_node]:
            e = mcmf.edges[eid]
            # reverse edge (slot_node -> player_out) carries -flow when the
            # forward (player_out -> slot_node) edge is saturated
            if e.cap == 0 and e.flow < 0:
                p_out = e.to
                idx = (p_out - PLAYER_BASE - 1) // 2
                roster[slot_i] = player_ids[idx]
                break

    # Decode which round (pick-window) each chosen player actually came
    # from: for each pick-window node, find the forward edge carrying flow
    # into a player's "in" node.
    draft_round: dict[str, int] = {}
    for i in range(n_picks):
        pick_node = PICK_BASE + i
        for eid in mcmf.graph[pick_node]:
            e = mcmf.edges[eid]
            if e.cap == 1 and e.flow > 0:
                player_in = e.to
                idx = (player_in - PLAYER_BASE) // 2
                draft_round[player_ids[idx]] = i + 1
                break

    return [pid for pid in roster if pid is not None], draft_round


def _true_regular_season_points(
    draft_order: list[str],
    season: int,
    weekly_stats: dict[str, dict[int, dict]],
    players_by_id: dict[str, Player],
) -> float:
    lineup = assign_starting_lineup(draft_order, players_by_id)
    total = 0.0
    for week in regular_season_weeks(season):
        pts, _ = score_team_week(lineup, week, weekly_stats, players_by_id)
        total += pts
    return total


def refine_for_true_points(
    roster: list[str],
    season: int,
    weekly_stats: dict[str, dict[int, dict]],
    players_by_id: dict[str, Player],
) -> list[str]:
    """compute_optimal_roster picks the 12-player SET using each player's
    own raw season point total as a value proxy -- cheap, but only a proxy,
    since a bench player's points essentially never count for real (only a
    rare bye/DNP substitution ever cashes them in). This function replaces
    that approximation with the real thing for the one part it actually
    matters: given that same fixed set of 12 players, it brute-forces every
    legal starter/bench arrangement and *actually* re-runs the week-by-week
    simulation for each one -- same bench-auto-sub-on-real-DNP logic real
    games use (assign_starting_lineup + score_team_week) -- to find the
    arrangement that truly maximizes regular-season points, not an
    approximation of it. The 12-player set itself is untouched; only who
    starts vs. sits changes.

    The search space is small enough to brute-force outright: with only 4
    positions and a 12-player roster, the number of legal partitions
    (which QB/2 RB/2 WR/TE start, which 3 of the rest fill FLEX) is at most
    a few thousand even in a skewed-position roster, and each evaluation is
    cheap (a regular season is ~13-17 weeks of simple lookups)."""
    by_pos: dict[Position, list[str]] = {}
    for pid in roster:
        by_pos.setdefault(players_by_id[pid].position, []).append(pid)

    qbs = by_pos.get(Position.QB, [])
    rbs = by_pos.get(Position.RB, [])
    wrs = by_pos.get(Position.WR, [])
    tes = by_pos.get(Position.TE, [])
    if len(qbs) < 1 or len(rbs) < 2 or len(wrs) < 2 or len(tes) < 1:
        return roster  # shouldn't happen given upstream legality; don't crash if it somehow does

    best_points = -1.0
    best_order = roster

    for qb in qbs:
        for rb_pair in combinations(rbs, 2):
            remaining_rb = [r for r in rbs if r not in rb_pair]
            for wr_pair in combinations(wrs, 2):
                remaining_wr = [w for w in wrs if w not in wr_pair]
                for te in tes:
                    remaining_te = [t for t in tes if t != te]
                    flex_pool = remaining_rb + remaining_wr + remaining_te
                    if len(flex_pool) < 3:
                        continue
                    for flex_trio in combinations(flex_pool, 3):
                        starters = {qb, *rb_pair, *wr_pair, te, *flex_trio}
                        bench = [pid for pid in roster if pid not in starters]
                        draft_order = [qb, *rb_pair, *wr_pair, te, *flex_trio, *bench]
                        points = _true_regular_season_points(draft_order, season, weekly_stats, players_by_id)
                        if points > best_points:
                            best_points = points
                            best_order = draft_order

    return best_order
