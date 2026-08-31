"""Stateless snake-draft orchestration. The entire draft is a pure function
of (season, human_slot, human_picks) — see models.DraftState. Bot picks are
never stored or sent to the client in advance; they're recomputed fresh from
this history every request, which also means the client can never peek at a
bot's future pick before it happens.
"""

from app.models import (
    LEAGUE_SIZE,
    ROUNDS,
    DraftPick,
    Player,
    Position,
)
from app.engine.bots import pick_for_bot
from app.engine.roster_rules import build_available_window, build_available_window_rows


def snake_order(league_size: int = LEAGUE_SIZE, rounds: int = ROUNDS) -> list[int]:
    order: list[int] = []
    for rnd in range(rounds):
        seq = list(range(1, league_size + 1))
        if rnd % 2 == 1:
            seq.reverse()
        order.extend(seq)
    return order


class DraftError(Exception):
    pass


def advance_draft(
    season: int,
    human_slot: int,
    human_picks: list[str],
    players_by_id: dict[str, Player],
    pick_windows: list[list[Player]] | None = None,
) -> dict:
    """Replays the draft from scratch and auto-advances through bot picks
    until either the human is on the clock or the draft is complete.
    Returns the full board state.

    If `pick_windows` is passed, the exact 5-player window DraftBoard.tsx
    would have shown (legal-only, top-ADP, urgent positions pinned -- see
    roster_rules.build_available_window) is appended to it immediately
    before each human pick is applied -- this is how the "optimal roster"
    feature (app/engine/optimal.py) recovers, after the fact, exactly what
    the human could actually have clicked at each of their turns, not the
    full remaining board.
    """
    order = snake_order()

    drafted_ids: set[str] = set()
    pos_counts_by_slot: dict[int, dict[Position, int]] = {s: {} for s in range(1, LEAGUE_SIZE + 1)}
    picks_made_by_slot: dict[int, int] = {s: 0 for s in range(1, LEAGUE_SIZE + 1)}
    picks: list[DraftPick] = []
    human_pick_cursor = 0

    for overall_pick, slot in enumerate(order, start=1):
        round_num = (overall_pick - 1) // LEAGUE_SIZE + 1
        remaining_for_team = ROUNDS - picks_made_by_slot[slot]
        available = [p for p in players_by_id.values() if p.player_id not in drafted_ids]

        if slot == human_slot:
            if human_pick_cursor >= len(human_picks):
                window_rows = build_available_window_rows(available, pos_counts_by_slot[slot], remaining_for_team)
                return {
                    "picks": picks,
                    "is_complete": False,
                    "on_the_clock": human_slot,
                    "overall_pick": overall_pick,
                    "round": round_num,
                    "window": window_rows,
                }
            if pick_windows is not None:
                window = build_available_window(available, pos_counts_by_slot[slot], remaining_for_team)
                pick_windows.append(window)
            player_id = human_picks[human_pick_cursor]
            human_pick_cursor += 1
            if player_id in drafted_ids:
                raise DraftError(f"Player {player_id} already drafted")
            player = players_by_id.get(player_id)
            if player is None:
                raise DraftError(f"Unknown player_id {player_id}")
            is_human = True
        else:
            player = pick_for_bot(
                available,
                pos_counts_by_slot[slot],
                remaining_for_team,
                season=season,
                human_slot=human_slot,
                bot_slot=slot,
                overall_pick=overall_pick,
            )
            is_human = False

        drafted_ids.add(player.player_id)
        pos_counts_by_slot[slot][player.position] = pos_counts_by_slot[slot].get(player.position, 0) + 1
        picks_made_by_slot[slot] += 1
        picks.append(
            DraftPick(
                slot=slot,
                round=round_num,
                overall_pick=overall_pick,
                player_id=player.player_id,
                is_human=is_human,
            )
        )

    return {
        "picks": picks,
        "is_complete": True,
        "on_the_clock": None,
        "overall_pick": None,
        "round": None,
        "window": [],
    }
