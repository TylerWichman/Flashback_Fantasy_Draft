import pytest

from app.engine.schedule import (
    generate_regular_season_schedule,
    max_week,
    playoff_bracket,
    playoff_weeks,
    regular_season_weeks,
)
from app.models import LEAGUE_SIZE


@pytest.mark.parametrize("season,expected_max", [(2010, 17), (2020, 17), (2021, 18), (2025, 18)])
def test_max_week_boundary_is_2021(season, expected_max):
    assert max_week(season) == expected_max


@pytest.mark.parametrize("season", [2010, 2020, 2021, 2025])
def test_regular_and_playoff_weeks_partition_the_season_with_no_gaps(season):
    reg = regular_season_weeks(season)
    po = playoff_weeks(season)
    assert set(reg) & set(po) == set()
    assert sorted(reg + po) == list(range(1, max_week(season) + 1))
    assert len(po) == 3


@pytest.mark.parametrize("season", [2019, 2021])
def test_regular_season_schedule_pairs_every_team_exactly_once_per_week(season):
    schedule = generate_regular_season_schedule(season)
    assert set(schedule.keys()) == set(regular_season_weeks(season))
    for matchups in schedule.values():
        teams_seen = [team for pair in matchups for team in pair]
        assert sorted(teams_seen) == list(range(1, LEAGUE_SIZE + 1))
        assert len(matchups) == LEAGUE_SIZE // 2


def test_playoff_bracket_gives_top_two_seeds_a_bye_and_pairs_3v6_4v5():
    seeds = [7, 3, 9, 1, 5, 2]  # arbitrary draft slots, ranked 1st..6th by standings
    bracket = playoff_bracket(seeds)
    assert bracket["byes"] == [7, 3]
    assert bracket["round1"] == [(9, 2), (1, 5)]


def test_playoff_bracket_rejects_wrong_seed_count():
    with pytest.raises(ValueError):
        playoff_bracket([1, 2, 3])
