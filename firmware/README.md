# Firmware WeatherSense — ESP32 (38-pin)

Board: ESP32 Dev Module (NodeMCU ESP-32S). Gunakan suplai 3,3 V dan GND bersama; **jangan memasukkan sinyal 5 V ke GPIO ESP32**. Pastikan pinout sesuai modul fisik.

| Modul | Sambungan |
|---|---|
| DHT11 3-pin | VCC → 3V3, DATA → GPIO4, GND → GND |
| LDR LM393 3-pin | VCC → 3V3, DO → GPIO35, GND → GND |
| MH-RD / LM393 | VCC → 3V3, AO → GPIO34, GND → GND, DO opsional GPIO26 |

GPIO34 dan GPIO35 merupakan input. ADC1 digunakan untuk pembacaan analog ketika Wi-Fi aktif.
LDR default **digital**: 0 = gelap, 4095 = terang adalah kode normalisasi, bukan ADC atau lux. Sesuaikan potensiometer komparator dan periksa polaritas dengan Serial Monitor; ubah LDR_INVERTED jika terbalik. Bila kelak memakai LDR 4-pin AO, ubah LDR_DIGITAL_ONLY=false, sambungkan AO ke GPIO35, dan kalibrasi polaritas.

MH-RD membaca kebasahan relatif, bukan curah hujan. Periksa nilai kering/basah dan sesuaikan RAIN_INVERTED serta threshold backend. Pelat yang masih basah tidak membuktikan hujan sedang berlangsung.

## Instalasi di Arduino IDE
1. Pasang board package **esp32 by Espressif Systems**, library **DHT sensor library** (Adafruit) dan **Adafruit Unified Sensor**. ArduinoJson tidak diperlukan.
2. Salin `weathersense_esp32/secrets.example.h` menjadi `secrets.h` di folder yang sama; isikan SSID, password, IP LAN server, DEVICE_ID, API key yang sesuai dengan DEVICE_KEYS_JSON backend.
3. Buka `weathersense_esp32.ino`, pilih ESP32 Dev Module, pilih COM port, upload.
4. Buka Serial Monitor 115200 baud. Harapkan heartbeat HTTP 200 dan ingest HTTP 201.
5. Login admin, pasangkan perangkat yang terdeteksi dengan lokasi aktif.
6. Uji terang/gelap, basahi dan keringkan pelat hujan, putuskan DHT11 (data tidak boleh terus diperbarui dengan nilai lama), lalu sambungkan ulang.

Firmware menggunakan HTTP pada LAN terpercaya; jangan meneruskan port ingest langsung ke internet. HTTPS eksternal memerlukan firmware dengan TLS/CA tepercaya atau gateway LAN yang aman. File secrets.h diabaikan Git. Jika kredensial lama sudah pernah tercatat di commit publik, rotasi kredensial tersebut.
