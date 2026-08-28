from enum import Enum
from pydantic import BaseModel


class Position(str, Enum):
    QB = "QB"
    RB = "RB"
    WR = "WR"
    TE = "TE"


class SlotType(str, Enum):
    QB = "QB"
    RB = "RB"
    WR = "WR"
    TE = "TE"
    FLEX = "FLEX"
    BENCH = "BENCH"


# Roster construction, from SPEC.md Section 2.
STARTING_SLOTS: list[SlotType] = [
    SlotType.QB,
    SlotType.RB,
    SlotType.RB,
    SlotType.WR,
    SlotType.WR,
    SlotType.TE,
    SlotType.FLEX,
    SlotType.FLEX,
    SlotType.FLEX,
]
BENCH_SIZE = 3
ROSTER_SIZE = len(STARTING_SLOTS) + BENCH_SIZE  # 12
FLEX_ELIGIBLE = {Position.RB, Position.WR, Position.TE}

LEAGUE_SIZE = 10
ROUNDS = ROSTER_SIZE  # 12 rounds, one player per team per round


class Player(BaseModel):
    player_id: str
    name: str
    position: Position
    team: str
    adp: float  # lower = drafted earlier; undrafted players get a fallback ADP (see ETL)
    is_rookie: bool = False
    years_exp: int = 0


class DraftPick(BaseModel):
    slot: int  # 1-10, draft position that made the pick
    round: int  # 1-12
    overall_pick: int
    player_id: str
    is_human: bool


class DraftState(BaseModel):
    """The server is stateless: the client only ever needs to remember its
    own picks. Every bot pick, and the whole board, is recomputed from
    scratch each request as a pure function of (season, human_slot,
    human_picks) — this is also what makes the draft fully deterministic and
    prevents the client from ever needing to be told a bot's future pick
    ahead of time."""
    season: int
    human_slot: int
    human_picks: list[str] = []  # player_ids, in the order the human picked them


class RosterSlotAssignment(BaseModel):
    slot_type: SlotType
    player_id: str | None = None


class TeamRoster(BaseModel):
    draft_slot: int
    is_human: bool
    players: list[str]  # player_ids, in draft order
