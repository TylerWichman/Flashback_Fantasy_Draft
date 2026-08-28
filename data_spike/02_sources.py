import nflreadpy as nfl
import pandas as pd

def hdr(t):
    print("\n" + "=" * 70)
    print(t)
    print("=" * 70)

def topd(x):
    return x.to_pandas() if hasattr(x, "to_pandas") else x

def try_range(name, fn, **kwargs):
    hdr(name)
    try:
        df = topd(fn(**kwargs))
        print("shape:", df.shape)
        if "season" in df.columns:
            print("season range:", df["season"].min(), "-", df["season"].max())
        print("columns:", list(df.columns)[:40])
    except Exception as e:
        print("ERROR:", repr(e))

try_range("load_snap_counts", nfl.load_snap_counts, seasons=True)
try_range("load_rosters_weekly", nfl.load_rosters_weekly, seasons=True)
try_range("load_injuries", nfl.load_injuries, seasons=True)
try_range("load_schedules", nfl.load_schedules, seasons=True)
try_range("load_pfr_advstats", nfl.load_pfr_advstats, seasons=True)
try_range("load_ff_rankings", nfl.load_ff_rankings)
try_range("load_ff_opportunity", nfl.load_ff_opportunity, seasons=True)
try_range("load_ff_playerids", nfl.load_ff_playerids)
try_range("load_participation", nfl.load_participation, seasons=True)
