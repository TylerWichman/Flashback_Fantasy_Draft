"""Weekly matchup schedule + playoff bracket. Deterministic per season (same
for every human who drafts that season that day) — see SPEC.md Section 6.

Correction vs. the original SPEC.md Section 9 answer: every season in v1's
actual range (2010-2025) already has a bye week, so the real calendar week
count is 17 (2010-2020, 16 games + 1 bye) or 18 (2021+, 17 games + 1 bye) —
confirmed directly against load_schedules (reg_week_max = 17 / 18). The
original "14-16 for 16-game seasons" answer assumed a 16-week calendar with
no bye, which doesn't apply to any in-scope year. Playoffs are actually the
final 3 *calendar* weeks: [15,16,17] for 2010-2020, [16,17,18] for 2021+.
"""

from app.models import LEAGUE_SIZE


def max_week(season: int) -> int:
    return 18 if season >= 2021 else 17


def playoff_weeks(season: int) -> list[int]:
    mw = max_week(season)
    return [mw - 2, mw - 1, mw]


def regular_season_weeks(season: int) -> list[int]:
    po = set(playoff_weeks(season))
    return [w for w in range(1, max_week(season) + 1) if w not in po]


def _round_robin_rounds(league_size: int = LEAGUE_SIZE) -> list[list[tuple[int, int]]]:
    """Standard circle-method round robin: league_size-1 rounds, each a
    perfect pairing of all teams."""
    teams = list(range(1, league_size + 1))
    fixed = teams[0]
    rotating = teams[1:]
    rounds = []
    for _ in range(league_size - 1):
        pairs = [(fixed, rotating[-1])] if rotating else []
        order = [fixed] + rotating
        half = league_size // 2
        pairs = [(order[i], order[league_size - 1 - i]) for i in range(half)]
        rounds.append(pairs)
        rotating = [rotating[-1]] + rotating[:-1]
    return rounds


def generate_regular_season_schedule(season: int) -> dict[int, list[tuple[int, int]]]:
    """Cycles the round-robin table if the regular season runs longer than
    league_size - 1 weeks (it always will, for 10 teams over 12-14 weeks)."""
    weeks = regular_season_weeks(season)
    rounds = _round_robin_rounds()
    schedule: dict[int, list[tuple[int, int]]] = {}
    for i, week in enumerate(weeks):
        schedule[week] = rounds[i % len(rounds)]
    return schedule


def playoff_bracket(seeds: list[int]) -> dict[str, object]:
    """seeds: draft slots ordered 1st..6th by regular-season record. Top 2
    seeds get byes. Standard 3-round bracket."""
    if len(seeds) != 6:
        raise ValueError("Playoff bracket requires exactly 6 seeds")
    return {
        "round1": [(seeds[2], seeds[5]), (seeds[3], seeds[4])],  # 3v6, 4v5
        # round2/round3 pairings are resolved after each round's results are known
        "byes": [seeds[0], seeds[1]],
    }
