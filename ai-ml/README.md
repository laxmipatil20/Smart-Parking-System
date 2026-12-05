# Parking availability model (AI/ML)
Predicts whether a slot will be occupied in the next hour. Live detection still comes from sensors.

## Data dictionary (SIMULATED data)
| Column | Meaning |
|---|---|
| timestamp | Hour of the record |
| slot_id | Slot name, S01 to S10 |
| occupied | 0 = free, 1 = occupied |

Features: hour, day_of_week, occupied (current), recent_occupancy (mean of last 3 hours).

## Model
Random Forest, trained on the first 80% of time, tested on the last 20%. See evaluation_results.txt.

## Run
    pip install pandas scikit-learn joblib
    python make_data.py
    python train_model.py
    python predict.py

## Limitations
Trained on simulated data, so scores do not show real-world accuracy. Holidays and events are ignored. Predictions are not guaranteed.
