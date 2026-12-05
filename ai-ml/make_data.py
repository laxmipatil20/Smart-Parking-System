"""Creates SIMULATED parking records (not real data)."""
import numpy as np, pandas as pd
rng = np.random.default_rng(42)
rows = []
for t in pd.date_range("2026-09-01", "2026-11-29 23:00", freq="h"):
    p = 0.15
    if 9 <= t.hour <= 18: p = 0.75
    if 17 <= t.hour <= 20: p = 0.85
    if t.dayofweek >= 5: p *= 0.6
    for s in range(1, 11):
        rows.append((t, f"S{s:02d}", int(rng.random() < p)))
pd.DataFrame(rows, columns=["timestamp","slot_id","occupied"]).to_csv("parking_data_simulated.csv", index=False)
