"""Roster construction legality — shared by bot logic and pick validation.

Starting lineup: 1 QB, 2 RB, 2 WR, 1 TE, 3 FLEX (RB/WR/TE) = 9 starters,
plus 3 bench = 12 total picks. A pick is legal only if the roster can still
be completed afterward — e.g. you can't draft a 4th RB when you have zero
TEs and only one pick left, since that pick can no longer cover the
dedicated TE slot.
"""

from app.models import Position, ROSTER_SIZE

DEDICATED_MINIMUMS = {Position.QB: 1, Position.RB: 2, Position.WR: 2, Position.TE: 1}
FLEX_POOL_TOTAL = 8  # 2 RB + 2 WR + 1 TE + 3 FLEX, all drawn from RB/WR/TE


def _min_remaining_needed(pos_counts: dict[Position, int]) -> int:
    qb_needed = max(0, DEDICATED_MINIMUMS[Position.QB] - pos_counts.get(Position.QB, 0))
    rb_ded = max(0, DEDICATED_MINIMUMS[Position.RB] - pos_counts.get(Position.RB, 0))
    wr_ded = max(0, DEDICATED_MINIMUMS[Position.WR] - pos_counts.get(Position.WR, 0))
    te_ded = max(0, DEDICATED_MINIMUMS[Position.TE] - pos_counts.get(Position.TE, 0))

    flex_pool = (
        pos_counts.get(Position.RB, 0)
        + pos_counts.get(Position.WR, 0)
        + pos_counts.get(Position.TE, 0)
    )
    flex_needed = max(0, FLEX_POOL_TOTAL - flex_pool)

    return qb_needed + max(flex_needed, rb_ded + wr_ded + te_ded)


def is_legal_pick(pos_counts: dict[Position, int], remaining_picks: int, candidate: Position) -> bool:
    """remaining_picks = picks left for this team BEFORE this pick is made."""
    if sum(pos_counts.values()) >= ROSTER_SIZE:
        return False
    new_counts = dict(pos_counts)
    new_counts[candidate] = new_counts.get(candidate, 0) + 1
    remaining_after = remaining_picks - 1
    return remaining_after >= _min_remaining_needed(new_counts)


def legal_positions(pos_counts: dict[Position, int], remaining_picks: int) -> set[Position]:
    return {p for p in Position if is_legal_pick(pos_counts, remaining_picks, p)}
