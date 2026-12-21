# WeatherSense — Fuzzy Logic Mamdani v1

## Tujuan dan ruang lingkup
Model menghitung **indeks kenyamanan lingkungan lokal eksperimental (0–100)** dari suhu, kelembapan dan kebasahan pelat. LDR digital menjadi konteks terang/gelap, bukan pengukuran intensitas atau faktor kenyamanan. Pengukuran kebasahan bukan curah hujan atau bukti hujan aktif. Indeks bukan standar kenyamanan termal seperti PMV ataupun hasil validasi subjek manusia. Aturan adalah rancangan hipotesis yang perlu diuji/kalibrasi pada lokasi pemasangan; skor tidak memiliki satuan fisik.

WeatherSense mempertahankan klasifikasi kondisi dan notifikasi Rule-Based yang telah ada. Fuzzy Mamdani menjadi metode utama untuk skor indeks lingkungan, sedangkan skor rule-based lama (heuristik suhu + kelembapan) disediakan sebagai pembanding, bukan ground truth. Selisih skor bukan ukuran akurasi. Firmware, payload ESP32, tabel database dan posisi GPIO tidak berubah.

## 1. Input dan fungsi keanggotaan

Fungsi shoulder kiri L(x;a,b):
- 1 bila x ≤ a; 0 bila x ≥ b; (b−x)/(b−a) untuk a < x < b.

Fungsi triangle T(x;a,b,c):
- max(0, min((x−a)/(b−a), (c−x)/(c−b))).

Fungsi shoulder kanan R(x;a,b):
- 0 bila x ≤ a; 1 bila x ≥ b; (x−a)/(b−a) untuk a < x < b.

| Input | Himpunan | Bentuk | Parameter |
|---|---|---|---|
| Suhu °C | sejuk | L | 22, 27 |
| Suhu °C | normal | T | 22, 27, 32 |
| Suhu °C | panas | R | 27, 33 |
| RH % | rendah | L | 35, 55 |
| RH % | normal | T | 40, 60, 80 |
| RH % | tinggi | R | 65, 85 |
| Kebasahan ADC | kering | L | 500, 1500 |
| Kebasahan ADC | lembap | T | 500, 1500, 2600 |
| Kebasahan ADC | basah | R | 1500, 2600 |

Untuk LDR 3-pin, light_mode=digital: kode 0 → μ gelap=1, μ terang=0; kode 4095 → kebalikannya. Ini adalah kode normalisasi, bukan 4095 ADC fisik. Untuk perangkat analog, titik tengah threshold gelap/terang menentukan konteks biner. Data legacy yang tidak diketahui modenya tidak dianggap punya pembacaan ADC; kedua antecedent cahaya diberi derajat netral 1. Semua aturan berpasangan terang/gelap memiliki konsekuen identik, sehingga status gelap tidak otomatis mengurangi kenyamanan (dan skor tidak dipengaruhi mode LDR).

Shoulder menutupi domain API yang lebih luas daripada rentang kerja sensor; tidak membuktikan sensor akurat di seluruh domain. Parameter Mamdani v1 tetap untuk reproduksibilitas eksperimen; threshold admin hanya mengubah klasifikasi/notifikasi Rule-Based (dan split cahaya analog), bukan kurva suhu, RH dan kebasahan fuzzy. Ubah model pada membershipFunctions.js setelah kalibrasi dan naikkan MODEL_VERSION.

## 2. Basis aturan

27 konsekuen independen diperluas dengan dua konteks cahaya digital menjadi **54 aturan**. Tiap sel menyatakan konsekuen untuk pelat kering, lembap, dan basah; pada masing-masing sel terdapat dua rule (gelap/terang). Tidak diklaim 54 konsekuen independen.

| Suhu | RH | Kering | Lembap | Basah |
|---|---|---|---|---|
| Sejuk | Rendah | Sedang | Sedang | Rendah |
| Sejuk | Normal | Sedang | Sedang | Rendah |
| Sejuk | Tinggi | Sedang | Rendah | Rendah |
| Normal | Rendah | Sedang | Sedang | Rendah |
| Normal | Normal | Tinggi | Sedang | Sedang |
| Normal | Tinggi | Sedang | Sedang | Rendah |
| Panas | Rendah | Sedang | Rendah | Rendah |
| Panas | Normal | Sedang | Rendah | Rendah |
| Panas | Tinggi | Rendah | Rendah | Rendah |

Contoh R26: IF suhu normal AND RH normal AND pelat kering AND terang THEN kenyamanan tinggi. R25 memiliki kondisi identik kecuali cahaya gelap. Pengaruh pelat basah di sini adalah asumsi kondisi paparan lingkungan; pelat basah tidak membuktikan manusia terkena air.

## 3. Output dan inferensi

Universe skor z ∈ [0,100].
- Rendah: L(z; 25,50) — Tidak nyaman.
- Sedang: T(z; 25,50,75) — Cukup nyaman.
- Tinggi: R(z; 50,75) — Nyaman.

AND: αᵢ = MIN(μ suhu, μ RH, μ kebasahan, μ cahaya).
Implikasi Mamdani: μᵢ(z) = MIN(αᵢ, μ konsekuen(z)).
Agregasi: μagg(z) = MAX seluruh μᵢ(z).
Defuzzifikasi centroid diskret per 1 skor:
z* = Σ(z × μagg(z)) / Σμagg(z), dengan z=0,1,...,100.

Jika denominator nol atau input tidak valid, Mamdani tidak menghasilkan skor rekaan; fallback rule-based ditandai eksplisit pada API/UI. Derajat keanggotaan dan trace diringkas untuk tampilan (4 desimal), tetapi inferensi menggunakan nilai penuh. Skor dibulatkan 2 desimal; kategori hasil: <40 Tidak nyaman, 40 s.d. <60 Cukup nyaman, ≥60 Nyaman. Karena bentuk fungsi keluaran dan centroid, satu aturan tinggi aktif penuh menghasilkan 80,82, bukan 100. Angka 0–100 adalah universe, bukan jaminan skor mencapai ekstrem.

## 4. Contoh hitung aktual

Input: 29°C, RH 65%, pelat ADC 0, LDR terang.

- μ suhu normal=(32−29)/(32−27)=0,6; panas=(29−27)/(33−27)=0,333333…; sejuk=0.
- μ RH normal=(80−65)/(80−60)=0,75; lainnya 0.
- μ kering=1; lainnya 0.
- μ terang=1, gelap=0.
- R26 normal/normal/kering/terang → tinggi, α=min(0,6;0,75;1;1)=0,6.
- R44 panas/normal/kering/terang → sedang, α=min(0,333333…;0,75;1;1)=0,333333….
- Agregasi rendah=0; sedang=0,333333…; tinggi=0,6.
- Σ(z×μagg) ≈ 2379,9333; Σμagg ≈ 34,1333.
- Centroid ≈ **69,72/100 (Nyaman)**.
- Pembanding lama = 94/100 (rumus hanya suhu/RH).

Sampel 27°C, 60%, ADC 0 menghasilkan 80,82; sampel 38°C, 90%, ADC 3500 menghasilkan 19,18. Angka ini adalah hasil algoritma, bukan pengukuran kenyamanan subjektif.

## 5. Implementasi

- backend/src/services/fuzzy/membershipFunctions.js — definisi kurva.
- fuzzification.js — input dan μ.
- fuzzyRules.js — tabel aturan yang diperluas.
- inference.js — MIN dan MAX.
- defuzzification.js — centroid dan kurva agregasi.
- mamdaniService.js — orchestrator + trace.
- analysisService.js — integrasi score fuzzy, pembanding lama, klasifikasi, dan tren.

Endpoint GET /api/sensors/analysis, GET /api/sensors/dashboard dan Socket.IO sensor:update menyediakan analysis.fuzzy (versi, input, memberships, activeRules, outputStrengths, centroid.curve). analysis.comfortIndex adalah skor fuzzy bila tersedia; analysis.comfortMethod menjelaskan metode. analysis.ruleBased mempertahankan indeks sebelumnya. Hasil analisis dihitung saat request/ingest, bukan disimpan sebagai riwayat skor permanen; untuk riset simpan raw reading dan versi algoritma yang digunakan.

Admin /admin/analysis memperlihatkan skor dua metode, kekuatan masing-masing input, active rule table, kurva MIN/MAX serta centroid. Dashboard publik menampilkan skor utama dan metode. Simulasi tidak dicampur dengan data asli.

## 6. Pengujian dan evaluasi
Jalankan npm test dalam backend, npm run build dalam frontend. Regression test mencakup fungsi keanggotaan, 54 kombinasi, centroid contoh, input tidak valid, netralitas LDR, coverage domain, API dan event socket. Pengujian model di komputer bukan validasi fisik. Rencana evaluasi akademik: kalibrasi sensor terhadap alat referensi, kumpulkan sampel berulang dengan kondisi lingkungan serta label kenyamanan dari prosedur evaluasi independen, pisahkan data kalibrasi dan evaluasi, bandingkan MAE untuk skor (jika ada reference score) atau confusion matrix/accuracy untuk kategori. Jangan menyimpulkan akurasi yang lebih tinggi tanpa data evaluasi. Untuk prakiraan cuaca atau curah hujan diperlukan metode dan sensor yang berbeda.
