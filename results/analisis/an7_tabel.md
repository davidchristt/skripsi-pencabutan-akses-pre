# AN7 — timbal balik keamanan dan biaya menurut tiga tataran K7

Dihasilkan `analisis/an7.py` (Tahap 7, K41 AN7). Angka diambil dari tabel terperiksa AN2–AN4 (*commit* `4270d9e`) dan AN6 (*commit* `3a06888`); tidak ada statistik baru. Selisih Vb − Va = rata-rata Vb dikurangi rata-rata Va pada sel yang sama; persen terhadap Va. Label: [HASIL] diambil dari tabel; [FAKTA] tertulis di proposal atau Catatan Keputusan; [KESIMPULAN] tarikan Sistem D. Penilaian “sebanding” (proposal hal. 80) ditulis deskriptif, tanpa bobot atau skor.

## 1. Keamanan per pasangan varian (dari AN6)

| Pasangan | Tataran K7 | Hasil yang berubah | Hasil yang sama | Skenario khusus Varian 3 | M7 terkonfirmasi |
|---|---|---|---|---|---|
| V2 − V1 | pertama | S2: berhasil → gagal | berhasil: S1a, S1b, S3; gagal: S4, S5; tidak berlaku: S6 | — | 0 → 0 |
| V3 − V1 | pertama | S2: berhasil → gagal | berhasil: S1a, S1b, S3; gagal: S4, S5; tidak berlaku: S6 | S2-sub gagal; S2-proxy gagal | 0 → 0 |
| V3 − V2 | kedua | tidak ada | berhasil: S1a, S1b, S3; gagal: S2, S4, S5; tidak berlaku: S6 | S2-sub gagal; S2-proxy gagal | 0 → 0 |

## 2. Biaya per pasangan varian (dari AN3)

[HASIL] Isi sel: selisih (persen). Gas, bita, dan operasi bilangan bulat; ms satu desimal. Untuk latensi, baris “median” dihitung dari median (K41 tambahan versi 62). M2 dan M3 pada seluruh *n* (dasar M9); kode lain pada ujung sumbu; seluruh sel di AN3.

| Kode | Biaya | Satuan | Titik | V2 − V1 | V3 − V1 | V3 − V2 |
|---|---|---|---|---|---|---|
| M2 | pemberian izin; dasar M9 | gas | n = 1 | +856 (+0,1%) | −667.771 (−83,6%) | −668.627 (−83,6%) |
| M2 | pemberian izin; dasar M9 | gas | n = 10 | +6.712 (+0,1%) | −6.660.109 (−98,1%) | −6.666.821 (−98,1%) |
| M2 | pemberian izin; dasar M9 | gas | n = 50 | −1.214 (0,0%) | −33.324.629 (−99,6%) | −33.323.415 (−99,6%) |
| M2 | pemberian izin; dasar M9 | gas | n = 100 | +47.379 (+0,1%) | −66.604.925 (−99,8%) | −66.652.305 (−99,8%) |
| M3 | pencabutan; dasar M9 | gas | n = 1–100, sama pada setiap n | +22 (+0,1%) | +22 (+0,1%) | 0 (0,0%) |
| D1 | pendaftaran berkas | gas | r = 0 | −665 (0,0%) | +109.444 (+6,9%) | +110.109 (+6,9%) |
| D1 | pendaftaran berkas | gas | r = 10 | +7.971 (+0,1%) | −6.525.391 (−79,3%) | −6.533.362 (−79,3%) |
| D2 | versi baru | gas | r = 0 | +665.296 (+113,3%) | +774.582 (+132,0%) | +109.285 (+8,7%) |
| D2 | versi baru | gas | r = 10 | +7.310.253 (+1.245,4%) | +774.589 (+132,0%) | −6.535.664 (−82,8%) |
| D3 | bahan kunci di rantai | bita | r = 0 | 0 (0,0%) | +41 (+31,8%) | +41 (+31,8%) |
| D3 | bahan kunci di rantai | bita | r = 10 | 0 (0,0%) | −1.249 (−88,0%) | −1.249 (−88,0%) |
| D4 | kriptografi saat pendaftaran | operasi | r = 0 | 0 (0,0%) | 0 (0,0%) | 0 (0,0%) |
| D4 | kriptografi saat pendaftaran | operasi | r = 10 | 0 (0,0%) | −10 (−76,9%) | −10 (−76,9%) |
| D5 | kriptografi saat pemberian izin | operasi | n = 1 | 0 (0,0%) | −1 (−50,0%) | −1 (−50,0%) |
| D5 | kriptografi saat pemberian izin | operasi | n = 100 | 0 (0,0%) | −199 (−99,5%) | −199 (−99,5%) |
| D6 | pendaftaran | ms | r = 0, 10 KB | −15,7 (−10,3%) | −18,8 (−12,3%) | −3,1 (−2,2%) |
| D6 | pendaftaran | ms | r = 0, 10 KB (median) | −0,3 (−0,2%) | +0,3 (+0,3%) | +0,6 (+0,5%) |
| D6 | pendaftaran | ms | r = 10, 10 KB | +96,3 (+13,2%) | −624,3 (−85,6%) | −720,6 (−87,3%) |
| D6 | pendaftaran | ms | r = 10, 10 KB (median) | +12,5 (+1,8%) | −581,5 (−84,9%) | −594,0 (−85,2%) |
| D6 | pendaftaran | ms | r = 0, 10 MB | −55,4 (−3,8%) | −82,0 (−5,6%) | −26,6 (−1,9%) |
| D6 | pendaftaran | ms | r = 0, 10 MB (median) | −119,9 (−9,0%) | −131,4 (−9,9%) | −11,6 (−1,0%) |
| D7 | pemberian izin, sesi 8 | ms | n = 1 | +25,5 (+20,6%) | +82,7 (+66,9%) | +57,2 (+38,4%) |
| D7 | pemberian izin, sesi 8 | ms | n = 1 (median) | +22,6 (+18,5%) | +83,0 (+68,1%) | +60,4 (+41,8%) |
| D7 | pemberian izin, sesi 8 | ms | n = 100 | +2.416,9 (+58,9%) | −3.888,5 (−94,8%) | −6.305,3 (−96,8%) |
| D7 | pemberian izin, sesi 8 | ms | n = 100 (median) | +2.498,9 (+68,4%) | −3.447,9 (−94,4%) | −5.946,8 (−96,7%) |
| M4 | menyeluruh | ms | 10 KB | −1,1 (−1,5%) | +161,1 (+222,5%) | +162,2 (+227,3%) |
| M4 | menyeluruh | ms | 10 KB (median) | −2,0 (−3,0%) | +149,2 (+221,6%) | +151,2 (+231,4%) |
| M4 | menyeluruh | ms | 10 MB | −5,9 (−1,9%) | +219,1 (+71,6%) | +225,0 (+74,9%) |
| M4 | menyeluruh | ms | 10 MB (median) | +1,5 (+0,5%) | +139,1 (+46,9%) | +137,6 (+46,1%) |

[HASIL] Pelengkap V2 − V1 tanpa ulangan ber-`nol` (K41 keputusan kedua; versi 61):

| Kode | Titik | Seluruh ulangan | Tanpa `nol` |
|---|---|---|---|
| M2 | n = 10 | +6.712 (+0,1%) | +3.114 (0,0%) |
| M2 | n = 50 | −1.214 (0,0%) | +13.176 (0,0%) |
| M2 | n = 100 | +47.379 (+0,1%) | +25.842 (0,0%) |
| D1 | r = 0 | −665 (0,0%) | +54 (0,0%) |
| D1 | r = 10 | +7.971 (+0,1%) | +776 (0,0%) |

[HASIL] Komponen tambahan Varian 3 (tanpa pembanding; rata-rata, median dalam kurung):

| Kode | Titik | Sesi | ms |
|---|---|---|---|
| M5 | n = 1 | 4 | 7,5 (7,8) |
| M5 | n = 50 | 4 | 8,2 (7,0) |
| M5 | n = 100 | 7 | 7,2 (7,1) |
| M6 | 10 KB | 4 | 6,7 (6,7) |
| M6 | 10 MB | 4 | 6,6 (6,4) |

M5 = durasi pembuatan kunci re-enkripsi saat pemberian izin; M6 = durasi transformasi oleh *proxy*. Permintaan transformasi termasuk jalur M4 Varian 3 (K33), sehingga M6 tidak ditambahkan ke M4. M5 *n* = 100 dari sesi 7, terpisah dari *n* = 1–50 (sesi 4), sesuai K41 T4.

## 3. Keunggulan arsitektural Varian 3 terhadap Varian 2 (K7 tataran kedua; dari AN4)

[HASIL] Kemiringan garis turunan dari kedua ujung sumbu (AN4). Latensi juga dari median. Kemiringan D7 ditulis dua desimal karena nilai Varian 3 kurang dari 0,1 ms per berkas.

| Keunggulan | Kode | Sumbu | Satuan | Varian 1 | Varian 2 | Varian 3 | Sesi |
|---|---|---|---|---|---|---|---|
| pertama | D1 | r | gas per penerima | +663.483 | +664.347 | 0 | 4 |
| pertama | D4 | r | operasi per penerima | +1 | +1 | 0 | 4 |
| pertama | D6 | r | ms per penerima | +57,7 | +68,9 | −2,8 | 4 |
| pertama | D6 (median) | r | ms per penerima | +57,8 | +59,0 | −0,4 | 4 |
| ketiga | M2 | n | gas per berkas | +666.032 | +666.502 | 0 | 4 dan 7 |
| ketiga | D5 | n | operasi per berkas | +2 | +2 | 0 | 4 dan 7 |
| ketiga | D7 | n | ms per berkas | +40,17 | +64,32 | +0,05 | 8 |
| ketiga | D7 (median) | n | ms per berkas | +35,68 | +60,69 | +0,01 | 8 |

Keunggulan kedua (penegakan terpusat) bersifat struktural dan tidak diukur dengan angka (K7; K6).

[HASIL] D7 per *n* di dalam sesi 8 (ms) dan urutan varian dari yang tercepat:

| *n* | Dasar | Varian 1 | Varian 2 | Varian 3 | Urutan |
|---|---|---|---|---|---|
| 1 | rerata | 123,6 | 149,1 | 206,4 | V1 < V2 < V3 |
| 1 | median | 121,9 | 144,5 | 204,9 | V1 < V2 < V3 |
| 10 | rerata | 478,6 | 834,2 | 231,1 | V3 < V1 < V2 |
| 10 | median | 448,7 | 705,9 | 211,0 | V3 < V1 < V2 |
| 50 | rerata | 1.989,9 | 3.351,8 | 318,2 | V3 < V1 < V2 |
| 50 | median | 1.871,3 | 3.137,1 | 202,8 | V3 < V1 < V2 |
| 100 | rerata | 4.100,0 | 6.516,9 | 211,6 | V3 < V1 < V2 |
| 100 | median | 3.654,0 | 6.152,9 | 206,0 | V3 < V1 < V2 |

[HASIL] Varian 2 *n* = 10 memuat 1 baris ber-429. Tanpa baris itu rata-rata 804,9 dan median 704,3 ms (*n* = 29), dan urutannya tetap V3 < V1 < V2 (K40 keputusan kelima; AN2).

[HASIL] D7 Varian 3 di sesi 8, total dan tanpa porsi pembacaan klien (P-3; K40 keputusan kelima); rata-rata, median dalam kurung (ms):

| *n* | Total | Tanpa pembacaan klien (P-3) |
|---|---|---|
| 1 | 206,4 (204,9) | 182,3 (181,9) |
| 10 | 231,1 (211,0) | 202,3 (185,6) |
| 50 | 318,2 (202,8) | 295,2 (181,0) |
| 100 | 211,6 (206,0) | 188,5 (182,3) |

- [HASIL] Median total 202,8–211,0 ms dan median P-3 181,0–185,6 ms pada keempat tingkat *n*. Rata-rata *n* = 50 jauh di atas mediannya karena nilai terbesar sel itu, 3.567,6 ms (P-3: 3.546,5 ms); tidak ada nilai yang dibuang (K40 keputusan kelima).
- [FAKTA] K40 tambahan versi 59 menyebut ini biaya tetap jalur PRE (layanan pembantu dan *proxy*) ± 180–200 ms, yang disajikan apa adanya sebagai bagian timbal balik K7.

## 4. Temuan per tataran

### Tataran pertama: Varian 2 dan 3 terhadap Varian 1 (sebelum–sesudah)

- [HASIL] Keamanan: S2 berubah dari berhasil menjadi gagal pada kedua varian; skenario lain tetap; M7 terkonfirmasi tetap 0 (bagian 1).
- [HASIL] Varian 2: M2 (dasar M9) berubah 0,0% sampai +0,1% pada seluruh *n*, dan M3 +22 (+0,1%). D2 naik +665.296 (+113,3%) pada *r* = 0 dan +7.310.253 (+1.245,4%) pada *r* = 10. M4 berubah −3,5% sampai +3,8% dari rata-rata dan −3,0% sampai +4,2% dari median (sesi 4). D7 (sesi 8) +25,5 (+20,6%) pada *n* = 1 dan +2.416,9 (+58,9%) pada *n* = 100.
- [HASIL] Varian 3: M2 berubah −667.771 (−83,6%) pada *n* = 1 dan −66.604.925 (−99,8%) pada *n* = 100; M3 +22 (+0,1%). D2 naik +774.582 (+132,0%) pada *r* = 0 dan +774.589 (+132,0%) pada *r* = 10. M4 naik +136,2 sampai +219,1 ms dari rata-rata dan +139,1 sampai +157,1 ms dari median pada 10 KB–10 MB (sesi 4); M5 dan M6 di bagian 2. D7 (sesi 8) +82,7 (+66,9%) pada *n* = 1 dan −3.888,5 (−94,8%) pada *n* = 100.
- [KESIMPULAN] Pada kedua varian, biaya menutup S2 hampir tidak tercermin di M9 (Tabel 3.3: selisih M2 dan M3). Selisih M3 kedua varian dan selisih M2 Varian 2 sangat kecil (bagian 2), sedangkan selisih M2 Varian 3 justru negatif, karena pemberian izin Varian 3 tidak menyimpan bungkusan per berkas (K17 keputusan kelima, alasan keempat). Pada Varian 2 biaya itu muncul di D2 dan tumbuh dengan jumlah penerima aktif, karena setiap versi baru membawa kunci AES baru yang dibungkus untuk setiap penerima (K2, kebijakan kunci per versi). Pada Varian 3 biaya itu berupa kenaikan gas versi baru (D2) yang hampir sama berapa pun jumlah penerimanya, latensi tambahan pada setiap ukuran berkas yang diuji, dan kehadiran *proxy* yang dipercaya sebagian (K6).
- [KESIMPULAN] Sebanding atau tidaknya bergantung pada pola pemakaian, bukan pada satu angka. Terhadap Varian 1, Varian 2 hampir tidak mengubah M2 dan M4; tambahannya ada pada gas versi baru (D2), yang membesar menurut jumlah penerima aktif, dan pada latensi pemberian izin (D7). Varian 3 menambah latensi menyeluruh (M4) pada setiap ukuran berkas dan latensi pemberian izin pada *n* = 1 (biaya tetap jalur PRE, bagian 3), tetapi gas pendaftaran, versi baru, dan pemberian izinnya hampir tidak bergantung pada jumlah penerima dan berkas (bagian 2 dan 3).

### Tataran kedua: Varian 3 terhadap Varian 2

- [HASIL] Keamanan S2 sama: gagal pada kedua varian; Varian 3 juga diuji S2-sub dan S2-proxy, keduanya gagal, masing-masing karena gagal verifikasi *cfrag* dan ditolak *proxy* (bagian 1; AN6).
- [FAKTA] Catatan penafsiran pada Catatan Keputusan bagian 2: bila Varian 2 dan Varian 3 sama-sama gagal pada S2, kebijakan kunci baru per versi sudah memadai untuk menutup S2, dan sumbangan PRE terletak pada aspek arsitektural (K7 tataran kedua).
- [HASIL] Keunggulan pertama (penulis tidak perlu tahu daftar penerima): kemiringan D1 Varian 2 +664.347 lawan Varian 3 0 gas per penerima; D4 +1 lawan 0 operasi; D6 +68,9 lawan −2,8 ms per penerima (median +59,0 lawan −0,4). Pada *r* = 10, V3 − V2: D1 −6.533.362 (−79,3%), D6 −720,6 (−87,3%). Pada *r* = 0 Varian 3 lebih mahal: D1 +110.109 (+6,9%), D2 +109.285 (+8,7%).
- [HASIL] Keunggulan ketiga (izin dapat diberikan setelah berkas ditulis): kemiringan M2 Varian 2 +666.502 lawan Varian 3 0 gas per berkas; D5 +2 lawan 0 operasi; D7 +64,32 lawan +0,05 ms per berkas di sesi 8 (median +60,69 lawan +0,01). Di sesi 8 Varian 3 paling lambat pada *n* = 1 dan paling cepat pada *n* = 10, 50, dan 100, baik dari rata-rata maupun median (bagian 3).
- [HASIL] Biaya Varian 3 terhadap Varian 2: M4 +142,9 sampai +225,0 ms dari rata-rata dan +137,6 sampai +154,2 ms dari median pada 10 KB–10 MB (sesi 4); D7 *n* = 1 +57,2 (+38,4%) (sesi 8).
- [KESIMPULAN] Keunggulan pertama dan ketiga terukur jelas: biaya Varian 2 tumbuh menurut jumlah penerima dan jumlah berkas, sedangkan kemiringan Varian 3 hampir datar. Harganya biaya tetap Varian 3: latensi menyeluruh M4 lebih tinggi pada setiap ukuran berkas, dan gas D1 serta D2 pada *r* = 0 dan latensi D7 pada *n* = 1 juga lebih tinggi daripada Varian 2; yang terakhir ini karena biaya tetap jalur PRE (bagian 3). Mulai *r* = 1 (D1, D2, D6) dan *n* = 10 (D7) Varian 3 lebih rendah; untuk M2 Varian 3 sudah lebih rendah sejak *n* = 1.

### Tataran ketiga: bahan yang diperoleh sebelum pencabutan

- [HASIL] S1a dan S1b berhasil pada ketiga varian (bagian 1); tidak ada biaya pembeda.
- [FAKTA] Proposal hal. 80 menyebut ketidakmampuan menarik kembali data yang telah diunduh sebelum pencabutan sebagai keterbatasan yang tetap melekat; K7 menempatkannya sebagai tataran ketiga.

## 5. Keterbatasan yang wajib dinyatakan [FAKTA]

- K15: kunci AES dikodekan base64 sebelum dibungkus (bungkusan 129 bita), pilihan yang lebih kecil sehingga biaya Varian 1 dan 2 tidak digelembungkan; Varian 1 dan 2 juga menyimpan bungkusan untuk pasien.
- K17 keputusan kelima: izin berlaku per pasien. Keunggulan ketiga hanya terukur bersih karena itu; pembagian per berkas yang kriptografis pada Varian 3 menuntut kfrag per berkas, sehingga keunggulan ini hilang (K7).
- K7, batas tataran kedua (analisis rancangan, tanpa skenario uji): pada Varian 2, transaksi `tambahVersi` yang masuk sesudah pencabutan tetap menyimpan bungkusan bagi pihak yang baru dicabut; pada Varian 3 jeda itu tidak ada.
- K6: keunggulan kedua bersifat struktural. Yang berpindah ke *proxy* hanya peran penegak izin; *proxy* dipercaya sebagian, dan penulis tetap dipercaya membuat *capsule* untuk pasien serta tidak membocorkan kunci AES dan *plaintext*.
- K40 tambahan versi 59: angka mutlak latensi bergantung lingkungan dan dapat berbeda ± dua kali antarsesi. Klaim D7 hanya dari perbandingan di dalam sesi 8; D7 tidak dijumlahkan atau dibandingkan dengan M4, D6, M5, dan M6 (sesi 4 dan 7).
- K32: gas diukur di Sepolia di bawah aturan Glamsterdam (EIP-8037). Selisih antarvarian sahih karena aturannya sama, tetapi aturan itu menaikkan biaya penyimpanan, termasuk bungkusan per penerima pada Varian 1 dan 2.
