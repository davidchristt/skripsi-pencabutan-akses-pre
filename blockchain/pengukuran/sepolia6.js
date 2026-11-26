// Ketentuan dan perlengkapan Sepolia Tahap 6 (K39; hasil uji tip dan tanggapan chat utama versi 51), dipakai bersama
// oleh skrip pendanaan, pengukuran, dan jalan skenario Sepolia Tahap 6. sepolia46.js (4.6) tidak diubah; dari sana hanya
// dipakai ulang penyensor, riwayat tip, pemeriksaan nonce tertunda, kelas galat, dan biaya pembatalan K31 versi 37.
// Penanda tangan transaksi: dompet ethers (akun.js), ditandatangani di sini lalu dikirim lewat eth_sendRawTransaction,
// sehingga akun turunan tidak perlu ada di hardhat.config.js. Modul ini tidak memuat hardhat dan tidak mencetak apa pun.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { ethers } = require("ethers");
const s46 = require("../skenario/sepolia46");
const akun = require("./akun");

const gwei = (x) => ethers.parseUnits(x, "gwei");
const { eth, gw } = s46;

const CHAIN_ID = 11155111n;
// K39 nomor 7, hasil 24 November (versi 51): tip 0,0003 gwei, maxFeePerGas 10 × tip. Pembatalan: K31 versi 37
const BIAYA = { ukur: { tip: gwei("0.0003"), maks: gwei("0.003") }, batal: s46.BIAYA.batal };
const BATAS_TUNDA_MS = s46.BATAS_TUNDA_MS; // 10 menit
const BATAS_KERAS = {
  pengukuran: ethers.parseEther("0.0044"), // K39: 1,5 × anggaran RA2 pada tip 0,0003 gwei (versi 51)
  skenario: ethers.parseEther("0.007"), // K39 nomor 13: jalan resmi skenario Sepolia, per varian
};
const GAS_AKUN_BARU = 204_600n; // K39 nomor 6: kiriman ke akun baru; selain angka ini berhenti dan lapor
const GAS_BATAL = s46.GAS_BATAL; // pembatalan: kiriman 0 ETH ke alamat sendiri
const SELANG_TANYA_MS = 3000;
const BERKAS_ENV = path.join(__dirname, "..", ".env");

const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const pendek = (a) => `${a.slice(0, 7)}…`; // 0x + lima karakter (K27)

/** Dua puluh akun uji Hardhat (frasa "test … junk"); K18: tidak boleh menerima SepoliaETH. */
function alamatUjiHardhat() {
  const h = ethers.HDNodeWallet.fromPhrase("test test test test test test test test test test test junk", undefined,
    "m/44'/60'/0'/0");
  return new Set(Array.from({ length: 20 }, (_, i) => h.deriveChild(i).address.toLowerCase()));
}

/**
 * Membaca blockchain/.env dan menurunkan 39 peserta (akun.js). Menolak bila BENIH_TAHAP6 atau KUNCI_PASIEN tidak ada,
 * KUNCI_PASIEN bukan Account 1, ada alamat ganda, atau ada alamat yang sama dengan akun uji Hardhat.
 */
function muatPeserta() {
  if (!fs.existsSync(BERKAS_ENV)) throw new Error("blockchain/.env tidak ada");
  process.loadEnvFile(BERKAS_ENV);
  const benih = (process.env.BENIH_TAHAP6 ?? "").trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(benih)) {
    throw new Error("BENIH_TAHAP6 tidak ada atau tidak berbentuk 0x dan 64 digit heksadesimal (pengukuran/buatBenih.js)");
  }
  const k1 = (process.env.KUNCI_PASIEN ?? "").trim();
  if (!k1) throw new Error("KUNCI_PASIEN tidak ada di blockchain/.env");
  const peserta = akun.turunkan(benih, k1.startsWith("0x") ? k1 : `0x${k1}`);
  if (!peserta[0].dompet.address.toLowerCase().startsWith(s46.AWALAN.pasien)) {
    throw new Error(`KUNCI_PASIEN bukan Account 1 (${s46.AWALAN.pasien}…)`);
  }
  const semua = peserta.map((x) => x.dompet.address.toLowerCase());
  if (new Set(semua).size !== semua.length) throw new Error("ada alamat peserta ganda");
  const uji = alamatUjiHardhat();
  if (semua.some((a) => uji.has(a))) throw new Error("alamat peserta sama dengan akun uji Hardhat (K18); berhenti");
  return { benih, peserta };
}

/**
 * Penyensor Tahap 6: penyensor 4.6 (URL RPC, KUNCI_*, alamat tiga akun K27) ditambah BENIH_TAHAP6, kunci privat
 * dompet dan ECIES seluruh peserta, serta alamat peserta (dipendekkan menjadi 0x + lima karakter).
 */
function buatSensor(env, peserta = []) {
  const dasar = s46.buatSensor(env);
  const rahasia = [];
  const b = (env.BENIH_TAHAP6 ?? "").trim();
  if (b) rahasia.push(b, b.replace(/^0x/i, ""));
  for (const x of peserta) {
    for (const k of [x.dompet.privateKey, x.ecies.kunciPrivat]) rahasia.push(k, k.replace(/^0x/i, ""));
  }
  const pola = peserta.map((x) => new RegExp(x.dompet.address, "gi"));
  return (teks) => {
    let t = dasar(teks);
    for (const r of rahasia) if (r && r.length >= 8) t = t.split(r).join("[RAHASIA]");
    for (const p of pola) t = t.replace(p, (m) => pendek(m));
    return t;
  };
}

/** Penyedia JSON-RPC Sepolia dari SEPOLIA_RPC_URL (.env); jaringan tetap, tanpa permintaan berkelompok. */
function buatPenyedia(env = process.env) {
  const url = (env.SEPOLIA_RPC_URL ?? "").trim();
  if (!url) throw new Error("SEPOLIA_RPC_URL tidak ada di blockchain/.env");
  return new ethers.JsonRpcProvider(url, Number(CHAIN_ID), { staticNetwork: true, batchMaxCount: 1 });
}

async function periksaJaringan(provider) {
  const id = BigInt(await provider.send("eth_chainId", []));
  if (id !== CHAIN_ID) throw new Error(`chainId ${id}, bukan Sepolia`);
}

/** Menolak bila ada perubahan belum di-commit pada jalur ini; mengembalikan hash commit. */
function periksaCommit(akarRepo, jalur) {
  const git = (...a) => execFileSync("git", a, { cwd: akarRepo, encoding: "utf8" }).trim();
  const perubahan = git("status", "--porcelain", "--untracked-files=all", "--", ...jalur);
  if (perubahan) throw new Error(`ditolak: ada perubahan belum di-commit\n${perubahan}`);
  return git("rev-parse", "HEAD");
}

/**
 * Pembacaan yang diulang sebentar (20 × 3 detik) bila galat atau kosong, karena simpul penyedia RPC bisa tertinggal
 * satu-dua blok dari simpul yang memberi tanda terima. Galat terakhir diteruskan.
 */
async function ulangi(apa, fn) {
  let galat = null;
  for (let i = 0; i < 20; i++) {
    try {
      const hasil = await fn();
      if (hasil !== null && hasil !== undefined) return hasil;
      galat = null;
    } catch (e) {
      galat = e;
    }
    await tidur(SELANG_TANYA_MS);
  }
  throw galat ?? new Error(`${apa} tidak dapat dibaca`);
}

/** Transaksi yang sudah masuk blok. */
const ambilTransaksi = (provider, hash) => ulangi(`transaksi hash=${hash}`, () => provider.getTransaction(hash));

/**
 * Semua transaksi Sepolia Tahap 6 lewat sini: biaya tetap (tip 0,0003 gwei), nonce dikelola sendiri, batas keras
 * diperiksa sebelum setiap kiriman dengan batas gas × maxFeePerGas untuk setiap transaksi (tanggapan versi 51), tunggu
 * paling lama 10 menit, dan pencatatan per transaksi. Penanda tangan: dompet ethers; kunci privat tidak pernah dicetak.
 * `bersama`: { anggaran: { batas, terpakai }, catatan: [], antarmuka, catat(teks), terkirim }; terpakai = biaya gas.
 * Tambahan untuk jalan skenario Tahap 6 (bawaan tidak berubah): `bersama.simulasi` (gas simulasi per urutan kiriman,
 * dicatat sebagai gasSimulasi seperti 4.6) dan `konfirmasi` (jumlah blok yang ditunggu sesudah transaksi masuk blok).
 */
class PintuTahap6 extends ethers.AbstractSigner {
  constructor({ dompet, provider, nama, biaya = BIAYA.ukur, bersama, batasTundaMs = BATAS_TUNDA_MS, konfirmasi = 0,
    selangTanyaMs = SELANG_TANYA_MS }) {
    super(provider);
    Object.defineProperty(this, "dompet", { value: dompet, enumerable: false }); // tidak ikut tercetak
    this.nama = nama;
    this.biaya = biaya;
    this.bersama = bersama;
    this.batasTundaMs = batasTundaMs;
    this.konfirmasi = konfirmasi;
    this.selangTanyaMs = selangTanyaMs; // jeda antarpertanyaan tanda terima dan blok; selain bawaan hanya untuk uji sandbox
    this.address = dompet.address;
    this._nonce = null;
  }

  async getAddress() { return this.address; }
  connect() { throw new Error("PintuTahap6 tidak dapat dipindah ke penyedia lain"); }
  async signTransaction() { throw new Error("PintuTahap6 hanya mengirim lewat sendTransaction"); }
  async signMessage(m) { return this.dompet.signMessage(m); }
  async signTypedData(d, t, v) { return this.dompet.signTypedData(d, t, v); }

  async nonceBerikut() {
    if (this._nonce === null) {
      this._nonce = BigInt(await this.provider.send("eth_getTransactionCount", [this.address, "pending"]));
    }
    return this._nonce;
  }

  uraikan(tx) {
    if (tx.to === null || tx.to === undefined) return "pasang";
    const kosong = !tx.data || tx.data === "0x";
    if (kosong && tx.to.toLowerCase() === this.address.toLowerCase()) return "pembatalan";
    if (kosong) return "kiriman";
    try { return this.bersama.antarmuka?.parseTransaction({ data: tx.data })?.name ?? "?"; } catch { return "?"; }
  }

  /** Kirim dengan biaya `biaya` (bawaan: biaya pintu), nonce tertentu (bawaan: berikutnya), dan label fungsi/tujuan. */
  async sendTransaction(tx, opsi = {}) {
    return (await this.tunggu(await this.kirim(tx, opsi))).respons;
  }

  /**
   * Bagian pertama sendTransaction: tanda tangan dan eth_sendRawTransaction, tanpa menunggu (rincian RP9, 26 November).
   * Skrip pengukuran memakainya agar selang D6 dan D7 berakhir saat simpul menjawab kiriman (K38 kelima): `penyedia`
   * (bawaan: penyedia pintu) adalah penyedia yang permintaannya dihitung, dan `blokKirim` dibaca pemanggil sebelum selang
   * dimulai. Tanpa kedua opsi itu perilaku dan isi log sama dengan sebelumnya.
   */
  async kirim(tx, { biaya = this.biaya, nonce = null, fungsi = null, ke = null, penyedia = null, blokKirim = null } = {}) {
    const f = fungsi ?? this.uraikan(tx);
    const n = nonce ?? (await this.nonceBerikut());
    const isi = { type: 2, chainId: CHAIN_ID, nonce: Number(n), to: tx.to ?? null, data: tx.data ?? "0x",
      value: BigInt(tx.value ?? 0n), maxPriorityFeePerGas: biaya.tip, maxFeePerGas: biaya.maks };
    isi.gasLimit = BigInt(tx.gasLimit ?? (await this.provider.estimateGas({ to: isi.to, data: isi.data, value: isi.value,
      from: this.address })));
    const { anggaran } = this.bersama;
    const terburuk = isi.gasLimit * biaya.maks;
    const label = `${this.nama} ${f}${ke ? ` ke ${ke}` : ""}`;
    if (anggaran.terpakai + terburuk > anggaran.batas) {
      throw new s46.GalatBatasKeras(`batas keras: ${label} tidak dikirim; terpakai ${eth(anggaran.terpakai)} + terburuk ` +
        `${eth(terburuk)} (${isi.gasLimit} gas × ${gw(biaya.maks)} gwei) > ${eth(anggaran.batas)} SepoliaETH`);
    }
    const mentah = await this.dompet.signTransaction(isi);
    const hash = ethers.keccak256(mentah);
    const blok = blokKirim ?? (await this.provider.getBlockNumber());
    const balasan = await (penyedia ?? this.provider).send("eth_sendRawTransaction", [mentah]);
    if (String(balasan).toLowerCase() !== hash.toLowerCase()) {
      throw new Error(`hash dari simpul ${balasan} berbeda dengan hash transaksi tertanda ${hash}`);
    }
    if (nonce === null) this._nonce = n + 1n;
    this.bersama.terkirim += 1;
    const urutan = this.bersama.terkirim; // nomor kiriman; transaksi tertunda ikut terhitung
    this.bersama.catat(`transaksi ${urutan} dikirim: ${label} hash=${hash} nonce ${n} blok kirim ${blok} tip ` +
      `${gw(biaya.tip)} gwei batas ${gw(biaya.maks)} gwei batas gas ${isi.gasLimit}` +
      (isi.value > 0n ? ` nilai ${eth(isi.value)} SepoliaETH` : ""));
    return { hash, n, f, ke, isi, biaya, label, urutan, blokKirim: blok };
  }

  /**
   * Bagian kedua sendTransaction: menunggu tanda terima (paling lama 10 menit), mencatat, menambah terpakai, lalu bila
   * `konfirmasi` > 0 menunggu blok konfirmasi (R1). Mengembalikan { respons, baris }.
   */
  async tunggu({ hash, n, f, ke, isi, biaya, label, urutan, blokKirim }) {
    const { anggaran } = this.bersama;
    const r = await this.tungguMasuk(hash, { label, nonce: n });
    const respons = await ambilTransaksi(this.provider, hash);
    const blok = await ulangi(`blok ${r.blockNumber}`, () => this.provider.getBlock(r.blockNumber));
    const biayaNyata = r.gasUsed * r.gasPrice;
    anggaran.terpakai += biayaNyata;
    const baris = { urutan, akun: this.nama, fungsi: f, ke: ke ?? (isi.to ? pendek(isi.to) : ""),
      nilai: isi.value, hash, nonce: n, blokKirim, blokMasuk: r.blockNumber, tip: biaya.tip, maks: biaya.maks,
      baseFee: blok.baseFeePerGas, harga: r.gasPrice, batasGas: isi.gasLimit, gas: r.gasUsed, biaya: biayaNyata,
      status: r.status };
    // Pembanding simulasi (jalan skenario Tahap 6): hanya bila akun dan fungsi pada urutan ini sama dengan simulasi
    let teksSimulasi = "";
    if (this.bersama.simulasi) {
      const sim = f === "pembatalan" ? null : this.bersama.simulasi[urutan - 1];
      const sebanding = !!sim && sim.akun === this.nama && sim.fungsi === f;
      baris.gasSimulasi = sebanding ? sim.gas : null;
      if (sebanding) {
        const d = r.gasUsed - sim.gas;
        teksSimulasi = ` (simulasi Amsterdam ${sim.gas}; selisih ${d >= 0n ? "+" : ""}${d})`;
      }
    }
    this.bersama.catatan.push(baris);
    this.bersama.catat(`transaksi ${urutan} masuk: ${label} hash=${hash} blok ${r.blockNumber} ` +
      `(${r.blockNumber - blokKirim} blok sesudah dikirim); base fee ${gw(blok.baseFeePerGas)} gwei; harga efektif ` +
      `${gw(r.gasPrice)} gwei; gas ${r.gasUsed}${teksSimulasi}; biaya ${eth(biayaNyata)}; terpakai ` +
      `${eth(anggaran.terpakai)} dari ${eth(anggaran.batas)} SepoliaETH`);
    if (r.status !== 1) throw new Error(`transaksi ${label} masuk blok tetapi gagal (status ${r.status}) hash=${hash}`);
    if (this.konfirmasi > 0) await this.tungguKonfirmasi(r.blockNumber, label);
    return { respons, baris, receipt: r };
  }

  /**
   * Menunggu sampai blok terbaru di penyedia ini sekurang-kurangnya `konfirmasi` blok di atas blok transaksi, paling
   * lama sama dengan batas tunda. Lewat batas itu dianggap sebab lokal, bukan transaksi tertunda: transaksinya sudah
   * masuk blok (K31 versi 38, tafsiran versi 39).
   */
  async tungguKonfirmasi(blokMasuk, label, jumlah = this.konfirmasi) {
    const sasaran = blokMasuk + jumlah;
    const mulai = Date.now();
    for (;;) {
      const kepala = await ulangi("nomor blok terbaru", () => this.provider.getBlockNumber());
      if (kepala >= sasaran) return kepala;
      if (Date.now() - mulai > this.batasTundaMs) {
        throw new Error(`${label} masuk blok ${blokMasuk} tetapi belum terkonfirmasi ${jumlah} blok dalam ` +
          `${Number((this.batasTundaMs / 60000).toFixed(2))} menit (blok terbaru ${kepala})`);
      }
      await tidur(this.selangTanyaMs);
    }
  }

  async tungguMasuk(hash, { label, nonce }) {
    const mulai = Date.now();
    for (;;) {
      const r = await this.provider.getTransactionReceipt(hash);
      if (r) return r;
      if (Date.now() - mulai > this.batasTundaMs) {
        throw new s46.GalatTertunda({ hash, nonce, label, pintu: this,
          batasMenit: Number((this.batasTundaMs / 60000).toFixed(2)) });
      }
      await tidur(this.selangTanyaMs);
    }
  }

  /** Pembatalan nonce yang macet (K31 versi 37): kiriman 0 ETH ke alamat sendiri pada nonce yang sama. */
  async batalkan(nonce) {
    return this.sendTransaction({ to: this.address, value: 0n, data: "0x", gasLimit: GAS_BATAL },
      { biaya: BIAYA.batal, nonce, fungsi: "pembatalan" });
  }
}

// Kolom berkas per transaksi Tahap 6; nilai dan biaya dalam wei
const KOLOM_TRANSAKSI = ["urutan", "akun", "fungsi", "ke", "nilai_wei", "hash", "nonce", "blok_kirim", "blok_masuk",
  "tip_wei", "maks_wei", "base_fee_wei", "harga_efektif_wei", "batas_gas", "gas_terpakai", "biaya_wei", "status"];
function transaksiKeCsv(catatan) {
  const baris = catatan.map((c) => [c.urutan, c.akun, c.fungsi, c.ke, c.nilai, c.hash, c.nonce, c.blokKirim, c.blokMasuk,
    c.tip, c.maks, c.baseFee, c.harga, c.batasGas, c.gas, c.biaya, c.status]
    .map(String).map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(","));
  return [KOLOM_TRANSAKSI.join(","), ...baris].join("\n") + "\n";
}

module.exports = {
  CHAIN_ID, BIAYA, BATAS_TUNDA_MS, BATAS_KERAS, GAS_AKUN_BARU, GAS_BATAL, BERKAS_ENV, pendek, alamatUjiHardhat,
  muatPeserta, buatSensor, buatPenyedia, periksaJaringan, periksaCommit, ulangi, ambilTransaksi, PintuTahap6,
  KOLOM_TRANSAKSI, transaksiKeCsv, eth, gw,
  ringkasRiwayatTip: s46.ringkasRiwayatTip, nonceTertunda: s46.nonceTertunda,
  GalatTertunda: s46.GalatTertunda, GalatBatasKeras: s46.GalatBatasKeras,
};
