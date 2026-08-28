import nflreadpy as nfl

def topd(x):
    return x.to_pandas() if hasattr(x, "to_pandas") else x

print("=== rosters_weekly status/status_description_abbr value counts (2015 sample) ===")
df = topd(nfl.load_rosters_weekly(seasons=[2015]))
print(df["status"].value_counts())
print(df["status_description_abbr"].value_counts())

print("\n=== rosters_weekly earliest season status coverage (2002 sample) ===")
df2 = topd(nfl.load_rosters_weekly(seasons=[2002]))
print(df2["status"].value_counts())

print("\n=== load_rosters (non-weekly) season range ===")
try:
    dfr = topd(nfl.load_rosters(seasons=True))
    print("shape:", dfr.shape, "season range:", dfr["season"].min(), "-", dfr["season"].max())
except Exception as e:
    print("ERROR:", e)

print("\n=== load_ff_rankings scrape_date range (is this historical or just current?) ===")
dffr = topd(nfl.load_ff_rankings())
print(dffr["scrape_date"].min(), "to", dffr["scrape_date"].max())
print(dffr["ecr_type"].value_counts() if "ecr_type" in dffr.columns else "no ecr_type col")

print("\n=== load_player_stats 1999 sample: check for zero-stat active players ===")
df99 = topd(nfl.load_player_stats(seasons=[1999]))
print("total rows 1999:", len(df99))
zero_stat = df99[(df99["receptions"] == 0) & (df99["carries"] == 0) & (df99["attempts"] == 0) & (df99["position"].isin(["WR","RB","TE"]))]
print("WR/RB/TE rows with zero receptions/carries in 1999:", len(zero_stat))
print(zero_stat[["player_display_name","position","week","team"]].head(10))
