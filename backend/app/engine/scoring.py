"""Standard PPR scoring per SPEC.md Section 2. Operates on the raw weekly
stat fields pulled from nflverse's load_player_stats (see etl/fetch_stats.py
for the exact column set stored per player-week)."""


def score_week(stat_line: dict) -> float:
    if stat_line is None:
        return 0.0

    points = 0.0
    points += stat_line.get("receptions", 0) * 1.0
    points += stat_line.get("rushing_yards", 0) / 10.0
    points += stat_line.get("receiving_yards", 0) / 10.0
    points += stat_line.get("rushing_tds", 0) * 6.0
    points += stat_line.get("receiving_tds", 0) * 6.0
    points += stat_line.get("passing_yards", 0) / 25.0
    points += stat_line.get("passing_tds", 0) * 4.0
    points -= stat_line.get("passing_interceptions", 0) * 2.0

    fumbles_lost = (
        stat_line.get("rushing_fumbles_lost", 0)
        + stat_line.get("receiving_fumbles_lost", 0)
        + stat_line.get("sack_fumbles_lost", 0)
    )
    points -= fumbles_lost * 2.0

    return round(points, 2)
