"""Pulls weekly stats + player identity info for one season from nflverse.

Identity (name/position/team) is derived from load_player_stats itself
rather than joined from load_rosters_weekly, after finding that
rosters_weekly has real per-player gaps in its weekly status snapshots
(e.g. Le'Veon Bell's 2015 season has zero rows with status=ACT anywhere,
despite him clearly playing and scoring that year) -- it's fine as a
*corroborating* signal but not reliable as the primary identity source.
years_exp/is_rookie still come from rosters_weekly (best-effort, secondary
feature only used for bot bias), searched across the whole season rather
than just week 1.
"""

import nflreadpy as nfl

STAT_FIELDS = [
    "receptions",
    "rushing_yards",
    "receiving_yards",
    "rushing_tds",
    "receiving_tds",
    "passing_yards",
    "passing_tds",
    "passing_interceptions",
    "rushing_fumbles_lost",
    "receiving_fumbles_lost",
    "sack_fumbles_lost",
]

RELEVANT_POSITIONS = {"QB", "RB", "WR", "TE"}


def _topd(x):
    return x.to_pandas() if hasattr(x, "to_pandas") else x


def fetch_weekly_stats(season: int) -> dict[str, dict[int, dict]]:
    df = _topd(nfl.load_player_stats(seasons=[season]))
    df = df[(df["season_type"] == "REG") & (df["position"].isin(RELEVANT_POSITIONS))]

    weekly_stats: dict[str, dict[int, dict]] = {}
    for row in df.itertuples():
        pid = row.player_id
        week = int(row.week)
        line = {f: (getattr(row, f) or 0) for f in STAT_FIELDS}
        weekly_stats.setdefault(pid, {})[week] = line
    return weekly_stats


def fetch_player_identity(season: int, stats_df=None) -> dict[str, dict]:
    """name/position/team from load_player_stats (earliest week's values that
    season, per player); years_exp/is_rookie best-effort from
    load_rosters_weekly, searched across all weeks."""
    df = stats_df
    if df is None:
        df = _topd(nfl.load_player_stats(seasons=[season]))
    df = df[(df["season_type"] == "REG") & (df["position"].isin(RELEVANT_POSITIONS))]
    df = df.sort_values("week")

    identity: dict[str, dict] = {}
    for row in df.itertuples():
        pid = row.player_id
        if pid in identity:
            continue
        identity[pid] = {
            "player_id": pid,
            "name": row.player_display_name,
            "position": row.position,
            "team": row.team,
            "years_exp": 0,
            "is_rookie": False,
        }

    ros = _topd(nfl.load_rosters_weekly(seasons=[season]))
    ros = ros[ros["gsis_id"].isin(identity.keys())]
    ros = ros.dropna(subset=["years_exp"]).sort_values("week")
    seen = set()
    for row in ros.itertuples():
        if row.gsis_id in seen:
            continue
        seen.add(row.gsis_id)
        years_exp = int(row.years_exp)
        identity[row.gsis_id]["years_exp"] = years_exp
        identity[row.gsis_id]["is_rookie"] = years_exp == 0

    return identity
