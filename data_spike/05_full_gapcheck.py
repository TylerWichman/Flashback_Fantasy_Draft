import nflreadpy as nfl
import pandas as pd

def topd(x):
    return x.to_pandas() if hasattr(x, "to_pandas") else x

years = list(range(2010, 2026))

print("=== load_player_stats completeness per year ===")
stats = topd(nfl.load_player_stats(seasons=years))
rows = []
for y in years:
    sub = stats[stats["season"] == y]
    reg = sub[sub["season_type"] == "REG"]
    teams = sub["team"].nunique()
    weeks = sorted(reg["week"].unique().tolist())
    null_rec_pct = round(100 * sub["receptions"].isna().mean(), 1)
    rows.append({
        "year": y, "rows": len(sub), "teams": teams,
        "reg_week_min": min(weeks) if weeks else None,
        "reg_week_max": max(weeks) if weeks else None,
        "n_reg_weeks": len(weeks),
        "null_receptions_pct": null_rec_pct,
    })
print(pd.DataFrame(rows).to_string(index=False))

print("\n=== load_schedules: games per team, bye week presence ===")
sched = topd(nfl.load_schedules(seasons=years))
rows2 = []
for y in years:
    sub = sched[(sched["season"] == y) & (sched["game_type"] == "REG")]
    games_per_team = pd.concat([sub["home_team"], sub["away_team"]]).value_counts()
    rows2.append({
        "year": y,
        "n_teams": games_per_team.shape[0],
        "min_games": games_per_team.min(),
        "max_games": games_per_team.max(),
        "expected_weeks": sub["week"].max(),
    })
print(pd.DataFrame(rows2).to_string(index=False))

print("\n=== load_rosters_weekly / load_injuries / load_snap_counts row counts per year ===")
ros = topd(nfl.load_rosters_weekly(seasons=years))
inj = topd(nfl.load_injuries(seasons=years))
snp = topd(nfl.load_snap_counts(seasons=years))
rows3 = []
for y in years:
    rows3.append({
        "year": y,
        "roster_rows": len(ros[ros["season"] == y]),
        "injury_rows": len(inj[inj["season"] == y]) if len(inj) else 0,
        "snap_rows": len(snp[snp["season"] == y]) if len(snp) else 0,
    })
print(pd.DataFrame(rows3).to_string(index=False))
