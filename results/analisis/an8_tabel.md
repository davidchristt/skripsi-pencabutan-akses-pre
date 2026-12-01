# AN8 — kesesuaian dengan UU No. 27 Tahun 2022 (tataran konseptual)

Dihasilkan `analisis/an8.py` (Tahap 7, K41 AN8). Penilaian ini berada pada tataran kesesuaian konseptual (proposal hal. 80). Menurut batasan masalah 7, UU No. 27 Tahun 2022 dibahas “sebagai landasan justifikasi dan analisis kesesuaian, bukan sebagai kajian hukum formal” (proposal hal. 12).

[FAKTA] Kutipan dibaca dari gambar halaman berkas `UU Nomor 27 Tahun 2022.pdf` (2.977.828 bita, 50 halaman, SHA-256 `ed952dea04b87d14ecf037f9f324a65d50b396ddd34fc28ddf9ff014391971f6`), bukan dari lapisan teks OCR-nya (K41 tambahan versi 61). Nomor halaman PDF sama dengan nomor cetak. Bukti dibaca dari tabel AN6 dan AN3 terperiksa, log skenario Sepolia jalan 1, dan kode kontrak, yang sidiknya dicocokkan.

[FAKTA] Label dukungan (disetujui peneliti 1 Desember 2026): **ya** = kebutuhan teknis ditegakkan sistem dan, bila dapat diuji, terbukti oleh skenario; **sebagian** = hanya sebagian kebutuhan yang ditegakkan; **tidak** = tidak ditegakkan; **di luar lingkup** = kewajiban organisasi atau hukum yang tidak dapat dinilai dari sistem. Label menyatakan dukungan teknis, bukan kepatuhan hukum. Penegakan pencabutan dinilai atas data yang ditulis sesudah pencabutan; bahan yang diperoleh sebelumnya dinyatakan sebagai keterbatasan yang tetap melekat pada ketiga varian (proposal hal. 80; K7 tataran ketiga).

## 1. Kutipan pasal

| Kode | Ketentuan | Hal. | Bunyi |
|---|---|---|---|
| U1 | Pasal 4 ayat (2) huruf a | 5 | “Data Pribadi yang bersifat spesifik sebagaimana dimaksud pada ayat (1) huruf a meliputi: a. data dan informasi kesehatan;” |
| U2 | Pasal 8 | 6 | “Subjek Data Pribadi berhak untuk mengakhiri pemrosesan, menghapus, dan/atau memusnahkan Data Pribadi tentang dirinya sesuai dengan ketentuan peraturan perundang-undangan.” |
| U3 | Pasal 9 | 6 | “Subjek Data Pribadi berhak menarik kembali persetujuan pemrosesan Data Pribadi tentang dirinya yang telah diberikan kepada Pengendali Data Pribadi.” |
| U4 | Pasal 11 | 6 | “Subjek Data Pribadi berhak menunda atau membatasi pemrosesan Data Pribadi secara proporsional sesuai dengan tujuan pemrosesan Data Pribadi.” |
| U5 | Pasal 16 ayat (2), kalimat pembuka | 8 | “Pemrosesan Data Pribadi sebagaimana dimaksud pada ayat (1) dilakukan sesuai dengan prinsip Pelindungan Data Pribadi meliputi:” |
| U6 | Pasal 16 ayat (2) huruf a | 8 | “pengumpulan Data Pribadi dilakukan secara terbatas dan spesifik, sah secara hukum, dan transparan;” |
| U7 | Pasal 16 ayat (2) huruf c | 8 | “pemrosesan Data Pribadi dilakukan dengan menjamin hak Subjek Data Pribadi;” |
| U8 | Pasal 16 ayat (2) huruf e | 9 | “pemrosesan Data Pribadi dilakukan dengan melindungi keamanan Data Pribadi dari pengaksesan yang tidak sah, pengungkapan yang tidak sah, pengubahan yang tidak sah, penyalahgunaan, perusakan, dan/atau penghilangan Data Pribadi;” |
| U9 | Pasal 16 ayat (2) huruf h | 9 | “pemrosesan Data Pribadi dilakukan secara bertanggung jawab dan dapat dibuktikan secara jelas.” |
| U10 | Pasal 31 | 14 | “Pengendali Data Pribadi wajib melakukan perekaman terhadap seluruh kegiatan pemrosesan Data Pribadi.” |
| U11 | Pasal 35, kalimat pembuka dan huruf a | 15–16 | “Pengendali Data Pribadi wajib melindungi dan memastikan keamanan Data Pribadi yang diprosesnya, dengan melakukan: a. penyusunan dan penerapan langkah teknis operasional untuk melindungi Data Pribadi dari gangguan pemrosesan Data Pribadi yang bertentangan dengan ketentuan peraturan perundang-undangan; dan” |
| U12 | Pasal 39 ayat (1) | 16 | “Pengendali Data Pribadi wajib mencegah Data Pribadi diakses secara tidak sah.” |
| U13 | Pasal 39 ayat (2) | 16 | “Pencegahan sebagaimana dimaksud pada ayat (1) dilakukan dengan menggunakan sistem keamanan terhadap Data Pribadi yang diproses dan/atau memproses Data Pribadi menggunakan sistem elektronik secara andal, aman, dan bertanggung jawab.” |
| U14 | Pasal 40 ayat (1) | 17 | “Pengendali Data Pribadi wajib menghentikan pemrosesan Data Pribadi dalam hal Subjek Data Pribadi menarik kembali persetujuan pemrosesan Data Pribadi.” |
| U15 | Pasal 40 ayat (2) | 17 | “Penghentian pemrosesan Data Pribadi sebagaimana dimaksud pada ayat (1) dilakukan paling lambat 3 x 24 (tiga kali dua puluh empat) jam terhitung sejak Pengendali Data Pribadi menerima permintaan penarikan kembali persetujuan pemrosesan Data Pribadi.” |

## 2. Pemetaan ke kebutuhan teknis

Kolom “Dipetakan ke” mengikuti Rancangan AN8 dan K41 keputusan ketiga. Kolom kebutuhan teknis adalah [KESIMPULAN] Sistem D.

| Ketentuan | Kutipan | Kedudukan | Dipetakan ke | Kebutuhan teknis |
|---|---|---|---|---|
| Pasal 4 ayat (2) huruf a | U1 | justifikasi | Justifikasi | Rekam medis adalah data dan informasi kesehatan, sehingga termasuk Data Pribadi spesifik; berkas uji sistem berupa FHIR R4 *Bundle* (K30) |
| Pasal 8 | U2 | keterbatasan | Keterbatasan: catatan di rantai permanen (proposal hal. 46) | Data dapat dihapus atau dimusnahkan atas permintaan subjek |
| Pasal 9 | U3 | kemampuan | Pencabutan izin; M1 dan M8 S1–S2 | Penarikan persetujuan menghentikan akses pihak yang dicabut atas data sesudahnya, bukan sekadar tercatat sebagai perubahan status (proposal hal. 46) |
| Pasal 11 | U4 | keterbatasan | Keterbatasan izin per pasien (K41 keputusan ketiga) | Pembatasan pemrosesan yang proporsional, termasuk atas sebagian berkas |
| Pasal 16 ayat (2) huruf a | U5, U6 | keterbatasan | Keterbatasan izin per pasien (K41 keputusan ketiga) | Penerima hanya memperoleh data yang terbatas dan spesifik sesuai keperluannya |
| Pasal 16 ayat (2) huruf c | U5, U7 | kemampuan | M1, M8 | Hak subjek, terutama menarik kembali persetujuan (Pasal 9), dapat dijalankan lewat sistem |
| Pasal 16 ayat (2) huruf e | U5, U8 | kemampuan | M1, M8, M7 | Data terlindung dari pengaksesan dan pengungkapan yang tidak sah, termasuk oleh pihak yang izinnya sudah dicabut |
| Pasal 16 ayat (2) huruf h | U5, U9 | kemampuan | Jejak *event* | Perubahan izin dan berkas tercatat sehingga pemrosesan dapat dibuktikan |
| Pasal 31 | U10 | kemampuan | *Event* izin dan berkas di rantai | Seluruh kegiatan pemrosesan terekam |
| Pasal 35 huruf a | U11 | kemampuan | Enkripsi, kendali izin, *proxy* | Langkah teknis operasional melindungi data dari pemrosesan yang tidak sah |
| Pasal 39 ayat (1)–(2) | U12, U13 | kemampuan | M1, M8, M7 | Akses tidak sah dicegah dengan sistem keamanan yang andal |
| Pasal 40 ayat (1)–(2) | U14, U15 | kemampuan | Daya paksa pencabutan per varian; penghapusan *kfrag* pada Varian 3 | Pemrosesan bagi pihak yang dicabut berhenti sesudah persetujuan ditarik, dalam batas 3 x 24 jam |

## 3. Dukungan per varian

Isi sel: label, lalu bukti. Bukti hasil uji dibaca dari `an6_skenario.csv`, `an6_m7.csv`, dan log skenario; bukti rancangan merujuk Catatan Keputusan atau kode kontrak.

| Ketentuan | Varian 1 | Varian 2 | Varian 3 |
|---|---|---|---|
| Pasal 4 ayat (2) huruf a | **—**: baris justifikasi, tidak dinilai per varian | **—**: baris justifikasi, tidak dinilai per varian | **—**: baris justifikasi, tidak dinilai per varian |
| Pasal 8 | **tidak**: catatan di rantai (CID, *hash*, bahan kunci 129 bita pada *r* = 0, dan *event*) tidak dapat dihapus; penghapusan berkas di IPFS tidak diuji | **tidak**: catatan di rantai (CID, *hash*, bahan kunci 129 bita pada *r* = 0, dan *event*) tidak dapat dihapus; penghapusan berkas di IPFS tidak diuji | **tidak**: catatan di rantai (CID, *hash*, bahan kunci 170 bita pada *r* = 0, dan *event*) tidak dapat dihapus; penghapusan berkas di IPFS tidak diuji |
| Pasal 9 | **sebagian**: pencabutan hanya penanda di kontrak (log: “penanda saja, tanpa tindakan kriptografis”); S2 berhasil | **ya**: S2 gagal; pencabutan juga hanya penanda di kontrak (log), tetapi versi baru tertutup karena penulis membuat kunci baru yang tidak dibungkus bagi pihak yang dicabut (K2), dengan jeda satu sampai dua blok (K7 batas tataran kedua) | **ya**: S2, S2-sub, dan S2-proxy gagal; *kfrag* pihak yang dicabut dihapus *proxy* (log: jumlah *kfrag* 2 → 1, “dihapus (event IzinDicabut)”) |
| Pasal 11 | **sebagian**: pembatasan hanya menyeluruh, lewat pencabutan izin atas seluruh berkas pasien; pembatasan atas sebagian berkas tidak tersedia karena izin berlaku per pasien (K17 keputusan kelima); pada Varian 1 pencabutan pun tidak menutup versi baru (S2 berhasil) | **sebagian**: pembatasan hanya menyeluruh, lewat pencabutan izin atas seluruh berkas pasien; pembatasan atas sebagian berkas tidak tersedia karena izin berlaku per pasien (K17 keputusan kelima) | **sebagian**: pembatasan hanya menyeluruh, lewat pencabutan izin atas seluruh berkas pasien; pembatasan atas sebagian berkas tidak tersedia karena izin berlaku per pasien (K17 keputusan kelima) |
| Pasal 16 ayat (2) huruf a | **sebagian**: akses terbatas pada penerima yang diberi izin, tetapi tidak dapat dibatasi pada berkas tertentu (izin per pasien; K17 keputusan kelima); unsur sah secara hukum dan transparan di luar lingkup | **sebagian**: akses terbatas pada penerima yang diberi izin, tetapi tidak dapat dibatasi pada berkas tertentu (izin per pasien; K17 keputusan kelima); unsur sah secara hukum dan transparan di luar lingkup | **sebagian**: akses terbatas pada penerima yang diberi izin, tetapi tidak dapat dibatasi pada berkas tertentu (izin per pasien; K17 keputusan kelima); unsur sah secara hukum dan transparan di luar lingkup |
| Pasal 16 ayat (2) huruf c | **sebagian**: sama dengan Pasal 9 (S2 berhasil); pembatasan atas sebagian berkas lihat Pasal 11 | **ya**: sama dengan Pasal 9 (S2 gagal); pembatasan atas sebagian berkas lihat Pasal 11 | **ya**: sama dengan Pasal 9 (S2, S2-sub, dan S2-proxy gagal); pembatasan atas sebagian berkas lihat Pasal 11 |
| Pasal 16 ayat (2) huruf e | **sebagian**: S2 berhasil; S4 dan S5 gagal; M7 terkonfirmasi 0 | **ya**: S2, S4, dan S5 gagal; M7 terkonfirmasi 0 | **ya**: S2, S2-sub, S2-proxy, S4, dan S5 gagal; M7 terkonfirmasi 0 |
| Pasal 16 ayat (2) huruf h | **sebagian**: pemberian izin, pencabutan, pendaftaran berkas, dan versi tercatat sebagai *event* beserta *hash* berkas; pembacaan dan dekripsi oleh penerima tidak tercatat di rantai | **sebagian**: pemberian izin, pencabutan, pendaftaran berkas, dan versi tercatat sebagai *event* beserta *hash* berkas; pembacaan dan dekripsi oleh penerima tidak tercatat di rantai | **sebagian**: pemberian izin, pencabutan, pendaftaran berkas, dan versi tercatat sebagai *event* beserta *hash* berkas; pembacaan dan dekripsi oleh penerima tidak tercatat di rantai |
| Pasal 31 | **sebagian**: *event* di rantai: `KunciPublikDidaftarkan`, `IzinDiberikan`, `IzinDicabut`, `BerkasDidaftarkan`, dan `VersiDitambahkan`; pembacaan oleh penerima tidak tercatat di rantai | **sebagian**: *event* di rantai: `KunciPublikDidaftarkan`, `IzinDiberikan`, `IzinDicabut`, `BerkasDidaftarkan`, dan `VersiDitambahkan`; pembacaan oleh penerima tidak tercatat di rantai | **sebagian**: *event* di rantai: `KunciPublikDidaftarkan`, `IzinDiberikan`, `IzinDicabut`, `BerkasDidaftarkan`, dan `VersiDitambahkan`, ditambah `KunciVerifikasiDidaftarkan`; pembacaan oleh penerima tidak tercatat di rantai; permintaan transformasi tampil di log layanan *proxy*, tanpa stempel waktu |
| Pasal 35 huruf a | **sebagian**: AES-256-GCM, pembungkusan kunci ECIES, dan kendali izin di kontrak; S2 berhasil | **ya**: seperti Varian 1, ditambah kunci baru per versi (K2); S2 gagal | **ya**: AES-256-GCM, PRE Umbral, kendali izin di kontrak, dan pemeriksaan izin oleh *proxy* (K6); S2, S2-sub, dan S2-proxy gagal |
| Pasal 39 ayat (1)–(2) | **sebagian**: S2 berhasil; S4 dan S5 gagal; M7 terkonfirmasi 0 | **ya**: S2, S4, dan S5 gagal; M7 terkonfirmasi 0 | **ya**: S2, S2-sub, S2-proxy, S4, dan S5 gagal; M7 terkonfirmasi 0 |
| Pasal 40 ayat (1)–(2) | **sebagian**: pencabutan masuk 1 blok sesudah dikirim; pencabutan hanya penanda di kontrak (log: “penanda saja, tanpa tindakan kriptografis”); S2 berhasil | **ya**: pencabutan masuk 1 blok sesudah dikirim; S2 gagal; pencabutan juga hanya penanda di kontrak (log), tetapi versi baru tertutup karena penulis membuat kunci baru yang tidak dibungkus bagi pihak yang dicabut (K2), dengan jeda satu sampai dua blok (K7 batas tataran kedua) | **ya**: pencabutan masuk 1 blok sesudah dikirim; S2, S2-sub, dan S2-proxy gagal; *kfrag* pihak yang dicabut dihapus *proxy* (log: jumlah *kfrag* 2 → 1, “dihapus (event IzinDicabut)”) |

- [HASIL] S3 berhasil pada ketiga varian: `tambahVersi` yang mendahului `cabutIzin` di blok yang sama tetap diterima (AN6). Menurut K7 (batas tataran kedua), dampak jeda penulis Varian 2 setara besarnya dengan S3.
- [KESIMPULAN] Batas 3 x 24 jam pada Pasal 40 ayat (2) adalah kewajiban pengendali. Di sistem, pencabutan berlaku sejak transaksinya masuk blok; aspek organisasinya di luar lingkup.

## 4. Temuan

Label tidak dijumlahkan menjadi skor; temuan disusun secara deskriptif.

- [KESIMPULAN] Pada Varian 1, pencabutan hanya tercatat sebagai penanda, dan versi baru berkas lama tetap terbuka bagi pihak yang dicabut (S2 berhasil). Ini keadaan yang menurut proposal hal. 46 perlu dihindari: penarikan persetujuan yang sekadar tercatat sebagai perubahan status.
- [KESIMPULAN] Varian 2 dan 3 menegakkan pencabutan atas versi yang ditulis sesudahnya (S2 gagal pada keduanya). Pada Varian 2 penegakannya bertumpu pada penulis yang membuat kunci baru, dengan jeda satu sampai dua blok (K7). Pada Varian 3 penegakannya bertumpu pada *proxy* yang menghapus *kfrag* dan memeriksa izin pada setiap transformasi (K6), tanpa jeda itu.
- [KESIMPULAN] Ketiga varian sama-sama tidak dapat menarik kembali bahan yang diperoleh sebelum pencabutan (S1a dan S1b berhasil pada ketiga varian), sesuai keterbatasan yang disebut proposal hal. 80.
- [KESIMPULAN] Karena izin berlaku per pasien, pembatasan hanya dapat menyeluruh, sehingga Pasal 11 dan Pasal 16 ayat (2) huruf a hanya didukung sebagian (K41 keputusan ketiga).
- [KESIMPULAN] Catatan di rantai tidak dapat dihapus (Pasal 8), dan pembacaan oleh penerima tidak terekam di rantai (Pasal 31; Pasal 16 ayat (2) huruf h). Hal ini sama pada ketiga varian.

## 5. Keterbatasan yang wajib dinyatakan [FAKTA]

1. Izin berlaku per pasien, sehingga pasien tidak dapat membagikan sebagian berkasnya saja (K17 keputusan kelima); dipetakan ke Pasal 11 dan Pasal 16 ayat (2) huruf a (K41 keputusan ketiga).
2. Bahan yang sudah diperoleh sebelum pencabutan tidak dapat ditarik kembali, karena sudah berada di luar kendali sistem (K7 tataran ketiga; proposal hal. 74–75 dan 80).
3. *Proxy* Varian 3 terpusat dan dipercaya sebagian. Kepercayaannya dalam pencabutan bersifat sekali, yaitu menghapus *kfrag* saat pencabutan (K6).
4. Catatan di rantai bersifat permanen (Pasal 8).
5. Peran pengendali dan prosesor Data Pribadi tidak dipetakan secara hukum.
6. Penilaian ini bukan kajian hukum formal (proposal hal. 12, batasan masalah 7).

## 6. Catatan rujukan proposal

- [FAKTA] Proposal hal. 45–46 menyebut hak memperoleh informasi, memperbaiki data, menarik persetujuan, dan meminta penghapusan dengan rujukan “Pasal 6–13”. Menurut gambar halaman UU, hak itu berada di Pasal 5 (hal. 5), Pasal 6 (hal. 5), Pasal 9 (hal. 6), dan Pasal 8 (hal. 6).
- [KESIMPULAN] Rentang “Pasal 6–13” tidak mencakup Pasal 5. Rujukan ini sudah dicatat untuk revisi naskah (K41 keputusan ketiga).
- [FAKTA] Proposal hal. 46 menyatakan bahwa rantai hanya menyimpan penunjuk berkas dan nilai *hash* verifikasi.
- [HASIL] Pada sistem yang dibangun, rantai juga menyimpan bahan kunci, yaitu bungkusan pada Varian 1 dan 2 serta *capsule* pada Varian 3 (D3 pada *r* = 0: 129, 129, dan 170 bita; AN3), dan *event* yang memuat alamat pasien dan penerima.
- [KESIMPULAN] Kalimat proposal hal. 46 itu perlu diselaraskan dengan rancangan akhir di naskah. Karena itu, frasa “hanya penunjuk dan *hash* di rantai” pada pemetaan Pasal 8 di Rancangan AN8 tidak dipakai; baris Pasal 8 di atas menyebut isi rantai menurut sistem yang dibangun.
