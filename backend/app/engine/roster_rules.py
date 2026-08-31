"""Roster construction legality — shared by bot logic and pick validation.

Starting lineup: 1 QB, 2 RB, 2 WR, 1 TE, 3 FLEX (RB/WR/TE) = 9 starters,
plus 3 bench = 12 total picks. A pick is legal only if the roster can still
be completed afterward — e.g. you can't draft a 4th RB when you have zero
TEs and only one pick left, since that pick can no longer cover the
dedicated TE slot.
"""

from app.models import Player, Position, ROSTER_SIZE

DEDICATED_MINIMUMS = {Position.QB: 1, Position.RB: 2, Position.WR: 2, Position.TE: 1}
FLEX_POOL_TOTAL = 8  # 2 RB + 2 WR + 1 TE + 3 FLEX, all drawn from RB/WR/TE
WINDOW_SIZE = 5
URGENCY_SLACK_THRESHOLD = 2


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


def urgent_positions(pos_counts: dict[Position, int], remaining_picks: int) -> list[Position]:
    """A dedicated position becomes "urgent" once slack (remaining picks
    beyond the hard minimum requirement) drops to URGENCY_SLACK_THRESHOLD or
    below -- this is the single source of truth for both the live draft
    window (served to the frontend over /api/window) and reconstructing,
    after the fact, exactly which 5 players a human pick actually saw (see
    build_available_window / app/engine/optimal.py)."""
    slack = remaining_picks - _min_remaining_needed(pos_counts)
    if slack > URGENCY_SLACK_THRESHOLD:
        return []
    return [p for p in Position if pos_counts.get(p, 0) < DEDICATED_MINIMUMS[p]]


def build_available_window_rows(
    available: list[Player], pos_counts: dict[Position, int], remaining_picks: int
) -> list[tuple[Player, bool]]:
    """Reconstructs the exact 5-player window DraftBoard.tsx shows for this
    pick: legal-only, top-ADP, with any urgent dedicated position pinned in
    even if it's outside the ADP top 5. Each row is tagged with whether it
    was pinned for urgency (vs. filled in by plain top-ADP order) -- the
    frontend surfaces that as a "need X" badge. This is the single source
    of truth for the window shown during a live draft (served over
    /api/window) and for reconstructing, after the fact, exactly what a
    human could have clicked at each of their picks (app/engine/optimal.py)."""
    legal = legal_positions(pos_counts, remaining_picks)
    legal_candidates = sorted((p for p in available if p.position in legal), key=lambda p: p.adp)

    urgent = urgent_positions(pos_counts, remaining_picks)
    shown: set[str] = set()
    rows: list[tuple[Player, bool]] = []

    for pos in urgent:
        if len(rows) >= WINDOW_SIZE:
            break
        best = next((p for p in legal_candidates if p.position == pos and p.player_id not in shown), None)
        if best:
            rows.append((best, True))
            shown.add(best.player_id)

    for p in legal_candidates:
        if len(rows) >= WINDOW_SIZE:
            break
        if p.player_id in shown:
            continue
        rows.append((p, False))
        shown.add(p.player_id)

    return rows


def build_available_window(
    available: list[Player], pos_counts: dict[Position, int], remaining_picks: int
) -> list[Player]:
    return [p for p, _ in build_available_window_rows(available, pos_counts, remaining_picks)]
