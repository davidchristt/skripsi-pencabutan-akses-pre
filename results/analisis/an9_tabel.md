# AN9 — perbandingan dengan penelitian terdahulu

Dihasilkan `analisis/an9.py` (Tahap 7, K41 AN9). Perbandingan diarahkan pada tiga aspek proposal hal. 80: “mekanisme pencabutan akses, cakupan evaluasi keamanan, serta ketersediaan data pengukuran yang dilaporkan”. Lingkupnya penelitian yang dibandingkan di Tabel 2.2 proposal (hal. 50), beserta klaim proposal tentang penelitian itu dan tentang literatur (bagian 1.1, 2.1, 2.5.1, 2.7, 2.10, 3.2.1, dan daftar pustaka).

[FAKTA] Sumber yang dibaca (nomor halaman yang ditulis adalah nomor cetak):

| Kode | Penelitian | Berkas atau halaman web | Bita | SHA-256 | Halaman |
|---|---|---|---|---|---|
| xia | Xia et al. (2017) | information-08-00044-with-cover.pdf | 985.132 | `c16a5a418d4fd518f1589df9d936310fd0d143b993e19d17ae0f403d4009c0f9` | 17 halaman PDF; halaman cetak = PDF - 1 |
| dub | Dubovitskaya et al. (2017) | 2730257.pdf | 1.707.709 | `6ce834685a90712382446249a5decad47250464b01f08caffc5acdeec4848de0` | 10 halaman PDF; halaman cetak = PDF + 649 |
| romel | Romel et al. (2025) | Romel et al. (2025) - A Patient-Centric Blockchain Framework for Secure Electronic Health Record Management Decoupling Data Storage from Access Control.pdf (sama dengan berkas Project) | 1.077.802 | `0883bfadf6130097e1f01e378b224afbfe5c1023eaaeee99ad9b8c1f623637dd` | 14 halaman PDF; halaman cetak = PDF |
| rod | Rodrigues et al. (2023) | Rodrigues et al. (2023) — Patient-Centric Health Data Sovereignty An Approach Using Proxy Re-Encryption.pdf (arXiv:2307.01175v1) | 626.403 | `4f927a055349c320c47b2828de70be30dbf77cd5ceca10f16ac6be1d3f8687b0` | 16 halaman PDF; halaman cetak = PDF |
| eren | Eren et al. (2025) | https://mdpi.com/2076-3417/15/6/3225 | — | — | halaman web; dirujuk per bagian |
| ett | Ettaloui et al. (2024) | https://doaj.org/article/63a74e8f02fc4475924ea0d8c10c4854 | — | — | halaman web DOAJ; teks lengkap gagal dibuka |
| ettw | Ettaloui et al. (2024) | https://onlinelibrary.wiley.com/doi/full/10.1155/hbe2/4734288 | — | — | cuplikan mesin pencari atas halaman Wiley; halaman itu gagal dibuka |
| springer | Rodrigues et al. (2023) | https://link.springer.com/chapter/10.1007/978-3-031-54204-6_11 | — | — | halaman web Springer |
| proposal | — | PROPOSAL SKRIPSI - 140810230027 - David Christian Nathaniel.pdf (berkas Project) | 2.634.773 | `8b5bf2f9c912b06bf35813922fe2e52e07d57bb10c8269807709bb0c640dcf5e` | 93 halaman; halaman cetak = PDF |

Kutipan bukti diketik dari lapisan teks halaman yang disebut dan dicocokkan dengan gambar halamannya di lembar periksa AN9 (dokumentasi); kutipan dari halaman web tidak bergambar. Status, catatan, dan isi sel kualitatif adalah [KESIMPULAN] Sistem D; [USULAN] belum disahkan.

## 1. Verifikasi klaim proposal tentang penelitian terdahulu

Status: **sesuai** = sumber menyatakannya; **sebagian** = sebagian unsur klaim ada, unsur lain tidak ada atau berbeda; **tidak ditemukan** = sumber tidak memuat klaim itu; **berbeda** = data rujukan atau isi berbeda dari sumber; **di luar sumber** = klaim tentang perkembangan literatur yang tidak dapat dibuktikan dari makalah itu sendiri; **belum terverifikasi** = teks lengkap sumber belum dapat dibaca. Kutipan bukti lengkap di `an9_bukti.csv`.

| Kode | Penelitian | Proposal | Klaim (ringkasan) | Status | Bukti | Catatan |
|---|---|---|---|---|---|---|
| K01 | Xia et al. (2017) | hal. 7; 21 (1.1; 2.1) | Sistem rekam medis internal yang terpisah menimbulkan fragmentasi data yang menghambat pertukaran rekam medis antarfasilitas, sehingga riwayat medis sulit diakses saat pasien berpindah fasilitas (dirujuk ke Xia et al., 2017). | **tidak ditemukan** | Xia hal. 1; Romel hal. 1 | Xia membahas *trade-off* berbagi data dan kendali atas data di *cloud*, bukan fragmentasi antarfasilitas. Kalimat proposal sepadan dengan Romel hal. 1. [USULAN] rujukan kalimat ini diganti ke Romel et al. (2025) atau sumber lain yang memuat fragmentasi antarfasilitas. |
| K02 | Xia et al. (2017) | hal. 47 (2.10) | Xia et al. (2017) memperkenalkan pemisahan penyimpanan: data medis terenkripsi disimpan di luar rantai, sedangkan metadata dan kebijakan akses dicatat di blockchain. | **sebagian** | Xia hal. 6; Xia hal. 1; Dubovitskaya hal. 651 | Pada Xia, data disimpan di lapisan penyimpanan *cloud* dan blockchain menyimpan catatan tindakan (permintaan) pengguna; Xia tidak menyatakan data dienkripsi maupun kebijakan akses dicatat di rantai. Rumusan proposal sepadan dengan Dubovitskaya hal. 651. [USULAN] rumusan untuk Xia disesuaikan, atau kalimat ini dirujuk ke Dubovitskaya. |
| K03 | Xia et al. (2017) | hal. 50 (Tabel 2.2) | Baris Xia di Tabel 2.2: arsitektur "Blockchain dan penyimpanan awan"; mekanisme pencabutan "Kendali akses pada rantai"; evaluasi keamanan "Argumentatif"; keterbatasan "Pencabutan tidak diuji sebagai sifat keamanan". | **sebagian** | Xia hal. 2; Xia hal. 13; Xia hal. 14 | Arsitektur, evaluasi "Argumentatif", dan keterbatasan sesuai. Kolom mekanisme pencabutan: Xia menjelaskan kendali akses lewat blockchain berizin, tetapi tidak membahas pencabutan sama sekali (kata *revoke*/*revocation* tidak ada). [USULAN] sel itu ditulis "Tidak dibahas; hanya kendali akses pada rantai". |
| K04 | Dubovitskaya et al. (2017) | hal. 47 (2.10) | Dubovitskaya et al. (2017) memposisikan blockchain sebagai lapisan kepercayaan yang mendukung auditabilitas dan pengendalian akses rekam medis. | **sesuai** | Dubovitskaya hal. 650 | — |
| K05 | Xia et al. (2017); Dubovitskaya et al. (2017) | hal. 47; 57 (2.10; 3.2.1) | Kedua penelitian menetapkan pola arsitektur yang kemudian menjadi acuan utama pengembangan sistem sejenis. | **di luar sumber** | Dubovitskaya hal. 656; Xia hal. 6 | Klaim "acuan utama" menyangkut perkembangan literatur sesudahnya, sehingga tidak dapat dibuktikan dari kedua makalah itu sendiri. Pola penunjuk dan *hash* berkas di rantai ada pada Dubovitskaya (hal. 656), tetapi tidak pada Xia, yang bloknya berisi peristiwa permintaan. [USULAN] klaim didukung rujukan tinjauan yang menyatakannya. |
| K06 | Xia et al. (2017); Dubovitskaya et al. (2017) | hal. 47 (2.10) | Keduanya belum menempatkan pencabutan akses sebagai sifat keamanan yang diuji, melainkan memperlakukannya sebagai fitur administratif. | **sebagian** | Dubovitskaya hal. 656 | Dubovitskaya: izin berjangka waktu yang dapat diperbarui pasien, tanpa pengujian; sesuai. Xia: pencabutan tidak dibahas sama sekali, sehingga "diperlakukan sebagai fitur administratif" tidak tepat untuk Xia. |
| K07 | Dubovitskaya et al. (2017) | hal. 50 (Tabel 2.2) | Baris Dubovitskaya di Tabel 2.2: "Blockchain sebagai lapisan kepercayaan"; "Persetujuan tercatat pada rantai"; "Argumentatif"; "Tidak menguji ketahanan terhadap pihak dalam". | **sesuai** | Dubovitskaya hal. 656; Dubovitskaya hal. 658 | Izin (persetujuan) tersimpan di metadata *chaincode*; makalah tidak melaporkan pengujian keamanan maupun pengukuran, dan pengujian dengan data pasien nyata disebut sebagai rencana. |
| K08 | Romel et al. (2025) | hal. 9 (1.1) | Pihak yang izinnya dicabut tetap dapat membuka berkas karena kuncinya tidak berubah, sehingga pencabutan hanya penanda administratif tanpa daya paksa kriptografis. | **sesuai** | Romel hal. 5; Romel hal. 8 | Benar untuk pencabutan (*Workflow* 4), dan sejalan dengan verifikasi Catatan Keputusan bagian 5. Romel juga memuat *Workflow* 5 (rotasi kunci) yang terpisah dari pencabutan, dan Varian 2 berpreseden di sana. [USULAN] kalimat naskah menyebut keberadaan *Workflow* 5 agar tidak menyederhanakan. |
| K09 | Romel et al. (2025) | hal. 40 (2.7) | Model penyerang: pihak yang izinnya dicabut masih menyimpan kunci maupun berkas yang diperolehnya, lalu berupaya memanfaatkannya sesudah pencabutan. | **sesuai** | Romel hal. 2 | — |
| K10 | Romel et al. (2025) | hal. 48 (2.10) | Romel membangun sistem berbagi rekam medis dengan pembungkusan kunci ECIES, AES-256-GCM, dan IPFS di jaringan uji Sepolia, serta melaporkan gas pemberian dan pencabutan izin. | **sesuai** | Romel hal. 10 | Judul bagian Tabel 3 Romel tertulis "Ethereum Mainnet (L1)", padahal §7.1 menyebut Sepolia. Di naskah jangan ditulis "diukur di mainnet" (K40 keputusan ketiga). |
| K11 | Romel et al. (2025) | hal. 48 (2.10) | Romel mengakui bahwa pencabutan hanya mencegah akses mendatang dan tidak menarik kembali data yang sudah didekripsi, serta memasukkan pihak yang dicabut ke model ancaman. | **sesuai** | Romel hal. 5; Romel hal. 13 | Model ancaman: lihat K09 (hal. 2). |
| K12 | Romel et al. (2025) | hal. 48 (2.10) | Pada Romel, *Proxy Re-Encryption* hanya disebut sebagai arah pengembangan lanjutan, tanpa diterapkan maupun diukur. | **sesuai** | Romel hal. 12 | Disebut di §9.3 "Advanced Cryptographic Enhancements"; tidak ada implementasi maupun ukuran PRE. |
| K13 | Romel et al. (2025) | hal. 50 (Tabel 2.2) | Baris Romel di Tabel 2.2: arsitektur "Blockchain, IPFS, ECIES, AES-256-GCM"; "Berbasis penanda"; evaluasi keamanan "Pengukuran gas dan latensi"; "PRE hanya diusulkan; tanpa audit smart contract". | **sebagian** | Romel hal. 8; Romel hal. 9; Romel hal. 13 | Kolom evaluasi keamanan belum memuat analisis keamanan Romel (§6: sketsa bukti teorema dan tabel cakupan ancaman); pengukuran gas dan latensi adalah evaluasi kinerja. Kolom lain sesuai; verifikasi formal disebut sebagai rencana. [USULAN] sel evaluasi ditulis "Analisis keamanan argumentatif (sketsa bukti); pengukuran gas dan latensi". |
| K14 | Romel et al. (2025); Rodrigues et al. (2023) | hal. 59 (3.2.1) | Pencabutan pada sistem rekam medis berbasis blockchain umumnya diperlakukan sebagai penanda dan belum diuji adversarial; PRE di bidang kesehatan belum diintegrasikan ke blockchain maupun disertai evaluasi keamanan *smart contract*. | **sebagian** | Romel hal. 5; Rodrigues hal. 15 | Kedua makalah sesuai sebagai contoh. Kata "umumnya" adalah generalisasi yang tidak dapat dibuktikan dari dua makalah. |
| K15 | Rodrigues et al. (2023) | hal. 9 (1.1) | Penerapan PRE pada berbagi data medis menunjukkan hasil menjanjikan dengan beban tambahan relatif tetap, tetapi belum diintegrasikan ke blockchain maupun disertai evaluasi keamanan *smart contract*. | **sesuai** | Rodrigues hal. 14 | Blockchain disebut sebagai arah lanjutan (hal. 15; lihat K19). |
| K16 | Rodrigues et al. (2023) | hal. 34; 48 (2.5.1; 2.10) | Transformasi hanya menyentuh *capsule* yang kecil, bukan berkas, sehingga beban tambahan (biaya re-enkripsi) cenderung tidak dipengaruhi ukuran berkas. | **sesuai** | Rodrigues hal. 13; Rodrigues hal. 14 | Rodrigues hanya menguji dua ukuran berkas, dan dampak PRE diukur sebagai selisih waktu pengambilan berkas dengan dan tanpa PRE, bukan durasi transformasi tersendiri. Angkanya tidak dipakai (K41 T10). |
| K17 | Rodrigues et al. (2023) | hal. 48 (2.10) | Rodrigues et al. (2023) menerapkan PRE untuk kedaulatan data pasien menggunakan *library* pyUmbral. | **sesuai** | Rodrigues hal. 5 | — |
| K18 | Rodrigues et al. (2023) | hal. 50 (Tabel 2.2) | Baris Rodrigues di Tabel 2.2: "Proxy Re-Encryption tanpa blockchain"; "PRE dengan perantara terpusat"; "Pengukuran beban tambahan"; "Tidak terintegrasi blockchain; tanpa evaluasi adversarial". | **sesuai** | Rodrigues hal. 15; Rodrigues hal. 11 | Satu *proxy* (hal. 15). Bagian keamanan berupa argumen, misalnya *proxy* hanya menyimpan PRK (hal. 11); tidak ada pengujian adversarial. |
| K19 | Rodrigues et al. (2023) | hal. 49 (2.10) | Keterbatasan yang diakui Rodrigues: perantara terpusat, integrasi dengan blockchain belum dilakukan, dan tidak ada evaluasi keamanan adversarial terhadap *smart contract*. | **sebagian** | Rodrigues hal. 15 | Dua butir pertama diakui penulis sebagai kerja lanjutan (hal. 15). Butir ketiga bukan pengakuan penulis: Rodrigues tidak memakai *smart contract*. [USULAN] butir ketiga ditulis sebagai pengamatan peneliti, bukan keterbatasan yang diakui. |
| K20 | Rodrigues et al. (2023) | hal. 58 (3.2.1) | Pencabutan berbasis penanda tidak mampu menghentikan pemegang kunci untuk terus mendekripsi, sehingga pencabutan perlu ditegakkan secara kriptografis (dirujuk ke Rodrigues et al., 2023). | **tidak ditemukan** | Rodrigues hal. 2; Rodrigues hal. 3 | Rodrigues tidak membahas pencabutan berbasis penanda maupun pemegang kunci yang dicabut; yang ada hanya tantangan pencabutan pada PRE (hal. 2) dan klaim pencabutan berlaku seketika pada platformnya (hal. 3). [USULAN] kalimat dirujuk ke Romel (hal. 2, 5, 8) atau dirumuskan sebagai argumen penulis. |
| K21 | Rodrigues et al. (2023) | hal. 85 (Daftar Pustaka) | Rodrigues, B., Amorim, I., Silva, I., Mendes, A. (2023) ... Data Privacy Management, Cryptocurrencies and Blockchain Technology (DPM 2023, CBT 2023). Lecture Notes in Computer Science. doi 10.1007/978-3-031-54204-6_11. | **berbeda** | Springer (web); Rodrigues hal. 1 | DOI di proposal menunjuk bab yang sama. Bedanya: Springer mencatat judul buku "Computer Security. ESORICS 2023 International Workshops" (LNCS volume 14398, hlm. 199-215, terbit 2024), sedangkan proposal menulis "Data Privacy Management, Cryptocurrencies and Blockchain Technology (DPM 2023, CBT 2023)", tahun 2023, tanpa volume dan halaman. Halaman Springer tidak menyebut DPM maupun CBT. Versi yang tersedia dan dibaca adalah arXiv v1 (2023). [USULAN] peneliti memilih: merujuk versi arXiv yang dibaca, atau memakai data Springer (LNCS 14398, hlm. 199-215, 2024) dengan versi LNCS yang diperoleh lewat akses kampus. |
| K22 | Ettaloui et al. (2024); Eren et al. (2025) | hal. 8; 48 (1.1; 2.10) | Tinjauan sistematis 2024-2025 menunjukkan bahwa penggabungan pencatatan indeks di rantai dengan penyimpanan berkas terenkripsi di luar rantai telah menjadi pola yang dominan/mapan. | **sebagian** | Eren (web) hal. §4.4.6; Eren (web) hal. §5; Ettaloui (DOAJ); Ettaloui (cuplikan Wiley) | Eren: tidak ditemukan pernyataan bahwa pola hibrida sudah dominan; satu-satunya kata "dominant" adalah prakiraan untuk lingkungan IoE di masa depan (§4.4.6), dan Eren menyebut dirinya tinjauan komprehensif, bukan tinjauan sistematis bergaya PRISMA (§5; judulnya pun "A Comprehensive Review"). Ettaloui: teks lengkap gagal dibuka, sehingga belum terverifikasi; cuplikan mesin pencari atas halaman Wiley menyebut pola itu sebagai "Another approach" (salah satu pendekatan), bukan pola dominan. [USULAN] PDF Ettaloui (akses terbuka) diunduh peneliti untuk diperiksa; bila tidak mendukung, klaim dirujuk ke sumber yang menyatakannya. |
| K23 | Xia; Dubovitskaya; Romel; Eren | hal. 83-86 (Daftar Pustaka) | Entri pustaka Xia (Information 8(2), 44), Dubovitskaya (AMIA Annual Symposium Proceedings, 650-659), Romel (arXiv 2511.17464), dan Eren (Applied Sciences 15(6), 3225). | **sesuai** | Xia hal. 1; Dubovitskaya hal. 650; Romel hal. 1; Eren (web) | Romel dan Rodrigues hanya punya versi 1 di arXiv (dicek 1 Desember 2026). Halaman cetak Dubovitskaya 650-659 sama dengan berkas laptop. |
| K24 | Ettaloui et al. (2024) | hal. 84 (Daftar Pustaka) | Ettaloui, N., Arezki, S., Gadi, T. (2024) ... Human Behavior and Emerging Technologies. 2024, Article ID 4734288, 24 halaman. | **sesuai** | Ettaloui (DOAJ); Ettaloui (cuplikan Wiley) | Jurnal, tahun, dan DOI sesuai menurut DOAJ. Nomor artikel 4734288 dan 24 halaman sesuai menurut cuplikan mesin pencari atas halaman Wiley (bukti tidak langsung; halaman Wiley sendiri gagal dibuka dari sesi ini). |
| K25 | Penelitian ini | hal. 50 (Tabel 2.2) | Baris "Penelitian ini" di Tabel 2.2: "Blockchain, IPFS, dan PRE"; "Perbandingan penanda dengan PRE"; "Adversarial, disertai pengukuran sebelum dan sesudah"; "Perantara terpusat; jaringan uji; data sintetis". | **berbeda** | — | Sistem yang dibangun memiliki tiga varian (penanda, rotasi kunci per versi, PRE). Perubahan ini sudah tercakup R17 (Catatan Keputusan; lokasi hal. 50). |

[HASIL] Rekap status: sesuai 13; sebagian 7; berbeda 2; tidak ditemukan 2; di luar sumber 1.

## 2. Perbandingan kualitatif menurut tiga aspek (proposal hal. 80)

Isi sel penelitian terdahulu dirangkum dari makalahnya; kode Q merujuk bukti di `an9_bukti.csv` dan lembar periksa. Baris penelitian ini dibaca dari AN6 dan data pengukuran.

| Penelitian | Mekanisme pencabutan akses | Cakupan evaluasi keamanan | Ketersediaan data pengukuran |
|---|---|---|---|
| Xia et al. (2017) | Tidak dibahas: kata *revoke* atau *revocation* tidak ditemukan di makalah. Kendali akses berupa *blockchain* berizin yang hanya terbuka bagi pengguna terundang dan terverifikasi (hal. 1). (Q01) | Tidak ada analisis keamanan atau pengujian serangan. Keamanan diuraikan lewat rancangan protokol keanggotaan antara pengguna, penerbit, dan pemverifikasi (bagian 6, hal. 11–13), dan penulis menyatakan protokol itu belum diselidiki sepenuhnya (hal. 14). (Q02) | Tidak ada data terukur. Evaluasi (bagian 7) berupa perhitungan pertumbuhan ukuran *blockchain* dari asumsi laju transaksi (hal. 13–14); studi eksperimental untuk memperoleh data empiris direncanakan (hal. 14). (Q03) |
| Dubovitskaya et al. (2017) | Izin per dokter memuat hak (baca, tulis, bagi) dan rentang waktu *From*–*To* (hal. 656); *timestamp* memungkinkan pasien memperbarui dan melacak perubahan kendali akses (hal. 656); izin ditegakkan logika *chaincode* (hal. 657). Kata *revoke* atau *revocation* tidak ditemukan. PRE hanya disebut untuk pemulihan kunci yang bocor atau hilang (hal. 657). (Q04) | Argumentatif: bagian *Discussion* membahas privasi, keamanan, dan skalabilitas (hal. 657). Prototipe empat simpul PBFT diuji dengan transaksi *invoke* dan *query* untuk memastikan fungsinya berjalan (hal. 656), bukan untuk menguji serangan. (Q05) | Tidak dilaporkan. Evaluasi kinerja dan skalabilitas direncanakan (hal. 657), begitu pula pengujian dengan data pasien nyata (hal. 658). (Q06) |
| Romel et al. (2025) | Penanda: `revokePermission` menyetel `revoked = true` dan memancarkan *event* (hal. 5, *Workflow* 4). Untuk jaminan yang lebih kuat tersedia alur terpisah, *Workflow* 5, yang membuat versi baru sehingga penerima yang dicabut tidak dapat membuka versi itu (hal. 5). Kerahasiaan bergantung sepenuhnya pada enkripsi (hal. 8). Penulis mengakui pencabutan tidak menarik kembali data yang sudah didekripsi (hal. 5). (Q07) | Analisis keamanan berupa sketsa bukti Teorema 1 (hal. 8) dan Tabel 1 cakupan ancaman (hal. 9); verifikasi formal kontrak direncanakan (hal. 13). Tidak ada audit dengan perangkat analisis *smart contract* (Slither, Mythril, dan Echidna tidak disebut). (Q08) | Tabel 2–4 (hal. 10): latensi operasi kriptografi, gas kontrak, dan latensi akses menyeluruh; Sepolia, September–Oktober 2024; 50 kali per pengukuran, dengan rerata dan persentil ke-95. Judul bagian Tabel 3 tertulis *Ethereum Mainnet (L1)* (K40 keputusan ketiga). (Q09) |
| Rodrigues et al. (2023) | PRE Umbral berambang (pyUmbral) dengan satu *proxy* (hal. 5, 15). Pasien dapat mencabut akses kapan saja dengan efek seketika (hal. 3), dan akses berbatas waktu dicabut otomatis lewat *cron job* (hal. 10). Pencabutan tidak mengubah basis data terenkripsi (hal. 2). Perlakuan terhadap *kFrag* di *proxy* saat pencabutan tidak diuraikan. (Q10) | Tidak ada analisis atau pengujian serangan. Sifat keamanan dinyatakan secara argumentatif, misalnya *proxy* hanya menyimpan PRK yang tidak cukup untuk mendekripsi berkas (hal. 11). (Q11) | Analisis kinerja (bagian 5, hal. 11–14) dengan JMeter atas platform di Azure: unggah, penerimaan permintaan berbagi, dan pengambilan berkas, pada dua ukuran berkas dengan 20 kali per ukuran (hal. 12). Dampak PRE diukur sebagai selisih waktu pengambilan berkas tanpa dan dengan PRE (hal. 13). Platformnya tanpa *blockchain*; *blockchain* disebut untuk pengembangan lanjutan (hal. 15). Angkanya tidak dipakai (K41 T10). (Q12) |
| Penelitian ini | Varian 1: penanda saja (`cabutIzin` menyetel `dicabut = true`). Varian 2: penanda ditambah kunci baru untuk setiap versi (K2). Varian 3: PRE Umbral; *proxy* menghapus *kfrag* dan memeriksa izin pada setiap transformasi (K6). S2 berhasil pada Varian 1 dan gagal pada Varian 2–3 (S2-sub dan S2-proxy gagal). S1a dan S1b berhasil pada ketiga varian, sehingga bahan yang diperoleh sebelum pencabutan tetap terbuka (AN6). (Q13) | Skenario S1a–S6 per varian (M1, M8; 23 baris AN6, seluruhnya sesuai ekspektasi), dengan S1–S2 di Sepolia. Audit Slither, Mythril, dan Echidna per varian; M7 terkonfirmasi 0 pada ketiga varian. Matriks cakupan STRIDE (AN6). (Q14) | Data resmi Sepolia (aturan Glamsterdam): M2–M6 dan D1–D7, 30 ulangan per sel (D2: 10) ditambah satu pemanasan; data pendukung `osaka` untuk M2 dan M3. Rerata ± SD sampel, ditambah median dan kuartil untuk latensi (AN2). CSV mentah, skrip, dan tabel analisis ter-*commit*. (Q15) |

- [KESIMPULAN] Mekanisme: di antara keempat penelitian di Tabel 2.2, hanya Rodrigues yang memakai PRE, tanpa blockchain dan dengan satu *proxy*; cara pencabutan ditegakkan di *proxy* tidak diuraikan. Romel memakai penanda untuk pencabutan dan menyediakan versi baru dengan kunci baru sebagai alur terpisah (*Workflow* 5), preseden Varian 2. Dubovitskaya hanya menyebut izin berjangka waktu yang dapat diperbarui pasien, dan Xia tidak membahas pencabutan. Penelitian ini menyandingkan penanda, kunci baru per versi, dan PRE di atas satu kontrak induk, lalu mengujinya dengan skenario serangan.
- [KESIMPULAN] Evaluasi keamanan: tidak satu pun dari keempatnya menguji pencabutan dengan skenario serangan atau mengaudit kontraknya dengan perangkat analisis. Evaluasinya argumentatif (Xia, Dubovitskaya, Rodrigues) atau berupa sketsa bukti dan tabel cakupan ancaman (Romel).
- [KESIMPULAN] Data pengukuran: di antara keempatnya, hanya Romel yang melaporkan pengukuran pada blockchain (gas dan latensi di Sepolia, 2024). Rodrigues melaporkan latensi tanpa blockchain, sedangkan Xia dan Dubovitskaya tidak melaporkan data terukur.

## 3. Romel et al. (2025) menurut K40 keputusan ketiga

[FAKTA] Tabel 3 Romel (hal. 10) memuat `grantPermissionBySig` 78.331 gas dan `revokePermission` 31.204 gas di bawah judul bagian *Ethereum Mainnet (L1)*, sedangkan §7.1 (hal. 10) menyebut Sepolia, September–Oktober 2024, sehingga angkanya berada di bawah aturan Cancun (K10, L01). Pembandingnya data `osaka` (Hardhat lokal 2.29.1, aturan `osaka`), yang untuk M2 dan M3 sama dengan angka di bawah Cancun (K40 keputusan ketiga). Label: data pendukung, Hardhat lokal 2.29.1 dengan aturan `osaka`. Yang dibandingkan pola dan orde besaran (K32), bukan angka absolut.

### 3.1 Pencabutan

| | Romel `revokePermission` | Varian 1 | Varian 2 | Varian 3 |
|---|---|---|---|---|
| Gas | 31.204 | 28.771 ± 4 | 28.793 ± 4 | 28.793 ± 4 |

M3 `osaka`: rata-rata ± SD 30 ulangan, sama pada *n* = 1, 10, 50, dan 100. [KESIMPULAN, K40] Urutan besarannya sama, dan keempatnya hanya mengubah penanda di kontrak. Selisih Varian 2–3 terhadap Varian 1 hanya 22 gas, sehingga penguatan tidak menambah biaya transaksi pencabutan; biayanya berpindah ke pemberian izin dan penulisan versi.

### 3.2 Pemberian izin, sebagai pola

| | Satuan izin | Bentuk terhadap jumlah berkas | Biaya per berkas atau rekaman |
|---|---|---|---|
| Romel `grantPermissionBySig` | per rekaman per penerima | *n* rekaman = *n* transaksi; lurus | 78.331 gas per transaksi |
| Varian 1 (`osaka`) | per pasien (K17) | satu transaksi; lurus: 49.980 + 138.899 · *n* (simpangan *n* = 10: 0,0%; *n* = 50: 0,0%) | 138.899 gas per berkas tambahan |
| Varian 2 (`osaka`) | per pasien (K17) | satu transaksi; lurus: 49.910 + 139.165 · *n* (simpangan *n* = 10: 0,0%; *n* = 50: 0,0%) | 139.165 gas per berkas tambahan |
| Varian 3 (`osaka`) | per pasien (K17) | satu transaksi; tetap | 0 (48.730 gas pada *n* = 1–100) |

Garis turunan dari rerata *n* = 1 dan *n* = 100, bukan ukuran langsung. [FAKTA, K40 keputusan ketiga] Angka pemberian izin Romel tidak sejalan dengan kodenya sendiri: bungkusan kunci menempati sedikitnya enam *slot*, sehingga penyimpanannya saja ≥ 120.000 gas di bawah Cancun (alasan kelima keterbatasan K15).
[HASIL] K40 menulis 138.899 gas per berkas untuk “Varian 1–2”. Dari rerata, nilainya 138.899 pada Varian 1 dan 139.165 pada Varian 2.

### 3.3 Sepolia terhadap `osaka` (temuan, K32)

| Sel | Sepolia: rerata (ulangan `nol` > 0) | `osaka`: rerata (ulangan `nol` > 0) | Sepolia / `osaka` |
|---|---|---|---|
| M2 Varian 1, *n* = 1 | 798.521 (0) | 188.879 (0) | 4,23 |
| M2 Varian 1, *n* = 10 | 6.790.860 (1) | 1.439.169 (1) | 4,72 |
| M2 Varian 1, *n* = 50 | 33.455.379 (2) | 6.996.897 (4) | 4,78 |
| M2 Varian 1, *n* = 100 | 66.735.676 (13) | 13.939.904 (11) | 4,79 |
| M3 Varian 1, *n* = 1–100 (sama) | 29.971 | 28.771 | 1,04 |
| M2 Varian 2, *n* = 1 | 799.377 (0) | 189.075 (1) | 4,23 |
| M2 Varian 2, *n* = 10 | 6.797.571 (1) | 1.442.278 (1) | 4,71 |
| M2 Varian 2, *n* = 50 | 33.454.165 (4) | 7.009.426 (4) | 4,77 |
| M2 Varian 2, *n* = 100 | 66.783.055 (7) | 13.966.388 (12) | 4,78 |
| M3 Varian 2, *n* = 1–100 (sama) | 29.993 | 28.793 | 1,04 |
| M2 Varian 3, *n* = 1–100 (sama) | 130.750 | 48.730 | 2,68 |
| M3 Varian 3, *n* = 1–100 (sama) | 29.993 | 28.793 | 1,04 |
| M2 Varian 1, per berkas tambahan (garis turunan) | 666.032 | 138.899 | 4,80 |
| M2 Varian 2, per berkas tambahan (garis turunan) | 666.502 | 139.165 | 4,79 |

[HASIL] M3 naik +4,2% pada ketiga varian (+1.200 gas). [KESIMPULAN, K40] Kenaikan terbesar ada pada biaya per berkas tambahan: aturan pembuatan *state* Glamsterdam paling memberatkan penyimpanan bahan kunci per berkas di rantai (K9), sehingga keunggulan M2 Varian 3 melebar (K7). Label `osaka`: data pendukung.

### 3.4 Rasio antarvarian, sebagai pola

| *n* | Sepolia: M2 Varian 1 / Varian 3 | `osaka`: M2 Varian 1 / Varian 3 |
|---|---|---|
| 1 | 6,11 | 3,88 |
| 10 | 51,94 | 29,53 |
| 50 | 255,87 | 143,58 |
| 100 | 510,41 | 286,06 |

Rasio antarvarian bukan pembanding Romel. Hasil utamanya dari data resmi Sepolia; `osaka` hanya menunjukkan bahwa polanya sama, yaitu rasio naik seiring *n* pada kedua aturan (K40 keputusan ketiga).

## 4. Rodrigues et al. (2023): pola M6 terhadap ukuran berkas (K41 T10)

[FAKTA] Rodrigues mengukur dampak re-enkripsi sebagai selisih waktu pengambilan berkas tanpa dan dengan PRE pada dua ukuran berkas (hal. 13), lalu menyimpulkan bahwa ukuran berkas tidak berpengaruh berarti terhadap re-enkripsi *capsule* (hal. 14; K16, Q12). Angkanya tidak dipakai (K41 T10).
[HASIL] M6 Varian 3 (AN4, sesi 4), 10 KB ke 10 MB: rerata 6,7 ke 6,6 ms (−1,9%), median 6,7 ke 6,4 ms (−5,2%); kemiringan 0,0 ms/MB.
[KESIMPULAN] Arahnya sejalan: biaya transformasi tidak meningkat seiring ukuran berkas, karena yang ditransformasi hanya *capsule*. Definisi ukurnya berbeda: M6 adalah durasi transformasi di *proxy* pada lima ukuran berkas, sedangkan Rodrigues mengukur selisih waktu pengambilan lewat API pada dua ukuran. Karena itu, yang dibandingkan hanya pola.

## 5. Batas berkas per transaksi, menurut perkiraan (K40 keputusan kedua)

[HASIL] Menurut `eth_estimateGas` di Sepolia, di bawah aturan Glamsterdam, `berikanIzin` kepada penerima baru memuat paling banyak 211 berkas pada Varian 1 dan 210 pada Varian 2; 212 dan 211 gagal (“out of gas”). Ditulis “menurut perkiraan”, karena tidak ada transaksi pada batas yang dikirim. Perkiraan gas pada batas 141,9 juta (Varian 1) dan 141,3 juta (Varian 2).
[HASIL, turunan model] Garis median *n* = 1 dan *n* = 100 memberi ± 140,8 juta (Varian 1) dan ± 140,2 juta (Varian 2), seperti K40; garis rerata AN4 memberi 140,7 dan 140,1 juta. Bukan ukuran langsung.
[FAKTA, K40 keputusan kedua] Pembandingnya 120 berkas pada aturan `osaka` (Tahap 2; K32). Angka simulasi lama tidak dipakai.

## 6. Lampiran: pemanasan D1 dan `addRecord` Romel (K24 alasan 4)

[FAKTA] Tabel 3 Romel (hal. 10): `addRecord` pertama 183.742 gas dan berikutnya 166.542 gas (+17.200 gas; +10,3%) (L01); §5.3 menyebut rekaman pertama memakai *cold storage* (hal. 6; L03). Kontrak Romel satu per pasien (hal. 3; L02), sehingga “pertama” berarti rekaman pertama pada kontrak pasien itu.

| Varian | Sel | Pemanasan | Berkas pasien sebelumnya | Rentang 30 ulangan (ulangan `nol` > 0) | Median | Pemanasan − median |
|---|---|---|---|---|---|---|
| 1 | `d1:10KB:r0` | 1.594.719 | 1 | 1.594.671–1.594.719 (0) | 1.594.719 | 0 |
| 1 | `d1:100KB:r0` | 1.594.719 | 32 | 1.594.695–1.594.719 (0) | 1.594.713 | +6 |
| 1 | `d1:1MB:r0` | 1.594.719 | 63 | 1.594.683–1.594.719 (0) | 1.594.707 | +12 |
| 1 | `d1:5MB:r0` | 1.594.707 | 94 | 1.594.695–1.594.719 (0) | 1.594.713 | −6 |
| 1 | `d1:10MB:r0` | 1.594.707 | 125 | 1.594.695–1.594.719 (0) | 1.594.707 | 0 |
| 1 | `d1:10KB:r1` | 2.259.300 | 6 | 2.259.276–2.259.312 (0) | 2.259.300 | 0 |
| 1 | `d1:10KB:r5` | 4.917.540 | 1 | 4.917.480–4.917.576 (0) | 4.917.540 | 0 |
| 1 | `d1:10KB:r10` | 8.240.325 | 1 | 8.132.393–8.240.385 (3) | 8.240.337 | −12 |
| 2 | `d1:10KB:r0` | 1.594.773 | 1 | 1.594.737–1.594.773 (0) | 1.594.773 | 0 |
| 2 | `d1:100KB:r0` | 1.594.773 | 32 | 1.594.737–1.594.773 (0) | 1.594.761 | +12 |
| 2 | `d1:1MB:r0` | 1.594.773 | 63 | 1.594.749–1.594.773 (0) | 1.594.773 | 0 |
| 2 | `d1:5MB:r0` | 1.594.773 | 94 | 1.486.829–1.594.773 (1) | 1.594.761 | +12 |
| 2 | `d1:10MB:r0` | 1.594.749 | 125 | 1.594.737–1.594.773 (0) | 1.594.773 | −24 |
| 2 | `d1:10KB:r1` | 2.259.438 | 6 | 2.259.390–2.259.438 (0) | 2.259.426 | +12 |
| 2 | `d1:10KB:r5` | 4.917.966 | 1 | 4.917.918–4.917.990 (0) | 4.917.954 | +12 |
| 2 | `d1:10KB:r10` | 8.241.111 | 1 | 8.133.155–8.241.171 (1) | 8.241.117 | −6 |
| 3 | `d1:10KB:r0` | 1.704.163 | 1 | 1.704.139–1.704.163 | 1.704.151 | +12 |
| 3 | `d1:100KB:r0` | 1.704.151 | 32 | 1.704.139–1.704.163 | 1.704.151 | 0 |
| 3 | `d1:1MB:r0` | 1.704.151 | 63 | 1.704.139–1.704.163 | 1.704.163 | −12 |
| 3 | `d1:5MB:r0` | 1.704.163 | 94 | 1.704.127–1.704.163 | 1.704.157 | +6 |
| 3 | `d1:10MB:r0` | 1.704.139 | 125 | 1.704.127–1.704.163 | 1.704.163 | −24 |
| 3 | `d1:10KB:r1` | 1.704.127 | 6 | 1.704.115–1.704.163 | 1.704.163 | −36 |
| 3 | `d1:10KB:r5` | 1.704.151 | 1 | 1.704.127–1.704.151 | 1.704.151 | 0 |
| 3 | `d1:10KB:r10` | 1.704.163 | 1 | 1.704.115–1.704.163 | 1.704.163 | 0 |

[FAKTA] Kolom `jumlah_berkas_pasien` pada D1 adalah jumlah berkas pasien sebelum transaksi (`ukur6.js`, commit 9415395). Pada pemanasan nilainya 1–125, karena berkas pertama setiap pasien dan berkas pertama kontrak sudah didaftarkan pada persiapan (`rencana6.js`, commit 0920c75: “dua slot tambahan untuk berkas pertama kontrak (jumlahBerkas) dan berkas pertama pasien”).
[KESIMPULAN] Pemanasan D1 bukan kondisi “pertama” menurut Romel, sehingga tidak dapat menguji pola pertama–berikutnya. Nilainya berada di dalam rentang ulangan pada 24 sel; selisih terhadap median hanya puluhan gas, setara keragaman antarulangan. Jadi ulangan pertama setiap sel tidak membawa biaya awal, sesuai protokol K24.

## 7. Temuan

- [HASIL] 12 dari 25 klaim tidak berstatus sesuai: K01, K02, K03, K05, K06, K13, K14, K19, K20, K21, K22, K25.
- [KESIMPULAN] Rujukan yang tidak memuat klaimnya: K01 (fragmentasi antarfasilitas; sepadan Romel hal. 1), K02 (rumusan untuk Xia sepadan Dubovitskaya hal. 651), dan K20 (tidak ada pada Rodrigues; sepadan Romel).
- [KESIMPULAN] Sel Tabel 2.2 yang perlu disesuaikan: K03 (mekanisme Xia), K13 (evaluasi keamanan Romel), dan K25 (baris penelitian ini; R17).
- [KESIMPULAN] Generalisasi yang tidak didukung sumbernya: K05 (“acuan utama”), K14 (“umumnya”), dan K22 (pola hibrida “dominan” atau “mapan”); K06 hanya sesuai untuk Dubovitskaya. K19 butir ketiga bukan pengakuan penulis, dan K21 entri pustakanya berbeda dari Springer.
- [KESIMPULAN] Dibandingkan keempat penelitian di Tabel 2.2, yang membedakan penelitian ini adalah evaluasi keamanan lewat skenario serangan dan audit perangkat, serta pengukuran di blockchain untuk ketiga mekanisme sekaligus (bagian 2).
- [KESIMPULAN] Terhadap Romel, biaya pencabutan berada pada urutan besaran yang sama, sedangkan pemberian izin berbeda bentuknya: lurus per berkas pada Varian 1–2 dan tetap pada Varian 3 (bagian 3).
- [KESIMPULAN] Pemanasan D1 tidak dapat dipakai untuk pola pertama–berikutnya Romel (bagian 6).

## 8. Keterbatasan

1. Perbandingan dengan Romel hanya pola dan orde besaran, memakai data `osaka` (K32; K40 keputusan ketiga).
2. Perbandingan dengan Rodrigues hanya pola M6, tanpa angka, dan definisi ukurnya berbeda (K41 T10).
3. Teks lengkap Ettaloui et al. (2024) belum dibaca; kutipan halaman web (Eren, DOAJ, Springer, cuplikan Wiley) tidak bergambar.
4. Lingkup verifikasi hanya penelitian yang dibandingkan di proposal; rujukan teknis lain tidak diperiksa.
5. Pemanasan D1 bukan kondisi “pertama” menurut Romel (bagian 6).
