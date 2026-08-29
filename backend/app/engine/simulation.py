"""Season simulation: locks starting lineups from draft order, replays every
week using real historical stat lines, applies bench auto-sub only on true
DNP weeks, and resolves standings + a fixed 3-round playoff bracket.

DNP detection (SPEC.md Section 5/9): a player is treated as having played a
given week if a stat-line row exists for them that week; otherwise they are
DNP (injury/inactive/bye) and eligible for auto-sub. Validated in the data
spike against Saquon Barkley's 2020 season-ending injury (zero rows for the
weeks he actually missed) and against known zero-target special-teamers
(who still have a row, so a real "played but did nothing" week is never
mistaken for a DNP).
"""

from app.models import (
    FLEX_ELIGIBLE,
    LEAGUE_SIZE,
    Player,
    Position,
    SlotType,
    STARTING_SLOTS,
)
from app.engine.scoring import score_week
from app.engine.schedule import (
    generate_regular_season_schedule,
    playoff_bracket,
    playoff_weeks,
    regular_season_weeks,
)

DEDICATED_ORDER = [SlotType.QB, SlotType.RB, SlotType.RB, SlotType.WR, SlotType.WR, SlotType.TE]


def assign_starting_lineup(draft_order: list[str], players_by_id: dict[str, Player]) -> dict[str, SlotType]:
    """draft_order: player_ids in the order this team drafted them. Earlier
    picks fill dedicated slots first, then FLEX, then bench — matches
    draft-and-hold: your early picks are your starters."""
    assignment: dict[str, SlotType] = {}
    remaining = list(draft_order)

    for slot_type in DEDICATED_ORDER:
        pos = Position(slot_type.value)
        for pid in remaining:
            if players_by_id[pid].position == pos:
                assignment[pid] = slot_type
                remaining.remove(pid)
                break

    flex_needed = 3
    for pid in list(remaining):
        if flex_needed == 0:
            break
        if players_by_id[pid].position in FLEX_ELIGIBLE:
            assignment[pid] = SlotType.FLEX
            remaining.remove(pid)
            flex_needed -= 1

    for pid in remaining:
        assignment[pid] = SlotType.BENCH

    return assignment


def _played(player_id: str, week: int, weekly_stats: dict[str, dict[int, dict]]) -> bool:
    return week in weekly_stats.get(player_id, {})


def score_team_week(
    lineup: dict[str, SlotType],
    week: int,
    weekly_stats: dict[str, dict[int, dict]],
    players_by_id: dict[str, Player],
) -> tuple[float, list[dict]]:
    starters = [pid for pid, slot in lineup.items() if slot != SlotType.BENCH]
    bench = [pid for pid, slot in lineup.items() if slot == SlotType.BENCH]
    used_subs: set[str] = set()

    total = 0.0
    box: list[dict] = []

    for pid in starters:
        slot_type = lineup[pid]
        if _played(pid, week, weekly_stats):
            pts = score_week(weekly_stats[pid][week])
            box.append({"player_id": pid, "slot": slot_type.value, "points": pts, "subbed": False})
            total += pts
            continue

        # DNP -> auto-sub from bench, matching position eligibility for this slot.
        eligible_positions = (
            FLEX_ELIGIBLE if slot_type == SlotType.FLEX else {Position(slot_type.value)}
        )
        sub_id = None
        for cand in bench:
            if cand in used_subs:
                continue
            if players_by_id[cand].position not in eligible_positions:
                continue
            if not _played(cand, week, weekly_stats):
                continue
            sub_id = cand
            break

        if sub_id is not None:
            used_subs.add(sub_id)
            pts = score_week(weekly_stats[sub_id][week])
            box.append(
                {"player_id": sub_id, "slot": slot_type.value, "points": pts, "subbed": True, "replaced": pid}
            )
            total += pts
        else:
            box.append({"player_id": pid, "slot": slot_type.value, "points": 0.0, "subbed": False, "dnp": True})

    return round(total, 2), box


def simulate_season(
    season: int,
    rosters: dict[int, list[str]],  # draft_slot -> player_ids in draft order
    weekly_stats: dict[str, dict[int, dict]],
    players_by_id: dict[str, Player],
) -> dict:
    lineups = {slot: assign_starting_lineup(order, players_by_id) for slot, order in rosters.items()}

    weekly_scores: dict[int, dict[int, float]] = {}
    box_scores: dict[int, dict[int, list[dict]]] = {}
    all_weeks = list(range(1, max(regular_season_weeks(season) + playoff_weeks(season)) + 1))

    for week in all_weeks:
        weekly_scores[week] = {}
        box_scores[week] = {}
        for slot, lineup in lineups.items():
            pts, box = score_team_week(lineup, week, weekly_stats, players_by_id)
            weekly_scores[week][slot] = pts
            box_scores[week][slot] = box

    reg_schedule = generate_regular_season_schedule(season)
    record: dict[int, dict[str, float]] = {s: {"wins": 0, "losses": 0, "points_for": 0.0} for s in rosters}

    for week, matchups in reg_schedule.items():
        for a, b in matchups:
            sa, sb = weekly_scores[week][a], weekly_scores[week][b]
            record[a]["points_for"] += sa
            record[b]["points_for"] += sb
            if sa > sb:
                record[a]["wins"] += 1
                record[b]["losses"] += 1
            elif sb > sa:
                record[b]["wins"] += 1
                record[a]["losses"] += 1
            else:
                pass  # tie: no win/loss awarded, matches most standard fantasy platforms

    standings = sorted(
        record.items(), key=lambda kv: (kv[1]["wins"], kv[1]["points_for"]), reverse=True
    )
    seeds = [slot for slot, _ in standings[:6]]

    po_weeks = playoff_weeks(season)
    bracket = playoff_bracket(seeds)
    r1 = bracket["round1"]
    r1_winners = []
    for a, b in r1:
        w = a if weekly_scores[po_weeks[0]][a] > weekly_scores[po_weeks[0]][b] else b
        r1_winners.append(w)
    w36, w45 = r1_winners  # winner of 3v6, winner of 4v5
    seed1, seed2 = bracket["byes"]

    semi_pairs = [(seed1, w45), (seed2, w36)]
    semi_winners = []
    for a, b in semi_pairs:
        w = a if weekly_scores[po_weeks[1]][a] > weekly_scores[po_weeks[1]][b] else b
        semi_winners.append(w)

    fa, fb = semi_winners
    champion = fa if weekly_scores[po_weeks[2]][fa] > weekly_scores[po_weeks[2]][fb] else fb

    playoff_results = {
        "round1": {"3v6": r1[0], "4v5": r1[1], "winners": {"3v6": w36, "4v5": w45}},
        "semis": {"pairs": semi_pairs, "winners": semi_winners},
        "final": {"pair": (fa, fb), "champion": champion},
    }

    return {
        "weekly_scores": weekly_scores,
        "box_scores": box_scores,
        "standings": [
            {"slot": slot, **stats} for slot, stats in standings
        ],
        "playoff_seeds": seeds,
        "playoff_results": playoff_results,
        "lineups": {slot: {pid: st.value for pid, st in lu.items()} for slot, lu in lineups.items()},
    }


def playoff_outcome(slot: int, seeds: list[int], playoff_results: dict) -> str:
    """Where a team's season ended: "missed_playoffs", "lost_round1",
    "lost_semis", "runner_up", or "champion" -- lets result text be exact
    about which round a team went out in, rather than just made/missed."""
    if slot not in seeds:
        return "missed_playoffs"
    if slot == playoff_results["final"]["champion"]:
        return "champion"
    if slot in playoff_results["final"]["pair"]:
        return "runner_up"
    if any(slot in pair for pair in playoff_results["semis"]["pairs"]):
        return "lost_semis"
    return "lost_round1"
