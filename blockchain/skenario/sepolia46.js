// Ketentuan dan perlengkapan jalan resmi Sepolia langkah 4.6 (K31 versi 37). Khusus 4.6: angka biaya di sini
// tidak dipakai Tahap 6 (K31 versi 36 dan 37). Modul ini tidak memuat hardhat, sehingga juga dipakai periksaEnv.js.
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

const gwei = (x) => ethers.parseUnits(x, "gwei");

// K31 versi 37: jalan pertama, jalan ulang (sekali), dan pembatalan nonce yang macet
const BIAYA = {
  pertama: { tip: gwei("0.01"), maks: gwei("0.1") },
  ulang: { tip: gwei("0.1"), maks: gwei("0.2") },
  batal: { tip: gwei("0.1"), maks: gwei("0.2") },
};
const BATAS_KERAS = ethers.parseEther("0.01"); // seluruh 4.6: transfer 2, semua jalan, pembatalan
const BATAS_TUNDA_MS = 10 * 60 * 1000; // 10 menit, ± 50 blok
const GAS_BATAL = 21000n; // kiriman 0 ETH ke alamat sendiri (akun sudah ada)
const BATAS_GAGAL_LOKAL = 2; // K31 versi 38: paling banyak dua jalan terhenti karena sebab lokal
const SELANG_TANYA_MS = 3000;

// Akun Sepolia per peran (K27); dicocokkan lima karakter awal alamat
const AWALAN = { pasien: "0xe949b", rumahSakit: "0x4f485", dokter: "0x5ac42" };
const NAMA_PERAN = { pasien: "Pasien", rumahSakit: "Rumah Sakit", dokter: "Dokter" };

// Gas terpakai 11 transaksi alur 4.6 di simulasi aturan Amsterdam (EDR 0.25.0, dikalibrasi 204.600;
// percobaan\tahap4-glamsterdam\hasil_amsterdam.json). Dipakai untuk pemeriksaan awal dan pembanding per transaksi.
const GAS_SIMULASI = [
  { akun: "Pasien", fungsi: "pasang", gas: 8322463n },
  { akun: "Pasien", fungsi: "daftarkanKunciPublik", gas: 352462n },
  { akun: "Rumah Sakit", fungsi: "daftarkanKunciPublik", gas: 352474n },
  { akun: "Dokter", fungsi: "daftarkanKunciPublik", gas: 352474n },
  { akun: "Pasien", fungsi: "daftarBerkas", gas: 1804959n },
  { akun: "Pasien", fungsi: "berikanIzin", gas: 806613n },
  { akun: "Pasien", fungsi: "berikanIzin", gas: 806625n },
  { akun: "Rumah Sakit", fungsi: "daftarBerkas", gas: 2952529n },
  { akun: "Pasien", fungsi: "cabutIzin", gas: 30872n },
  { akun: "Rumah Sakit", fungsi: "tambahVersi", gas: 596758n },
  { akun: "Rumah Sakit", fungsi: "daftarBerkas", gas: 2282596n },
];
const gasSimulasiAkun = (nama) => GAS_SIMULASI.filter((g) => g.akun === nama).reduce((a, g) => a + g.gas, 0n);
const GAS_SIMULASI_TOTAL = GAS_SIMULASI.reduce((a, g) => a + g.gas, 0n);

const eth = (wei) => ethers.formatEther(wei);
const gw = (wei) => ethers.formatUnits(wei, "gwei");
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- Penyensoran: URL RPC dan kunci privat tidak pernah tercetak atau tertulis ke log (rancangan butir 9); alamat
// ketiga akun dipendekkan menjadi 0x + 5 karakter (ketentuan chat utama), termasuk di dalam galat yang dicetak utuh ----
function buatSensor(env = process.env) {
  const rahasia = [];
  const alamat = [];
  const url = (env.SEPOLIA_RPC_URL ?? "").trim();
  if (url) rahasia.push(url, url.split("/").filter(Boolean).pop());
  for (const n of ["KUNCI_PASIEN", "KUNCI_RUMAH_SAKIT", "KUNCI_DOKTER"]) {
    const v = (env[n] ?? "").trim();
    if (!v) continue;
    rahasia.push(v, v.replace(/^0x/i, ""));
    try { alamat.push(new ethers.Wallet(v.startsWith("0x") ? v : `0x${v}`).address.slice(2)); } catch {}
  }
  const pola = alamat.map((a) => new RegExp(`0x${a}`, "gi"));
  return (teks) => {
    let t = String(teks);
    for (const r of rahasia) if (r && r.length >= 8) t = t.split(r).join("[RAHASIA]");
    for (const p of pola) t = t.replace(p, (m) => `${m.slice(0, 7)}…`);
    return t;
  };
}

// ---- Bukti pendanaan dan jalan yang tidak dipakai ----
const folderHasil = (akarRepo) => path.join(akarRepo, "results", "skenario", "varian1", "sepolia");
const POLA_TIDAK_DIPAKAI = /^skenario_varian1_sepolia_jalan1_tidak_dipakai_.+_log\.txt$/;

/** Hash transfer pendanaan 1 dan 2 dari tabel bagian 3 pendanaan.md (kolom kelima); bagian lain tidak dibaca. */
function bacaHashPendanaan(akarRepo) {
  const teks = fs.readFileSync(path.join(folderHasil(akarRepo), "pendanaan.md"), "utf8");
  const hasil = {};
  let bagian3 = false;
  for (const baris of teks.split(/\r?\n/)) {
    if (/^##\s/.test(baris)) { bagian3 = /^##\s*3\.\s/.test(baris); continue; }
    if (!bagian3) continue;
    const m = baris.match(/^\|\s*([12])\s*\|/);
    if (!m) continue;
    const kolom = baris.split("|").map((s) => s.trim());
    if (/^0x[0-9a-fA-F]{64}$/.test(kolom[5] ?? "")) hasil[m[1]] = kolom[5];
  }
  return hasil;
}

/** Log jalan yang ditandai tidak dipakai (K31). Semuanya dihitung ke batas keras, apa pun jenisnya. */
function daftarTidakDipakai(akarRepo) {
  const f = folderHasil(akarRepo);
  if (!fs.existsSync(f)) return [];
  return fs.readdirSync(f).filter((n) => POLA_TIDAK_DIPAKAI.test(n)).sort().map((n) => path.join(f, n));
}

/**
 * Jenis penghentian satu log tidak dipakai (K31 versi 38): "tertunda" bila jalan berhenti karena transaksi tertunda
 * lebih dari 10 menit, "lokal" untuk penyebab lain. Log sejak versi 38 memuat baris "jenis penghentian: …"; log
 * sebelumnya (tanpa baris itu) dikenali dari pesan GalatTertunda di baris penyebab.
 */
function jenisPenghentian(berkas) {
  const teks = fs.readFileSync(berkas, "utf8");
  const m = teks.match(/^\s*jenis penghentian: (tertunda|lokal)\b/m);
  if (m) return m[1];
  return /penyebab: transaksi tertunda lebih dari/.test(teks) ? "tertunda" : "lokal";
}

/**
 * Keadaan 4.6 dari log tidak dipakai (K31 versi 37 dan 38). Biaya ditentukan oleh jumlah log tertunda saja:
 * 0 → biaya biasa, 1 → jalan ulang (sekali), 2 atau lebih → ditolak. Log lokal hanya dibatasi jumlahnya:
 * sesudah kegagalan lokal ketiga, jalan ditolak sampai chat utama memutuskan.
 */
function keadaanJalan(akarRepo) {
  const berkas = daftarTidakDipakai(akarRepo).map((b) => ({ berkas: b, jenis: jenisPenghentian(b) }));
  const tertunda = berkas.filter((x) => x.jenis === "tertunda").length;
  const lokal = berkas.filter((x) => x.jenis === "lokal").length;
  let tolak = null;
  if (tertunda >= 2) tolak = `sudah ada ${tertunda} jalan tertunda; jalan ulang hanya sekali (K31 versi 37), laporkan ke chat utama`;
  else if (lokal > BATAS_GAGAL_LOKAL) tolak = `sudah ada ${lokal} jalan terhenti karena sebab lokal (paling banyak ${BATAS_GAGAL_LOKAL}, K31 versi 38), laporkan ke chat utama`;
  return { berkas, tertunda, lokal, tolak, status: tertunda === 0 ? "pertama" : "ulang", percobaan: berkas.length + 1 };
}

/** Uraian biaya satu status untuk log. */
const uraianBiaya = (status) => status === "pertama"
  ? `biaya biasa (tip ${gw(BIAYA.pertama.tip)} gwei, maxFeePerGas ${gw(BIAYA.pertama.maks)} gwei)`
  : `JALAN ULANG, satu-satunya (tip ${gw(BIAYA.ulang.tip)} gwei, maxFeePerGas ${gw(BIAYA.ulang.maks)} gwei, K31 versi 37)`;

// Isi tetap, sehingga CID-nya selalu sama dan pemeriksaan berulang tidak menumpuk objek baru di simpul IPFS
const ISI_UJI_IPFS = "pemeriksaan awal IPFS, langkah 4.6 (K31 versi 38)";

/**
 * Pemeriksaan IPFS sebelum transaksi pertama (K31 versi 38): unggah dan unduh objek uji kecil lewat modul shared
 * yang sama dengan skenario. Melempar galat bila simpul tidak terjangkau atau isinya tidak kembali utuh.
 */
async function periksaIpfs() {
  const { unggah, unduh } = await import("../../shared/ipfs.js");
  const isi = new TextEncoder().encode(ISI_UJI_IPFS);
  try {
    const cid = await unggah(isi);
    const kembali = await unduh(cid);
    if (Buffer.compare(Buffer.from(kembali), Buffer.from(isi)) !== 0) throw new Error(`isi objek uji ${cid} tidak kembali utuh`);
    return { cid, bita: isi.length };
  } catch (e) {
    const sebab = e.cause ? ` (${e.cause.code ?? e.cause.message})` : "";
    throw new Error(`IPFS tidak dapat dipakai: ${e.message}${sebab}; nyalakan ipfs daemon dan tunggu "Daemon is ready"`);
  }
}

/** Semua hash transaksi yang tercatat di log (baris transaksi dan pembatalan memuat "hash=0x…"). */
function hashDiLog(berkas) {
  return [...new Set([...fs.readFileSync(berkas, "utf8").matchAll(/hash=(0x[0-9a-fA-F]{64})/g)].map((m) => m[1].toLowerCase()))];
}

/** Biaya transaksi yang sudah masuk blok = gas terpakai × harga efektif; null bila tidak pernah masuk blok. */
async function biayaTransaksi(provider, hash) {
  const r = await provider.getTransactionReceipt(hash);
  if (!r) return null;
  const tx = await ambilTransaksi(provider, hash);
  return { hash, blok: r.blockNumber, status: r.status, dari: r.from, ke: r.to, nilai: tx.value,
    gas: r.gasUsed, harga: r.gasPrice, biaya: r.gasUsed * r.gasPrice };
}

/** Transaksi yang sudah masuk blok; diulang sebentar karena simpul penyedia RPC bisa tertinggal satu-dua blok. */
async function ambilTransaksi(provider, hash) {
  for (let i = 0; i < 20; i++) {
    const tx = await provider.getTransaction(hash);
    if (tx) return tx;
    await tidur(SELANG_TANYA_MS);
  }
  throw new Error(`transaksi hash=${hash} sudah punya tanda terima tetapi tidak dapat diambil`);
}

// Transfer pendanaan (pendanaan.md bagian 3): dari Pasien ke peran ini dengan nilai ini
const PENDANAAN = { 1: { ke: "rumahSakit", nilai: "0.005" }, 2: { ke: "dokter", nilai: "0.001" } };

/** Transfer 1 dan 2 di pendanaan.md dicocokkan dengan rantai: berhasil, pengirim Pasien, penerima, dan nilainya. */
async function periksaPendanaan(provider, akarRepo, alamat) {
  const hash = bacaHashPendanaan(akarRepo);
  const hasil = {};
  for (const n of ["1", "2"]) {
    const { ke, nilai } = PENDANAAN[n];
    if (!hash[n]) { hasil[n] = { ok: false, ke, nilai, alasan: "hash belum tercatat di pendanaan.md" }; continue; }
    const t = await biayaTransaksi(provider, hash[n]);
    const sama = (a, b) => (a ?? "").toLowerCase() === (b ?? "").toLowerCase();
    const ok = !!t && t.status === 1 && sama(t.dari, alamat.pasien) && sama(t.ke, alamat[ke]) && t.nilai === ethers.parseEther(nilai);
    hasil[n] = { ok, ke, nilai, t, alasan: ok ? null : (t ? "tidak cocok dengan rantai (status, pengirim, penerima, atau nilai)" : "tidak ditemukan di rantai") };
  }
  return hasil;
}

/**
 * Terpakai terhadap batas keras (K31 versi 37): biaya transfer 2 ditambah biaya setiap transaksi yang tercatat di log
 * jalan tidak dipakai (transaksi alur dan pembatalan). Hash pendanaan di log tidak dihitung dua kali.
 */
async function hitungTerpakai(provider, pendanaan, tidakDipakai) {
  const pendanaanHash = new Set(Object.values(pendanaan).map((x) => x.t?.hash?.toLowerCase()).filter(Boolean));
  let terpakai = pendanaan["2"].t.biaya;
  const rincian = [`transfer 2 ${eth(pendanaan["2"].t.biaya)}`];
  for (const b of tidakDipakai) {
    let jumlah = 0n;
    let n = 0;
    for (const h of hashDiLog(b)) {
      if (pendanaanHash.has(h)) continue;
      const t = await biayaTransaksi(provider, h);
      if (t) { jumlah += t.biaya; n++; }
    }
    terpakai += jumlah;
    rincian.push(`${path.basename(b)}: ${n} transaksi masuk blok, ${eth(jumlah)}`);
  }
  return { terpakai, rincian };
}

/** Nonce yang masih tertunda di mempool (pending > latest) per akun; jalan baru ditolak bila ada. */
async function nonceTertunda(provider, alamat) {
  const hasil = {};
  for (const [n, a] of Object.entries(alamat)) {
    const [akhir, tunda] = await Promise.all(["latest", "pending"].map((tag) => provider.send("eth_getTransactionCount", [a, tag])));
    hasil[n] = { latest: BigInt(akhir), pending: BigInt(tunda) };
  }
  return hasil;
}

// ---- Riwayat tip (eth_feeHistory), bahan butir 19; sama dengan periksaEnv.js ----
const median = (a) => [...a].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0))[Math.floor(a.length / 2)];
const terkecil = (a) => a.reduce((x, y) => (y < x ? y : x));
const terbesar = (a) => a.reduce((x, y) => (y > x ? y : x));

async function ringkasRiwayatTip(provider, jumlahBlok = 20) {
  const r = await provider.send("eth_feeHistory", [`0x${jumlahBlok.toString(16)}`, "latest", [10, 50, 90]]);
  const awal = BigInt(r.oldestBlock);
  const n = r.reward.length;
  const base = r.baseFeePerGas.slice(0, n).map(BigInt);
  const tip = r.reward.filter((_, i) => r.gasUsedRatio[i] > 0).map((x) => x.map(BigInt));
  const kepala = `riwayat ${n} blok (${awal}–${awal + BigInt(n - 1)}), ${n - tip.length} blok kosong tidak dihitung: `;
  const ekor = `base fee berkisar ${gw(terkecil(base))}–${gw(terbesar(base))} gwei`;
  if (tip.length === 0) return `${kepala}tidak ada blok berisi transaksi; ${ekor}`;
  const p50 = tip.map((x) => x[1]);
  return `${kepala}tip persentil 10/50/90 (median antar-blok) = ${gw(median(tip.map((x) => x[0])))} / ` +
    `${gw(median(p50))} / ${gw(median(tip.map((x) => x[2])))} gwei; tip persentil 50 per blok berkisar ` +
    `${gw(terkecil(p50))}–${gw(terbesar(p50))} gwei; ${ekor}`;
}

// ---- Pintu transaksi Sepolia ----
class GalatTertunda extends Error {
  constructor({ pintu, ...rinci }) {
    super(`transaksi tertunda lebih dari ${rinci.batasMenit} menit: ${rinci.label} hash=${rinci.hash} nonce ${rinci.nonce}`);
    this.name = "GalatTertunda";
    Object.assign(this, rinci);
    Object.defineProperty(this, "pintu", { value: pintu, enumerable: false }); // tidak ikut tercetak bersama galat
  }
}
class GalatBatasKeras extends Error {
  constructor(pesan) { super(pesan); this.name = "GalatBatasKeras"; }
}

/**
 * Semua transaksi alur 4.6 lewat sini: biaya tetap (K31 versi 37), nonce dikelola sendiri (bukan cache ethers),
 * batas keras diperiksa sebelum setiap kiriman, tunggu paling lama 10 menit, dan pencatatan per transaksi.
 * `dasar` adalah penanda tangan Hardhat untuk akun .env; kunci privat tidak pernah dipegang modul ini.
 */
class PintuSepolia extends ethers.AbstractSigner {
  constructor({ dasar, nama, biaya, bersama, batasTundaMs = BATAS_TUNDA_MS }) {
    super(dasar.provider);
    this.dasar = dasar;
    this.nama = nama;
    this.biaya = biaya;
    this.bersama = bersama; // { anggaran: {batas, terpakai}, catatan: [], antarmuka, catat(teks), terkirim }
    this.batasTundaMs = batasTundaMs;
    this.address = dasar.address;
    this._nonce = null;
  }

  async getAddress() { return this.address; }
  connect() { throw new Error("PintuSepolia tidak dapat dipindah ke penyedia lain"); }
  async signTransaction() { throw new Error("PintuSepolia hanya mengirim lewat sendTransaction"); }
  async signMessage(m) { return this.dasar.signMessage(m); }
  async signTypedData(d, t, v) { return this.dasar.signTypedData(d, t, v); }

  async nonceBerikut() {
    if (this._nonce === null) {
      // Langsung lewat JSON-RPC, tanpa cache: dikelola sendiri sesudahnya
      this._nonce = BigInt(await this.provider.send("eth_getTransactionCount", [this.address, "pending"]));
    }
    return this._nonce;
  }

  uraikan(tx) {
    if (tx.to === null || tx.to === undefined) return "pasang";
    if ((tx.to ?? "").toLowerCase() === this.address.toLowerCase() && (!tx.data || tx.data === "0x")) return "pembatalan";
    try { return this.bersama.antarmuka.parseTransaction({ data: tx.data })?.name ?? "?"; } catch { return "?"; }
  }

  /** Kirim dengan biaya `biaya` (bawaan: biaya pintu) dan nonce tertentu (bawaan: nonce berikut). */
  async sendTransaction(tx, { biaya = this.biaya, nonce = null } = {}) {
    const fungsi = this.uraikan(tx);
    const n = nonce ?? (await this.nonceBerikut());
    const isi = { to: tx.to ?? null, data: tx.data ?? "0x", value: tx.value ?? 0n, from: this.address, type: 2,
      chainId: 11155111n, nonce: Number(n), maxPriorityFeePerGas: biaya.tip, maxFeePerGas: biaya.maks };
    isi.gasLimit = tx.gasLimit ?? (await this.provider.estimateGas({ to: isi.to, data: isi.data, value: isi.value, from: this.address }));
    const { anggaran } = this.bersama;
    const terburuk = BigInt(isi.gasLimit) * biaya.maks;
    if (anggaran.terpakai + terburuk > anggaran.batas) {
      throw new GalatBatasKeras(`batas keras: ${this.nama} ${fungsi} tidak dikirim; terpakai ${eth(anggaran.terpakai)} + ` +
        `terburuk transaksi ini ${eth(terburuk)} (${isi.gasLimit} gas × ${gw(biaya.maks)} gwei) > ${eth(anggaran.batas)} SepoliaETH`);
    }
    const blokKirim = await this.provider.getBlockNumber();
    // Langsung eth_sendTransaction ke penyedia Hardhat: akun lokal (.env) menandatangani, hash kembali seketika.
    // Tidak lewat dasar.sendTransaction, yang menunggu getTransaction tanpa batas waktu sebelum mengembalikan hash.
    const q = ethers.toQuantity;
    const rpc = { from: this.address, data: isi.data, value: q(isi.value), gas: q(isi.gasLimit), nonce: q(n),
      chainId: q(isi.chainId), maxFeePerGas: q(biaya.maks), maxPriorityFeePerGas: q(biaya.tip) };
    if (isi.to) rpc.to = isi.to;
    const hash = await this.dasar.provider.send("eth_sendTransaction", [rpc]);
    if (nonce === null) this._nonce = n + 1n;
    this.bersama.terkirim += 1;
    const urutan = this.bersama.terkirim; // nomor kiriman; transaksi tertunda ikut terhitung
    const label = `${this.nama} ${fungsi}`;
    this.bersama.catat(`transaksi ${urutan} dikirim: ${label} hash=${hash} nonce ${n} blok kirim ${blokKirim} ` +
      `tip ${gw(biaya.tip)} gwei batas ${gw(biaya.maks)} gwei batas gas ${isi.gasLimit}`);

    const r = await this.tungguMasuk(hash, { label, nonce: n });
    const respons = await ambilTransaksi(this.provider, hash);
    const blok = await this.provider.getBlock(r.blockNumber);
    const biayaNyata = r.gasUsed * r.gasPrice;
    anggaran.terpakai += biayaNyata;
    const sim = fungsi === "pembatalan" ? null : GAS_SIMULASI[urutan - 1];
    const sebanding = sim && sim.akun === this.nama && sim.fungsi === fungsi;
    const baris = { urutan, akun: this.nama, fungsi, hash: respons.hash, nonce: n, blokKirim, blokMasuk: r.blockNumber,
      tip: biaya.tip, maks: biaya.maks, baseFee: blok.baseFeePerGas, harga: r.gasPrice, gas: r.gasUsed,
      gasSimulasi: sebanding ? sim.gas : null, biaya: biayaNyata, status: r.status };
    this.bersama.catatan.push(baris);
    this.bersama.catat(`transaksi ${urutan} masuk: ${label} hash=${respons.hash} blok ${r.blockNumber} ` +
      `(${r.blockNumber - blokKirim} blok sesudah dikirim); base fee ${gw(blok.baseFeePerGas)} gwei; harga efektif ` +
      `${gw(r.gasPrice)} gwei; gas ${r.gasUsed}` +
      (sebanding ? ` (simulasi Amsterdam ${sim.gas}; selisih ${r.gasUsed - sim.gas >= 0n ? "+" : ""}${r.gasUsed - sim.gas})` : "") +
      `; biaya ${eth(biayaNyata)}; terpakai 4.6 ${eth(anggaran.terpakai)} dari ${eth(anggaran.batas)} SepoliaETH`);
    if (r.status !== 1) throw new Error(`transaksi ${label} masuk blok tetapi gagal (status ${r.status}) hash=${respons.hash}`);
    return respons;
  }

  async tungguMasuk(hash, { label, nonce }) {
    const mulai = Date.now();
    for (;;) {
      const r = await this.provider.getTransactionReceipt(hash);
      if (r) return r;
      if (Date.now() - mulai > this.batasTundaMs) {
        throw new GalatTertunda({ hash, nonce, label, pintu: this, batasMenit: Number((this.batasTundaMs / 60000).toFixed(2)) });
      }
      await tidur(SELANG_TANYA_MS);
    }
  }

  /** Pembatalan nonce yang macet (K31 versi 37): kiriman 0 ETH ke alamat sendiri pada nonce yang sama. */
  async batalkan(nonce) {
    return this.sendTransaction({ to: this.address, value: 0n, data: "0x", gasLimit: GAS_BATAL }, { biaya: BIAYA.batal, nonce });
  }
}

// Kolom berkas per transaksi (dipisah dari CSV M1/M8 agar format K19 tidak berubah); nilai biaya dalam wei
const KOLOM_TRANSAKSI = ["urutan", "akun", "fungsi", "hash", "nonce", "blok_kirim", "blok_masuk", "tip_wei", "maks_wei",
  "base_fee_wei", "harga_efektif_wei", "gas_terpakai", "gas_simulasi", "selisih_gas", "biaya_wei", "status"];
function transaksiKeCsv(catatan) {
  const baris = catatan.map((c) => [c.urutan, c.akun, c.fungsi, c.hash, c.nonce, c.blokKirim, c.blokMasuk, c.tip, c.maks,
    c.baseFee, c.harga, c.gas, c.gasSimulasi ?? "", c.gasSimulasi === null ? "" : c.gas - c.gasSimulasi, c.biaya, c.status]
    .map(String).map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(","));
  return [KOLOM_TRANSAKSI.join(","), ...baris].join("\n") + "\n";
}

module.exports = {
  BIAYA, BATAS_KERAS, BATAS_TUNDA_MS, GAS_BATAL, BATAS_GAGAL_LOKAL, AWALAN, NAMA_PERAN, GAS_SIMULASI, GAS_SIMULASI_TOTAL, gasSimulasiAkun,
  buatSensor, folderHasil, bacaHashPendanaan, daftarTidakDipakai, hashDiLog, biayaTransaksi, ringkasRiwayatTip,
  PENDANAAN, periksaPendanaan, hitungTerpakai, nonceTertunda, jenisPenghentian, keadaanJalan, uraianBiaya, periksaIpfs,
  PintuSepolia, GalatTertunda, GalatBatasKeras, transaksiKeCsv, eth, gw,
};
