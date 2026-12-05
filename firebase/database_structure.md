

# ParkSafe AI - Firebase Database

## Project
AI and IoT Based Smart Parking System

## Parking Slots
We have 4-6 parking slots.

Each slot stores:
- Slot ID
- Slot status (Available / Occupied)
- Last updated time

## Users
- User ID
- Name
- Email
- Booking details

## Bookings
- Booking ID
- User ID
- Slot ID
- OTP verification status
- QR verification status
- Booking date and time

## AI/ML
- Parking availability prediction
- Recommended parking slot

- 
## 4. Predictions Collection

Collection Name: predictions

Sample Document: prediction_01

| Field | Data Type | Description |
|---|---|---|
| predictionId | String | Prediction ID |
| predictedAvailableSlots | Integer | Predicted free slots |
| confidence | Double | Model confidence |
| modelVersion | String | AI model version |
| predictionTime | Timestamp | Prediction time |

Note: Sample values are for testing only.

