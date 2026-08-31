"""Pulls real historical PPR ADP from the Fantasy Football Calculator API.
Confirmed reliable for 2010-2025 in the data spike (see data_pipeline/ and
SPEC.md Section 10)."""

import re
import requests

FFC_URL = "https://fantasyfootballcalculator.com/api/v1/adp/ppr"

SUFFIXES = re.compile(r"\b(jr|sr|ii|iii|iv|v)\.?$", re.IGNORECASE)


def normalize_name(name: str) -> str:
    name = name.lower().strip()
    name = re.sub(r"[.'-]", "", name)
    name = SUFFIXES.sub("", name).strip()
    name = re.sub(r"\s+", " ", name)
    return name


def fetch_adp(season: int, teams: int = 12) -> list[dict]:
    resp = requests.get(FFC_URL, params={"teams": teams, "year": season}, timeout=30)
    resp.raise_for_status()
    data = resp.json()
    if data.get("status") != "Success":
        raise RuntimeError(f"FFC ADP fetch failed for {season}: {data.get('errors')}")

    players = []
    for p in data.get("players", []):
        if p["position"] not in {"QB", "RB", "WR", "TE"}:
            continue
        players.append(
            {
                "name": p["name"],
                "normalized_name": normalize_name(p["name"]),
                "position": p["position"],
                "team": p.get("team"),
                "adp": float(p["adp"]),
            }
        )
    return players
