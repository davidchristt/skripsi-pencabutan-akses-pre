// Ketentuan jalan skenario Sepolia Tahap 6 untuk Varian 2 dan 3 (K38 tambahan versi 49; K39 nomor 13). Modul 4.6
// (sepolia46.js) tidak diubah dan tetap hanya untuk Varian 1. Parameter disimpan per varian dan per mode; kombinasi
// yang tidak tercantum di PARAMETER ditolak, karena belum disahkan chat utama. Penanda tangan dan pintu transaksi:
// pengukuran/sepolia6.js (PintuTahap6). Modul ini tidak memuat hardhat dan tidak mencetak apa pun.
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");
const s46 = require("./sepolia46");
const s6 = require("../pengukuran/sepolia6");

const { eth, gw } = s46;

// Setiap transaksi jalan skenario Tahap 6 ditunggu sekian blok sesudah masuk blok, sebelum langkah berikutnya.
// Alasannya: proxy dan skrip membaca keadaan rantai "latest" lewat penyedia RPC yang simpulnya bisa tertinggal satu-dua
// blok, sehingga bacaan sesaat sesudah transaksi masuk dapat belum memuatnya (K6 asumsi nomor 4 dan 5).
const KONFIRMASI = 2;

// Gas terpakai per transaksi alur Sepolia, urut sesuai kiriman (Varian 2: S1a, S1b, S2; Varian 3: sampai S2-proxy;
// S2-sub dan S2-proxy tidak mengirim transaksi). Sumber: simulasi putaran Varian 2 dan 3 aturan Amsterdam pada langkah
// (2) Tahap 6 (simulator sandbox EDR 0.25.0, dikalibrasi 204.600). Jalur ini sendiri, dijalankan di simulator yang
// sama dengan chainId 11155111 dan akun tiruan K27, berselisih paling banyak 24 gas per transaksi dari angka ini karena
// bita acak kunci, bungkusan, dan capsule; kunci atau bungkusan berakhiran 0x00 membuat transaksinya ± 107.920 gas lebih
// murah (efek 0x00; Catatan Pengerjaan Tahap 6). Dipakai untuk perkiraan terburuk sebelum jalan dan sebagai pembanding
// per transaksi, seperti GAS_SIMULASI 4.6.
const GAS_SIMULASI = {
  2: [
    { akun: "Pasien", fungsi: "pasang", gas: 8899297n },
    { akun: "Pasien", fungsi: "daftarkanKunciPublik", gas: 352462n },
    { akun: "Rumah Sakit", fungsi: "daftarkanKunciPublik", gas: 352474n },
    { akun: "Dokter", fungsi: "daftarkanKunciPublik", gas: 352474n },
    { akun: "Pasien", fungsi: "daftarBerkas", gas: 1805001n },
    { akun: "Pasien", fungsi: "berikanIzin", gas: 807474n },
    { akun: "Pasien", fungsi: "berikanIzin", gas: 807462n },
    { akun: "Rumah Sakit", fungsi: "daftarBerkas", gas: 2952763n },
    { akun: "Pasien", fungsi: "cabutIzin", gas: 30894n },
    { akun: "Rumah Sakit", fungsi: "tambahVersi", gas: 1937385n },
    { akun: "Rumah Sakit", fungsi: "daftarBerkas", gas: 2282746n },
  ],
  3: [
    { akun: "Pasien", fungsi: "pasang", gas: 7809033n },
    { akun: "Pasien", fungsi: "daftarkanKunciPublik", gas: 352438n },
    { akun: "Pasien", fungsi: "daftarkanKunciVerifikasi", gas: 352437n },
    { akun: "Rumah Sakit", fungsi: "daftarkanKunciPublik", gas: 352438n },
    { akun: "Rumah Sakit", fungsi: "daftarkanKunciVerifikasi", gas: 352437n },
    { akun: "Dokter", fungsi: "daftarkanKunciPublik", gas: 352438n },
    { akun: "Dokter", fungsi: "daftarkanKunciVerifikasi", gas: 352437n },
    { akun: "Pasien", fungsi: "daftarBerkas", gas: 1915279n },
    { akun: "Pasien", fungsi: "berikanIzin", gas: 132563n },
    { akun: "Pasien", fungsi: "berikanIzin", gas: 132551n },
    { akun: "Rumah Sakit", fungsi: "daftarBerkas", gas: 1722971n },
    { akun: "Pasien", fungsi: "cabutIzin", gas: 30894n },
    { akun: "Rumah Sakit", fungsi: "tambahVersi", gas: 1377648n },
    { akun: "Rumah Sakit", fungsi: "daftarBerkas", gas: 1722959n },
  ],
};
const gasSimulasiTotal = (p) => GAS_SIMULASI[p.varian].reduce((a, g) => a + g.gas, 0n);
const gasSimulasiAkun = (p, nama) => GAS_SIMULASI[p.varian].filter((g) => g.akun === nama).reduce((a, g) => a + g.gas, 0n);

// Jalan ulang dan pembatalan nonce yang macet: K31 versi 37 (0,1/0,2 gwei), sama untuk kedua mode
const ULANG = s46.BIAYA.ulang;
const BATAL = s46.BIAYA.batal;

/**
 * Kombinasi varian dan mode yang disahkan chat utama. Kunci: "<varian>:uji" atau "<varian>:resmi1".
 * - Jalan uji Varian 3 (K38 tambahan versi 49): tip 0,01 gwei, maxFeePerGas 0,1 gwei (K31 versi 37); batas keras
 *   0,006 SepoliaETH untuk seluruh percobaan jalan uji; satu jalan uji; tidak dipakai, bukan data.
 * - Jalan resmi Varian 2 dan 3 (K39 nomor 13): tip terpilih 0,0003 gwei, maxFeePerGas 10 × tip (K39 nomor 7, versi
 *   51); batas keras 0,007 SepoliaETH per varian, termasuk jalan ulang dan pembatalan; satu jalan resmi (K26).
 * Jalan uji Varian 2 tidak disahkan: jalur Sepolia Varian 2 hanya diuji di simulator (K38 tambahan versi 49).
 */
const PARAMETER = {
  "3:uji": {
    varian: "3", mode: "uji",
    judul: "Jalan uji Sepolia Varian 3 (K38 tambahan versi 49): tidak dipakai, bukan data",
    dasarHukum: "K38 tambahan versi 49; K31 versi 37 dan 38",
    biaya: { pertama: s46.BIAYA.pertama, ulang: ULANG, batal: BATAL },
    batasKeras: ethers.parseEther("0.006"),
    folder: ["results", "tahap6", "jalan-uji", "varian3"],
    dasar: "jalan-uji_varian3_sepolia",
  },
  "2:resmi1": {
    varian: "2", mode: "resmi",
    judul: "Jalan resmi Sepolia, Varian 2 (K25, K26, K39 nomor 13)",
    dasarHukum: "K39 nomor 13; K31 versi 37 dan 38",
    biaya: { pertama: s6.BIAYA.ukur, ulang: ULANG, batal: BATAL },
    batasKeras: s6.BATAS_KERAS.skenario,
    folder: ["results", "skenario", "varian2", "sepolia"],
    dasar: "skenario_varian2_sepolia_jalan1",
  },
  "3:resmi1": {
    varian: "3", mode: "resmi",
    judul: "Jalan resmi Sepolia, Varian 3 (K25, K26, K38 ketiga, K39 nomor 13)",
    dasarHukum: "K39 nomor 13; K31 versi 37 dan 38",
    biaya: { pertama: s6.BIAYA.ukur, ulang: ULANG, batal: BATAL },
    batasKeras: s6.BATAS_KERAS.skenario,
    folder: ["results", "skenario", "varian3", "sepolia"],
    dasar: "skenario_varian3_sepolia_jalan1",
  },
};

/** Parameter untuk varian dan mode ini; menolak kombinasi yang belum disahkan chat utama. */
function parameter(varian, mode) {
  const kunci = `${varian}:${mode.uji ? "uji" : mode.resmi ? `resmi${mode.nomor}` : "pengembangan"}`;
  const p = PARAMETER[kunci];
  if (!p) {
    throw new Error(`Varian ${varian} di Sepolia dengan mode ini ditolak: parameternya belum disahkan chat utama ` +
      "(K38 tambahan versi 49). Yang disahkan: jalan uji Varian 3 (set JALAN_UJI=1) dan jalan resmi 1 Varian 2 dan 3 " +
      "(set JALAN_RESMI=1; K39 nomor 13)");
  }
  return p;
}

const folderHasil = (akarRepo, p) => path.join(akarRepo, ...p.folder);
// Jalan uji: setiap percobaan tidak dipakai, sehingga yang terhenti ditandai "terhenti" dan yang selesai "tuntas".
// Jalan resmi: penamaan 4.6 (tidak_dipakai untuk yang terhenti).
const kataTerhenti = (p) => (p.mode === "uji" ? "terhenti" : "tidak_dipakai");
const namaTerhenti = (p, stempel) => `${p.dasar}_${kataTerhenti(p)}_${stempel}_log.txt`;

/** Berkas keluaran jalan yang tuntas. */
function tujuan(akarRepo, p, stempel) {
  const f = folderHasil(akarRepo, p);
  const d = p.mode === "uji" ? `${p.dasar}_tuntas_${stempel}` : p.dasar;
  return { csv: path.join(f, `${d}.csv`), log: path.join(f, `${d}_log.txt`), transaksi: path.join(f, `${d}_transaksi.csv`) };
}

/**
 * Keadaan percobaan dari log di folder hasil (K31 versi 37 dan 38, tafsiran versi 39). Biaya ditentukan oleh jumlah log
 * terhenti karena transaksi tertunda: 0 → biaya biasa, 1 → jalan ulang 0,1/0,2 gwei (sekali), 2 atau lebih → ditolak.
 * Kegagalan lokal ketiga menolak jalan berikutnya. Jalan yang sudah tuntas menolak jalan baru.
 */
function keadaanJalan(akarRepo, p) {
  const folder = folderHasil(akarRepo, p);
  const nama = fs.existsSync(folder) ? fs.readdirSync(folder).sort() : [];
  const polaTerhenti = new RegExp(`^${p.dasar}_${kataTerhenti(p)}_.+_log\\.txt$`);
  const polaTuntas = p.mode === "uji" ? new RegExp(`^${p.dasar}_tuntas_.+_log\\.txt$`) : new RegExp(`^${p.dasar}_log\\.txt$`);
  const berkas = nama.filter((n) => polaTerhenti.test(n)).map((n) => path.join(folder, n))
    .map((b) => ({ berkas: b, jenis: s46.jenisPenghentian(b) }));
  const tuntas = nama.filter((n) => polaTuntas.test(n)).map((n) => path.join(folder, n));
  const tertunda = berkas.filter((x) => x.jenis === "tertunda").length;
  const lokal = berkas.filter((x) => x.jenis === "lokal").length;
  let tolak = null;
  if (tuntas.length) {
    tolak = p.mode === "uji"
      ? `jalan uji sudah tuntas (${path.basename(tuntas[0])}); K38 tambahan versi 49 menetapkan satu jalan uji, sehingga ` +
        "jalan uji berikutnya perlu persetujuan chat utama"
      : `jalan resmi sudah tuntas (${path.basename(tuntas[0])}); satu jalan resmi di Sepolia (K26)`;
  } else if (tertunda >= 2) {
    tolak = `sudah ada ${tertunda} jalan terhenti karena transaksi tertunda; jalan ulang hanya sekali (K31 versi 37), laporkan ke chat utama`;
  } else if (lokal > s46.BATAS_GAGAL_LOKAL) {
    tolak = `sudah ada ${lokal} jalan terhenti karena sebab lokal (paling banyak ${s46.BATAS_GAGAL_LOKAL}, K31 versi 38), laporkan ke chat utama`;
  }
  return { folder, berkas, tuntas, tertunda, lokal, tolak, status: tertunda === 0 ? "pertama" : "ulang",
    percobaan: berkas.length + tuntas.length + 1 };
}

/** Uraian biaya satu status untuk log. */
function uraianBiaya(p, status) {
  const b = p.biaya[status];
  return status === "pertama"
    ? `biaya biasa (tip ${gw(b.tip)} gwei, maxFeePerGas ${gw(b.maks)} gwei; ${p.dasarHukum})`
    : `JALAN ULANG, satu-satunya (tip ${gw(b.tip)} gwei, maxFeePerGas ${gw(b.maks)} gwei, K31 versi 37)`;
}

/**
 * Terpakai terhadap batas keras: biaya gas setiap transaksi yang tercatat di log percobaan sebelumnya (transaksi alur
 * dan pembatalan), dibaca dari tanda terimanya di rantai. Transaksi yang tidak pernah masuk blok tidak berbiaya.
 */
async function hitungTerpakai(provider, berkasLog) {
  let terpakai = 0n;
  const rincian = [];
  for (const b of berkasLog) {
    let jumlah = 0n;
    let n = 0;
    for (const h of s46.hashDiLog(b)) {
      const t = await s46.biayaTransaksi(provider, h);
      if (t) { jumlah += t.biaya; n++; }
    }
    terpakai += jumlah;
    rincian.push(`${path.basename(b)}: ${n} transaksi masuk blok, ${eth(jumlah)}`);
  }
  return { terpakai, rincian };
}

/**
 * Dompet tiga akun K27 dari blockchain/.env (KUNCI_PASIEN, KUNCI_RUMAH_SAKIT, KUNCI_DOKTER), dicocokkan lima karakter
 * awal alamatnya dan ditolak bila sama dengan akun uji Hardhat (K18). Dompet memuat kunci privat: tidak pernah dicetak.
 */
function dompetPeran(env = process.env) {
  const uji = s6.alamatUjiHardhat();
  const hasil = {};
  for (const [n, v] of [["pasien", "KUNCI_PASIEN"], ["rumahSakit", "KUNCI_RUMAH_SAKIT"], ["dokter", "KUNCI_DOKTER"]]) {
    const k = (env[v] ?? "").trim();
    if (!/^(0x)?[0-9a-fA-F]{64}$/.test(k)) throw new Error(`${v} tidak ada atau formatnya salah di blockchain/.env`);
    const d = new ethers.Wallet(k.startsWith("0x") ? k : `0x${k}`);
    if (!d.address.toLowerCase().startsWith(s46.AWALAN[n])) {
      throw new Error(`akun ${s46.NAMA_PERAN[n]} di .env tidak cocok: alamatnya ${s6.pendek(d.address)}, seharusnya ${s46.AWALAN[n]}… (K27)`);
    }
    if (uji.has(d.address.toLowerCase())) throw new Error(`akun ${s46.NAMA_PERAN[n]} sama dengan akun uji Hardhat (K18); berhenti`);
    hasil[n] = d;
  }
  return hasil;
}

module.exports = { KONFIRMASI, GAS_SIMULASI, gasSimulasiTotal, gasSimulasiAkun, PARAMETER, parameter, folderHasil,
  namaTerhenti, tujuan, keadaanJalan, uraianBiaya, hitungTerpakai, dompetPeran };
