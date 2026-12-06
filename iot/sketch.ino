#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);
const char* ssid = "Wokwi-GUEST";
const char* password = "";
const char* firebaseURL =
"https://smartparking-database-default-rtdb.asia-southeast1.firebasedatabase.app";


const int NUM_SLOTS = 4;
const int trigPins[NUM_SLOTS] = {13, 23, 14, 19};
const int echoPins[NUM_SLOTS] = {5, 32, 18, 27};
const int ledPins[NUM_SLOTS]  = {4, 16, 17, 25};

const int THRESHOLD_CM = 100;   // below this = occupied

long readDistanceCm(int trig, int echo) {
  digitalWrite(trig, LOW);
  delayMicroseconds(2);
  digitalWrite(trig, HIGH);
  delayMicroseconds(10);
  digitalWrite(trig, LOW);
  long duration = pulseIn(echo, HIGH, 30000); // 30 ms timeout
  if (duration == 0) return 999;              // no echo = nothing close
  return duration * 0.034 / 2;
}

void sendToFirebase(bool occupied[], int freeCount) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi disconnected");
    return;
  }

  WiFiClientSecure client;
  client.setInsecure();

  HTTPClient http;

  String url = String(firebaseURL) + "/parking.json";

  http.begin(client, url);
  http.addHeader("Content-Type", "application/json");

  String data = "{";
  data += "\"slot1\":\"" + String(occupied[0] ? "OCCUPIED" : "AVAILABLE") + "\",";
  data += "\"slot2\":\"" + String(occupied[1] ? "OCCUPIED" : "AVAILABLE") + "\",";
  data += "\"slot3\":\"" + String(occupied[2] ? "OCCUPIED" : "AVAILABLE") + "\",";
  data += "\"slot4\":\"" + String(occupied[3] ? "OCCUPIED" : "AVAILABLE") + "\",";
  data += "\"availableCount\":" + String(freeCount);
  data += "}";

  int response = http.PUT(data);

  Serial.print("Firebase response: ");
  Serial.println(response);

  http.end();
}

void setup() {
  Serial.begin(115200);
  WiFi.begin(ssid, password, 6);

Serial.print("Connecting to WiFi");

while (WiFi.status() != WL_CONNECTED) {
  delay(500);
  Serial.print(".");
}

Serial.println("\nWiFi Connected!");
  lcd.init();
  lcd.backlight();
  for (int i = 0; i < NUM_SLOTS; i++) {
    pinMode(trigPins[i], OUTPUT);
    pinMode(echoPins[i], INPUT);
    pinMode(ledPins[i], OUTPUT);
  }
}

void loop() {
  int freeCount = 0;
  bool occupied[NUM_SLOTS];

  for (int i = 0; i < NUM_SLOTS; i++) {
    long d = readDistanceCm(trigPins[i], echoPins[i]);
    occupied[i] = (d < THRESHOLD_CM);
    digitalWrite(ledPins[i], occupied[i] ? HIGH : LOW);
    if (!occupied[i]) freeCount++;

    Serial.print("slot");
    Serial.print(i + 1);
    Serial.print(": ");
    Serial.print(occupied[i] ? "OCCUPIED" : "AVAILABLE");
    Serial.print(" (");
    Serial.print(d);
    Serial.println(" cm)");
  }

  Serial.print("availableCount: ");
  Serial.println(freeCount);
  Serial.println("---");
  
sendToFirebase(occupied, freeCount);

  Serial.println("---");
  
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("Smart Parking");
  lcd.setCursor(0, 1);
  lcd.print("Free: ");
  lcd.print(freeCount);
  lcd.print("/4");

  delay(1000);
}
