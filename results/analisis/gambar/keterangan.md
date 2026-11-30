# Draf keterangan gambar BAB IV (langkah 7.2-g)

Dibuat `analisis/gambar.py` (K41 tambahan versi 62, keputusan kedua) hanya dari tabel terperiksa di `results/analisis/`; diperiksa `analisis/pemeriksa/periksa_gambar.py`. Nomor gambar di naskah ditentukan saat penulisan BAB IV. Penanda dan jenis garis sama di semua gambar: Varian 1 lingkaran dan garis utuh, Varian 2 persegi dan garis putus-putus, Varian 3 segitiga dan garis titik-titik. Angka di keterangan diambil dari tabel yang sama.

| Tabel masukan | SHA-256 |
|---|---|
| `an2_gas.csv` | `6b6653b38ce879f977e3f59cf114aa883714bb24391b9e6671142002706cc03a` |
| `an2_latensi.csv` | `cb672a08fb9a1d5174b19334d40aa6cc6d22bd737956cc8767ab9fbca094bdc3` |
| `an2_pencilan.csv` | `6fa9dcd0f6f61a41b132ca2dbbda1404af7e2a628a82ab826bb6d1d9fec421d5` |
| `an4_titik.csv` | `aa6fb4e8709523d1077e366b238fa2b8e9896e5a0f215b8065c1b809f15c014b` |

## Gambar 1. Gas pemberian izin (M2) terhadap jumlah berkas pasien *n*

Berkas: `results/analisis/gambar/gambar1_m2_n.svg`

Titik: rata-rata per sel (angka utama), dihubungkan garis lurus; sumbu linear; tanpa batang galat. Sumber: Sepolia; *n* = 1, 10, dan 50 dari sesi 4, *n* = 100 dari sesi 7; 30 ulangan per sel. M2 Varian 3 tetap 130.750 gas pada semua *n*, sehingga garisnya berimpit dengan sumbu mendatar pada skala ini. Garis Varian 1 dan 2 hampir berimpit (tabel AN3).

## Gambar 2. Gas pendaftaran (D1) terhadap jumlah penerima aktif *r*

Berkas: `results/analisis/gambar/gambar2_d1_r.svg`

Titik: rata-rata per sel (angka utama), dihubungkan garis lurus; sumbu linear; tanpa batang galat. Sumber: Sepolia sesi 4. Titik *r* = 0 adalah gabungan lima ukuran berkas (150 ulangan; syarat T2 terpenuhi); *r* = 1, 5, 10 adalah sel 10 KB (30 ulangan per sel). Garis Varian 1 dan 2 hampir berimpit (tabel AN3).

## Gambar 3. Latensi sisi klien saat pemberian izin (D7) terhadap jumlah berkas pasien *n*

Berkas: `results/analisis/gambar/gambar3_d7_n.svg`

Titik: rata-rata per sel (angka utama), dihubungkan garis lurus; sumbu linear; tanpa batang galat. Sumber: Sepolia sesi 8, 30 ulangan per sel. Latensi diukur dengan laptop dalam Legion Quiet Mode. Angka mutlak D7 hanya dibandingkan di dalam sesi 8. Pelengkap: sel Varian 2 *n* = 10 memuat 1 baris ber-429 (rata-rata tanpa baris itu 804,9 ms, tabel AN2).

## Gambar 4. Latensi sisi klien saat pendaftaran (D6) terhadap jumlah penerima aktif *r*

Berkas: `results/analisis/gambar/gambar4_d6_r.svg`

Titik: rata-rata per sel (angka utama), dihubungkan garis lurus; sumbu linear; tanpa batang galat. Sumber: Sepolia sesi 4, sel 10 KB, 30 ulangan per sel. Latensi diukur dengan laptop dalam Legion Quiet Mode.

## Gambar 5. (a) Latensi menyeluruh (M4) dan (b) durasi transformasi oleh *proxy* (M6) terhadap ukuran berkas

Berkas: `results/analisis/gambar/gambar5_m4_m6_ukuran.svg`

Titik: rata-rata per sel (angka utama), dihubungkan garis lurus; sumbu linear; tanpa batang galat. Sumber: Sepolia sesi 4, 30 ulangan per sel; titik 10 KB, 100 KB, 1 MB, 5 MB, dan 10 MB (MB = 2^20 bita). Pada sumbu linear, titik 10 KB dan 100 KB berdekatan. M6 hanya ada pada Varian 3. Latensi diukur dengan laptop dalam Legion Quiet Mode.

## Gambar 6. Sebaran latensi sisi klien saat pendaftaran (D6) per sel

Berkas: `results/analisis/gambar/gambar6_d6_boxplot.svg`

Kotak: Q1–Q3 (metode *inclusive*); garis tebal di dalam kotak: median; penanda: rata-rata (bentuk sama dengan grafik garis); *whisker*: data terjauh dalam 1,5 × IQR dari tepi kotak; lingkaran kecil: titik di luar *whisker*, tetap ditampilkan dan tidak dibuang. Setiap panel memakai skala sumbu tegak sendiri, mulai dari nol. Sumber: Sepolia sesi 4, 30 ulangan per sel. Latensi diukur dengan laptop dalam Legion Quiet Mode.

## Gambar 7. Sebaran (a) latensi menyeluruh (M4) per ukuran berkas dan (b) latensi sisi klien saat pemberian izin (D7) per *n*

Berkas: `results/analisis/gambar/gambar7_m4_d7_boxplot.svg`

Kotak: Q1–Q3 (metode *inclusive*); garis tebal di dalam kotak: median; penanda: rata-rata (bentuk sama dengan grafik garis); *whisker*: data terjauh dalam 1,5 × IQR dari tepi kotak; lingkaran kecil: titik di luar *whisker*, tetap ditampilkan dan tidak dibuang. Setiap panel memakai skala sumbu tegak sendiri, mulai dari nol. Sumber: Sepolia; (a) M4 sesi 4, (b) D7 sesi 8; 30 ulangan per sel. Latensi diukur dengan laptop dalam Legion Quiet Mode. Pelengkap D7: sel Varian 2 *n* = 10 memuat 1 baris ber-429 (rata-rata tanpa baris itu 804,9 ms, tabel AN2).
