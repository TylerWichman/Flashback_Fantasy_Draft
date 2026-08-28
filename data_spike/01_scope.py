import nflreadpy as nfl
import pandas as pd

pd.set_option("display.max_columns", None)
pd.set_option("display.width", 200)

def hdr(t):
    print("\n" + "=" * 70)
    print(t)
    print("=" * 70)

hdr("load_player_stats: earliest season with weekly data")
try:
    df = nfl.load_player_stats(seasons=True)
    df = df.to_pandas() if hasattr(df, "to_pandas") else df
    print("shape:", df.shape)
    print("season range:", df["season"].min(), "-", df["season"].max())
    print("columns:", list(df.columns))
except Exception as e:
    print("ERROR:", e)
