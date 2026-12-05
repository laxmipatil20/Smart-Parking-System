import json, joblib, pandas as pd
from features import FEATURES, add_features

def predict(records):
    """records: recent hourly dicts (timestamp, slot_id, occupied) for ONE slot."""
    df = pd.DataFrame(records)
    df["timestamp"] = pd.to_datetime(df.timestamp)
    last = add_features(df).tail(1)
    p = joblib.load("parking_model.joblib").predict_proba(last[FEATURES])[0][1]
    return {"slot_id": last.slot_id.iloc[0],
            "predicted_for": str(last.timestamp.iloc[0] + pd.Timedelta(hours=1)),
            "occupied_probability": round(float(p), 2),
            "prediction": "occupied" if p >= 0.5 else "available"}

if __name__ == "__main__":
    example = [{"timestamp": f"2026-11-30 {h}:00", "slot_id": "S01", "occupied": o} for h, o in [(8,0),(9,1),(10,1)]]
    out = {"input": example, "output": predict(example)}
    print(json.dumps(out, indent=2))
    json.dump(out, open("example_output.json","w"), indent=2)
