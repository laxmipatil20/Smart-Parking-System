
from flask import Flask, jsonify
from flask_cors import CORS
from predict import predict

app = Flask(__name__)
CORS(app)

@app.route("/")
def home():
    return jsonify({
        "message": "Smart Parking AI API is running!"
    })

@app.route("/predict")
def get_prediction():
    records = [
        {"timestamp": "2026-11-30 08:00", "slot_id": "S01", "occupied": 0},
        {"timestamp": "2026-11-30 09:00", "slot_id": "S01", "occupied": 1},
        {"timestamp": "2026-11-30 10:00", "slot_id": "S01", "occupied": 1}
    ]

    result = predict(records)
    return jsonify(result)

if __name__ == "__main__":
    app.run(debug=True)
