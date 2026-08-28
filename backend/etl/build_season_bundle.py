"""Combines stats + roster identity + ADP into one data_store/seasons/{year}.json
bundle. Run as: python -m etl.build_season_bundle 2015 2016 ...
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from etl.fetch_adp import fetch_adp, normalize_name
from etl.fetch_stats import fetch_player_identity, fetch_weekly_stats
from app.engine.scoring import score_week

DATA_STORE = Path(__file__).resolve().parent.parent / "data_store" / "seasons"


def build_bundle(season: int) -> dict:
    print(f"[{season}] fetching weekly stats...")
    weekly_stats = fetch_weekly_stats(season)
    print(f"[{season}] fetching roster identity...")
    identity = fetch_player_identity(season)
    print(f"[{season}] fetching ADP...")
    adp_rows = fetch_adp(season)

    # index ADP by (normalized_name, position) for matching
    adp_index: dict[tuple[str, str], float] = {}
    for row in adp_rows:
        key = (row["normalized_name"], row["position"])
        adp_index[key] = row["adp"]

    players = {}
    unmatched = []
    for pid, info in identity.items():
        if pid not in weekly_stats:
            continue  # never recorded a stat that season -- not draftable
        key = (normalize_name(info["name"]), info["position"])
        adp = adp_index.get(key)
        entry = dict(info)
        entry["adp"] = adp  # None if unmatched, filled in below
        players[pid] = entry
        if adp is None:
            unmatched.append(pid)

    # fallback ADP for players real drafters wouldn't have ranked:
    # max observed ADP + 1, broken by that season's actual PPR points.
    max_adp = max((p["adp"] for p in players.values() if p["adp"] is not None), default=200.0)

    def season_points(pid: str) -> float:
        return sum(score_week(line) for line in weekly_stats.get(pid, {}).values())

    unmatched.sort(key=lambda pid: season_points(pid), reverse=True)
    for i, pid in enumerate(unmatched):
        players[pid]["adp"] = max_adp + 1 + i

    player_keys = {(normalize_name(info["name"]), info["position"]) for info in players.values()}
    adp_unmatched_keys = [k for k in adp_index if k not in player_keys]
    adp_match_rate = 1 - (len(adp_unmatched_keys) / len(adp_index)) if adp_index else 0
    print(
        f"[{season}] {len(players)} draftable players "
        f"({len(players) - len(unmatched)} with real ADP, {len(unmatched)} fallback-ranked); "
        f"{adp_match_rate:.1%} of real ADP entries matched to a player"
    )

    return {
        "season": season,
        "players": players,
        "weekly_stats": weekly_stats,
    }


def save_bundle(season: int) -> None:
    bundle = build_bundle(season)
    DATA_STORE.mkdir(parents=True, exist_ok=True)
    out_path = DATA_STORE / f"{season}.json"
    with open(out_path, "w") as f:
        json.dump(bundle, f)
    print(f"[{season}] wrote {out_path} ({out_path.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    seasons = [int(a) for a in sys.argv[1:]] or [2015]
    for s in seasons:
        save_bundle(s)
