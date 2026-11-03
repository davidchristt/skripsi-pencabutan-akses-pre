# Pendanaan akun Sepolia untuk langkah 4.6 (K31)

Templat disiapkan Sistem B, diisi peneliti. Alamat cukup lima karakter awal. *Hash* transaksi ditulis utuh: *hash* bersifat publik dan menjadi bukti luar di sepolia.etherscan.io (K28). URL Alchemy dan kunci privat tidak pernah ditulis di berkas ini.

## 1. Ketentuan (K31, Catatan Keputusan versi 35)

- Pendanaan manual lewat MetaMask, dari Account 1 (Pasien), sebelum 4.6.
- Rumah Sakit 0,005 SepoliaETH; Dokter 0,001 SepoliaETH (gas per akun x 2 gwei x 1,5, dibulatkan ke atas).
- Nilai yang ditransfer bukan biaya, karena hanya berpindah akun; biayanya hanya gas kedua transfer.
- Sisa saldo kedua akun dibiarkan.
- Versi 37 (2 November 2026): jumlah dana tetap; batas keras 0,01 SepoliaETH untuk seluruh 4.6 mencakup gas transfer 2.

## 2. Saldo sebelum pendanaan

| Akun MetaMask | Peran | Alamat | Saldo (SepoliaETH) | Sumber |
|---|---|---|---|---|
| Account 1 | Pasien | 0xe949b | 0,124293 | `periksaEnv.js`, blok 12045868, 2 November 2026 (disalin Sistem B dari keluaran yang ditempel peneliti) |
| Sepolia Rumah Sakit | Rumah Sakit | 0x4f485 | 0,000000 | Idem |
| Sepolia Dokter | Dokter | 0x5ac42 | 0,000000 | Idem |

## 3. Transfer

Diisi dari halaman transaksi di sepolia.etherscan.io (MetaMask: *Activity* > transaksi > *View on block explorer*).

| No. | Dari | Ke | Jumlah (SepoliaETH) | *Hash* transaksi | Blok | Waktu (Etherscan) | *Transaction Fee* | *Gas Price* |
|---|---|---|---|---|---|---|---|---|
| 1 | Account 1 (0xe949b) | Sepolia Rumah Sakit (0x4f485) | 0,005 | 0x645535a99330667dcad8af197c211c42b07ab5ac35a6735aba3288b234f13a2b | 12047002 | Nov-02-2026 08:35:00 AM +UTC | 0.0003069000034782 ETH | 1.500000017 Gwei |
| 2 | Account 1 (0xe949b) | Sepolia Dokter (0x5ac42) | 0,001 | 0x6b06adc2e4b6f29c65c862f8773511b961891cc6f50af2756ceb039f26a81e25 | 12049287 | Nov-02-2026 04:18:00 PM +UTC | 0.0003069000028644 ETH | 1.500000014 Gwei |

Baris 1 diisi Sistem B atas permintaan peneliti, dari tangkapan layar halaman transaksi sepolia.etherscan.io yang dikirim peneliti (2 November 2026 ± 15.36 WIB). Baris 2 diisi dengan cara yang sama (± 23.22 WIB).

## 4. Saldo sebelum 4.6 (sesudah pendanaan)

| Akun | Saldo (SepoliaETH) | Sumber |
|---|---|---|
| Account 1 (Pasien) | 0,117679 | `periksaEnv.js` versi 37, blok 12051873, 3 November 2026 ± 08.40 WIB (disalin Sistem B dari keluaran yang ditempel peneliti) |
| Sepolia Rumah Sakit | 0,005000 | Idem |
| Sepolia Dokter | 0,001000 | Idem |

Saldo dibulatkan enam desimal oleh `periksaEnv.js`; saldo dalam wei dicatat skrip jalan resmi. Cek silang Pasien: 0,124293 (bagian 2) − 0,005 − 0,001 − 0,0003069000034782 − 0,0003069000028644 (biaya transfer 1 dan 2) = 0,117679. Keluaran yang sama: kesimpulan SIAP; jalan berikut jalan pertama; tidak ada *nonce* tertunda; transfer 1 dan 2 cocok dengan rantai; terpakai terhadap batas keras 0,0003069000028644 + paling banyak 0,0018660825 untuk jalan pertama = 0,0021729825028644 (batas 0,01); *base fee* 0,000000015 gwei.

## 5. Saldo sesudah 4.6

Saldo dalam wei sebelum dan sesudah jalan resmi juga dicatat skrip di `skenario_varian1_sepolia_jalan1_log.txt`.

| Akun | Saldo (SepoliaETH) | Sumber |
|---|---|---|
| Account 1 (Pasien) | 0,117471409295627599 | `skenario_varian1_sepolia_jalan1_log.txt` (percobaan ke-2, bagian ringkasan), 3 November 2026 ± 11.30 WIB |
| Sepolia Rumah Sakit | 0,004935225100932179 | Idem |
| Sepolia Dokter | 0,000993004509157006 | Idem |

Disalin Sistem B dari log (nilai wei dikonversi tanpa pembulatan). Cek silang Pasien: 0,117679050052596619 (sebelum percobaan ke-1, log percobaan ke-1) − 0,000086732491425318 (percobaan ke-1) − 0,000120908265543702 (percobaan ke-2) = 0,117471409295627599; Rumah Sakit dan Dokter dengan cara yang sama juga cocok. Biaya 4.6 terhadap batas keras: transfer 2 0,0003069000028644 + percobaan ke-1 (tidak dipakai) 0,00009372798121899 + percobaan ke-2 0,000185683165660845 = **0,000586311149744235 SepoliaETH** dari batas 0,01; transfer 1 (0,0003069000034782) di luar batas keras (K31 versi 37).

## 6. Catatan kejadian

(Diisi bila ada: transfer gagal atau diulang, biaya jaringan di luar dugaan, dan sebagainya.)

- Transfer 1 (Etherscan, *More Details*): *Txn Type* 2 (EIP-1559); *Input Data* `0x` (kosong); *Gas Limit* 311.086; gas terpakai **204.600** (65,77%), bukan 21.000 seperti anggapan K31; *Base* 0,000000017 gwei; *Max* 1,500000023 gwei; *Max Priority* 1,5 gwei; *Nonce* 33; posisi 9 dalam blok. Etherscan juga menampilkan baris *ERC-20 Tokens Transferred* 0,005 ETH. Penyebab (diperiksa Sistem B, 2 November 2026): Sepolia menjalankan Glamsterdam sejak 6 Oktober 2026 13.53 UTC. Kiriman ke akun yang belum pernah ada dikenai biaya pembuatan akun 120 bita x 1.530 = 183.600 (nilai dari EIP-8037; pembebanannya pada transaksi biasa diatur EIP-2780, keduanya termasuk Glamsterdam), sehingga 21.000 + 183.600 = 204.600. Sumber: pengumuman Ethereum Foundation 17 September 2026 (blog.ethereum.org/en/2026/09/17/glamsterdam-testnet-announcement) dan teks EIP-8037 (eips.ethereum.org/EIPS/eip-8037). Baris *ERC-20 Tokens Transferred* berasal dari EIP-7708 (setiap kiriman ETH memancarkan log). Halaman alamat Rumah Sakit di Etherscan menunjukkan akun biasa tanpa kode.
- Transfer 2 (Etherscan, *More Details*): *Txn Type* 2 (EIP-1559); *Input Data* `0x`; *Gas Limit* 311.086; gas terpakai **204.600** (65,77%), sama dengan transfer 1, karena akun Dokter juga belum pernah ada di rantai; *Base* 0,000000014 gwei; *Max* 1,500000019 gwei; *Max Priority* 1,5 gwei; *Nonce* 34; posisi 8 dalam blok. Dilakukan sesudah K31 versi 37 menetapkan dana Dokter tetap 0,001; *tip* MetaMask dibiarkan bawaan (*Market*).
- Jalan resmi Sepolia percobaan ke-1 (3 November 2026 08.48 WIB, *commit* `8edae41`) terhenti sesudah 4 transaksi karena `ipfs daemon` tidak menyala; ditandai tidak dipakai, jenis penghentian lokal (Catatan Keputusan versi 38, tambahan K31). Kontrak `0x45DEA09845c31c99618E4ED2AA9c3C4692F3fdEd`. Biaya 0,00009372798121899 SepoliaETH (Pasien 0,000086732491425318; Rumah Sakit dan Dokter masing-masing 0,000003497744896836), **dihitung ke batas keras 0,01**; terpakai sesudahnya 0,00040062798408339. *Hash* keempat transaksinya ada di log `skenario_varian1_sepolia_jalan1_tidak_dipakai_2026-11-03T01-49-03-708Z_log.txt` di folder ini. Saldo bagian 4 adalah saldo sebelum percobaan ke-1; saldo sebelum percobaan berikutnya dicatat skrip di lognya (wei).
