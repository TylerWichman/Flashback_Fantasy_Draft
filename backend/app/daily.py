"""Resolves "today's puzzle" server-side from the calendar date — this is
the mechanism that makes the game a daily puzzle rather than a season/slot
picker. Season and draft slot are both deterministic functions of date, so
every player who opens the game on the same day gets the identical draft.

Pool = every built season (SPEC.md Section 10 confirmed 2010-2025 fully
reliable, no year needs excluding — 2012's thin ADP and 2022's cancelled-
game schedule anomaly are both handled by existing fallback/DNP mechanisms).
v1.3 dropped the Early/Modern era split as a player-facing choice: there is
one combined daily game drawing from the full built range.
"""

from datetime import date

from app.data_access import available_seasons
from app.engine.bots import deterministic_rng
from app.models import LEAGUE_SIZE


class NoDataAvailableError(Exception):
    pass


def todays_puzzle(today: date | None = None) -> dict:
    today = today or date.today()
    date_str = today.isoformat()

    pool = available_seasons()
    if not pool:
        raise NoDataAvailableError("No built season data available yet")

    slot_rng = deterministic_rng(date_str, "daily_slot")
    human_slot = slot_rng.randint(1, LEAGUE_SIZE)

    season_rng = deterministic_rng(date_str, "daily_season")
    season = season_rng.choice(pool)

    return {"date": date_str, "season": season, "human_slot": human_slot}
