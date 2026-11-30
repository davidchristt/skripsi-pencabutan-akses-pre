# AN4 — pola pertumbuhan

Dihasilkan `analisis/an4.py` (Tahap 7, K41). Garis turunan dari dua titik ujung (K40 keputusan ketiga): kemiringan = (*y* akhir − *y* awal) / (*x* akhir − *x* awal), dari rata-rata seluruh ulangan. Titik tengah adalah pemeriksa kelurusan: simpangan = (*y* terukur − *y* garis) / *y* garis × 100. Perubahan ujung = (*y* akhir − *y* awal) / *y* awal × 100. Tanpa ambang uji; "tetap atau meningkat" dijawab secara deskriptif. MB = 2^20 bita. Untuk latensi (D6, D7, M4, M5, M6), garis yang sama juga ditarik dari median sebagai pelengkap (K41 tambahan versi 62); angka utama tetap rata-rata.

## Sumbu ukuran berkas (titik 10 KB, 100 KB, 1 MB, 5 MB, 10 MB)

| Kode | Varian | Basis | Garis turunan dari titik | Kemiringan | Perubahan ujung | Simpangan titik tengah | Sesi |
|---|---|---|---|---|---|---|---|
| D6 | 1 | rata-rata | 10 KB dan 10 MB | +130,9 ms/MB | +858,6% | 100 KB: −33,2%; 1 MB: −32,1%; 5 MB: −20,3% | 4 |
| D6 | 1 | median | 10 KB dan 10 MB | +122,2 ms/MB | +1.140,7% | 100 KB: −8,9%; 1 MB: −24,9%; 5 MB: −43,8% | 4 |
| D6 | 2 | rata-rata | 10 KB dan 10 MB | +126,9 ms/MB | +928,2% | 100 KB: −21,7%; 1 MB: −31,4%; 5 MB: −21,2% | 4 |
| D6 | 2 | median | 10 KB dan 10 MB | +110,3 ms/MB | +1.031,6% | 100 KB: −5,8%; 1 MB: −20,8%; 5 MB: −42,4% | 4 |
| D6 | 3 | rata-rata | 10 KB dan 10 MB | +124,6 ms/MB | +931,8% | 100 KB: −10,7%; 1 MB: −11,3%; 5 MB: −33,6% | 4 |
| D6 | 3 | median | 10 KB dan 10 MB | +109,1 ms/MB | +1.014,7% | 100 KB: −7,2%; 1 MB: −25,9%; 5 MB: −41,4% | 4 |
| M4 | 1 | rata-rata | 10 KB dan 10 MB | +23,4 ms/MB | +322,8% | 100 KB: −4,9%; 1 MB: −0,5%; 5 MB: +0,5% | 4 |
| M4 | 1 | median | 10 KB dan 10 MB | +23,0 ms/MB | +341,0% | 100 KB: −1,2%; 1 MB: −0,3%; 5 MB: −2,9% | 4 |
| M4 | 2 | rata-rata | 10 KB dan 10 MB | +22,9 ms/MB | +320,8% | 100 KB: +0,3%; 1 MB: −0,6%; 5 MB: −1,2% | 4 |
| M4 | 2 | median | 10 KB dan 10 MB | +23,3 ms/MB | +356,8% | 100 KB: +6,0%; 1 MB: +2,0%; 5 MB: +0,5% | 4 |
| M4 | 3 | rata-rata | 10 KB dan 10 MB | +29,2 ms/MB | +124,9% | 100 KB: +3,5%; 1 MB: −5,9%; 5 MB: −14,0% | 4 |
| M4 | 3 | median | 10 KB dan 10 MB | +22,0 ms/MB | +101,4% | 100 KB: +3,3%; 1 MB: −0,7%; 5 MB: +1,5% | 4 |
| M6 | 3 | rata-rata | 10 KB dan 10 MB | 0,0 ms/MB | −1,9% | 100 KB: +4,6%; 1 MB: +0,9%; 5 MB: −2,6% | 4 |
| M6 | 3 | median | 10 KB dan 10 MB | 0,0 ms/MB | −5,2% | 100 KB: +2,3%; 1 MB: +0,5%; 5 MB: +0,2% | 4 |

## Sumbu jumlah berkas pasien *n* (titik 1, 10, 50, 100)

| Kode | Varian | Basis | Garis turunan dari titik | Kemiringan | Perubahan ujung | Simpangan titik tengah | Sesi |
|---|---|---|---|---|---|---|---|
| M2 | 1 | rata-rata | *n* = 1 dan *n* = 100 | +666.032 gas/berkas | +8.257,4% | *n* = 10: 0,0%; *n* = 50: +0,1% | 4, 7 |
| M2 | 2 | rata-rata | *n* = 1 dan *n* = 100 | +666.502 gas/berkas | +8.254,4% | *n* = 10: 0,0%; *n* = 50: 0,0% | 4, 7 |
| M2 | 3 | rata-rata | *n* = 1 dan *n* = 100 | 0 gas/berkas | 0,0% | *n* = 10: 0,0%; *n* = 50: 0,0% | 4, 7 |
| M3 | 1 | rata-rata | *n* = 1 dan *n* = 100 | 0 gas/berkas | 0,0% | *n* = 10: 0,0%; *n* = 50: 0,0% | 4, 6, 7 |
| M3 | 2 | rata-rata | *n* = 1 dan *n* = 100 | 0 gas/berkas | 0,0% | *n* = 10: 0,0%; *n* = 50: 0,0% | 4, 6, 7 |
| M3 | 3 | rata-rata | *n* = 1 dan *n* = 100 | 0 gas/berkas | 0,0% | *n* = 10: 0,0%; *n* = 50: 0,0% | 4, 6, 7 |
| D5 | 1 | rata-rata | *n* = 1 dan *n* = 100 | +2,0 operasi/berkas | +9.900,0% | *n* = 10: 0,0%; *n* = 50: 0,0% | 4, 7 |
| D5 | 2 | rata-rata | *n* = 1 dan *n* = 100 | +2,0 operasi/berkas | +9.900,0% | *n* = 10: 0,0%; *n* = 50: 0,0% | 4, 7 |
| D5 | 3 | rata-rata | *n* = 1 dan *n* = 100 | 0,0 operasi/berkas | 0,0% | *n* = 10: 0,0%; *n* = 50: 0,0% | 4, 7 |
| D7 | 1 | rata-rata | *n* = 1 dan *n* = 100 | +40,2 ms/berkas | +3.216,1% | *n* = 10: −1,4%; *n* = 50: −4,9% | 8 |
| D7 | 1 | median | *n* = 1 dan *n* = 100 | +35,7 ms/berkas | +2.896,6% | *n* = 10: +1,3%; *n* = 50: +0,1% | 8 |
| D7 | 2 | rata-rata | *n* = 1 dan *n* = 100 | +64,3 ms/berkas | +4.269,8% | *n* = 10: +14,6%; *n* = 50: +1,5% | 8 |
| D7 | 2 | median | *n* = 1 dan *n* = 100 | +60,7 ms/berkas | +4.157,2% | *n* = 10: +2,2%; *n* = 50: +0,6% | 8 |
| D7 | 3 | rata-rata | *n* = 1 dan *n* = 100 | +0,1 ms/berkas | +2,5% | *n* = 10: +11,7%; *n* = 50: +52,3% | 8 |
| D7 | 3 | median | *n* = 1 dan *n* = 100 | 0,0 ms/berkas | +0,5% | *n* = 10: +2,9%; *n* = 50: −1,3% | 8 |
| M5 | 3 | rata-rata | *n* = 1 dan *n* = 50 | 0,0 ms/berkas | +9,4% | *n* = 10: +0,8% | 4 |
| M5 | 3 | median | *n* = 1 dan *n* = 50 | 0,0 ms/berkas | −10,4% | *n* = 10: −2,8% | 4 |

## Sumbu jumlah penerima aktif *r* pada 10 KB (titik 0, 1, 5, 10)

| Kode | Varian | Basis | Garis turunan dari titik | Kemiringan | Perubahan ujung | Simpangan titik tengah | Sesi |
|---|---|---|---|---|---|---|---|
| D1 | 1 | rata-rata | *r* = 0 dan *r* = 10 | +663.483 gas/penerima | +416,1% | *r* = 1: 0,0%; *r* = 5: +0,1% | 4 |
| D1 | 2 | rata-rata | *r* = 0 dan *r* = 10 | +664.347 gas/penerima | +416,8% | *r* = 1: 0,0%; *r* = 5: 0,0% | 4 |
| D1 | 3 | rata-rata | *r* = 0 dan *r* = 10 | 0 gas/penerima | 0,0% | *r* = 1: 0,0%; *r* = 5: 0,0% | 4 |
| D3 | 1 | rata-rata | *r* = 0 dan *r* = 10 | +129 bita/penerima | +1.000,0% | *r* = 1: 0,0%; *r* = 5: 0,0% | 4 |
| D3 | 2 | rata-rata | *r* = 0 dan *r* = 10 | +129 bita/penerima | +1.000,0% | *r* = 1: 0,0%; *r* = 5: 0,0% | 4 |
| D3 | 3 | rata-rata | *r* = 0 dan *r* = 10 | 0 bita/penerima | 0,0% | *r* = 1: 0,0%; *r* = 5: 0,0% | 4 |
| D4 | 1 | rata-rata | *r* = 0 dan *r* = 10 | +1,0 operasi/penerima | +333,3% | *r* = 1: 0,0%; *r* = 5: 0,0% | 4 |
| D4 | 2 | rata-rata | *r* = 0 dan *r* = 10 | +1,0 operasi/penerima | +333,3% | *r* = 1: 0,0%; *r* = 5: 0,0% | 4 |
| D4 | 3 | rata-rata | *r* = 0 dan *r* = 10 | 0,0 operasi/penerima | 0,0% | *r* = 1: 0,0%; *r* = 5: 0,0% | 4 |
| D6 | 1 | rata-rata | *r* = 0 dan *r* = 10 | +57,7 ms/penerima | +378,9% | *r* = 1: +0,6%; *r* = 5: +6,3% | 4 |
| D6 | 1 | median | *r* = 0 dan *r* = 10 | +57,8 ms/penerima | +539,7% | *r* = 1: +14,3%; *r* = 5: +10,3% | 4 |
| D6 | 2 | rata-rata | *r* = 0 dan *r* = 10 | +68,9 ms/penerima | +504,4% | *r* = 1: −5,5%; *r* = 5: +3,9% | 4 |
| D6 | 2 | median | *r* = 0 dan *r* = 10 | +59,0 ms/penerima | +553,0% | *r* = 1: +13,3%; *r* = 5: +7,5% | 4 |
| D6 | 3 | rata-rata | *r* = 0 dan *r* = 10 | −2,8 ms/penerima | −21,2% | *r* = 1: +5,9%; *r* = 5: +15,5% | 4 |
| D6 | 3 | median | *r* = 0 dan *r* = 10 | −0,4 ms/penerima | −3,8% | *r* = 1: +0,6%; *r* = 5: −1,1% | 4 |

## Garis dengan tanda kemiringan rata-rata dan median berbeda (K41 tambahan versi 62)

Kesimpulan "tetap" atau "meningkat" untuk garis ini tidak ditarik dari rata-rata saja; keduanya disajikan dan ulangan yang menarik rata-rata ditunjuk (daftar pencilan di `an2_tabel.md`).

| Sumbu | Kode | Varian | Kemiringan rata-rata (perubahan ujung) | Kemiringan median (perubahan ujung) |
|---|---|---|---|---|
| n | M5 | 3 | 0,0 ms/berkas (+9,4%) | 0,0 ms/berkas (−10,4%) |

## Titik yang disajikan terpisah (K41 T4)

| Kode | Varian | Titik | Basis | Nilai | Keterangan |
|---|---|---|---|---|---|
| M5 | 3 | *n* = 100 | rata-rata | 7,2 ms | terpisah (sesi 7); tidak dipakai untuk garis |
| M5 | 3 | *n* = 100 | median | 7,1 ms | terpisah (sesi 7); tidak dipakai untuk garis |

