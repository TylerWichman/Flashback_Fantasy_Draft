import os

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app.data_access import available_seasons, load_season_bundle
from app.daily import NoDataAvailableError, todays_puzzle
from app.engine.draft_engine import DraftError, advance_draft
from app.engine.optimal import compute_optimal_roster
from app.engine.simulation import playoff_outcome, simulate_season
from app.models import LEAGUE_SIZE

app = FastAPI(title="Daily Fantasy Draft Game API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.environ.get("FRONTEND_ORIGIN", "http://localhost:3000")],
    allow_methods=["*"],
    allow_headers=["*"],
)


def round_pick_label(round_num: int, human_slot: int) -> str:
    """"Round.Pick" label for the human's own pick in a given round of a
    snake draft, e.g. slot 1 is "1.1" in round 1 and "2.10" in round 2."""
    pick_in_round = human_slot if round_num % 2 == 1 else LEAGUE_SIZE + 1 - human_slot
    return f"{round_num}.{pick_in_round}"


class DraftRequest(BaseModel):
    season: int
    human_slot: int
    human_picks: list[str] = []


@app.get("/api/seasons")
def get_seasons():
    return {"seasons": available_seasons()}


@app.get("/api/daily")
def get_daily():
    """Resolves today's puzzle (season + draft slot) server-side from the
    calendar date -- the same for every player on a given day. This is
    what makes it a daily game rather than a season/slot picker."""
    try:
        return todays_puzzle()
    except NoDataAvailableError as e:
        raise HTTPException(503, str(e))


@app.get("/api/board")
def get_board(season: int, human_slot: int):
    """Full available player pool for the draft board, sorted by ADP. Does
    NOT include weekly/season stats -- those stay server-side until the
    draft is complete, so there's nothing to peek at ahead of time."""
    if not (1 <= human_slot <= LEAGUE_SIZE):
        raise HTTPException(400, f"human_slot must be 1-{LEAGUE_SIZE}")
    bundle = load_season_bundle(season)
    players = sorted(bundle["players_by_id"].values(), key=lambda p: p.adp)
    return {
        "season": season,
        "human_slot": human_slot,
        "players": [p.model_dump() for p in players],
    }


@app.post("/api/draft/advance")
def draft_advance(req: DraftRequest):
    bundle = load_season_bundle(req.season)
    try:
        result = advance_draft(req.season, req.human_slot, req.human_picks, bundle["players_by_id"])
    except DraftError as e:
        raise HTTPException(400, str(e))

    return {
        "picks": [p.model_dump() for p in result["picks"]],
        "is_complete": result["is_complete"],
        "on_the_clock": result["on_the_clock"],
        "overall_pick": result["overall_pick"],
        "round": result["round"],
    }


@app.post("/api/simulate")
def simulate(req: DraftRequest):
    bundle = load_season_bundle(req.season)
    try:
        result = advance_draft(req.season, req.human_slot, req.human_picks, bundle["players_by_id"])
    except DraftError as e:
        raise HTTPException(400, str(e))

    if not result["is_complete"]:
        raise HTTPException(400, "Draft is not complete yet")

    rosters: dict[int, list[str]] = {s: [] for s in range(1, LEAGUE_SIZE + 1)}
    for pick in result["picks"]:
        rosters[pick.slot].append(pick.player_id)

    sim = simulate_season(req.season, rosters, bundle["weekly_stats"], bundle["players_by_id"])
    sim["result_stage"] = playoff_outcome(req.human_slot, sim["playoff_seeds"], sim["playoff_results"])

    pick_windows: list = []
    advance_draft(req.season, req.human_slot, req.human_picks, bundle["players_by_id"], pick_windows)
    optimal_picks, draft_round = compute_optimal_roster(pick_windows, bundle["weekly_stats"])
    optimal_rosters = {**rosters, req.human_slot: optimal_picks}
    optimal_sim = simulate_season(req.season, optimal_rosters, bundle["weekly_stats"], bundle["players_by_id"])
    optimal_standing = next(s for s in optimal_sim["standings"] if s["slot"] == req.human_slot)

    sim["optimal"] = {
        "roster": optimal_picks,
        "draft_labels": [round_pick_label(draft_round[pid], req.human_slot) for pid in optimal_picks],
        "lineup": optimal_sim["lineups"][req.human_slot],
        "record": {"wins": optimal_standing["wins"], "losses": optimal_standing["losses"]},
        "points_for": optimal_standing["points_for"],
        "made_playoffs": req.human_slot in optimal_sim["playoff_seeds"],
        "champion": optimal_sim["playoff_results"]["final"]["champion"] == req.human_slot,
        "result_stage": playoff_outcome(req.human_slot, optimal_sim["playoff_seeds"], optimal_sim["playoff_results"]),
    }
    return sim
