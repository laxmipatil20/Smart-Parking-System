"""Predicts whether a slot will be occupied in the NEXT hour."""
import pandas as pd, joblib
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, precision_score, recall_score
from features import FEATURES, add_features

df = pd.read_csv("parking_data_simulated.csv")
df["timestamp"] = pd.to_datetime(df["timestamp"], errors="coerce")
df = df.dropna()
df = df[df["occupied"].isin([0, 1])].drop_duplicates(["timestamp","slot_id"])
df = add_features(df)
g = df.groupby("slot_id")
df["target"] = g["occupied"].shift(-1)
df = df.dropna()

cut = df["timestamp"].quantile(0.8)   # time-ordered split
train, test = df[df.timestamp < cut], df[df.timestamp >= cut]
model = RandomForestClassifier(n_estimators=50, max_depth=6, random_state=42)
model.fit(train[FEATURES], train["target"])
pred = model.predict(test[FEATURES])
base = accuracy_score(test.target, test.occupied)
report = (f"Data: SIMULATED\nTrain rows: {len(train)}\nTest rows: {len(test)}\n"
          f"Accuracy: {accuracy_score(test.target,pred):.3f}\n"
          f"Precision: {precision_score(test.target,pred):.3f}\n"
          f"Recall: {recall_score(test.target,pred):.3f}\n"
          f"Baseline accuracy (next hour = this hour): {base:.3f}\n")
print(report)
open("evaluation_results.txt","w").write(report)
joblib.dump(model, "parking_model.joblib")
