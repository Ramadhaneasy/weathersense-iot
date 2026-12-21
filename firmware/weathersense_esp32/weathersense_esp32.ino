/*
 * WeatherSense — Firmware NodeMCU ESP-32S V1.1 (38-Pin) + Expansion Board 38P V4
 * Mode Low-Latency Real-Time:
 *   - WiFi.setSleep(false) untuk meniadakan jitter sleep radio Wi-Fi ESP32
 *   - HTTP Keep-Alive (WiFiClient reuse) agar tidak mengulang TCP handshake tiap kirim
 *   - Instant Change Push: sensor LDR & Raindrop dicek tiap 150 ms; bila cahaya berubah
 *     atau tetesan hujan mengenai pelat, data LANGSUNG dikirim tanpa menunggu interval berkala!
 *   - Cache baca DHT11 tiap 2 detik (batas fisik DHT11) agar anti-NaN dan tetap sangat responsif
 *
 * Board Arduino IDE: "ESP32 Dev Module" (Jumper daya Expansion Board WAJIB di 3.3V)
 * Pinout Sensor Fisik:
 *   1. DHT11 (3-pin: VCC, DATA, GND)     -> DATA : GPIO 4  (P4)
 *   2. Raindrop MH-RD LM393 (4-pin)      -> AO   : GPIO 34 (P34), DO opsional: GPIO 26 (P26)
 *   3. LDR LM393 (3-pin: VCC, GND, DO)   -> DO   : GPIO 35 (P35)
 *
 * Pustaka Arduino IDE yang diperlukan:
 *   - DHT sensor library (by Adafruit) + Adafruit Unified Sensor
 *   - WiFi & HTTPClient (bawaan board package esp32 by Espressif)
 *   (Tanpa perlu install ArduinoJson)
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <DHT.h>

// ===================== KONFIGURASI PENGGUNA =====================
// Wi-Fi 2.4 GHz (Open / tanpa password -> biarkan WIFI_PASSWORD kosong "")
#if __has_include("secrets.h")
#include "secrets.h"
#else
#error "Salin secrets.example.h ke secrets.h dan isi konfigurasi perangkat."
#endif
// ===================== KONFIGURASI PIN GPIO =====================
#define DHT_PIN      4    // Label P4  — DHT11 DATA (Digital 1-Wire)
#define DHT_TYPE     DHT11

#define RAIN_PIN     34   // Label P34 — Raindrop MH-RD LM393 AO (ADC1_CH6)
#define RAIN_DO_PIN  26   // Label P26 — Raindrop MH-RD LM393 DO (Opsional)

#define LDR_PIN      35   // Label P35 — LDR LM393 DO (modul 3-pin) atau AO (modul 4-pin)
#define LDR_DO_PIN   25   // Label P25 — Opsional jika pakai modul LDR 4-pin

// Mode Modul Sensor LDR:
// true  = Modul LDR 3-pin (hanya punya VCC, GND, DO — tanpa AO) -> LOW=Terang, HIGH=Gelap
// false = Modul LDR 4-pin (punya pin AO analog 0-4095)
const bool LDR_DIGITAL_ONLY       = true;
const int  LDR_DIGITAL_BRIGHT_RAW = 4095; // Kode digital ternormalisasi saat terang (DO=LOW)
const int  LDR_DIGITAL_DARK_RAW   = 0;  // Kode digital ternormalisasi saat gelap  (DO=HIGH)

// Kalibrasi Polaritas Modul Komparator LM393:
const bool LDR_INVERTED  = true;
const bool RAIN_INVERTED = true;

// ===================== PENGATURAN KECEPATAN REAL-TIME =====================
unsigned long sendIntervalMs         = 2000;  // Pengiriman berkala tiap 2 detik (bisa disinkronkan dari Admin, min 1 detik)
const unsigned long FAST_POLL_MS     = 150;   // Cek perubahan cepat LDR & Raindrop tiap 150 ms
const unsigned long MIN_PUSH_GAP_MS  = 350;   // Batas minimal antar pengiriman instan agar stabil
const unsigned long DHT_CACHE_MS     = 2000;  // DHT11 dibaca maks tiap 2 detik sesuai spesifikasi hardware
const unsigned long HEARTBEAT_MS     = 30000;
const int RAIN_CHANGE_TRIGGER        = 180;   // Langsung kirim jika nilai sensor hujan berubah >= 180 ADC
const int LIGHT_CHANGE_TRIGGER       = 250;   // Langsung kirim jika nilai cahaya berubah >= 250 ADC

unsigned long lastSendMs      = 0;
unsigned long lastFastPollMs  = 0;
unsigned long lastDhtReadMs   = 0;
unsigned long lastHeartbeatMs = 0;

// State terakhir untuk deteksi perubahan instan & fallback DHT
float lastValidTemp = NAN;
float lastValidHum  = NAN;
int   lastSentLight = -1;
int   lastSentRain  = -1;

// Persistent HTTP client (Keep-Alive reuse TCP socket)
WiFiClient wifiClient;
HTTPClient httpIngest;

DHT dht(DHT_PIN, DHT_TYPE);

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.print("[WiFi] Menghubungkan ke ");
  Serial.println(WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false); // Matikan modem sleep agar latensi pengiriman selalu rendah
  WiFi.setAutoReconnect(true);

  if (strlen(WIFI_PASSWORD) == 0) {
    WiFi.begin(WIFI_SSID); // Jaringan Wi-Fi Open (tanpa password)
  } else {
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  }

  unsigned long startAttempt = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startAttempt < 15000) {
    delay(250);
    Serial.print(".");
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n[WiFi] Terhubung! IP ESP32: " + WiFi.localIP().toString());
  } else {
    Serial.println("\n[WiFi] Gagal terhubung, akan dicoba ulang pada siklus berikutnya.");
  }
}

// Rata-rata cepat 6 sampel ADC 12-bit (~6 ms) agar halus sekaligus responsif
int readAdcRawAverage(int pin) {
  long total = 0;
  const int samples = 6;
  for (int i = 0; i < samples; i++) {
    total += analogRead(pin);
    delay(1);
  }
  return constrain((int)(total / samples), 0, 4095);
}

int normalizeAdc(int rawValue, bool inverted) {
  return inverted ? (4095 - rawValue) : rawValue;
}

int readLightNormalized(int &rawOut) {
  if (LDR_DIGITAL_ONLY) {
    int lightDo = digitalRead(LDR_PIN);
    rawOut = lightDo;
    bool bright = LDR_INVERTED ? (lightDo == LOW) : (lightDo == HIGH);
    return bright ? LDR_DIGITAL_BRIGHT_RAW : LDR_DIGITAL_DARK_RAW;
  }
  rawOut = readAdcRawAverage(LDR_PIN);
  return normalizeAdc(rawOut, LDR_INVERTED);
}

int readRainNormalized(int &rawOut) {
  rawOut = readAdcRawAverage(RAIN_PIN);
  return normalizeAdc(rawOut, RAIN_INVERTED);
}

// Baca DHT11 dengan cache 2 detik + retry cepat agar tidak mengganggu push instan LDR/Raindrop
bool readDhtCached(float &outTemp, float &outHum, bool /*forceRefresh*/) {
  unsigned long now = millis();
  if (!isnan(lastValidTemp) && !isnan(lastValidHum) && (now - lastDhtReadMs < DHT_CACHE_MS)) {
    outTemp = lastValidTemp;
    outHum  = lastValidHum;
    return true;
  }

  for (int attempt = 1; attempt <= 2; attempt++) {
    float h = dht.readHumidity();
    float t = dht.readTemperature();
    if (!isnan(h) && !isnan(t) && t >= -40.0 && t <= 100.0 && h >= 0.0 && h <= 100.0) {
      lastValidTemp = t;
      lastValidHum  = h;
      lastDhtReadMs = millis();
      outTemp = t;
      outHum  = h;
      return true;
    }
    delay(60);
  }

  // Jangan mengirim sampel lama seolah-olah baru ketika DHT gagal.
  lastValidTemp = NAN;
  lastValidHum = NAN;
  return false;
}

void sendSensorReading(bool triggeredByChange, int preRainRaw = -1, int preRainAdc = -1, int preLightRaw = -1, int preLightAdc = -1) {
  float temperature = NAN;
  float humidity    = NAN;

  if (!readDhtCached(temperature, humidity, !triggeredByChange)) {
    Serial.println("[DHT11] Gagal membaca sensor! Periksa kabel DATA pada P4 (GPIO 4).");
    return;
  }

  int rainAdcRaw  = preRainAdc;
  int lightAdcRaw = preLightAdc;
  int rainRaw     = (preRainRaw >= 0) ? preRainRaw : readRainNormalized(rainAdcRaw);
  int lightRaw    = (preLightRaw >= 0) ? preLightRaw : readLightNormalized(lightAdcRaw);

  char jsonBuf[256];
  snprintf(
    jsonBuf,
    sizeof(jsonBuf),
    "{\"device_id\":\"%s\",\"temperature\":%.1f,\"humidity\":%.1f,\"light_mode\":\"%s\",\"light_raw\":%d,\"rain_raw\":%d}",
    DEVICE_ID,
    temperature,
    humidity,
    LDR_DIGITAL_ONLY ? "digital" : "analog",
    lightRaw,
    rainRaw
  );

  unsigned long tStart = millis();

  // Gunakan koneksi Keep-Alive agar tidak perlu TCP handshake ulang tiap kali kirim
  httpIngest.setReuse(true);
  httpIngest.begin(wifiClient, SERVER_ENDPOINT);
  httpIngest.setTimeout(3000);
  httpIngest.addHeader("Content-Type", "application/json");
  httpIngest.addHeader("Connection", "keep-alive");
  if (strlen(DEVICE_INGEST_KEY) > 0) {
    httpIngest.addHeader("X-Device-Key", DEVICE_INGEST_KEY);
  }

  int httpCode = httpIngest.POST((uint8_t*)jsonBuf, strlen(jsonBuf));
  unsigned long elapsedMs = millis() - tStart;

  if (httpCode > 0) {
    String response = httpIngest.getString();
    lastSentLight = lightRaw;
    lastSentRain  = rainRaw;

    Serial.printf(
      "[%s %lums] T=%.1fC H=%.1f%% | Rain=%d (AO=%d) | LDR=%d (%s=%d) | HTTP %d\n",
      triggeredByChange ? "INSTANT" : "SYNC",
      elapsedMs,
      temperature,
      humidity,
      rainRaw,
      rainAdcRaw,
      lightRaw,
      LDR_DIGITAL_ONLY ? "DO" : "AO",
      lightAdcRaw,
      httpCode
    );

    // Sinkronkan interval pengiriman dari pengaturan Admin jika tersedia (min 1 detik)
    if (httpCode == 201) {
      int keyPos = response.indexOf("\"sendIntervalSeconds\"");
      if (keyPos >= 0) {
        int colonPos = response.indexOf(':', keyPos);
        if (colonPos >= 0) {
          int serverIntervalSec = response.substring(colonPos + 1).toInt();
          if (serverIntervalSec >= 1 && serverIntervalSec <= 3600) {
            sendIntervalMs = (unsigned long)serverIntervalSec * 1000UL;
          }
        }
      }
    }
    httpIngest.end();
  } else {
    Serial.printf("[HTTP] Gagal mengirim (%s) setelah %lums\n", httpIngest.errorToString(httpCode).c_str(), elapsedMs);
    httpIngest.end(); // Reset socket jika error
  }
}

void sendHeartbeat() {
  if (WiFi.status() != WL_CONNECTED) return;

  const char* ldrLabel = LDR_DIGITAL_ONLY
    ? "LDR LM393 3-Pin (Deteksi Terang/Gelap DO — GPIO 35)"
    : "LDR LM393 4-Pin (Intensitas Cahaya AO — GPIO 35)";

  String payload = "{\"device_id\":\"";
  payload += DEVICE_ID;
  payload += "\",\"sensors\":[";
  payload += "\"DHT11 (Suhu & Kelembapan Udara — GPIO 4)\",";
  payload += "\"Raindrop MH-RD LM393 (Deteksi Hujan — GPIO 34)\",";
  payload += "\"";
  payload += ldrLabel;
  payload += "\"]}";

  WiFiClient hbClient;
  HTTPClient http;
  http.begin(hbClient, HEARTBEAT_URL);
  http.setTimeout(3000);
  http.addHeader("Content-Type", "application/json");
  if (strlen(DEVICE_INGEST_KEY) > 0) {
    http.addHeader("X-Device-Key", DEVICE_INGEST_KEY);
  }
  int code = http.POST(payload);
  Serial.printf("[Heartbeat] Kode %d (%s)\n", code, DEVICE_ID);
  http.end();
  lastHeartbeatMs = millis();
}

void setup() {
  Serial.begin(115200);
  delay(400);
  Serial.println("\n=== WeatherSense ESP-32S (38P) — Real-Time Low-Latency Mode ===");

  analogReadResolution(12); // Rentang 0 - 4095
  analogSetPinAttenuation(RAIN_PIN, ADC_11db);

  pinMode(RAIN_DO_PIN, INPUT);
  if (LDR_DIGITAL_ONLY) {
    pinMode(LDR_PIN, INPUT);
  } else {
    analogSetPinAttenuation(LDR_PIN, ADC_11db);
    pinMode(LDR_DO_PIN, INPUT);
  }

  dht.begin();
  connectWiFi();
  sendHeartbeat();
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
    if (WiFi.status() == WL_CONNECTED) {
      sendHeartbeat();
    }
    return;
  }

  unsigned long now = millis();

  // 1. Jalur Instan (tiap 150 ms): bila LDR atau Raindrop berubah signifikan, langsung kirim!
  if (now - lastFastPollMs >= FAST_POLL_MS) {
    lastFastPollMs = now;
    int rainAdc = 0;
    int lightAdc = 0;
    int curRain  = readRainNormalized(rainAdc);
    int curLight = readLightNormalized(lightAdc);

    bool rainChanged  = (lastSentRain >= 0) && (abs(curRain - lastSentRain) >= RAIN_CHANGE_TRIGGER);
    bool lightChanged = (lastSentLight >= 0) && (abs(curLight - lastSentLight) >= LIGHT_CHANGE_TRIGGER);

    if ((rainChanged || lightChanged) && (now - lastSendMs >= MIN_PUSH_GAP_MS)) {
      lastSendMs = now;
      sendSensorReading(true, curRain, rainAdc, curLight, lightAdc);
    }
  }

  // 2. Jalur Berkala (default tiap 2 detik): kirim pembaruan rutin termasuk suhu & kelembapan DHT11
  if (millis() - lastSendMs >= sendIntervalMs) {
    lastSendMs = now;
    sendSensorReading(false);
  }

  // 3. Heartbeat tiap 30 detik
  if (now - lastHeartbeatMs >= HEARTBEAT_MS) {
    sendHeartbeat();
  }
}
