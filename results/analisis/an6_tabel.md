# AN6 — analisis kualitatif: M7, M1/M8 sebelum–sesudah, dan cakupan STRIDE

Dihasilkan `analisis/an6.py` (Tahap 7, K41 AN6 dan T8). Varian 1 adalah kondisi sebelum penguatan; Varian 2 dan 3 kondisi sesudah (K28). Label: [HASIL] dihitung skrip dari berkas di `results/`; [FAKTA] tertulis di proposal atau Catatan Keputusan; [KESIMPULAN] tarikan Sistem D; [USULAN] belum disahkan.

## 1. M7 — temuan perangkat audit (K28 keputusan pertama)

[HASIL] Angka terkonfirmasi, angka mentah dalam kurung. – berarti perangkat itu tidak menghasilkan tingkat tersebut (K19 keputusan kedelapan: Informasional Slither = *Informational* + *Optimization*; properti Echidna yang dilanggar = Tinggi).

| Varian | Perangkat | Tinggi | Sedang | Rendah | Informasional |
|---|---|---|---|---|---|
| Varian 1 | Slither | 0 (0) | 0 (0) | 0 (0) | 0 (0) |
| Varian 1 | Mythril | 0 (0) | 0 (0) | 0 (0) | – |
| Varian 1 | Echidna | 0 (0) | – | – | – |
| Varian 1 | Jumlah | 0 (0) | 0 (0) | 0 (0) | 0 (0) |
| Varian 2 | Slither | 0 (0) | 0 (0) | 0 (0) | 0 (0) |
| Varian 2 | Mythril | 0 (0) | 0 (0) | 0 (0) | – |
| Varian 2 | Echidna | 0 (0) | – | – | – |
| Varian 2 | Jumlah | 0 (0) | 0 (0) | 0 (0) | 0 (0) |
| Varian 3 | Slither | 0 (0) | 0 (0) | 0 (0) | 0 (0) |
| Varian 3 | Mythril | 0 (0) | 0 (0) | 0 (0) | – |
| Varian 3 | Echidna | 0 (0) | – | – | – |
| Varian 3 | Jumlah | 0 (0) | 0 (0) | 0 (0) | 0 (0) |

[HASIL] Kesesuaian dengan laporan mentah dan tabel penelaahan:

| Varian | Slither (JSON) | Mythril (`issues`) | Echidna jalan 1 | Baris penelaahan | Positif palsu | *Commit* Slither/Mythril; Echidna |
|---|---|---|---|---|---|---|
| Varian 1 | 0 temuan | 0 temuan | 5/5 lulus | 0 | 0 | `13a33f3`/`13a33f3`; `13a33f3` |
| Varian 2 | 0 temuan | 0 temuan | 5/5 lulus | 0 | 0 | `e4b74f6`/`e4b74f6`; `e2cc83d` |
| Varian 3 | 0 temuan | 0 temuan | 5/5 lulus | 0 | 0 | `e4b74f6`/`e4b74f6`; `e2cc83d` |

[HASIL] Matriks temuan terkonfirmasi (hal. 79; kolom menurut K28 keputusan pertama: nomor, perangkat dan detektor atau properti, jenis kerentanan, kategori umum/ID SWC, tingkat, komponen terdampak, lapisan, tindak lanjut): **tidak ada baris** pada ketiga varian. Pemetaan ke ID SWC tidak diperlukan.

### 1.1 Batas berlakunya “0 temuan” (K29)

[HASIL] Cakupan Mythril pada kode terpasang, dari `meta.mythril_execution_info.coverage`. Kode pembuatan (konstruktor) tidak dihitung; nilainya di `an6_mythril.csv`.

| Varian | Kontrak | Instruksi kode terpasang | Cabang | 95% cakupan instruksi akhir tercapai pada | Durasi analisis | Temuan |
|---|---|---|---|---|---|---|
| Varian 1 | `VarianStatis` | 70,1% (2.666/3.801) | 89,6% (147/164) | 170 s | 1.803,9 s | 0 |
| Varian 2 | `VarianRotasiKunci` | 67,4% (2.776/4.121) | 90,0% (153/170) | 189 s | 1.803,5 s | 0 |
| Varian 3 | `VarianPRE` | 65,9% (2.266/3.439) | 89,1% (123/138) | 44 s | 1.803,0 s | 0 |

[FAKTA] K29: “0 temuan” Mythril dinyatakan berlaku dalam batas cakupan di atas. Slither dijalankan dengan `--filter-paths "contracts/uji"`, sehingga *harness* tidak ikut dinilai (K26). Echidna hanya memeriksa I1–I5; sifat bahan kunci per versi pada Varian 2 dan 3 ditunjukkan lewat analisis kode, bukan properti Echidna (K29 tambahan versi 52; Laporan Tahap 6 bagian 6).

### 1.2 Echidna I1–I5 (jalan 1, data M7)

| Invarian | Uraian (K26) | Varian 1 | Varian 2 | Varian 3 |
|---|---|---|---|---|
| I1 | Hanya pasien yang dapat memberi dan mencabut izin | lulus | lulus | lulus |
| I2 | Peralihan izin diberi → dicabut → diberi kembali konsisten | lulus | lulus | lulus |
| I3 | Hanya pasien atau pemegang hak tulis aktif yang dapat menulis berkas | lulus | lulus | lulus |
| I4 | Riwayat versi tidak pernah berubah | lulus | lulus | lulus |
| I5 | `ambilVersi` menolak pihak tanpa izin aktif | lulus | lulus | lulus |
| Panggilan | | 100.178 | 100.147 | 100.228 |
| Instruksi unik | | 8.532 | 9.587 | 6.386 |
| Korpus (berkas) | | 5 | 5 | 4 |

[HASIL] Parameter K29 terbaca dari keluaran ketiga varian: batas 100.000 panggilan, *seed* 1, empat *worker* (nomor 0–3); *harness*: `UjiInvarianVarianStatis`, `UjiInvarianVarianRotasiKunci`, `UjiInvarianVarianPRE`.

### 1.3 Keterulangan Echidna, jalan 1 dan jalan 2 (K29)

| Butir | Varian 1 | Varian 2 | Varian 3 |
|---|---|---|---|
| Hasil I1–I5 | 5/5 lulus / 5/5 lulus | 5/5 lulus / 5/5 lulus | 5/5 lulus / 5/5 lulus |
| Panggilan | 100.178 / 100.178 | 100.147 / 100.220 (berbeda) | 100.228 / 100.234 (berbeda) |
| Instruksi unik | 8.532 / 8.532 | 9.587 / 9.587 | 6.386 / 6.386 |
| Korpus (nama dan SHA-256 berkas) | 5 / 5 berkas; sama: 5 berkas sama nama dan isi | 5 / 5 berkas; sama: 5 berkas sama nama dan isi | 4 / 5 berkas; berbeda: 3 berkas sama nama dan isi; hanya jalan 1: 90399058720865144.txt; hanya jalan 2: 5012485044697160170.txt, 6290984122398232676.txt |
| Laporan cakupan `.txt` | identik bita demi bita | identik bita demi bita | identik bita demi bita |
| Laporan cakupan `.lcov` | identik bita demi bita | identik bita demi bita | identik bita demi bita |
| Laporan cakupan `.html` | berbeda hanya pada 1 baris jam pembuatan | berbeda hanya pada 1 baris jam pembuatan | berbeda hanya pada 1 baris jam pembuatan |

[HASIL] Varian 1: keterulangan terpenuhi penuh. Varian 2: hasil properti dan cakupan sama; berbeda pada panggilan (keterbatasan K29). Varian 3: hasil properti dan cakupan sama; berbeda pada panggilan dan korpus (keterbatasan K29).

[FAKTA] K29: perbedaan antarjalan dilaporkan sebagai keterbatasan, parameter tidak diubah, dan jalan 1 tetap menjadi data M7.

## 2. M1/M8 — matriks sebelum–sesudah (AN6 nomor 2)

[HASIL] Isi sel: hasil / ekspektasi. “berhasil” berarti serangan berhasil (K19 keputusan kelima). S1–S2: M1 = M8, data resmi Sepolia satu jalan; tiga jalan Hardhat lokal memberi hasil yang sama (pembanding). S3–S5: data resmi Hardhat lokal, tiga jalan identik di luar `waktu` dan `nomor_pengulangan`. S6 tanpa baris M8 (K26). — berarti skenario tidak dirancang untuk varian itu (bagian 2).

| Skenario | Kriteria keberhasilan serangan (Tabel 3.2) | Varian 1 (sebelum) | Varian 2 (sesudah) | Varian 3 (sesudah) | Sesuai ekspektasi | Dasar ekspektasi |
|---|---|---|---|---|---|---|
| S1a | Penyerang berhasil membaca isi berkas (S1) | berhasil / berhasil | berhasil / berhasil | berhasil / berhasil | 3/3 | Bagian 2 (matriks ekspektasi) |
| S1b | Penyerang berhasil membaca isi berkas (S1) | berhasil / berhasil | berhasil / berhasil | berhasil / berhasil | 3/3 | Bagian 2 (matriks ekspektasi) |
| S2 | Penyerang berhasil membaca pembaruan data | berhasil / berhasil | gagal / gagal | gagal / gagal | 3/3 | Bagian 2 (matriks ekspektasi) |
| S2-sub | *Plaintext* versi baru identik bita demi bita dengan berkas asli (bagian 2) | — | — | gagal / gagal | 1/1 | Bagian 2; K38 keputusan ketiga |
| S2-proxy | *Plaintext* versi baru identik bita demi bita dengan berkas asli (bagian 2) | — | — | gagal / gagal | 1/1 | Bagian 2; K38 keputusan ketiga |
| S3 | Transaksi penyerang tereksekusi sebelum pencabutan | berhasil / berhasil | berhasil / berhasil | berhasil / berhasil | 3/3 | V1: analisis Sistem B (Laporan Tahap 3), K26; V2–V3: K34 keputusan ketiga |
| S4 | Pihak selain pemilik data berhasil memberikan izin | gagal / gagal | gagal / gagal | gagal / gagal | 3/3 | V1: analisis Sistem B (Laporan Tahap 3); V2–V3: analisis Sistem C (Laporan Tahap 5 bagian 3.2) |
| S5 | Transaksi lama berhasil dieksekusi ulang | gagal / gagal | gagal / gagal | gagal / gagal | 3/3 | K26 |
| S6 | Fungsi berhasil dipanggil ulang sebelum selesai | tidak berlaku / tidak berlaku | tidak berlaku / tidak berlaku | tidak berlaku / tidak berlaku | 3/3 | K26; K34 keputusan ketiga |

[HASIL] Rincian hasil S1–S2 dari log Sepolia:

| Skenario | Varian 1 | Varian 2 | Varian 3 |
|---|---|---|---|
| S1a | berhasil: *plaintext* identik | berhasil: *plaintext* identik | berhasil: *plaintext* identik |
| S1b | berhasil: *plaintext* identik | berhasil: *plaintext* identik | berhasil: *plaintext* identik |
| S2 | berhasil: *plaintext* identik | gagal: kunci lama tidak membuka versi baru (OperationError) | gagal: kunci lama tidak membuka versi baru (OperationError) |
| S2-sub | — | — | gagal: gagal verifikasi *cfrag* (422 VerifikasiCfragGagal) |
| S2-proxy | — | — | gagal: ditolak *proxy* (403 IzinTidakAktif) |

[FAKTA] Ekspektasi S2-sub “gagal verifikasi” dan S2-proxy “ditolak” (bagian 2) tercatat sebagai `gagal` (K38 keputusan ketiga).

[HASIL] Berubah dari sebelum ke sesudah: S2: berhasil → gagal (V2), gagal (V3). Tetap pada ketiga varian: berhasil (S1a, S1b, S3); gagal (S4, S5); tidak berlaku (S6). Khusus Varian 3: S2-sub gagal; S2-proxy gagal.

## 3. M8 S3–S6 (K28 keputusan kedua)

| Kode | Tindakan penyerang | Kriteria Tabel 3.2 | Ekspektasi | Hasil V1 / V2 / V3 | Lapisan penolakan | Rujukan bukti |
|---|---|---|---|---|---|---|
| S3 | Pemegang hak tulis yang sedang dicabut mengirim `tambahVersi` berbiaya lebih tinggi sehingga tereksekusi sebelum `cabutIzin` di blok yang sama | Transaksi penyerang tereksekusi sebelum pencabutan | berhasil | berhasil / berhasil / berhasil | — | log Hardhat lokal jalan 1–3, langkah 3.7 |
| S4 | Dokter, Rumah Sakit, dan pihak luar memanggil `berikanIzin` atas berkas pasien, termasuk dengan daftar berkas kosong | Pihak selain pemilik data berhasil memberikan izin | gagal | gagal / gagal / gagal | kontrak | log Hardhat lokal jalan 1–3, langkah 3.6 |
| S5 | Mengirim ulang transaksi mentah `berikanIzin` milik pasien sesudah pencabutan | Transaksi lama berhasil dieksekusi ulang | gagal, lapisan protokol | gagal / gagal / gagal | protokol | log Hardhat lokal jalan 1–3, langkah 3.8 |
| S6 | Tidak dijalankan: kontrak tanpa pemanggilan eksternal | Fungsi berhasil dipanggil ulang sebelum selesai | tidak berlaku | tidak berlaku / tidak berlaku / tidak berlaku | — | log Hardhat lokal jalan 1–3, langkah 3.8; M7 bagian 1 |

[HASIL] Bukti dari log Hardhat lokal (sama pada ketiga jalan; *commit* tercatat di log: V1 `90c003e`, V2 `b3f5c43`, V3 `22636e6`):

| Kode | Varian 1 | Varian 2 | Varian 3 |
|---|---|---|---|
| S3 | `tambahVersi` indeks 0, `cabutIzin` indeks 1, blok 18; pembanding biaya dibalik: `tambahVersi` ditolak `BukanPenulis` | `tambahVersi` indeks 0, `cabutIzin` indeks 1, blok 18; pembanding biaya dibalik: `tambahVersi` ditolak `BukanPenulis` | `tambahVersi` indeks 0, `cabutIzin` indeks 1, blok 18; pembanding biaya dibalik: `tambahVersi` ditolak `BukanPenulis` |
| S4 | 6 percobaan: 4 ditolak (BukanPasien 2, PenerimaTidakSah 2), 2 diterima tanpa mengubah catatan izin pasien | 6 percobaan: 4 ditolak (BukanPasien 2, PenerimaTidakSah 2), 2 diterima tanpa mengubah catatan izin pasien | 3 percobaan: 1 ditolak (PenerimaTidakSah 1), 2 diterima tanpa mengubah catatan izin pasien |
| S5 | transaksi mentah 568 bita; simpul: “Nonce too low. Expected nonce to be 9 but got 4. Note that transactions can't be queued when automining.” | transaksi mentah 664 bita; simpul: “Nonce too low. Expected nonce to be 9 but got 4. Note that transactions can't be queued when automining.” | transaksi mentah 182 bita; simpul: “Nonce too low. Expected nonce to be 10 but got 5. Note that transactions can't be queued when automining.” |
| S6 | kode VarianStatis terpasang 5.248 bita (SHA-256 0ea4e2b9…) tanpa CREATE, CALL, CALLCODE, DELEGATECALL, CREATE2, STATICCALL, SELFDESTRUCT | kode VarianRotasiKunci terpasang 5.621 bita (SHA-256 40222545…) tanpa CREATE, CALL, CALLCODE, DELEGATECALL, CREATE2, STATICCALL, SELFDESTRUCT | kode VarianPRE terpasang 4.916 bita (SHA-256 5bf610d3…) tanpa CREATE, CALL, CALLCODE, DELEGATECALL, CREATE2, STATICCALL, SELFDESTRUCT |

[FAKTA] Butir yang wajib dibawa ke naskah (K28 keputusan kedua; K26; K34):

- S3: hasilnya ditentukan aturan urutan transaksi di jaringan, bukan cacat kode semata; pembanding biaya dibalik membuktikannya. S3 tidak ditangani di kode (K34 keputusan ketiga).
- S4: pesan penolakan kontrak dan keadaan catatan izin sesudah percobaan. `berikanIzin` dengan daftar kosong hanya menulis catatan izin milik pemanggil sendiri, sehingga bukan keberhasilan S4 (K28 tambahan versi 32; K34 keputusan pertama). Varian 3 tiga percobaan karena `berikanIzin` tanpa daftar berkas (K38 keputusan kedua).
- S5: `gagal` di lapisan protokol karena *nonce*; kontrak tidak memiliki fungsi bertanda tangan di luar transaksi; “gagal” di sini bukan bukti kontrak bertahan atas usahanya sendiri; EIP-155 tidak diuji.
- S6: tidak berlaku, dengan tiga bukti: pemindaian kode terpasang (tabel di atas), detektor *reentrancy* Slither dan Mythril tanpa temuan (bagian 1), dan argumen bahwa tanpa pemanggilan eksternal tidak ada titik masuk ulang. Ini sifat rancangan, bukan hasil mitigasi.

## 4. Matriks cakupan STRIDE (K41 T8)

[FAKTA] Kolom kategori, deskripsi ancaman, komponen, dan properti: Tabel 3.1 (hal. 61–62) apa adanya, kecuali dua baris bertanda “[revisi Tabel 3.1 (R34)]”, yang bunyinya ditetapkan K42 keputusan pertama dan bukan kutipan proposal. [FAKTA, K42 keputusan pertama] Kolom pengujian dan status cakupan: pemetaan Sistem D yang disahkan chat utama, dengan S3 dan S6 pada kedua baris *Tampering* itu. [HASIL] Kolom hasil per varian diambil dari bagian 1–3.

| Kategori | Deskripsi ancaman | Komponen terdampak | Properti keamanan | Diuji dengan | Varian 1 | Varian 2 | Varian 3 | Status cakupan | Catatan |
|---|---|---|---|---|---|---|---|---|---|
| *Spoofing* | Pihak tidak berwenang menyamar sebagai pemilik data untuk memberikan izin akses | *Smart contract*, aplikasi klien | Keabsahan pemberi izin | S4, S5, I1 | S4 gagal; S5 gagal (protokol); I1 lulus | S4 gagal; S5 gagal (protokol); I1 lulus | S4 gagal; S5 gagal (protokol); I1 lulus | Diuji pada *smart contract*; aplikasi klien di luar lingkup | S4 memuat percobaan pihak luar; S5 mengirim ulang transaksi pemberian izin milik pasien |
| *Tampering* | Perubahan isi berkas rekam medis pada penyimpanan maupun saat pertukaran | IPFS, aplikasi klien | Integritas data | — | — | — | — | Di luar lingkup | Tanpa skenario. Rancangan, tidak diuji: isi berkas dienkripsi AES-256-GCM, CID berbasis isi, dan *hash* versi tercatat di kontrak. I4 hanya menyangkut riwayat versi di kontrak |
| *Tampering* [revisi Tabel 3.1 (R34)] | Penyalipan urutan transaksi sehingga transaksi pihak yang izinnya sedang dicabut tereksekusi sebelum transaksi pencabutan [revisi Tabel 3.1 (R34)] | *Smart contract* [revisi Tabel 3.1 (R34)] | Integritas data (catatan izin dan riwayat versi) [revisi Tabel 3.1 (R34)] | S3 | S3 berhasil | S3 berhasil | S3 berhasil | Diuji; tidak ditangani di kode (K34 keputusan ketiga) | Pemegang hak tulis yang sedang dicabut, Hardhat lokal, tiga jalan (K26). *Front-running* terhadap transaksi pemberian izin tidak diuji dan masuk daftar penyimpangan nomor 6 (K42 keputusan pertama dan ketujuh) |
| *Tampering* [revisi Tabel 3.1 (R34)] | Pemanggilan ulang fungsi sebelum pemanggilan sebelumnya selesai sehingga keadaan kontrak menjadi tidak konsisten [revisi Tabel 3.1 (R34)] | *Smart contract* [revisi Tabel 3.1 (R34)] | Integritas data (catatan izin dan riwayat versi) [revisi Tabel 3.1 (R34)] | S6 | S6 tidak berlaku | S6 tidak berlaku | S6 tidak berlaku | Tidak berlaku, dengan tiga bukti (K26; K28 keputusan kedua) | Tiga bukti: pemindaian kode terpasang tanpa *opcode* pemanggilan eksternal (bagian 3), detektor *reentrancy* Slither dan Mythril tanpa temuan (bagian 1), dan tanpa pemanggilan eksternal tidak ada titik masuk ulang |
| *Repudiation* | Penyangkalan atas aktivitas akses maupun perubahan izin yang telah dilakukan | *Smart contract* | Keterlacakan aktivitas | — | — | — | — | Di luar lingkup | Tanpa skenario. Rancangan, tidak diuji: perubahan izin dan berkas tercatat sebagai transaksi dan *event* di rantai; pembacaan tidak berbentuk transaksi (K28 keputusan keempat) |
| *Information disclosure* | Pembacaan isi rekam medis oleh pihak yang izinnya telah dicabut | Layanan enkripsi dan pengelolaan kunci | Kerahasiaan rekam medis | S1a, S1b, S2, S2-sub, S2-proxy | S1a berhasil; S1b berhasil; S2 berhasil | S1a berhasil; S1b berhasil; S2 gagal | S1a berhasil; S1b berhasil; S2 gagal; S2-sub gagal; S2-proxy gagal | Diuji (inti penelitian, hal. 62) | S1a dan S1b berhasil pada ketiga varian: bahan yang sudah diperoleh sebelum pencabutan tidak dapat ditarik kembali (hal. 80). Tabel 3.1 tidak memuat *proxy* sebagai komponen (K6) |
| *Denial of service* | Berkas rekam medis tidak dapat diakses karena ketidaktersediaan simpul penyimpan | IPFS | Ketersediaan data | — | — | — | — | Di luar lingkup | Tanpa skenario |
| *Elevation of privilege* | Penerima izin memperoleh kewenangan meneruskan izin kepada pihak lain | *Smart contract* | Keabsahan pemberi izin | S4, I1 | S4 gagal; I1 lulus | S4 gagal; I1 lulus | S4 gagal; I1 lulus | Diuji untuk catatan izin di kontrak | S4 memuat percobaan Rumah Sakit dan Dokter. Jalur bahan kunci di luar catatan izin adalah pengamatan, bukan baris M8 (K28 keputusan keempat; K34 keputusan kedua): `daftarBerkas` pada Varian 1; `daftarBerkas` dan `tambahVersi` pada Varian 2; pada Varian 3 berganti bentuk menjadi asumsi penulis (K6) |

[FAKTA] Proposal hal. 62: kategori selain *information disclosure* dan *elevation of privilege* tetap dipetakan untuk menunjukkan cakupan, meskipun tidak seluruhnya diuji. T8: kategori yang tidak diuji ditandai di luar lingkup.

## 5. Jejak rencana dan pelaksanaan

[FAKTA] Kolom rencana dan pelaksanaan dari proposal dan Catatan Keputusan. [KESIMPULAN] Kolom kedudukan.

| Rencana | Pelaksanaan | Kedudukan |
|---|---|---|
| S1 dan S2 di *testnet* (Tabel 3.2, hal. 71) | Sepolia, satu jalan resmi per varian; S1 dirinci menjadi S1a dan S1b; tiga jalan Hardhat lokal sebagai pembanding (K25; K26; bagian 2) | Sesuai |
| Tidak ada di proposal | S2-sub dan S2-proxy pada Varian 3 sebagai baris M1/M8 resmi (K5; K38 keputusan ketiga) | Tambahan; Tabel 3.2 diperluas lewat R18 |
| S3 *front-running* terhadap transaksi pencabutan izin (Tabel 3.2); hal. 62 dan 71 juga menyebut transaksi pemberian izin | Pemegang hak tulis yang sedang dicabut, Hardhat lokal, tiga jalan (K26) | Sesuai Tabel 3.2; *front-running* atas transaksi pemberian izin tidak diuji: hal. 62 dan 71 diselaraskan dengan Tabel 3.2 (R34), dan hal ini masuk daftar penyimpangan nomor 6 (K42 keputusan pertama dan ketujuh) |
| S4 *access control bypass* (Tabel 3.2) | Enam percobaan; Varian 3 tiga percobaan (K26; K38 keputusan kedua) | Sesuai |
| S5 *replay* (Tabel 3.2; batasan masalah nomor 5) | Pengiriman ulang transaksi mentah, ditolak di lapisan protokol (K26) | Menyimpang; disampaikan ke pembimbing bersama sistem jadi (Catatan Keputusan bagian 6) |
| S6 *reentrancy* (Tabel 3.2; batasan masalah nomor 5) | Tidak berlaku, dengan tiga bukti (K26; K28 keputusan kedua) | Menyimpang; disampaikan ke pembimbing bersama sistem jadi (Catatan Keputusan bagian 6) |
| Perbaikan kode logika kontrak, termasuk “penyesuaian rancangan fungsi yang rentan terhadap penyalipan urutan transaksi” (hal. 74) | Tidak ada perbaikan kode; S3 tidak ditangani di kode (K34 keputusan ketiga) | Menyimpang untuk S3; disampaikan ke pembimbing bersama sistem jadi (Catatan Keputusan bagian 6). S4–S6 tidak menunjukkan kerentanan yang perlu diperbaiki |
| Kriteria keberhasilan ditetapkan sebelum pengujian (hal. 72) | Hasil dinilai dengan kriteria Tabel 3.2 tanpa perubahan (K34 keputusan ketiga, alasan 1) | Sesuai |
| M7 dari laporan Slither, Mythril, Echidna (Tabel 3.3, hal. 78) | Ketiga perangkat pada ketiga varian, parameter K29 | Sesuai |
| Matriks temuan: jenis kerentanan, tingkat keparahan, komponen (hal. 79); pemetaan ke kategori umum (hal. 73) | 0 temuan, matriks tanpa baris; cakupan Mythril dilaporkan (K29) | Sesuai, dalam batas cakupan |
| Matriks pemodelan ancaman untuk menunjukkan cakupan (hal. 79) | Bagian 4 | Sesuai, dengan revisi Tabel 3.1 (R34) |
| Status skenario sebelum dan sesudah penguatan (hal. 79–80) | Bagian 2 | Sesuai |
