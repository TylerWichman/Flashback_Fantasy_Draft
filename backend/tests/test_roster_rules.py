from conftest import make_player

from app.engine.roster_rules import (
    build_available_window,
    is_legal_pick,
    legal_positions,
    urgent_positions,
)
from app.models import ROSTER_SIZE, Position


def test_empty_roster_all_positions_legal():
    assert legal_positions({}, ROSTER_SIZE) == {Position.QB, Position.RB, Position.WR, Position.TE}


def test_full_roster_nothing_legal():
    counts = {Position.QB: 1, Position.RB: 5, Position.WR: 5, Position.TE: 1}  # sums to 12
    assert legal_positions(counts, 0) == set()


def test_cannot_take_a_pick_that_makes_the_roster_uncompletable():
    # 3 RB and nothing else yet, only 2 picks left (this one + 1 more) -- a
    # 4th RB now would leave 1 pick to cover QB+WR+WR+TE, which is impossible.
    counts = {Position.RB: 3}
    assert not is_legal_pick(counts, remaining_picks=2, candidate=Position.RB)


def test_can_still_pick_a_position_that_keeps_the_roster_completable():
    counts = {Position.RB: 3}
    assert is_legal_pick(counts, remaining_picks=8, candidate=Position.TE)


def test_a_full_draft_always_ends_in_a_valid_roster_shape():
    """Greedily draft 12 picks always taking the *least* obviously-needed
    still-legal position (deliberately awkward order), and confirm the
    dedicated-minimum and flex-pool constraints hold at the end regardless
    of the path taken -- this is the actual invariant legal_positions/
    is_legal_pick are supposed to guarantee."""
    counts: dict[Position, int] = {}
    remaining = ROSTER_SIZE
    order = [Position.TE, Position.QB, Position.WR, Position.RB]

    for _ in range(ROSTER_SIZE):
        legal = legal_positions(counts, remaining)
        assert legal, "ran out of legal positions before the roster was full"
        pick = next(p for p in order if p in legal)
        counts[pick] = counts.get(pick, 0) + 1
        remaining -= 1

    assert sum(counts.values()) == ROSTER_SIZE
    assert counts.get(Position.QB, 0) >= 1
    assert counts.get(Position.RB, 0) >= 2
    assert counts.get(Position.WR, 0) >= 2
    assert counts.get(Position.TE, 0) >= 1
    flex_pool = counts.get(Position.RB, 0) + counts.get(Position.WR, 0) + counts.get(Position.TE, 0)
    assert flex_pool >= 8


def test_nothing_urgent_with_plenty_of_picks_left():
    assert urgent_positions({}, remaining_picks=ROSTER_SIZE) == []


def test_dedicated_positions_become_urgent_once_slack_is_gone():
    # Empty roster, only 3 picks left: min_remaining_needed is 6
    # (QB+RB+RB+WR+WR+TE), so slack is already negative -- every
    # still-short dedicated position is urgent.
    urgent = urgent_positions({}, remaining_picks=3)
    assert Position.QB in urgent
    assert Position.TE in urgent


def test_window_is_capped_at_five_and_only_legal_positions():
    available = [
        make_player(f"p{i}", pos, adp=i)
        for i, pos in enumerate(
            [Position.RB, Position.RB, Position.WR, Position.WR, Position.TE, Position.QB, Position.RB, Position.WR]
        )
    ]
    window = build_available_window(available, {}, ROSTER_SIZE)
    assert len(window) <= 5
    legal = legal_positions({}, ROSTER_SIZE)
    assert all(p.position in legal for p in window)


def test_window_sorted_by_adp_when_nothing_is_urgent():
    available = [make_player(f"p{i}", Position.RB, adp=10 - i) for i in range(5)]
    window = build_available_window(available, {}, ROSTER_SIZE)
    adps = [p.adp for p in window]
    assert adps == sorted(adps)


def test_urgent_position_is_pinned_into_the_window_even_with_bad_adp():
    # RB/WR/QB minimums already met, 0 TE, 4 picks left -- slack is 0, so
    # TE is urgent. The best available TE should be pinned into the window
    # even though several RBs have far better ADP.
    counts = {Position.RB: 2, Position.WR: 2, Position.QB: 1}
    available = [make_player(f"rb{i}", Position.RB, adp=i) for i in range(6)]
    available.append(make_player("te1", Position.TE, adp=999))
    window = build_available_window(available, counts, remaining_picks=4)
    assert any(p.player_id == "te1" for p in window)
