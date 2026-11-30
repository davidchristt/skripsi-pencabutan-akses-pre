# AN5 — sesi pengukuran, M5 per sesi, dan lampiran D7

Dihasilkan `analisis/an5.py` (Tahap 7, K41). Waktu dalam WIB (UTC + 7). Sesi `osaka` (Hardhat lokal) berpenomoran sendiri dan tidak termasuk tabel ini. Tanpa uji inferensial (K41 T5).

## Sesi pengukuran Sepolia (P-5)

RTT awal: median 10 panggilan `eth_blockNumber` di awal sesi (`ukur6.js`, `ukurD7.js`). Label koneksi dikoreksi menurut `koreksi_koneksi.csv` (K40 keputusan keempat).

| Sesi | Mulai | Isi | Koneksi tercatat → sesudah koreksi | RTT awal, ms (rentang) | Baris resmi | Baris lain | Sel latensi resmi | Akhir sesi menurut log |
|---|---|---|---|---|---|---|---|---|
| 1 | 26/11 16.00 | PERIKSA_SAJA | utama → lain; lokasi: belum di rumah (sebelum peneliti tiba di rumah) | 27,3 (23,2–30,4) | 0 | — | — | periksa saja |
| 2 | 26/11 20.02 | persiapan Varian 1, Varian 2 | utama | 22,1 (21,1–28,1) | 0 | — | — | galat: request timeout (code=TIMEOUT, version=6.17.0) |
| 3 | 26/11 21.50 | persiapan Varian 2, Varian 3 | utama | 23,4 (20,2–38,7) | 0 | — | — | Ctrl+C |
| 4 | 26/11 22.26 | persiapan Varian 3; pengukuran M2 M3 M4 M5 M6 D1 D2 D3 D4 D5 D6 D7 | utama | 23,6 (22,4–29,4) | 4.634 | 279 (D7-lama-sesi4: 279) | M4 5 M5 3 M6 5 D6 8 | Ctrl+C |
| 5 | 27/11 07.40 | gagal saat mulai (getaddrinfo ENOTFOUND) | utama → lain; lokasi: kantor | — | 0 | — | — | tidak tercatat di log |
| 6 | 27/11 07.45 | pengukuran M3 | utama → lain; lokasi: kantor | 23,9 (22,4–27,6) | 12 | — | — | Ctrl+C |
| 7 | 27/11 18.24 | pengukuran M2 M3 M5 D5 D7 | utama | 23,7 (21,8–28,1) | 322 | 93 (D7-lama-n100-sesi7: 93) | M5 1 | rencana selesai |
| 8 | 29/11 17.11 | pengukuran M2 M5 D5 D7 | utama | 23,3 (22,5–28,5) | 372 | 868 (pemeriksa-sesi8: 868) | D7 4 | rencana selesai |

Baris resmi dan baris lain termasuk baris pemanasan. Sel latensi resmi: kode dan jumlah sel.

## M5 per sesi (P-5; K41 T4 dan T5)

Durasi pembuatan kunci re-enkripsi, Varian 3. Sesi 8 hanya pemeriksa (K40 tambahan versi 59).

| Sesi | Kedudukan | Tingkat *n* | Ulangan | Median [Q1; Q3] | Rata-rata ± SD | Terkecil–terbesar |
|---|---|---|---|---|---|---|
| 4 | resmi | 1, 10, 50 | 90 | 7,47 [5,97; 9,59] | 7,80 ± 2,71 | 2,67–16,87 |
| 7 | resmi | 100 | 30 | 7,07 [6,33; 7,85] | 7,17 ± 1,04 | 5,40–9,53 |
| 8 | pemeriksa-sesi8 | 1, 10, 50, 100 | 120 | 4,09 [2,86; 7,51] | 4,98 ± 2,71 | 2,02–12,12 |

M5 memakai dua desimal di tabel ini agar sebanding dengan Laporan tambahan D7 bagian 5.

## Lampiran pelaksanaan: D7 *n* = 100, sesi 7 lawan sesi 8 (K40 tambahan versi 59)

**Bukan hasil D7 dan tidak digabung.** Bukti temuan bahwa angka mutlak latensi bergantung pada sesi; klaim D7 hanya dari perbandingan di dalam sesi 8. Sesi 7 = kelompok `D7-lama-n100-sesi7`.

| Ukuran (ms) | Varian 1: sesi 7 → sesi 8 | Varian 2: sesi 7 → sesi 8 | Varian 3: sesi 7 → sesi 8 |
|---|---|---|---|
| Rata-rata ± SD | 5.563,8 ± 1.346,4 → 4.100,0 ± 1.221,2 (−26,3%) | 9.543,9 ± 4.093,5 → 6.516,9 ± 815,6 (−31,7%) | 795,6 ± 2.934,1 → 211,6 ± 51,2 (−73,4%) |
| Median | 5.470,5 → 3.654,0 (−33,2%) | 8.144,2 → 6.152,9 (−24,5%) | 230,3 → 206,0 (−10,5%) |
| Median waktu per pembacaan (`rpc_ms` / `rpc`) | 24,7 → 23,0 | 23,8 → 22,9 | 23,3 → 22,3 |
| Median sisa di luar pembacaan klien dan pengiriman | 2.865,9 → 1.253,4 (−56,3%) | 3.034,0 → 1.450,3 (−52,2%) | 171,9 → 157,4 (−8,4%) |
| Baris ber-429 | 3 → 0 | 6 → 0 | 2 → 0 |

Median waktu per pembacaan, ketiga varian digabung: sesi 7 23,9 ms, sesi 8 22,9 ms. Pada Varian 3, sisa masih memuat empat pembacaan rantai oleh *proxy*.

## Kejadian pengukuran (lampiran pelaksanaan)

Dari `pengecualian_data.csv` (kolom alasan); penyebab perlambatan tetap "tidak diketahui" (K40).

| Kelompok | Alasan |
|---|---|
| `D7-lama-sesi4` | perlambatan mulai 27 November 2026 02.42 WIB: waktu per pembacaan rantai naik dari 22-34 ms menjadi median 0,91 s, dan 249 dari 270 baris tanpa pemanasan >= 100 ms per pembacaan; penyebab tidak diketahui; seluruh baris D7 sesi 4 diganti pengukuran ulang sesi 8 |
| `D7-lama-n100-sesi7` | keempat tingkat n diukur ulang dalam satu sesi (sesi 8) agar D7 tidak terbaur antarsesi; data semula n1-n50 di sesi 4 dan n100 di sesi 7 |
| `pemeriksa-sesi8` | data resmi pengukuran ulang hanya D7; baris M2, D5, dan M5 yang ikut tercatat menjadi pemeriksa; M2 n100 Varian 1-2 memuat tambahan calldata nomor berkas pasien baru (+/- 1.200 gas) yang tidak boleh masuk data resmi |
