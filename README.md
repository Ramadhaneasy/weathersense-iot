# WeatherSense IoT — Mini Weather Station

Monitoring lingkungan lokal menggunakan NodeMCU ESP32, DHT11, LDR LM393 3-pin, dan Raindrop MH-RD. React/TypeScript + Vite, Express + Socket.IO, PostgreSQL. Tidak menggunakan Weather API eksternal. Indeks kenyamanan menggunakan Fuzzy Logic Mamdani (dengan Rule-Based sebagai pembanding); klasifikasi deskriptif tetap berbasis aturan. Bukan prakiraan meteorologis.

## Persyaratan
- Node.js 20+ (disarankan versi LTS), npm.
- PostgreSQL 14+ untuk penggunaan jangka panjang.
- Arduino IDE dengan ESP32 board package; lihat [firmware/README.md](firmware/README.md).
- Jaringan Wi-Fi lokal terpercaya untuk ESP32.

## Upgrade proyek lama (jangan hapus data)
1. Backup database dan folder `backend/data` bila menggunakan storage JSON. Simpan file `.env` pribadi. Backup PostgreSQL: `pg_dump -U postgres -Fc weathersense -f weathersense-backup.dump` (gunakan konfigurasi DB sendiri).
2. Terapkan file source baru. Jangan menyalin node_modules; pertahankan .env pribadi.
3. Sesuaikan .env menggunakan backend/.env.example, terutama DEVICE_KEYS_JSON. Buat kunci per perangkat dengan:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Contoh konfigurasi (ganti nilai dengan hasil acak Anda):
   ```dotenv
   DEVICE_KEYS_JSON={"WEATHER-001":"MASUKKAN_KUNCI_ACAK_MINIMAL_32_KARAKTER"}
   ALLOW_UNAUTHENTICATED_DEVICES=false
   ENABLE_SIMULATOR=false
   STORAGE_MODE=postgres
   ```
   JWT_SECRET harus acak minimal 32 karakter untuk production. DEVICE_INGEST_KEY tetap tersedia untuk kompatibilitas development jika JSON kosong, bukan untuk production.
4. Instal dependency backend, lalu **jalankan db:init sebelum start**. Migrasi menambah kolom light_mode dan index; data lama tidak dihapus dan diberi mode legacy karena jenis pengukuran historis tidak diketahui. Jangan menjalankan db:seed jika tidak ingin mengubah password admin yang sudah ada.
   ```bash
   cd backend
   npm ci
   npm run db:init
   npm test
   npm start
   ```
5. Perbarui firmware dan buat secrets.h. Kunci sama dengan entri DEVICE_ID di backend. Firmware lama dapat mengirim payload legacy jika autentikasinya cocok, tetapi data digital baru membutuhkan firmware baru.
6. Terminal terpisah:
   ```bash
   cd frontend
   npm ci
   npm run dev
   ```
   Buka http://localhost:5173; admin http://localhost:5173/admin.

## Instalasi baru
Buat database weathersense di PostgreSQL, salin backend/.env.example menjadi backend/.env, isi DATABASE_URL, JWT_SECRET, ADMIN_INITIAL_EMAIL, ADMIN_INITIAL_PASSWORD dan DEVICE_KEYS_JSON. Jalankan `npm ci`, `npm run db:setup`, dan `npm start` di backend. Frontend seperti di atas. Untuk development tanpa PostgreSQL gunakan STORAGE_MODE=simulation (penyimpanan JSON; tidak otomatis berarti data palsu). NODE_ENV=production mewajibkan STORAGE_MODE=postgres dan kunci unik perangkat. Jangan gunakan placeholder sebagai rahasia sungguhan.

## Firmware & API

```json
{
  "device_id": "WEATHER-001",
  "temperature": 29.5,
  "humidity": 75,
  "light_mode": "digital",
  "light_raw": 4095,
  "rain_raw": 0
}
```
POST /api/sensors/ingest dengan X-Device-Key. Heartbeat: POST /api/devices/heartbeat. Keduanya memakai rate limit 600 request/menit per IP (sesuaikan jika banyak perangkat di balik NAT). Kode LDR digital hanya 0 dan 4095; analog memiliki ADC relatif. API mempertahankan field lama lightPercent sebagai indeks internal untuk grafik; 0/100 pada digital berarti kategori, bukan persentase intensitas. Raindrop: status kering, lembap, basah ringan/sedang/sangat basah; bukan pengukuran mm/jam. DHT cache dibatasi 2 detik, jika gagal seluruh paket sensor tidak dikirim, sementara heartbeat tetap berjalan. Dashboard menampilkan pembacaan terakhir sebagai kedaluwarsa bila tidak diperbarui.

## Penggunaan simulasi
ENABLE_SIMULATOR=true dan pengaturan admin harus diaktifkan bersama. Gunakan perangkat demo manual yang belum memiliki riwayat fisik dan pasangkan ke lokasi melalui API admin. Simulator tidak mengubah lastSeenAt. Pembacaan aktual diprioritaskan dan tren dashboard tidak mencampurkan data simulasi. Penyimpanan data lokal berbeda dari generator simulasi. Untuk deployment nyata, nonaktifkan simulator.

## Riwayat dan kapasitas
- Query riwayat terbaru memilih data DESC dahulu, lalu mengurutkan kembali ASC untuk grafik; grafik dibatasi jumlah sampel, bukan representasi lengkap seluruh periode.
- JSON lokal mempertahankan 3500 record total (LOCAL_MAX_READINGS bisa dinaikkan dengan memperhatikan RAM). Gunakan PostgreSQL untuk riwayat jangka panjang.
- 1 ESP32 dengan interval 2 detik dapat menghasilkan 43.200 record/hari, belum termasuk perubahan instan.
- Retensi PostgreSQL bersifat **manual dan opsional**. Backup terlebih dahulu. Dry-run: `npm run db:prune -- 90`. Perintah hanya menghitung data lebih dari 90 hari. Jika sudah siap dan memahami data akan dihapus permanen: `npm run db:prune -- 90 --confirm`. Tidak ada penghapusan otomatis PostgreSQL.
- CSV ekspor maksimum 5000 record per request; filter tanggal jika diperlukan.

## Frontend
Publik: /. Admin: /admin, /admin/locations, /admin/live, /admin/history, /admin/analysis, /admin/settings, /admin/devices/:id. Halaman admin lama diaktifkan kembali tanpa mengubah konsep dashboard publik. Email alert hanya preferensi (SMTP belum tersedia).

## Deployment
Jalankan frontend `npm run build` dan sajikan dist melalui web server dengan fallback index.html untuk SPA, reverse proxy /api dan /socket.io ke backend (WebSocket upgrade). Untuk browser gunakan HTTPS, CLIENT_URL sesuai origin production, VITE_API_URL=/api dan VITE_SOCKET_URL sesuai origin. ESP32 saat ini memakai HTTP LAN: batasi jaringan/port dan jangan expose endpoint perangkat langsung ke internet. Putar kredensial yang pernah tercatat di commit lama. Tidak ada perubahan historis Git otomatis.

## Fuzzy Logic Mamdani
Versi ini menambah algoritma tanpa perubahan firmware atau skema database dibanding versi fixed sebelumnya. Fuzzifikasi suhu, RH, kebasahan pelat, konteks LDR digital → basis 54 aturan → inferensi MIN–MAX → defuzzifikasi centroid diskret (z=0..100). Model memberikan indeks kenyamanan lingkungan eksperimental; belum tervalidasi sebagai standar kenyamanan termal. Data aktual dan simulasi dibedakan. Lihat [dokumentasi parameter, tabel aturan, perhitungan dan evaluasi](docs/FUZZY_MAMDANI.md).

Bagi pengguna versi fixed: backup project, salin sumber backend/src/services (analysisService.js dan fuzzy/), backend/test, frontend/src/types/index.ts, frontend/src/components/analysis, frontend/src/components/dashboard/UserWeatherView.tsx, frontend/src/pages/WeatherPredictionPage.tsx, README dan docs. Pertahankan .env, secrets.h, data dan database. Restart backend/frontend. Akses /admin/analysis. Tidak perlu upload ulang firmware jika sudah memakai versi fixed.

## Verifikasi
`npm test` di backend menjalankan regression test Fuzzy Mamdani, analisis, autentikasi/ingest, auto-discovery, lokasi, riwayat, serta mock query PostgreSQL. `npm run build` di frontend melakukan typecheck dan build. Uji ESP32 fisik, pengukuran kalibrasi, PostgreSQL sebenarnya dan latensi tetap diperlukan pada perangkat pengguna.
