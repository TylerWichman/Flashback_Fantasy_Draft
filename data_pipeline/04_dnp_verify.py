import nflreadpy as nfl

def topd(x):
    return x.to_pandas() if hasattr(x, "to_pandas") else x

# Saquon Barkley tore his ACL in week 2 of 2020 and missed the rest of the season.
# Known ground truth: played wk1-2, DNP wk3-17.
season = 2020
ros = topd(nfl.load_rosters_weekly(seasons=[season]))
barkley_ros = ros[ros["full_name"].str.contains("Saquon Barkley", na=False)]
print("=== Barkley 2020 roster status by week ===")
print(barkley_ros[["week","status","status_description_abbr"]].sort_values("week").to_string(index=False))

stats = topd(nfl.load_player_stats(seasons=[season]))
barkley_stats = stats[stats["player_display_name"].str.contains("Saquon Barkley", na=False)]
print("\n=== Barkley 2020 load_player_stats rows (weeks present) ===")
print(sorted(barkley_stats["week"].unique().tolist()))
print(barkley_stats[["week","carries","rushing_yards","receptions"]].sort_values("week").to_string(index=False))

# Also test a healthy-scratch / zero-snap case if possible: a WR3 with a real zero-target
# game while active - check row still present with all zero.
print("\n=== check: does a 0-target/0-catch active WR still get a row? sample 2015 wk1 WRs with 0 targets ===")
s2015 = topd(nfl.load_player_stats(seasons=[2015]))
z = s2015[(s2015["position"]=="WR") & (s2015["week"]==1) & (s2015["targets"]==0)]
print(len(z), "WR rows with 0 targets in wk1 2015")
print(z[["player_display_name","team"]].head(8).to_string(index=False))
