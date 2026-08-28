import json
from functools import lru_cache
from pathlib import Path

from app.models import Player

DATA_STORE = Path(__file__).resolve().parent.parent / "data_store" / "seasons"


def available_seasons() -> list[int]:
    return sorted(int(p.stem) for p in DATA_STORE.glob("*.json"))


@lru_cache(maxsize=32)
def load_season_bundle(season: int) -> dict:
    path = DATA_STORE / f"{season}.json"
    if not path.exists():
        raise FileNotFoundError(f"No data bundle for season {season}. Run etl/build_season_bundle.py {season}.")
    with open(path) as f:
        raw = json.load(f)

    players_by_id = {pid: Player(**info) for pid, info in raw["players"].items()}
    # weekly_stats keys arrive from JSON as strings; convert week keys back to int.
    weekly_stats = {
        pid: {int(week): line for week, line in weeks.items()}
        for pid, weeks in raw["weekly_stats"].items()
    }

    return {"season": season, "players_by_id": players_by_id, "weekly_stats": weekly_stats}
