"""Bot draft logic — SPEC.md Section 5 (revised: standard bots).

v1's 9 fixed personality archetypes (Reacher, Zero-RB, etc.) turned out to
be a bad idea in practice: their bias multipliers were too weak to overcome
the sharply-peaked ADP-rank baseline they sat on top of, so bots almost
never contested anything outside the top couple of ADP slots. That let the
human coast on value picks with no real risk of losing them to a bot,
undermining the core test ("do you know how this season's ADP order played
out") -- there was nothing pressuring the human to act on that knowledge.

Replaced with a single standard bot used in every non-human seat: at each
pick, take one of the top few remaining legal-eligible players by ADP,
weighted toward the best but with real (if smaller) odds on 2nd/3rd. This
is what makes bots dangerous -- any player near the top of the board can
plausibly be gone by your next turn, so waiting on a known-good pick
(whether top ADP or a sleeper you know will outperform it) is a real risk,
not a free option.

All bot decisions are a pure function of (season, human_slot, pick history)
via `deterministic_rng`, so the same draft state always replays identically
-- required by the stateless server design (the whole draft is recomputed
from scratch on every request).
"""

import hashlib
import random

from app.models import Player
from app.engine.roster_rules import legal_positions

WINDOW_SIZE = 3  # how many top-ADP legal candidates a bot will consider


def deterministic_rng(*parts: object) -> random.Random:
    key = "|".join(str(p) for p in parts)
    seed = int(hashlib.sha256(key.encode()).hexdigest(), 16) % (2**32)
    return random.Random(seed)


def pick_for_bot(
    available: list[Player],
    pos_counts: dict,
    remaining_picks: int,
    *,
    season: int,
    human_slot: int,
    bot_slot: int,
    overall_pick: int,
) -> Player:
    legal = legal_positions(pos_counts, remaining_picks)
    candidates = [p for p in available if p.position in legal]
    if not candidates:
        raise ValueError("No legal candidates available — roster construction is broken")

    window = sorted(candidates, key=lambda p: p.adp)[:WINDOW_SIZE]
    weights = [1.0 / rank for rank in range(1, len(window) + 1)]

    rng = deterministic_rng(season, human_slot, bot_slot, overall_pick, "standard")
    return rng.choices(window, weights=weights, k=1)[0]
