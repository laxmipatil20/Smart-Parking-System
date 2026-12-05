FEATURES = ["hour", "day_of_week", "occupied", "recent_occupancy"]

def add_features(df):
    """Uses only the current and past hours (no future information)."""
    df = df.sort_values(["slot_id","timestamp"]).copy()
    df["hour"] = df.timestamp.dt.hour
    df["day_of_week"] = df.timestamp.dt.dayofweek
    df["recent_occupancy"] = df.groupby("slot_id")["occupied"].transform(lambda s: s.rolling(3, min_periods=1).mean())
    return df
