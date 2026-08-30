from conftest import make_player

from app.data_access import load_season_bundle
from app.engine.draft_engine import advance_draft
from app.engine.optimal import (
    compute_optimal_roster,
    refine_for_true_points,
    season_points,
)
from app.engine.roster_rules import DEDICATED_MINIMUMS, FLEX_POOL_TOTAL, build_available_window
from app.engine.schedule import regular_season_weeks
from app.engine.simulation import assign_starting_lineup, score_team_week
from app.models import Position, SlotType

SEASON = 2019


def _greedy_human_picks(season: int, human_slot: int, players_by_id: dict) -> list[str]:
    """Always take the best-ADP player from the legal window -- mirrors a
    real (if unimaginative) human draft, used only to produce a real,
    legal 12-pick history to feed compute_optimal_roster/advance_draft."""
    picks: list[str] = []
    while True:
        result = advance_draft(season, human_slot, picks, players_by_id)
        if result["is_complete"]:
            break
        drafted = {p.player_id for p in result["picks"]}
        pos_counts: dict[Position, int] = {}
        for p in result["picks"]:
            if p.slot == human_slot:
                pos = players_by_id[p.player_id].position
                pos_counts[pos] = pos_counts.get(pos, 0) + 1
        remaining_for_human = 12 - sum(pos_counts.values())
        available = sorted(
            (p for p in players_by_id.values() if p.player_id not in drafted),
            key=lambda p: p.adp,
        )
        window = build_available_window(available, pos_counts, remaining_for_human)
        picks.append(window[0].player_id)
    return picks


def _real_roster_and_windows(season: int, human_slot: int):
    bundle = load_season_bundle(season)
    picks = _greedy_human_picks(season, human_slot, bundle["players_by_id"])
    pick_windows: list = []
    advance_draft(season, human_slot, picks, bundle["players_by_id"], pick_windows)
    return bundle, pick_windows


def _flat_stats(weeks: list[int], points_per_week: float) -> dict[int, dict]:
    return {w: {"receiving_yards": points_per_week * 10} for w in weeks}


def test_season_points_sums_and_rounds_across_weeks():
    weekly_stats = {"p1": {1: {"receiving_yards": 100}, 2: {"receiving_tds": 1}}}
    assert season_points("p1", weekly_stats) == 16.0  # 10.0 + 6.0

    assert season_points("unknown", weekly_stats) == 0.0


def test_compute_optimal_roster_returns_a_legal_full_roster():
    bundle, pick_windows = _real_roster_and_windows(SEASON, human_slot=3)
    roster, draft_round = compute_optimal_roster(pick_windows, bundle["weekly_stats"])

    assert len(roster) == 12
    assert len(set(roster)) == 12
    assert sorted(draft_round.values()) == list(range(1, 13))

    counts: dict[Position, int] = {}
    for pid in roster:
        pos = bundle["players_by_id"][pid].position
        counts[pos] = counts.get(pos, 0) + 1
    for pos, minimum in DEDICATED_MINIMUMS.items():
        assert counts.get(pos, 0) >= minimum
    flex_pool = sum(counts.get(p, 0) for p in (Position.RB, Position.WR, Position.TE))
    assert flex_pool >= FLEX_POOL_TOTAL

    # every chosen player actually appeared in the window it's credited to
    for pid in roster:
        window = pick_windows[draft_round[pid] - 1]
        assert any(p.player_id == pid for p in window)


def test_refine_for_true_points_never_makes_the_roster_worse_and_keeps_the_same_players():
    bundle, pick_windows = _real_roster_and_windows(SEASON, human_slot=5)
    roster, _ = compute_optimal_roster(pick_windows, bundle["weekly_stats"])

    def true_points(order: list[str]) -> float:
        lineup = assign_starting_lineup(order, bundle["players_by_id"])
        return sum(
            score_team_week(lineup, week, bundle["weekly_stats"], bundle["players_by_id"])[0]
            for week in regular_season_weeks(SEASON)
        )

    before = true_points(roster)
    refined = refine_for_true_points(roster, SEASON, bundle["weekly_stats"], bundle["players_by_id"])
    after = true_points(refined)

    assert set(refined) == set(roster)
    assert after >= before - 1e-6


def test_refine_moves_the_bye_week_rb_into_flex_where_a_bench_wr_can_cover_it():
    """Direct regression test for the bug this function exists to fix:
    compute_optimal_roster's proxy value is indifferent to *which* RB of
    an otherwise-equal trio sits in the dedicated slot vs FLEX, but it
    matters for real -- a DNP in a dedicated RB slot can only be covered
    by a bench RB (there is none here), while a DNP in FLEX can be covered
    by any bench RB/WR/TE. Constructed so the true-points-maximizing
    arrangement is unambiguous and hand-computable."""
    weeks = regular_season_weeks(SEASON)
    bye_week = weeks[3]
    healthy_weeks = [w for w in weeks if w != bye_week]

    players = {
        "qb1": make_player("qb1", Position.QB),
        "qbf1": make_player("qbf1", Position.QB),
        "qbf2": make_player("qbf2", Position.QB),
        "rb1": make_player("rb1", Position.RB),
        "rb2": make_player("rb2", Position.RB),
        "rb3": make_player("rb3", Position.RB),  # the one with a bye
        "wr1": make_player("wr1", Position.WR),
        "wr2": make_player("wr2", Position.WR),
        "wr3": make_player("wr3", Position.WR),
        "wr4": make_player("wr4", Position.WR),
        "wr5": make_player("wr5", Position.WR),  # weakest WR -- held back as the bye-week sub
        "te1": make_player("te1", Position.TE),
    }

    weekly_stats = {
        "qb1": _flat_stats(weeks, 20),
        "qbf1": _flat_stats(weeks, 1),
        "qbf2": _flat_stats(weeks, 1),
        "rb1": _flat_stats(weeks, 10),
        "rb2": _flat_stats(weeks, 10),
        "rb3": _flat_stats(healthy_weeks, 10),  # no row at all in bye_week -> DNP
        "wr1": _flat_stats(weeks, 15),
        "wr2": _flat_stats(weeks, 15),
        "wr3": _flat_stats(weeks, 5),
        "wr4": _flat_stats(weeks, 5),
        "wr5": _flat_stats(weeks, 3),
        "te1": _flat_stats(weeks, 8),
    }

    roster = list(players.keys())
    refined = refine_for_true_points(roster, SEASON, weekly_stats, players)

    assert set(refined) == set(roster)
    lineup = assign_starting_lineup(refined, players)

    assert lineup["rb3"] == SlotType.FLEX
    assert lineup["rb1"] == SlotType.RB
    assert lineup["rb2"] == SlotType.RB
    assert lineup["wr5"] == SlotType.BENCH


def test_refine_returns_roster_unchanged_when_position_minimums_are_missing():
    # Fewer than 2 RBs -- refine_for_true_points can't build a legal
    # starting lineup at all, so it must bail out rather than crash.
    players = {
        "qb1": make_player("qb1", Position.QB),
        "rb1": make_player("rb1", Position.RB),
        "wr1": make_player("wr1", Position.WR),
        "wr2": make_player("wr2", Position.WR),
        "te1": make_player("te1", Position.TE),
    }
    roster = list(players.keys())
    weekly_stats = {pid: _flat_stats(regular_season_weeks(SEASON), 5) for pid in players}

    assert refine_for_true_points(roster, SEASON, weekly_stats, players) == roster
