// Data pendukung `osaka` Tahap 6 (K32; K38 keenam nomor 5; K39 nomor 1, 2, 4, dan 14; RP11, dilaksanakan sebagai skrip
// terpisah menurut rincian PO1–PO9, Catatan Pengerjaan Tahap 6 bagian 11). M2 dan M3 pada 1, 10, 50, 100 berkas, 30
// ulangan dan satu pemanasan per sel, ketiga varian, di simpul Hardhat lokal 2.29.1 (`npx hardhat node`, hardfork bawaan
// osaka, chainId 31337). Gas saja: tanpa latensi, tanpa kfrag, tanpa proxy.
// Satu jalan berlangsung dari simpul baru sampai selesai, tanpa checkpoint. Jalan yang terputus tidak dipakai: folder
// hasilnya diganti nama oleh peneliti, simpul dinyalakan baru, lalu skrip dijalankan lagi.
// Prasyarat: `npx hardhat node` yang baru dinyalakan di folder blockchain (jendela lain, port 8545); IPFS dan
// klien-umbral menyala. Peserta = 39 peserta Tahap 6 (sepolia6.muatPeserta), hanya dipakai di simpul lokal.
// Keluaran: results/pengukuran/osaka/ (keluaran6.js, jaringan=hardhat-lokal) dan lingkungan.json. Rahasia tidak pernah
// dicetak: log lewat penyensor Tahap 6.
// Pengaturan berakhiran _UJI hanya untuk uji sandbox: SIMPUL_UJI (URL simpul lokal lain), FOLDER_HASIL_UJI,
// ULANGAN_UJI, TINGKAT_N_UJI.
// Jalankan dari folder blockchain:  node pengukuran/osaka6.js
const fs = require("fs");
const path = require("path");
const util = require("util");
const crypto = require("crypto");
const { ethers } = require("ethers");
const s6 = require("./sepolia6");
const s46 = require("../skenario/sepolia46");
const R = require("./rencana6");
const K = require("./klien6");
const L = require("../skenario/layananVarian3");
const { bukaKeluaran, tulisAtomik } = require("./keluaran6");

const AKAR_REPO = path.join(__dirname, "..", "..");
const FOLDER_KONTRAK = path.join(__dirname, "..");
const FOLDER_UJI = path.join(AKAR_REPO, "testdata", "pengukuran");
const FOLDER_HASIL = path.join(AKAR_REPO, "results", "pengukuran", "osaka");
// hardhat.config.js ikut diperiksa, karena menentukan hardfork simpul `npx hardhat node`
const JALUR_DIPERIKSA = ["blockchain/pengukuran", "blockchain/skenario/layananVarian3.js", "blockchain/skenario/sepolia46.js",
  "blockchain/contracts", "blockchain/hardhat.config.js", "blockchain/package.json", "blockchain/package-lock.json", "shared",
  "klien-umbral", "testdata/pengukuran"];
const URL_SIMPUL = "http://127.0.0.1:8545";
const CHAIN_ID = 31337n;
const VERSI_SIMPUL = "HardhatNetwork/2.29.1";
const GAS_AKUN_BARU = 21_000n; // osaka: kiriman ke akun baru tanpa EIP-8037 (di Sepolia Glamsterdam 204.600, K32)
const BATAS_TX = 16_777_216n; // EIP-7825 (2^24), berlaku sejak osaka
const DANA = ethers.parseEther("100"); // ETH lokal per peserta, dari akun simpul pertama
const ATURAN = { aturan: "osaka", simpul: "localhost" }; // K32; K38 tambahan versi 49
const BERKAS = R.UKURAN[0]; // fhir_10KB.json (RT2)
const AKUN_SIMPUL = "akun-simpul-0";

class GalatTolak extends Error { constructor(m) { super(m); this.name = "GalatTolak"; } }
class GalatFatal extends Error { constructor(m) { super(m); this.name = "GalatFatal"; } }
let sensor = (t) => String(t); // diganti penyensor Tahap 6 sesudah .env dibaca
let logGalat = null; // log jalan, untuk galat yang menghentikan skrip sesudah folder hasil dibuat
let akhiri = () => {}; // menutup lingkungan.json dengan sebab berhenti

const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const ribuan = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const sekarang = () => new Date().toISOString();
const pesanGalat = (e) => `${e.shortMessage ?? e.message}${e.error?.message ? ` (${e.error.message})` : ""}` +
  `${e.info?.error?.message ? ` (${e.info.error.message})` : ""}`;
const median = (a) => {
  const s = [...a].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
  const t = Math.floor(s.length / 2);
  return s.length % 2 ? s[t] : (s[t - 1] + s[t]) / 2n;
};

/** Artefak kontrak dicocokkan dengan sumber yang di-commit (sama dengan ukur6.js). */
function muatArtefak(nama) {
  const folder = path.join(FOLDER_KONTRAK, "artifacts", "contracts", `${nama}.sol`);
  const a = JSON.parse(fs.readFileSync(path.join(folder, `${nama}.json`), "utf8"));
  const dbg = JSON.parse(fs.readFileSync(path.join(folder, `${nama}.dbg.json`), "utf8"));
  const info = JSON.parse(fs.readFileSync(path.join(folder, dbg.buildInfo), "utf8"));
  for (const sumber of [`contracts/${nama}.sol`, "contracts/RekamMedisBase.sol"]) {
    const isi = fs.readFileSync(path.join(FOLDER_KONTRAK, sumber), "utf8");
    if (info.input.sources[sumber]?.content !== isi) {
      throw new GalatTolak(`artefak ${nama} tidak dikompilasi dari ${sumber} yang sekarang; jalankan npx hardhat compile`);
    }
  }
  const s = info.input.settings;
  if (s.evmVersion !== "shanghai" || !s.optimizer?.enabled || s.optimizer.runs !== 200 || info.solcVersion !== "0.8.24") {
    throw new GalatTolak(`pengaturan kompilasi ${nama} berbeda dengan hardhat.config.js`);
  }
  return { abi: a.abi, bytecode: a.bytecode, deployedBytecode: a.deployedBytecode };
}

/** fhir_10KB.json dicocokkan dengan SHA256SUMS.txt (RP1). */
function muatBerkas() {
  const jumlah = Object.fromEntries(fs.readFileSync(path.join(FOLDER_UJI, "SHA256SUMS.txt"), "utf8").split(/\r?\n/).filter(Boolean)
    .map((b) => b.trim().split(/\s+\*?/)).map(([h, n]) => [n, h]));
  const b = fs.readFileSync(path.join(FOLDER_UJI, BERKAS.berkas));
  const h = crypto.createHash("sha256").update(b).digest("hex");
  if (b.length !== BERKAS.bita || h !== jumlah[BERKAS.berkas]) throw new GalatTolak(`${BERKAS.berkas} tidak cocok dengan SHA256SUMS.txt`);
  return new Uint8Array(b);
}

async function main() {
  // ---- Pengaturan dan penolakan awal (tanpa transaksi, tanpa membaca .env) ----
  const uji = {};
  for (const n of ["SIMPUL_UJI", "FOLDER_HASIL_UJI", "ULANGAN_UJI", "TINGKAT_N_UJI"]) if (process.env[n]) uji[n] = process.env[n].trim();
  const url = uji.SIMPUL_UJI ?? URL_SIMPUL;
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new GalatTolak(`simpul ${url} bukan simpul lokal`);
  const FOLDER = uji.FOLDER_HASIL_UJI ? path.resolve(uji.FOLDER_HASIL_UJI) : FOLDER_HASIL;
  if (fs.existsSync(FOLDER) && fs.readdirSync(FOLDER).length) {
    throw new GalatTolak(`${path.relative(AKAR_REPO, FOLDER) || FOLDER} sudah berisi hasil; dua jalan tidak boleh tercampur. Bila jalan ` +
      "itu terputus, ganti nama foldernya (misalnya osaka-terputus-1), nyalakan simpul baru, lalu jalankan lagi");
  }
  const ulangan = uji.ULANGAN_UJI ? Number(uji.ULANGAN_UJI) : R.ULANGAN;
  const tingkat = uji.TINGKAT_N_UJI ? uji.TINGKAT_N_UJI.split(",").map(Number) : [...R.TINGKAT_N];
  if (tingkat.length !== R.TINGKAT_N.length || ulangan + 1 > R.PENERIMA.length) throw new GalatTolak("pengaturan uji tidak sah");
  // Pasien per tingkat sama dengan rencana Sepolia (rencana6.PASIEN_M2); pada uji, tingkat diganti menurut urutannya
  const pasienTingkat = Object.fromEntries(tingkat.map((n, i) => [n, R.PASIEN_M2[R.TINGKAT_N[i]]]));

  const dibuat = sekarang();
  const awal = [ // baris log pemeriksaan awal; ditulis sesudah folder hasil dibuat
    `=== Data pendukung osaka Tahap 6 (K32), simpul Hardhat lokal — ${dibuat} ===`,
    `rencana: M2 dan M3 pada ${tingkat.join(", ")} berkas; ${ulangan} ulangan + pemanasan per sel; Varian ${R.VARIAN.join(", ")}` +
      `${Object.keys(uji).length ? `; UJI SANDBOX ${JSON.stringify(uji)}` : ""}`,
  ];
  const tolak = (fn) => { try { return fn(); } catch (e) { throw e instanceof GalatTolak ? e : new GalatTolak(e.message.replace(/^ditolak:\s*/i, "")); } };
  const tolakAsync = async (fn) => { try { return await fn(); } catch (e) { throw e instanceof GalatTolak ? e : new GalatTolak(e.message); } };
  const { peserta } = tolak(() => s6.muatPeserta());
  sensor = s6.buatSensor(process.env, peserta);

  // ---- Pemeriksaan awal, tanpa transaksi; folder hasil baru dibuat sesudah semuanya lolos ----
  const commit = tolak(() => s6.periksaCommit(AKAR_REPO, JALUR_DIPERIKSA));
  awal.push(`commit ${commit}`);
  const isi = muatBerkas();
  awal.push(`berkas ${BERKAS.berkas} cocok dengan SHA256SUMS.txt`);
  const artefak = Object.fromEntries(R.VARIAN.map((v) => [v, muatArtefak(R.NAMA_KONTRAK[v])]));
  awal.push("artefak ketiga kontrak cocok dengan sumber yang di-commit (build-info; solc 0.8.24, shanghai, optimizer 200)");
  const penyedia = new ethers.JsonRpcProvider(url, Number(CHAIN_ID), { staticNetwork: true, batchMaxCount: 1 });
  const penyediaUkur = new K.PenyediaTerhitung(url, Number(CHAIN_ID)); // diperlukan klien6.selang; angkanya tidak dipakai
  let chainId;
  try {
    chainId = BigInt(await penyedia.send("eth_chainId", []));
  } catch (e) {
    throw new GalatTolak(`simpul ${url} tidak menjawab (${pesanGalat(e)}); nyalakan npx hardhat node di folder blockchain`);
  }
  if (chainId !== CHAIN_ID) throw new GalatTolak(`chainId ${chainId}, bukan 31337 (simpul Hardhat lokal)`);
  const versiSimpul = await penyedia.send("web3_clientVersion", []);
  if (!versiSimpul.startsWith(`${VERSI_SIMPUL}/`)) throw new GalatTolak(`simpul ${versiSimpul}, bukan ${VERSI_SIMPUL}`);
  const blokAwal = await penyedia.getBlockNumber();
  if (blokAwal !== 0) {
    throw new GalatTolak(`simpul tidak baru (blok ${blokAwal}); hentikan simpul dengan Ctrl+C di jendelanya, nyalakan lagi, lalu ` +
      "jalankan skrip ini");
  }
  const [akunSimpul] = await penyedia.send("eth_accounts", []);
  if (!akunSimpul) throw new GalatTolak("simpul tidak memiliki akun terbuka (eth_accounts kosong)");
  const blok0 = await penyedia.getBlock(0);
  awal.push(`simpul ${versiSimpul}, chainId ${chainId}, blok 0; batas gas blok ${ribuan(blok0.gasLimit)}; base fee awal ` +
    `${ethers.formatUnits(blok0.baseFeePerGas, "gwei")} gwei`);
  const ipfs = await tolakAsync(() => s46.periksaIpfs());
  awal.push(`IPFS: objek uji ${ipfs.bita} bita kembali utuh`);
  const ku = await tolakAsync(() => L.periksaKlien());
  awal.push(`klien-umbral menyala: python ${ku.versi?.python}, umbral ${ku.versi?.umbral}`);

  // ---- Folder hasil dan log ----
  const out = await bukaKeluaran({ folder: FOLDER, sesi: 1, koneksi: null, sensor, jaringan: "hardhat-lokal" });
  logGalat = (t) => { try { fs.appendFileSync(out.berkas.log, `${sensor(t)}\n`); } catch {} };
  const log = out.log;
  const mulai = Date.now();
  const lingkungan = { versi: 1, dibuat, selesai: null, alasan: null, commit, simpul: { url, versi: versiSimpul,
    chainId: Number(chainId), batasGasBlok: blok0.gasLimit, baseFeeAwal: blok0.baseFeePerGas,
    hardfork: "osaka (bawaan Hardhat 2.29.1; hardhat.config.js tanpa networks.hardhat)" },
  rencana: { tingkat, ulangan, varian: R.VARIAN, pasien: pasienTingkat } };
  const simpanLingkungan = () => tulisAtomik(path.join(FOLDER, "lingkungan.json"),
    `${JSON.stringify(lingkungan, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2)}\n`);
  const henti = (alasan) => {
    lingkungan.selesai = sekarang();
    lingkungan.alasan = alasan;
    try { simpanLingkungan(); } catch {}
  };
  akhiri = (e) => { if (!lingkungan.selesai) henti(`galat: ${sensor(e.message)}`); };
  process.on("SIGINT", () => {
    log("Ctrl+C: jalan dihentikan; hasil jalan ini tidak dipakai (ganti nama folder, nyalakan simpul baru, jalankan lagi)");
    henti("Ctrl+C");
    process.exit(130);
  });
  for (const t of awal) log(t);
  simpanLingkungan();

  // ---- Pencatatan transaksi ----
  let urutanTx = 0;
  let konteksTx = { varian: "", sel: "", nomor: "" };
  const catatTx = (b) => out.transaksi(b, konteksTx);
  async function tandaTerima(hash) {
    for (let i = 0; i < 600; i++) {
      const r = await penyedia.getTransactionReceipt(hash);
      if (r) return r;
      await tidur(50);
    }
    throw new GalatFatal(`tanda terima ${hash} tidak ada sesudah 30 detik`);
  }
  async function barisTx({ akun, fungsi, ke, nilai, nonce, batasGas, blokKirim, tx, receipt }) {
    const blok = await penyedia.getBlock(receipt.blockNumber);
    const b = { urutan: ++urutanTx, akun, fungsi, ke: ke ?? "", nilai: nilai ?? 0n, hash: receipt.hash, nonce, blokKirim,
      blokMasuk: receipt.blockNumber, tip: tx.maxPriorityFeePerGas ?? "", maks: tx.maxFeePerGas ?? "", baseFee: blok.baseFeePerGas,
      harga: receipt.gasPrice, batasGas, gas: receipt.gasUsed, biaya: receipt.gasUsed * receipt.gasPrice, status: receipt.status };
    catatTx(b);
    return b;
  }

  /** Kiriman dari akun simpul pertama lewat eth_sendTransaction (penjaga aturan dan dana lokal). */
  async function kirimSimpul({ to, value = 0n, gas = null }, { fungsi, ke }) {
    const blokKirim = await penyedia.getBlockNumber();
    const nonce = await penyedia.getTransactionCount(akunSimpul, "latest");
    const tx = { from: akunSimpul, to, value: ethers.toQuantity(value) };
    if (gas !== null) tx.gas = ethers.toQuantity(gas);
    const hash = await penyedia.send("eth_sendTransaction", [tx]);
    const receipt = await tandaTerima(hash);
    if (receipt.status !== 1) throw new GalatFatal(`${fungsi} ke ${ke}: transaksi masuk blok tetapi gagal`);
    const t = await penyedia.getTransaction(hash);
    await barisTx({ akun: AKUN_SIMPUL, fungsi, ke, nilai: value, nonce, batasGas: t.gasLimit, blokKirim, tx: t, receipt });
    return receipt;
  }

  /**
   * Pintu transaksi peserta di simpul lokal, berantarmuka sama dengan PintuTahap6 untuk klien6 (kirim, tunggu). Batas
   * gas = eth_estimateGas × 1,1, paling tinggi 2^24, bila pemanggil tidak memberi batas (PO6). Nonce dikelola sendiri.
   */
  class PintuLokal {
    constructor(x) {
      this.nama = x.nama;
      this.dompet = x.dompet.connect(penyedia);
      this.nonce = null;
    }
    async kirim(tx, { fungsi = null, ke = null } = {}) {
      if (this.nonce === null) this.nonce = await penyedia.getTransactionCount(this.dompet.address, "latest");
      const isiTx = { to: tx.to ?? null, data: tx.data ?? "0x", value: tx.value ?? 0n, nonce: this.nonce };
      let batasGas = tx.gasLimit ?? null;
      if (batasGas === null) {
        const g = await this.dompet.estimateGas(isiTx);
        batasGas = (g * 11n + 9n) / 10n;
        if (batasGas > BATAS_TX) batasGas = BATAS_TX;
      }
      const blokKirim = await penyedia.getBlockNumber();
      const resp = await this.dompet.sendTransaction({ ...isiTx, gasLimit: batasGas });
      this.nonce += 1;
      return { hash: resp.hash, resp, fungsi, ke, nilai: isiTx.value, nonce: isiTx.nonce, batasGas, blokKirim };
    }
    async tunggu(kiriman) {
      const receipt = await tandaTerima(kiriman.hash);
      if (receipt.status !== 1) {
        throw new GalatFatal(`${this.nama} ${kiriman.fungsi}${kiriman.ke ? ` ke ${kiriman.ke}` : ""}: transaksi masuk blok tetapi gagal`);
      }
      const baris = await barisTx({ akun: this.nama, ...kiriman, tx: kiriman.resp, receipt });
      return { baris, receipt };
    }
  }
  const P = Object.fromEntries(peserta.map((x) => [x.nama, x]));
  const alamat = (nama) => P[nama].dompet.address;
  const pasien = [...new Set(Object.values(pasienTingkat))];
  const dipakai = [...new Set(["account1", ...pasien, ...R.PENERIMA])];
  const pintu = Object.fromEntries(dipakai.map((n) => [n, new PintuLokal(P[n])]));
  async function kirimTunggu(nama, tx, meta) {
    const kiriman = await pintu[nama].kirim(tx, meta);
    return pintu[nama].tunggu(kiriman);
  }

  // ---- Penjaga aturan osaka (padanan penjaga K32): kiriman ke akun baru 21.000 gas (tanpa EIP-8037), dan batas gas
  //      2^24 + 1 ditolak simpul (EIP-7825, ada sejak osaka) ----
  konteksTx = { varian: "", sel: "penjaga", nomor: "" };
  const tujuan = ethers.getAddress(ethers.dataSlice(ethers.keccak256(ethers.toUtf8Bytes("tahap6-osaka-penjaga-aturan")), 12));
  const [nT, sT, kT] = await Promise.all([penyedia.getTransactionCount(tujuan), penyedia.getBalance(tujuan), penyedia.getCode(tujuan)]);
  if (nT !== 0 || sT !== 0n || kT !== "0x") throw new GalatFatal("alamat penjaga aturan sudah dipakai di simpul ini");
  const rPenjaga = await kirimSimpul({ to: tujuan, value: 1n }, { fungsi: "penjaga-akun-baru", ke: "alamat-baru" });
  if (rPenjaga.gasUsed !== GAS_AKUN_BARU) {
    throw new GalatFatal(`penjaga aturan: kiriman ke akun baru terpakai ${rPenjaga.gasUsed} gas, bukan 21.000; simpul tidak memakai ` +
      "aturan osaka; berhenti dan lapor");
  }
  let pesanTolak = null;
  try {
    await penyedia.send("eth_sendTransaction", [{ from: akunSimpul, to: akunSimpul, value: "0x0", gas: ethers.toQuantity(BATAS_TX + 1n) }]);
  } catch (e) {
    pesanTolak = pesanGalat(e);
  }
  if (!pesanTolak || !/16777216/.test(pesanTolak)) {
    throw new GalatFatal(`penjaga aturan: transaksi berbatas gas 2^24 + 1 ${pesanTolak ? `ditolak dengan pesan lain (${pesanTolak})` :
      "diterima"}; simpul tidak memakai aturan osaka; berhenti dan lapor`);
  }
  log(`penjaga aturan osaka sesuai: kiriman ke akun baru ${ribuan(rPenjaga.gasUsed)} gas (blok ${rPenjaga.blockNumber}); batas gas 2^24 + 1 ` +
    `ditolak ("${pesanTolak.slice(0, 120)}")`);
  lingkungan.penjaga = { kirimanAkunBaru: rPenjaga.gasUsed, blok: rPenjaga.blockNumber, batasTx: `2^24 + 1 ditolak: ${pesanTolak.slice(0, 200)}` };
  simpanLingkungan();

  // ---- Dana lokal untuk peserta yang dipakai (bukan SepoliaETH) ----
  konteksTx = { varian: "", sel: "dana", nomor: "" };
  for (const n of dipakai) {
    const [nonce, saldo] = await Promise.all([penyedia.getTransactionCount(alamat(n)), penyedia.getBalance(alamat(n))]);
    if (nonce !== 0 || saldo !== 0n) throw new GalatFatal(`${n} sudah memiliki nonce atau saldo di simpul baru`);
    const r = await kirimSimpul({ to: alamat(n), value: DANA }, { fungsi: "dana-lokal", ke: n });
    if (r.gasUsed !== GAS_AKUN_BARU) throw new GalatFatal(`dana ${n}: ${r.gasUsed} gas, bukan 21.000; berhenti dan lapor`);
  }
  log(`dana lokal ${ethers.formatEther(DANA)} ETH ke ${dipakai.length} peserta (account1, ${pasien.filter((x) => x !== "account1")
    .join(", ")}, ${R.PENERIMA.length} penerima); setiap kiriman 21.000 gas`);

  // ---- Persiapan per varian (PO4): pasang, kunci publik, kunci verifikasi (Varian 3), berkas pasien M2 ----
  const kontrak = {};
  const konteks = {};
  const jaga = K.buatJaga();
  for (const v of R.VARIAN) {
    log(`== persiapan Varian ${v} (${R.NAMA_KONTRAK[v]}) ==`);
    konteksTx = { varian: v, sel: "persiapan", nomor: "" };
    const { receipt } = await kirimTunggu("account1", { to: null, data: artefak[v].bytecode }, { fungsi: "pasang" });
    const a = receipt.contractAddress;
    if (ethers.keccak256(await penyedia.getCode(a)) !== ethers.keccak256(artefak[v].deployedBytecode)) {
      throw new GalatFatal(`kode di ${a} berbeda dengan hasil kompilasi ${R.NAMA_KONTRAK[v]}`);
    }
    log(`kontrak ${R.NAMA_KONTRAK[v]} terpasang di ${a} (blok ${receipt.blockNumber}; ${ribuan(receipt.gasUsed)} gas)`);
    kontrak[v] = { alamat: a, baca: new ethers.Contract(a, artefak[v].abi, penyedia) };
    const kt = kontrak[v].baca;
    for (const n of dipakai) {
      const harap = v === "3" ? (await L.klien("/kunci", { pemilik: alamat(n) })).kunciPublik : P[n].ecies.kunciPublik;
      await kirimTunggu(n, { to: a, data: kt.interface.encodeFunctionData("daftarkanKunciPublik", [harap]) },
        { fungsi: "daftarkanKunciPublik" });
      if ((await kt.kunciPublik(alamat(n))).toLowerCase() !== harap.toLowerCase()) throw new GalatFatal(`kunci publik ${n} tidak tersimpan`);
    }
    if (v === "3") {
      for (const n of pasien) {
        const harap = (await L.klien("/kunci", { pemilik: alamat(n) })).kunciVerifikasi;
        await kirimTunggu(n, { to: a, data: kt.interface.encodeFunctionData("daftarkanKunciVerifikasi", [harap]) },
          { fungsi: "daftarkanKunciVerifikasi" });
        if ((await kt.kunciVerifikasi(alamat(n))).toLowerCase() !== harap.toLowerCase()) {
          throw new GalatFatal(`kunci verifikasi ${n} tidak tersimpan`);
        }
      }
    }
    log(`kunci publik ${dipakai.length} peserta${v === "3" ? ` dan kunci verifikasi ${pasien.length} pasien` : ""} terdaftar`);
    konteks[v] = { v, alamatKontrak: a, kontrak: new ethers.Contract(a, artefak[v].abi, penyediaUkur), kontrakLain: kt, penyediaUkur,
      penyediaLain: penyedia, jaga, serentak: false, pintu: (n) => pintu[n], peserta: (n) => P[n], alamat };
    for (const n of tingkat) {
      const ps = pasienTingkat[n];
      for (let i = 1; i <= n; i++) {
        const h = await K.daftarBerkas(konteks[v], { pasien: ps, isi, calon: [], gasLimit: null });
        out.persiapan({ varian: v, kode: "D1", nomor: i, nilai: h.gas, alamatKontrak: a, ukuranBerkas: BERKAS.bita, jumlahPenerima: 0,
          jumlahBerkasPasien: i - 1, catatan: { tujuan: `m2:n${n}`, pasien: ps, tx: h.receipt.hash, nol: h.nol, ...ATURAN } });
      }
      const ada = (await kt.daftarBerkasPasien(alamat(ps))).length;
      if (ada !== n) throw new GalatFatal(`${ps}: ${ada} berkas di kontrak Varian ${v}, bukan ${n}`);
    }
    log(`persiapan Varian ${v} selesai: berkas ${tingkat.map((n) => `${pasienTingkat[n]} ${n}`).join(", ")}`);
  }
  lingkungan.kontrak = Object.fromEntries(R.VARIAN.map((v) => [v, kontrak[v].alamat]));
  simpanLingkungan();

  // ---- Sel M2 lalu M3 per tingkat, varian bergilir per ulangan (RP3); penerima bersama (susunan A, K39 nomor 4) ----
  const nilai = {}; // sel → varian → [{ nomor, gas, nol }]
  for (const n of tingkat) {
    const ps = pasienTingkat[n];
    for (const jenis of ["m2", "m3"]) {
      const sel = `${jenis}:n${n}`;
      const kode = jenis.toUpperCase();
      log(`== sel ${sel} (${ulangan} ulangan + pemanasan; pasien ${ps}) ==`);
      nilai[sel] = Object.fromEntries(R.VARIAN.map((v) => [v, []]));
      for (let nomor = 0; nomor <= ulangan; nomor++) {
        for (const v of R.urutanVarian(nomor)) {
          const penerima = R.PENERIMA[nomor]; // M2: penerima baru bagi pasien ini; M3: dicabut menurut urutan pemberian
          const k = konteks[v];
          const kt = kontrak[v].baca;
          const [ap, ar] = [alamat(ps), alamat(penerima)];
          const label = `[${sel} V${v} #${nomor}]`;
          konteksTx = { varian: v, sel, nomor };
          let receipt;
          let nol = null;
          let tambahan = "";
          if (jenis === "m2") {
            if (await kt.izinAktif(ap, ar)) throw new GalatFatal(`${label} izin ${ps} → ${penerima} sudah aktif sebelum M2`);
            if (v === "3") {
              // PO5: transaksi yang sama dengan jalur klien6 Varian 3, tanpa kfrag dan proxy (di luar rantai)
              ({ receipt } = await kirimTunggu(ps, { to: k.alamatKontrak, data: kt.interface.encodeFunctionData("berikanIzin", [ar, false]) },
                { fungsi: "berikanIzin", ke: penerima }));
            } else {
              const h = await K.berikanIzin(k, { pasien: ps, penerima, gasLimit: null });
              if (h.jumlahBerkas !== n) throw new GalatFatal(`${label} daftar ${h.jumlahBerkas} berkas, bukan ${n}`);
              const diperiksa = await K.periksaIzin(k, { pasien: ps, penerima, daftar: h.daftar, semua: true,
                blokMasuk: h.receipt.blockNumber });
              if (diperiksa !== n) throw new GalatFatal(`${label} K23: ${diperiksa} versi diperiksa, bukan ${n}`);
              receipt = h.receipt;
              nol = h.nol;
              tambahan = `; nol ${nol}; K23 ${diperiksa} versi cocok`;
            }
            if (!(await kt.izinAktif(ap, ar))) throw new GalatFatal(`${label} izin ${ps} → ${penerima} tidak aktif sesudah M2`);
          } else {
            if (!(await kt.izinAktif(ap, ar))) throw new GalatFatal(`${label} izin ${ps} → ${penerima} tidak aktif sebelum M3`);
            if (v === "3") {
              ({ receipt } = await kirimTunggu(ps, { to: k.alamatKontrak, data: kt.interface.encodeFunctionData("cabutIzin", [ar]) },
                { fungsi: "cabutIzin", ke: penerima }));
            } else {
              ({ receipt } = await K.cabutIzin(k, { pasien: ps, penerima, gasLimit: null }));
            }
            if (await kt.izinAktif(ap, ar)) throw new GalatFatal(`${label} izin ${ps} → ${penerima} masih aktif sesudah M3`);
          }
          out.ukur({ varian: v, kode, nomor, nilai: receipt.gasUsed, alamatKontrak: k.alamatKontrak, ukuranBerkas: BERKAS.bita,
            jumlahPenerima: 1, jumlahBerkasPasien: n, catatan: { sel, kondisi: nomor === 0 ? "pertama" : null, pasien: ps, penerima,
              tx: receipt.hash, nol, ...ATURAN } });
          nilai[sel][v].push({ nomor, gas: receipt.gasUsed, nol });
          log(`${label} ${kode} ${ribuan(receipt.gasUsed)} gas, ${penerima}${tambahan}`);
        }
      }
    }
  }
  jaga.hentikan();

  // ---- Ringkasan (PO8): ulangan 1–30 tanpa pemanasan ----
  log("=== ringkasan: gas ulangan 1–" + ulangan + " (pemanasan bernomor 0 terpisah) ===");
  const ringkas = {};
  for (const [sel, perVarian] of Object.entries(nilai)) {
    ringkas[sel] = {};
    for (const v of R.VARIAN) {
      const u = perVarian[v].filter((x) => x.nomor > 0).map((x) => x.gas);
      const r = { pemanasan: perVarian[v].find((x) => x.nomor === 0)?.gas, n: u.length, min: u.reduce((a, b) => (b < a ? b : a)),
        median: median(u), maks: u.reduce((a, b) => (b > a ? b : a)),
        nolPositif: perVarian[v].filter((x) => x.nomor > 0 && x.nol > 0).length };
      ringkas[sel][v] = r;
      log(`  ${sel.padEnd(8)} V${v}: n ${r.n}; median ${ribuan(r.median)}; rentang ${ribuan(r.min)}–${ribuan(r.maks)}; ` +
        `pemanasan ${ribuan(r.pemanasan)}${sel.startsWith("m2") && v !== "3" ? `; ulangan dengan nol > 0: ${r.nolPositif}` : ""}`);
    }
  }
  const lama = ((Date.now() - mulai) / 60_000).toFixed(1);
  log(`transaksi ${urutanTx}; lama ${lama} menit`);
  Object.assign(lingkungan, { ringkasan: ringkas, transaksi: urutanTx, lamaMenit: Number(lama) });
  henti("selesai");
  log("akhir jalan osaka: selesai");
}

main().then(() => { process.exitCode = process.exitCode ?? 0; }, (e) => {
  akhiri(e);
  const t = sensor(e instanceof GalatTolak ? `DITOLAK: ${e.message}` : util.inspect(e)).split("\n").slice(0, 6).join("\n");
  console.error(t);
  if (logGalat && !(e instanceof GalatTolak)) {
    logGalat(`GALAT: ${t}`);
    logGalat("jalan ini tidak dipakai: ganti nama folder hasil, nyalakan simpul baru, lalu jalankan lagi");
  }
  process.exitCode = 1;
});
