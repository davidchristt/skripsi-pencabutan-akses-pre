# -*- coding: utf-8 -*-
"""Data AN9 Tahap 7 (K41): klaim proposal tentang penelitian terdahulu dan bukti halamannya.

Diketik Sistem D 1 Desember 2026. Kutipan bukti disalin dari lapisan teks halaman PDF, dicocokkan otomatis
dengan halaman yang disebut, lalu dilihat pada gambar halaman (lembar periksa AN9). Halaman ditulis sebagai
nomor cetak; halaman PDF 0 berarti halaman web. Dipakai analisis/an9.py; tidak dijalankan sendiri.
"""

# (kode, penelitian, berkas atau alamat web, bita, SHA-256 berkas, keterangan halaman)
SUMBER = (
    ('xia', 'Xia et al. (2017)',
     'information-08-00044-with-cover.pdf',
     985132, 'c16a5a418d4fd518f1589df9d936310fd0d143b993e19d17ae0f403d4009c0f9',
     '17 halaman PDF; halaman cetak = PDF - 1'),
    ('dub', 'Dubovitskaya et al. (2017)',
     '2730257.pdf',
     1707709, '6ce834685a90712382446249a5decad47250464b01f08caffc5acdeec4848de0',
     '10 halaman PDF; halaman cetak = PDF + 649'),
    ('romel', 'Romel et al. (2025)',
     'Romel et al. (2025) - A Patient-Centric Blockchain Framework for Secure Electronic Health Record '
     'Management Decoupling Data Storage from Access Control.pdf (sama dengan berkas Project)',
     1077802, '0883bfadf6130097e1f01e378b224afbfe5c1023eaaeee99ad9b8c1f623637dd',
     '14 halaman PDF; halaman cetak = PDF'),
    ('rod', 'Rodrigues et al. (2023)',
     'Rodrigues et al. (2023) — Patient-Centric Health Data Sovereignty An Approach Using Proxy '
     'Re-Encryption.pdf (arXiv:2307.01175v1)',
     626403, '4f927a055349c320c47b2828de70be30dbf77cd5ceca10f16ac6be1d3f8687b0',
     '16 halaman PDF; halaman cetak = PDF'),
    ('eren', 'Eren et al. (2025)',
     'https://mdpi.com/2076-3417/15/6/3225',
     0, '',
     'halaman web; dirujuk per bagian'),
    ('ett', 'Ettaloui et al. (2024)',
     'https://doaj.org/article/63a74e8f02fc4475924ea0d8c10c4854',
     0, '',
     'halaman web DOAJ; teks lengkap gagal dibuka; sejak 2 Desember 2026 digantikan teks lengkap (ettp)'),
    ('ettw', 'Ettaloui et al. (2024)',
     'https://onlinelibrary.wiley.com/doi/full/10.1155/hbe2/4734288',
     0, '',
     'cuplikan mesin pencari atas halaman Wiley; halaman itu gagal dibuka; sejak 2 Desember 2026 digantikan teks '
     'lengkap (ettp)'),
    ('ettp', 'Ettaloui et al. (2024)',
     'Human Behavior and Emerging Technologies - 2024 - Ettaloui - Blockchain‐Based Electronic Health Record  Systematic.pdf',
     1463693, '214be2b87794684a6d0de4aff79ff9410704a6771c6826737cc7935adbfac965',
     '24 halaman PDF; halaman cetak = PDF; diunduh peneliti 2 Desember 2026 (K42 keputusan keenam)'),
    ('springer', 'Rodrigues et al. (2023)',
     'https://link.springer.com/chapter/10.1007/978-3-031-54204-6_11',
     0, '',
     'halaman web Springer'),
)
PROPOSAL = ("PROPOSAL SKRIPSI - 140810230027 - David Christian Nathaniel.pdf (berkas Project)", 2634773,
            "8b5bf2f9c912b06bf35813922fe2e52e07d57bb10c8269807709bb0c640dcf5e", "93 halaman; halaman cetak = PDF")
STATUS = ('sesuai', 'sebagian', 'berbeda', 'tidak ditemukan', 'di luar sumber', 'belum terverifikasi')

# (kode, penelitian, halaman proposal, bagian, klaim (ringkasan Sistem D), status, catatan,
#  bukti: ((sumber, halaman cetak, halaman PDF, kutipan), ...))
KLAIM = (
    ('K01', 'Xia et al. (2017)', '7; 21', '1.1; 2.1',
     'Sistem rekam medis internal yang terpisah menimbulkan fragmentasi data yang menghambat pertukaran rekam '
     'medis antarfasilitas, sehingga riwayat medis sulit diakses saat pasien berpindah fasilitas (dirujuk ke '
     'Xia et al., 2017).',
     'tidak ditemukan',
     'Xia membahas *trade-off* berbagi data dan kendali atas data di *cloud*, bukan fragmentasi '
     'antarfasilitas. Kalimat proposal sepadan dengan Romel hal. 1. [USULAN] rujukan kalimat ini diganti ke '
     'Romel et al. (2025) atau sumber lain yang memuat fragmentasi antarfasilitas.',
     (
      ('xia', '1', 2,
       'Existing electronic medical data sharing schemes generally have one of two challenges: the first '
       'achieves good data sharing but comes with poor control.'),
      ('romel', '1', 1,
       'health records remain trapped in organizational silos with incompatible systems. When patients seek '
       'care from multiple providers or relocate, critical medical history becomes inaccessible'),
     )),
    ('K02', 'Xia et al. (2017)', '47', '2.10',
     'Xia et al. (2017) memperkenalkan pemisahan penyimpanan: data medis terenkripsi disimpan di luar rantai, '
     'sedangkan metadata dan kebijakan akses dicatat di blockchain.',
     'sebagian',
     'Pada Xia, data disimpan di lapisan penyimpanan *cloud* dan blockchain menyimpan catatan tindakan '
     '(permintaan) pengguna; Xia tidak menyatakan data dienkripsi maupun kebijakan akses dicatat di rantai. '
     'Rumusan proposal sepadan dengan Dubovitskaya hal. 651. [USULAN] rumusan untuk Xia disesuaikan, atau '
     'kalimat ini dirujuk ke Dubovitskaya.',
     (
      ('xia', '6', 7,
       'The storage layer encompasses the cloud-based data storage and processing infrastructure where data is'
       ' securely kept'),
      ('xia', '1', 2,
       'a log of their actions is kept by the blockchain.'),
      ('dub', '651', 2,
       'We employ permissioned blockchain technology to maintain metadata and access control policy and a '
       "cloud service to store encrypted patients' data."),
     )),
    ('K03', 'Xia et al. (2017)', '50', 'Tabel 2.2',
     'Baris Xia di Tabel 2.2: arsitektur "Blockchain dan penyimpanan awan"; mekanisme pencabutan "Kendali '
     'akses pada rantai"; evaluasi keamanan "Argumentatif"; keterbatasan "Pencabutan tidak diuji sebagai sifat'
     ' keamanan".',
     'sebagian',
     'Arsitektur, evaluasi "Argumentatif", dan keterbatasan sesuai. Kolom mekanisme pencabutan: Xia '
     'menjelaskan kendali akses lewat blockchain berizin, tetapi tidak membahas pencabutan sama sekali (kata '
     '*revoke*/*revocation* tidak ada). [USULAN] sel itu ditulis "Tidak dibahas; hanya kendali akses pada '
     'rantai".',
     (
      ('xia', '2', 3,
       'access control to sensitive shared data pool(s) using a permissioned blockchain'),
      ('xia', '13', 14,
       'tests based on calculated assumptions derived from different vendor transactions per unit time have '
       'been simulated.'),
      ('xia', '14', 15,
       "In our future work, an experimental study will be conducted to improve the system's efficiency and to "
       'obtain empirical data for further studies.'),
     )),
    ('K04', 'Dubovitskaya et al. (2017)', '47', '2.10',
     'Dubovitskaya et al. (2017) memposisikan blockchain sebagai lapisan kepercayaan yang mendukung '
     'auditabilitas dan pengendalian akses rekam medis.',
     'sesuai',
     '',
     (
      ('dub', '650', 1,
       'Blockchain provides a shared, immutable and transparent history of all the transactions to build '
       'applications with trust, accountability and transparency.'),
      ('dub', '650', 1,
       'ensures privacy, security, availability, and fine-grained access control over EMR data.'),
     )),
    ('K05', 'Xia et al. (2017); Dubovitskaya et al. (2017)', '47; 57', '2.10; 3.2.1',
     'Kedua penelitian menetapkan pola arsitektur yang kemudian menjadi acuan utama pengembangan sistem '
     'sejenis.',
     'di luar sumber',
     'Klaim "acuan utama" menyangkut perkembangan literatur sesudahnya, sehingga tidak dapat dibuktikan dari '
     'kedua makalah itu sendiri. Pola penunjuk dan *hash* berkas di rantai ada pada Dubovitskaya (hal. 656), '
     'tetapi tidak pada Xia, yang bloknya berisi peristiwa permintaan. [USULAN] klaim didukung rujukan '
     'tinjauan yang menyatakannya.',
     (
      ('dub', '656', 7,
       'a pointer to the file that is stored in the cloud, Path to File, the Hash of the Data File'),
      ('xia', '6', 7,
       'The storage layer encompasses the cloud-based data storage and processing infrastructure where data is'
       ' securely kept'),
     )),
    ('K06', 'Xia et al. (2017); Dubovitskaya et al. (2017)', '47', '2.10',
     'Keduanya belum menempatkan pencabutan akses sebagai sifat keamanan yang diuji, melainkan '
     'memperlakukannya sebagai fitur administratif.',
     'sebagian',
     'Dubovitskaya: izin berjangka waktu yang dapat diperbarui pasien, tanpa pengujian; sesuai. Xia: '
     'pencabutan tidak dibahas sama sekali, sehingga "diperlakukan sebagai fitur administratif" tidak tepat '
     'untuk Xia.',
     (
      ('dub', '656', 7,
       'Timestamp makes every permission unique and allows a patient to update and track access control '
       'changes corresponding to the same Doctor Id.'),
     )),
    ('K07', 'Dubovitskaya et al. (2017)', '50', 'Tabel 2.2',
     'Baris Dubovitskaya di Tabel 2.2: "Blockchain sebagai lapisan kepercayaan"; "Persetujuan tercatat pada '
     'rantai"; "Argumentatif"; "Tidak menguji ketahanan terhadap pihak dalam".',
     'sesuai',
     'Izin (persetujuan) tersimpan di metadata *chaincode*; makalah tidak melaporkan pengujian keamanan maupun'
     ' pengukuran, dan pengujian dengan data pasien nyata disebut sebagai rencana.',
     (
      ('dub', '656', 7,
       'Every permission specifies the timeframe (From: To:) during which a clinician has a Right to read the '
       "patient's data"),
      ('dub', '658', 9,
       'implemented a prototype that ensures privacy, security, availability, and fine-grained access control '
       "over highly sensitive patients' data."),
      ('dub', '658', 9,
       'we plan to test our system with the data of the real patients.'),
     )),
    ('K08', 'Romel et al. (2025)', '9', '1.1',
     'Pihak yang izinnya dicabut tetap dapat membuka berkas karena kuncinya tidak berubah, sehingga pencabutan'
     ' hanya penanda administratif tanpa daya paksa kriptografis.',
     'sesuai',
     'Benar untuk pencabutan (*Workflow* 4), dan sejalan dengan verifikasi Catatan Keputusan bagian 5. Romel '
     'juga memuat *Workflow* 5 (rotasi kunci) yang terpisah dari pencabutan, dan Varian 2 berpreseden di sana.'
     ' [USULAN] kalimat naskah menyebut keberadaan *Workflow* 5 agar tidak menyederhanakan.',
     (
      ('romel', '5', 5,
       'Submit Revocation: Patient calls revokePermission(rid, addrR). Contract sets '
       'permissions[rid][addrR].revoked = true and emits PermissionRevoked(rid, addrR).'),
      ('romel', '8', 8,
       'The same metadata is available in public events; confidentiality relies entirely on encryption, not on'
       ' gating.'),
      ('romel', '5', 5,
       'For stronger guarantees when trust relationships end or to update record content:'),
      ('romel', '5', 5,
       'Invalidate Old Version: Previous (ptr, d, SymmK) become obsolete. Revoked recipients cannot access new'
       ' version.'),
     )),
    ('K09', 'Romel et al. (2025)', '40', '2.7',
     'Model penyerang: pihak yang izinnya dicabut masih menyimpan kunci maupun berkas yang diperolehnya, lalu '
     'berupaya memanfaatkannya sesudah pencabutan.',
     'sesuai',
     '',
     (
      ('romel', '2', 2,
       'Revoked Recipient (R): Previously authorized healthcare provider whose access was revoked. Possesses '
       'historical wrapped keys and may have cached plaintext from authorized period.'),
     )),
    ('K10', 'Romel et al. (2025)', '48', '2.10',
     'Romel membangun sistem berbagi rekam medis dengan pembungkusan kunci ECIES, AES-256-GCM, dan IPFS di '
     'jaringan uji Sepolia, serta melaporkan gas pemberian dan pencabutan izin.',
     'sesuai',
     'Judul bagian Tabel 3 Romel tertulis "Ethereum Mainnet (L1)", padahal §7.1 menyebut Sepolia. Di naskah '
     'jangan ditulis "diukur di mainnet" (K40 keputusan ketiga).',
     (
      ('romel', '10', 10,
       'Blockchain: Ethereum Sepolia testnet, September-October 2024.'),
      ('romel', '10', 10,
       'Table 3: Smart Contract Gas Consumption ... Ethereum Mainnet (L1) ... grantPermissionBySig 78,331; '
       'revokePermission 31,204'),
     )),
    ('K11', 'Romel et al. (2025)', '48', '2.10',
     'Romel mengakui bahwa pencabutan hanya mencegah akses mendatang dan tidak menarik kembali data yang sudah'
     ' didekripsi, serta memasukkan pihak yang dicabut ke model ancaman.',
     'sesuai',
     'Model ancaman: lihat K09 (hal. 2).',
     (
      ('romel', '5', 5,
       'Revocation prevents future access but cannot retract already-decrypted plaintext.'),
      ('romel', '13', 13,
       'Revocation Limits: Revocation prevents future access but cannot retract already-decrypted'),
     )),
    ('K12', 'Romel et al. (2025)', '48', '2.10',
     'Pada Romel, *Proxy Re-Encryption* hanya disebut sebagai arah pengembangan lanjutan, tanpa diterapkan '
     'maupun diukur.',
     'sesuai',
     'Disebut di §9.3 "Advanced Cryptographic Enhancements"; tidak ada implementasi maupun ukuran PRE.',
     (
      ('romel', '12', 12,
       'Proxy Re-Encryption: Allows patients to delegate re-encryption to semi-trusted proxy'),
     )),
    ('K13', 'Romel et al. (2025)', '50', 'Tabel 2.2',
     'Baris Romel di Tabel 2.2: arsitektur "Blockchain, IPFS, ECIES, AES-256-GCM"; "Berbasis penanda"; '
     'evaluasi keamanan "Pengukuran gas dan latensi"; "PRE hanya diusulkan; tanpa audit smart contract".',
     'sebagian',
     'Kolom evaluasi keamanan belum memuat analisis keamanan Romel (§6: sketsa bukti teorema dan tabel cakupan'
     ' ancaman); pengukuran gas dan latensi adalah evaluasi kinerja. Kolom lain sesuai; verifikasi formal '
     'disebut sebagai rencana. [USULAN] sel evaluasi ditulis "Analisis keamanan argumentatif (sketsa bukti); '
     'pengukuran gas dan latensi".',
     (
      ('romel', '8', 8,
       'Theorem 1 (Storage Provider Confidentiality).'),
      ('romel', '9', 9,
       'Table 1: Threat Coverage'),
      ('romel', '13', 13,
       'Future work includes formal verification of our contract against confidentiality, integrity, and '
       'authorization properties.'),
     )),
    ('K14', 'Romel et al. (2025); Rodrigues et al. (2023)', '59', '3.2.1',
     'Pencabutan pada sistem rekam medis berbasis blockchain umumnya diperlakukan sebagai penanda dan belum '
     'diuji adversarial; PRE di bidang kesehatan belum diintegrasikan ke blockchain maupun disertai evaluasi '
     'keamanan *smart contract*.',
     'sebagian',
     'Kedua makalah sesuai sebagai contoh. Kata "umumnya" adalah generalisasi yang tidak dapat dibuktikan dari'
     ' dua makalah.',
     (
      ('romel', '5', 5,
       'Contract sets permissions[rid][addrR].revoked = true and emits PermissionRevoked(rid, addrR).'),
      ('rod', '15', 15,
       'This could be achieved by utilising a blockchain network where the proxies work together to re-encrypt'
       ' the capsules'),
     )),
    ('K15', 'Rodrigues et al. (2023)', '9', '1.1',
     'Penerapan PRE pada berbagi data medis menunjukkan hasil menjanjikan dengan beban tambahan relatif tetap,'
     ' tetapi belum diintegrasikan ke blockchain maupun disertai evaluasi keamanan *smart contract*.',
     'sesuai',
     'Blockchain disebut sebagai arah lanjutan (hal. 15; lihat K19).',
     (
      ('rod', '14', 14,
       'the re-encryption process does not show a significant increase when the size of the uploaded files '
       'increases.'),
     )),
    ('K16', 'Rodrigues et al. (2023)', '34; 48', '2.5.1; 2.10',
     'Transformasi hanya menyentuh *capsule* yang kecil, bukan berkas, sehingga beban tambahan (biaya '
     're-enkripsi) cenderung tidak dipengaruhi ukuran berkas.',
     'sesuai',
     'Rodrigues hanya menguji dua ukuran berkas, dan dampak PRE diukur sebagai selisih waktu pengambilan '
     'berkas dengan dan tanpa PRE, bukan durasi transformasi tersendiri. Angkanya tidak dipakai (K41 T10).',
     (
      ('rod', '13', 13,
       'This similarity can be attributed to the fact that the re-encryption process only affects the capsule,'),
      ('rod', '14', 14,
       'The file size does not significantly impact the re-encryption of the capsule'),
     )),
    ('K17', 'Rodrigues et al. (2023)', '48', '2.10',
     'Rodrigues et al. (2023) menerapkan PRE untuk kedaulatan data pasien menggunakan *library* pyUmbral.',
     'sesuai',
     '',
     (
      ('rod', '5', 5,
       'The re-encryption processes in our platform are supported by pyUmbral [15], a Python-based '
       'implementation of Umbral.'),
     )),
    ('K18', 'Rodrigues et al. (2023)', '50', 'Tabel 2.2',
     'Baris Rodrigues di Tabel 2.2: "Proxy Re-Encryption tanpa blockchain"; "PRE dengan perantara terpusat"; '
     '"Pengukuran beban tambahan"; "Tidak terintegrasi blockchain; tanpa evaluasi adversarial".',
     'sesuai',
     'Satu *proxy* (hal. 15). Bagian keamanan berupa argumen, misalnya *proxy* hanya menyimpan PRK (hal. 11); '
     'tidak ada pengujian adversarial.',
     (
      ('rod', '15', 15,
       'extend the architecture to accommodate multiple proxies instead of using just one.'),
      ('rod', '11', 11,
       'the proxy only stores the PRK, which alone does not grant it the capability to decrypt the file.'),
     )),
    ('K19', 'Rodrigues et al. (2023)', '49', '2.10',
     'Keterbatasan yang diakui Rodrigues: perantara terpusat, integrasi dengan blockchain belum dilakukan, dan'
     ' tidak ada evaluasi keamanan adversarial terhadap *smart contract*.',
     'sebagian',
     'Dua butir pertama diakui penulis sebagai kerja lanjutan (hal. 15). Butir ketiga bukan pengakuan penulis:'
     ' Rodrigues tidak memakai *smart contract*. [USULAN] butir ketiga ditulis sebagai pengamatan peneliti, '
     'bukan keterbatasan yang diakui.',
     (
      ('rod', '15', 15,
       'Regarding future work, it would be beneficial to extend the architecture to accommodate multiple '
       'proxies instead of using just one.'),
     )),
    ('K20', 'Rodrigues et al. (2023)', '58', '3.2.1',
     'Pencabutan berbasis penanda tidak mampu menghentikan pemegang kunci untuk terus mendekripsi, sehingga '
     'pencabutan perlu ditegakkan secara kriptografis (dirujuk ke Rodrigues et al., 2023).',
     'tidak ditemukan',
     'Rodrigues tidak membahas pencabutan berbasis penanda maupun pemegang kunci yang dicabut; yang ada hanya '
     'tantangan pencabutan pada PRE (hal. 2) dan klaim pencabutan berlaku seketika pada platformnya (hal. 3). '
     '[USULAN] kalimat dirujuk ke Romel (hal. 2, 5, 8) atau dirumuskan sebagai argumen penulis.',
     (
      ('rod', '2', 2,
       'However, challenges remain in terms of revocability, computational effort, and safeguarding emergencies'),
      ('rod', '3', 3,
       'supports manual revocation by the patient at any time and with immediate effect.'),
     )),
    ('K21', 'Rodrigues et al. (2023)', '85', 'Daftar Pustaka',
     'Rodrigues, B., Amorim, I., Silva, I., Mendes, A. (2023) ... Data Privacy Management, Cryptocurrencies '
     'and Blockchain Technology (DPM 2023, CBT 2023). Lecture Notes in Computer Science. doi '
     '10.1007/978-3-031-54204-6_11.',
     'berbeda',
     'DOI di proposal menunjuk bab yang sama. Bedanya: Springer mencatat judul buku "Computer Security. '
     'ESORICS 2023 International Workshops" (LNCS volume 14398, hlm. 199-215, terbit 2024), sedangkan proposal'
     ' menulis "Data Privacy Management, Cryptocurrencies and Blockchain Technology (DPM 2023, CBT 2023)", '
     'tahun 2023, tanpa volume dan halaman. Halaman Springer tidak menyebut DPM maupun CBT. Versi yang '
     'tersedia dan dibaca adalah arXiv v1 (2023). [USULAN] peneliti memilih: merujuk versi arXiv yang dibaca, '
     'atau memakai data Springer (LNCS 14398, hlm. 199-215, 2024) dengan versi LNCS yang diperoleh lewat akses'
     ' kampus.',
     (
      ('springer', '-', 0,
       'Computer Security. ESORICS 2023 International Workshops; LNCS 14398; hlm. 199-215; terbit 2024 (first '
       'online 1 Maret 2024); tidak akses terbuka'),
      ('rod', '1', 1,
       'arXiv:2307.01175v1 [cs.CR] 3 Jul 2023'),
     )),
    ('K22', 'Ettaloui et al. (2024); Eren et al. (2025)', '8; 48', '1.1; 2.10',
     'Tinjauan sistematis 2024-2025 menunjukkan bahwa penggabungan pencatatan indeks di rantai dengan '
     'penyimpanan berkas terenkripsi di luar rantai telah menjadi pola yang dominan/mapan.',
     'sebagian',
     'Eren: tidak ditemukan pernyataan bahwa pola hibrida sudah dominan; satu-satunya kata "dominant" adalah '
     'prakiraan untuk lingkungan IoE di masa depan (§4.4.6), dan Eren menyebut dirinya tinjauan komprehensif, '
     'bukan tinjauan sistematis bergaya PRISMA (§5; judulnya pun "A Comprehensive Review"). Ettaloui (teks '
     'lengkap, dibaca 2 Desember 2026; K42 keputusan keenam): tinjauan sistematis PRISMA atas 31 artikel (hal. 1). '
     'Penggabungan blockchain dengan penyimpanan terdistribusi disebut diusulkan "many articles", dan pola '
     '*hash* di rantai dengan berkas terenkripsi di luar rantai disebut "Another approach" dengan satu rujukan '
     '(hal. 13); model hibrida disebut pendekatan yang efisien dan skalabel (hal. 21). Tidak ada pernyataan '
     'bahwa pola itu dominan atau mapan.',
     (
      ('eren', '§4.4.6', 0,
       'this three-layered hybrid model will become the dominant architecture for data storage and security in'
       ' future IoE environments.'),
      ('eren', '§5', 0,
       'This study presents a comprehensive review and systematic analysis of blockchain-based data storage '
       'methods.'),
      ('ettp', '1', 1,
       'Adhering to the Preferred Reporting Items for Systematic Reviews and Meta-Analysis guidelines, we '
       'scrutinized more than 600 scientific studies, culminating in the selection of 31 articles that met our '
       'rigorous inclusion standards.'),
      ('ettp', '13', 13,
       'Many articles have proposed combining blockchain technology with distributed-decentralized storage to '
       'address this issue'),
      ('ettp', '13', 13,
       'Another approach is to store only the hash of health records on the blockchain, while the actual data '
       'is encrypted and stored in off-chain storage, such as IPFS, to maintain blockchain efficiency and '
       'scalability [21].'),
      ('ettp', '21', 21,
       'the adoption of hybrid models that combine on-chain and off-chain storage presents an efficient and '
       'scalable approach to managing large volumes of data'),
     )),
    ('K23', 'Xia; Dubovitskaya; Romel; Eren', '83-86', 'Daftar Pustaka',
     'Entri pustaka Xia (Information 8(2), 44), Dubovitskaya (AMIA Annual Symposium Proceedings, 650-659), '
     'Romel (arXiv 2511.17464), dan Eren (Applied Sciences 15(6), 3225).',
     'sesuai',
     'Romel dan Rodrigues hanya punya versi 1 di arXiv (dicek 1 Desember 2026). Halaman cetak Dubovitskaya '
     '650-659 sama dengan berkas laptop.',
     (
      ('xia', '1', 2,
       'Information 2017, 8, 44; doi:10.3390/info8020044'),
      ('dub', '650', 1,
       'Secure and Trustable Electronic Medical Records Sharing using Blockchain'),
      ('romel', '1', 1,
       'arXiv:2511.17464v1 [cs.CR] 21 Nov 2025'),
      ('eren', '-', 0,
       'Appl. Sci. 2025, 15(6), 3225; https://doi.org/10.3390/app15063225'),
     )),
    ('K24', 'Ettaloui et al. (2024)', '84', 'Daftar Pustaka',
     'Ettaloui, N., Arezki, S., Gadi, T. (2024) ... Human Behavior and Emerging Technologies. 2024, Article ID'
     ' 4734288, 24 halaman.',
     'sesuai',
     'Teks lengkap hal. 1 (dibaca 2 Desember 2026; K42 keputusan keenam): jurnal, volume 2024, nomor artikel '
     '4734288, 24 halaman, DOI, judul, dan ketiga penulis sama dengan entri proposal hal. 84.',
     (
      ('ettp', '1', 1,
       'Human Behavior and Emerging Technologies Volume 2024, Article ID 4734288, 24 pages '
       'https://doi.org/10.1155/hbe2/4734288'),
      ('ettp', '1', 1,
       'Blockchain-Based Electronic Health Record: Systematic Literature Review'),
      ('ettp', '1', 1,
       'Nehal Ettaloui, Sara Arezki, and Taoufiq Gadi'),
     )),
    ('K25', 'Penelitian ini', '50', 'Tabel 2.2',
     'Baris "Penelitian ini" di Tabel 2.2: "Blockchain, IPFS, dan PRE"; "Perbandingan penanda dengan PRE"; '
     '"Adversarial, disertai pengukuran sebelum dan sesudah"; "Perantara terpusat; jaringan uji; data '
     'sintetis".',
     'berbeda',
     'Sistem yang dibangun memiliki tiga varian (penanda, rotasi kunci per versi, PRE). Perubahan ini sudah '
     'tercakup R17 (Catatan Keputusan; lokasi hal. 50).',
     ()),
)

# Tabel kualitatif tiga aspek proposal hal. 80: (penelitian, aspek, isi, bukti)
KUALITATIF = (
    ('Xia et al. (2017)', 'mekanisme',
     'Tidak dibahas: kata *revoke* atau *revocation* tidak ditemukan di makalah. Kendali akses berupa '
     '*blockchain* berizin yang hanya terbuka bagi pengguna terundang dan terverifikasi (hal. 1).',
     (
      ('xia', '1', 2,
       'Our system is based on a permissioned blockchain which allows access to only invited, and hence '
       'verified users.'),
     )),
    ('Xia et al. (2017)', 'keamanan',
     'Tidak ada analisis keamanan atau pengujian serangan. Keamanan diuraikan lewat rancangan protokol '
     'keanggotaan antara pengguna, penerbit, dan pemverifikasi (bagian 6, hal. 11–13), dan penulis menyatakan '
     'protokol itu belum diselidiki sepenuhnya (hal. 14).',
     (
      ('xia', '11', 12,
       '6. Protocols Used to Complete the System'),
      ('xia', '14', 15,
       'In the proposed system, communication and authentication protocols and algorithms between entities '
       'were not fully investigated.'),
     )),
    ('Xia et al. (2017)', 'data',
     'Tidak ada data terukur. Evaluasi (bagian 7) berupa perhitungan pertumbuhan ukuran *blockchain* dari '
     'asumsi laju transaksi (hal. 13–14); studi eksperimental untuk memperoleh data empiris direncanakan (hal.'
     ' 14).',
     (
      ('xia', '13', 14,
       'tests based on calculated assumptions derived from different vendor transactions per unit time have '
       'been simulated.'),
      ('xia', '14', 15,
       'In our future work, an experimental study will be conducted to improve the system’s efficiency and to '
       'obtain empirical data for further studies.'),
     )),
    ('Dubovitskaya et al. (2017)', 'mekanisme',
     'Izin per dokter memuat hak (baca, tulis, bagi) dan rentang waktu *From*–*To* (hal. 656); *timestamp* '
     'memungkinkan pasien memperbarui dan melacak perubahan kendali akses (hal. 656); izin ditegakkan logika '
     '*chaincode* (hal. 657). Kata *revoke* atau *revocation* tidak ditemukan. PRE hanya disebut untuk '
     'pemulihan kunci yang bocor atau hilang (hal. 657).',
     (
      ('dub', '656', 7,
       'Every permission specifies the timeframe (From: To:) during which a clinician has a Right to read the '
       'patient’s data'),
      ('dub', '656', 7,
       'Timestamp makes every permission unique and allows a patient to update and track access control '
       'changes corresponding to the same Doctor Id.'),
      ('dub', '657', 8,
       'Permissions are enforced by chaincode logic and, therefore, can not be violated by any user, unless '
       'the consensus protocols fails.'),
      ('dub', '657', 8,
       'a new key will be generated, and proxy reencryption will be used.'),
     )),
    ('Dubovitskaya et al. (2017)', 'keamanan',
     'Argumentatif: bagian *Discussion* membahas privasi, keamanan, dan skalabilitas (hal. 657). Prototipe '
     'empat simpul PBFT diuji dengan transaksi *invoke* dan *query* untuk memastikan fungsinya berjalan (hal. '
     '656), bukan untuk menguji serangan.',
     (
      ('dub', '657', 8,
       'Next we discuss the privacy, security, and scalability of the proposed framework.'),
      ('dub', '656', 7,
       'To ensure a correct functioning of the developed chaincode we built a network that consists of a '
       'Membership service and four Nodes capable of running PBFT consensus protocol.'),
     )),
    ('Dubovitskaya et al. (2017)', 'data',
     'Tidak dilaporkan. Evaluasi kinerja dan skalabilitas direncanakan (hal. 657), begitu pula pengujian '
     'dengan data pasien nyata (hal. 658).',
     (
      ('dub', '657', 8,
       'We plan to evaluate the system performance and scalability in clinical settings in future work.'),
      ('dub', '658', 9,
       'we plan to test our system with the data of the real patients.'),
     )),
    ('Romel et al. (2025)', 'mekanisme',
     'Penanda: `revokePermission` menyetel `revoked = true` dan memancarkan *event* (hal. 5, *Workflow* 4). '
     'Untuk jaminan yang lebih kuat tersedia alur terpisah, *Workflow* 5, yang membuat versi baru sehingga '
     'penerima yang dicabut tidak dapat membuka versi itu (hal. 5). Kerahasiaan bergantung sepenuhnya pada '
     'enkripsi (hal. 8). Penulis mengakui pencabutan tidak menarik kembali data yang sudah didekripsi (hal. '
     '5).',
     (
      ('romel', '5', 5,
       'Submit Revocation: Patient calls revokePermission(rid, addrR). Contract sets '
       'permissions[rid][addrR].revoked = true and emits PermissionRevoked(rid, addrR).'),
      ('romel', '5', 5,
       'For stronger guarantees when trust relationships end or to update record content:'),
      ('romel', '5', 5,
       'Invalidate Old Version: Previous (ptr, d, SymmK) become obsolete. Revoked recipients cannot access new'
       ' version.'),
      ('romel', '8', 8,
       'The same metadata is available in public events; confidentiality relies entirely on encryption, not on'
       ' gating.'),
      ('romel', '5', 5,
       'Revocation prevents future access but cannot retract already-decrypted plaintext.'),
     )),
    ('Romel et al. (2025)', 'keamanan',
     'Analisis keamanan berupa sketsa bukti Teorema 1 (hal. 8) dan Tabel 1 cakupan ancaman (hal. 9); '
     'verifikasi formal kontrak direncanakan (hal. 13). Tidak ada audit dengan perangkat analisis *smart '
     'contract* (Slither, Mythril, dan Echidna tidak disebut).',
     (
      ('romel', '8', 8,
       'Theorem 1 (Storage Provider Confidentiality).'),
      ('romel', '9', 9,
       'Table 1: Threat Coverage'),
      ('romel', '13', 13,
       'Future work includes formal verification of our contract against confidentiality, integrity, and '
       'authorization properties'),
     )),
    ('Romel et al. (2025)', 'data',
     'Tabel 2–4 (hal. 10): latensi operasi kriptografi, gas kontrak, dan latensi akses menyeluruh; Sepolia, '
     'September–Oktober 2024; 50 kali per pengukuran, dengan rerata dan persentil ke-95. Judul bagian Tabel 3 '
     'tertulis *Ethereum Mainnet (L1)* (K40 keputusan ketiga).',
     (
      ('romel', '10', 10,
       'Blockchain: Ethereum Sepolia testnet, September-October 2024.'),
      ('romel', '10', 10,
       '50 trials per measurement for mean and 95th percentile.'),
     )),
    ('Rodrigues et al. (2023)', 'mekanisme',
     'PRE Umbral berambang (pyUmbral) dengan satu *proxy* (hal. 5, 15). Pasien dapat mencabut akses kapan saja'
     ' dengan efek seketika (hal. 3), dan akses berbatas waktu dicabut otomatis lewat *cron job* (hal. 10). '
     'Pencabutan tidak mengubah basis data terenkripsi (hal. 2). Perlakuan terhadap *kFrag* di *proxy* saat '
     'pencabutan tidak diuraikan.',
     (
      ('rod', '5', 5,
       'The re-encryption processes in our platform are supported by pyUmbral [15], a Python-based '
       'implementation of Umbral.'),
      ('rod', '15', 15,
       'extend the architecture to accommodate multiple proxies instead of using just one.'),
      ('rod', '3', 3,
       'supports manual revocation by the patient at any time and with immediate effect.'),
      ('rod', '10', 10,
       'in which case the share request is automatically revoked through a cron job once that date is '
       'transposed.'),
      ('rod', '2', 2,
       'Importantly, the revocation of accesses does not require changes to the encrypted healthcare database'),
     )),
    ('Rodrigues et al. (2023)', 'keamanan',
     'Tidak ada analisis atau pengujian serangan. Sifat keamanan dinyatakan secara argumentatif, misalnya '
     '*proxy* hanya menyimpan PRK yang tidak cukup untuk mendekripsi berkas (hal. 11).',
     (
      ('rod', '11', 11,
       'the proxy only stores the PRK, which alone does not grant it the capability to decrypt the file.'),
     )),
    ('Rodrigues et al. (2023)', 'data',
     'Analisis kinerja (bagian 5, hal. 11–14) dengan JMeter atas platform di Azure: unggah, penerimaan '
     'permintaan berbagi, dan pengambilan berkas, pada dua ukuran berkas dengan 20 kali per ukuran (hal. 12). '
     'Dampak PRE diukur sebagai selisih waktu pengambilan berkas tanpa dan dengan PRE (hal. 13). Platformnya '
     'tanpa *blockchain*; *blockchain* disebut untuk pengembangan lanjutan (hal. 15). Angkanya tidak dipakai '
     '(K41 T10).',
     (
      ('rod', '12', 12,
       'The tests were conducted using Apache JMeter as the tool of choice.'),
      ('rod', '12', 12,
       'Therefore, we conducted our experiments using two different file sizes: 1MB and 10MB.'),
      ('rod', '12', 12,
       'Figure 3 illustrates the results obtained from a series of twenty runs performed for each file size.'),
      ('rod', '13', 13,
       'We have also evaluated the impact of re-encryption on file retrieval operations (Fig.5) by directly '
       'measuring the difference between regular decryption and PRE for each file size.'),
      ('rod', '15', 15,
       'This could be achieved by utilising a blockchain network where the proxies work together to re-encrypt'
       ' the capsules'),
     )),
)

# Bukti lain yang dipakai di bagian 3-6 tabel AN9: (kode, penelitian, untuk, bukti)
LAIN = (
    ('L01', 'Romel et al. (2025)', 'Bagian 3 dan 6: angka Tabel 3 Romel',
     (
      ('romel', '10', 10,
       'Table 3: Smart Contract Gas Consumption; addRecord (first) 183,742; addRecord (subsequent) 166,542; '
       'grantPermissionBySig 78,331; revokePermission 31,204'),
     )),
    ('L02', 'Romel et al. (2025)', 'Bagian 6: satu kontrak per pasien',
     (
      ('romel', '3', 3,
       'Each patient has a dedicated contract instance.'),
     )),
    ('L03', 'Romel et al. (2025)', 'Bagian 6: biaya rekaman pertama dan berikutnya',
     (
      ('romel', '6', 6,
       'Gas cost: ∼180,000 gas first record (cold storage), ∼165,000 gas subsequent records.'),
     )),
)
