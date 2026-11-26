// Skrip pengukuran Tahap 6 di Sepolia (K38 kelima dan keenam; K39; rincian RP1–RP12 disetujui peneliti 26 November
// 2026 11.01 WIB; rancangan checkpoint di Catatan Pengerjaan Tahap 6 bagian 7.5). Satu jalan = satu sesi:
//   pemeriksaan awal → pemulihan dari keadaan.json → batas keras dan saldo → kalibrasi (K39 nomor 6) → uji batas gas
//   penyedia (RP10, sekali) → persiapan per varian → sel terukur berselang-seling antarvarian (RP3) → ringkasan.
// Berhenti sesudah ulangan yang sedang berjalan bila: rencana selesai, SESI_JAM habis, berkas BERHENTI dibuat di folder
// hasil, Ctrl+C sekali, atau lebih dari tiga transaksi tertunda dalam sesi. Ctrl+C dua kali: berhenti segera; ulangan
// yang terpotong dibuang saat skrip dijalankan lagi. Galat fatal (K23, isi M4, transaksi gagal, batas keras, saldo
// tidak cocok dengan catatan) atau enam galat sementara beruntun (jeda bertambah 5 detik sampai 10 menit; RT13):
// berhenti dan lapor.
// Pengaturan (variabel lingkungan; bawaan di depan):
//   TUNGGU=R1|tanda-terima (wajib; RP4, pilihan peneliti)   BAGIAN=semua|gas   SESI_JAM=<jam>
//   BACA=berurutan|serentak (P-3)  CALON_D6=pernah|semua (P-4)  URUTAN=bergilir|berurutan (P-5)
//   PERIKSA_SAJA=1: pemeriksaan awal dan RP10 saja, tanpa transaksi
//   KONEKSI=utama|lain|lain-terpaksa (wajib): koneksi internet sesi ini. Sel berlatensi hanya pada koneksi utama; sesi
//   pada koneksi lain hanya BAGIAN=gas; lain-terpaksa membolehkan sel berlatensi dengan peringatan untuk dilaporkan
//   sebelum analisis (K39 tambahan versi 55). Dicatat sebagai koneksi=<…> di kolom catatan setiap baris.
// Pengaturan berakhiran _UJI hanya untuk uji sandbox dan ditolak bila SEPOLIA_RPC_URL bukan simpul lokal.
// Prasyarat: IPFS dan klien-umbral menyala; port 8601 kosong (proxy pengukuran dinyalakan skrip ini sendiri).
// Keluaran: results/pengukuran/sepolia/ (keluaran6.js) dan proxy/konfigurasi/sepolia.json. Rahasia tidak pernah dicetak:
// log lewat penyensor Tahap 6.
// Jalankan dari folder blockchain:  node pengukuran/ukur6.js
const fs = require("fs");
const path = require("path");
const util = require("util");
const crypto = require("crypto");
const { spawn } = require("child_process");
const { performance } = require("perf_hooks");
const { ethers } = require("ethers");
const s6 = require("./sepolia6");
const s46 = require("../skenario/sepolia46");
const akun = require("./akun");
const R = require("./rencana6");
const K = require("./klien6");
const L = require("../skenario/layananVarian3");
const { bukaKeluaran, terpakaiDariBerkas, Keadaan } = require("./keluaran6");

const AKAR_REPO = path.join(__dirname, "..", "..");
const FOLDER_KONTRAK = path.join(__dirname, "..");
const FOLDER_PROXY = path.join(AKAR_REPO, "proxy");
const KONFIGURASI_PROXY = path.join(FOLDER_PROXY, "konfigurasi", "sepolia.json");
const FOLDER_UJI = path.join(AKAR_REPO, "testdata", "pengukuran");
const JALUR_DIPERIKSA = ["blockchain/pengukuran", "blockchain/skenario/layananVarian3.js", "blockchain/skenario/sepolia46.js",
  "blockchain/contracts", "blockchain/package.json", "blockchain/package-lock.json", "shared", "proxy/layanan.py",
  "proxy/rantai.py", "proxy/penyimpanan.py", "proxy/requirements.txt", "klien-umbral", "testdata/pengukuran"];
const { BIAYA, eth, gw, pendek } = s6;
const MAKS = BIAYA.ukur.maks;
const KONFIRMASI_R1 = 2; // R1: dua blok konfirmasi sesudah masuk blok
const BATAS_JEDA_MS = 10_000; // jeda penanda denyut di dalam selang latensi; lebih dari ini ulangan dibuang
const BATAS_TERTUNDA_SESI = 3; // lebih dari tiga transaksi tertunda dalam satu sesi: berhenti (RP8)
const BATAS_GAGAL_BERUNTUN = 6; // RT13: galat sementara beruntun keenam menghentikan sesi (semula 3, RT6)
const JEDA_ULANG_MS = [5_000, 30_000, 120_000, 300_000, 600_000]; // RT13: jeda sebelum dicoba lagi, ± 17,6 menit
const GAS_KALIBRASI = 300_000n; // batas gas kiriman kalibrasi; terpakai harus 204.600 (K39 nomor 6)
const BATAS_PINDAI_BLOK = 900; // pencarian transaksi menurut nonce saat pemulihan (± 3 jam blok)
// RP10: kode pemasangan yang membuat 800 akun lewat CREATE kosong (PUSH2 800; JUMPDEST; CREATE(0,0,0); POP; kurangi;
// lompat bila belum nol). Hanya diperkirakan dengan eth_estimateGas, tidak pernah dikirim.
const KODE_UJI_BATAS = "0x6103205b600060006000f050600190038060035700";
const GAS_PERLU_RP10 = 141_000_000n; // gas berikanIzin ± 211 berkas di Sepolia (bagian 7.1)

class GalatFatal extends Error { constructor(m) { super(m); this.name = "GalatFatal"; } }
let sensor = (t) => String(t); // diganti penyensor Tahap 6 sesudah .env dibaca
let logGalat = null; // log sesi, untuk galat yang menghentikan skrip
let akhiriSesi = () => {}; // menutup catatan sesi di keadaan.json bila skrip berhenti karena galat

const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const ribuan = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const ms1 = (x) => x.toFixed(1).replace(".", ",");
const ms3 = (x) => x.toFixed(3);
const sekarang = () => new Date().toISOString();
/** Pesan galat beserta pesan simpul RPC di dalamnya (ethers: error.error, info.error). */
const pesanGalat = (e) => `${e.shortMessage ?? e.message}${e.error?.message ? ` (${e.error.message})` : ""}` +
  `${e.info?.error?.message ? ` (${e.info.error.message})` : ""}`;

// ---------------------------------------------------------------------------------------------------------------
// Pengaturan
function bacaPengaturan(env) {
  const pilih = (nama, sah) => {
    const v = (env[nama] ?? sah[0]).trim();
    if (!sah.includes(v)) throw new Error(`${nama}=${v} tidak dikenal; pilihan: ${sah.join(", ")}`);
    return v;
  };
  const p = {
    tunggu: (env.TUNGGU ?? "").trim(),
    bagian: pilih("BAGIAN", ["semua", "gas"]),
    baca: pilih("BACA", ["berurutan", "serentak"]),
    calonD6: pilih("CALON_D6", ["pernah", "semua"]),
    urutan: pilih("URUTAN", ["bergilir", "berurutan"]),
    sesiJam: null,
    periksaSaja: env.PERIKSA_SAJA === "1",
    koneksi: (env.KONEKSI ?? "").trim(),
    uji: {},
  };
  if (!["R1", "tanda-terima"].includes(p.tunggu)) {
    throw new Error("TUNGGU wajib diisi: R1 (2 blok konfirmasi) atau tanda-terima (tanda terima lalu pembacaan dengan ulangan); " +
      "dipilih peneliti (versi 53; K39 tambahan versi 55)");
  }
  if (!["utama", "lain", "lain-terpaksa"].includes(p.koneksi)) {
    throw new Error("KONEKSI wajib diisi: utama (koneksi internet utama), lain (hanya BAGIAN=gas), atau lain-terpaksa " +
      "(sel berlatensi di koneksi lain, wajib dilaporkan sebelum analisis); K39 tambahan versi 55");
  }
  if (p.koneksi === "lain" && p.bagian !== "gas" && !p.periksaSaja) {
    throw new Error("KONEKSI=lain hanya untuk BAGIAN=gas: sel berlatensi dijalankan pada koneksi utama (K39 tambahan versi 55)");
  }
  if (env.SESI_JAM) {
    p.sesiJam = Number(env.SESI_JAM);
    if (!(p.sesiJam > 0)) throw new Error("SESI_JAM harus bilangan jam > 0");
  }
  // Khusus uji sandbox (simpul lokal): ulangan dan tingkat dikecilkan, jeda tanya dan batas tunda dipendekkan
  for (const n of ["ULANGAN_UJI", "TINGKAT_N_UJI", "SEL_UJI", "SELANG_TANYA_UJI_MS", "BATAS_TUNDA_UJI_MS", "FOLDER_HASIL_UJI",
    "JEDA_ULANG_UJI_MS"]) {
    if (env[n]) p.uji[n] = env[n].trim();
  }
  return p;
}

// ---------------------------------------------------------------------------------------------------------------
// Artefak kontrak: bytecode dari artifacts Hardhat, dicocokkan dengan sumber .sol yang di-commit (build-info)
function muatArtefak(nama) {
  const folder = path.join(FOLDER_KONTRAK, "artifacts", "contracts", `${nama}.sol`);
  const a = JSON.parse(fs.readFileSync(path.join(folder, `${nama}.json`), "utf8"));
  const dbg = JSON.parse(fs.readFileSync(path.join(folder, `${nama}.dbg.json`), "utf8"));
  const info = JSON.parse(fs.readFileSync(path.join(folder, dbg.buildInfo), "utf8"));
  for (const sumber of [`contracts/${nama}.sol`, "contracts/RekamMedisBase.sol"]) {
    const isi = fs.readFileSync(path.join(FOLDER_KONTRAK, sumber), "utf8");
    if (info.input.sources[sumber]?.content !== isi) {
      throw new Error(`artefak ${nama} tidak dikompilasi dari ${sumber} yang sekarang; jalankan npx hardhat compile`);
    }
  }
  const s = info.input.settings;
  if (s.evmVersion !== "shanghai" || !s.optimizer?.enabled || s.optimizer.runs !== 200 || info.solcVersion !== "0.8.24") {
    throw new Error(`pengaturan kompilasi ${nama} berbeda dengan hardhat.config.js`);
  }
  if (Object.keys(a.linkReferences ?? {}).length) throw new Error(`${nama} memerlukan pustaka tertaut`);
  return { abi: a.abi, bytecode: a.bytecode, deployedBytecode: a.deployedBytecode };
}

/** SHA-256 berkas pengukuran dicocokkan dengan SHA256SUMS.txt (RP1); mengembalikan isinya per label. */
function muatBerkasUji() {
  const jumlah = Object.fromEntries(fs.readFileSync(path.join(FOLDER_UJI, "SHA256SUMS.txt"), "utf8").split(/\r?\n/).filter(Boolean)
    .map((b) => b.trim().split(/\s+\*?/)).map(([h, n]) => [n, h]));
  const isi = {};
  for (const u of R.UKURAN) {
    const b = fs.readFileSync(path.join(FOLDER_UJI, u.berkas));
    const h = crypto.createHash("sha256").update(b).digest("hex");
    if (b.length !== u.bita || h !== jumlah[u.berkas]) throw new Error(`${u.berkas} tidak cocok dengan SHA256SUMS.txt`);
    isi[u.label] = new Uint8Array(b);
  }
  return isi;
}

// ---------------------------------------------------------------------------------------------------------------
async function main() {
  const p = bacaPengaturan(process.env);
  const { benih, peserta } = s6.muatPeserta();
  sensor = s6.buatSensor(process.env, peserta);
  const url = (process.env.SEPOLIA_RPC_URL ?? "").trim();
  if (!url) throw new Error("SEPOLIA_RPC_URL tidak ada di blockchain/.env");
  const lokal = ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
  if (Object.keys(p.uji).length && !lokal) throw new Error(`pengaturan uji (${Object.keys(p.uji).join(", ")}) hanya untuk simpul lokal`);
  const FOLDER = p.uji.FOLDER_HASIL_UJI ? path.resolve(p.uji.FOLDER_HASIL_UJI) : path.join(AKAR_REPO, "results", "pengukuran", "sepolia");
  const BERHENTI = path.join(FOLDER, "BERHENTI");
  const selangTanyaMs = p.uji.SELANG_TANYA_UJI_MS ? Number(p.uji.SELANG_TANYA_UJI_MS) : undefined;
  const batasTundaMs = p.uji.BATAS_TUNDA_UJI_MS ? Number(p.uji.BATAS_TUNDA_UJI_MS) : s6.BATAS_TUNDA_MS;

  // Rencana (RP2); uji sandbox: ulangan dan tingkat n dikecilkan
  let unit = R.susunUnit();
  if (p.uji.ULANGAN_UJI) {
    const n = Number(p.uji.ULANGAN_UJI);
    unit = unit.map((u) => (u.ulangan ? { ...u, ulangan: n } : u));
  }
  if (p.uji.TINGKAT_N_UJI) {
    const n = p.uji.TINGKAT_N_UJI.split(",").map(Number);
    const peta = Object.fromEntries(R.TINGKAT_N.map((asli, i) => [asli, n[i]]));
    unit = unit.map((u) => (u.n ? { ...u, n: peta[u.n], id: `${u.jenis}:n${peta[u.n]}`,
      bergantung: u.bergantung.map((b) => b.replace(/n\d+$/, `n${peta[Number(b.match(/n(\d+)$/)?.[1])] ?? ""}`)) } : u));
  }

  fs.mkdirSync(FOLDER, { recursive: true });
  const keadaan = new Keadaan(path.join(FOLDER, "keadaan.json"));
  if (!keadaan.ada) {
    keadaan.baru({ versi: 1, jaringan: "sepolia", dibuat: sekarang(), sesi: [], dasar: null, nonce: {}, kalibrasiBerikut: 0,
      kalibrasi: [], ujiBatasGas: null, proxyPid: null, urutIzin: 0, berjalan: null, ulangan: null,
      varian: Object.fromEntries(R.VARIAN.map((v) => [v, { kontrak: null, persiapanSelesai: false, kunci: {}, verif: {}, izin: {},
        berkas: {}, khusus: { m4: {}, d2: {} } }])), sel: {} });
  }
  const K6 = keadaan.isi;
  const sesi = K6.sesi.length + 1;
  const out = await bukaKeluaran({ folder: FOLDER, sesi, koneksi: p.koneksi, sensor });
  logGalat = (t) => { try { fs.appendFileSync(out.berkas.log, `${sensor(t)}\n`); } catch {} };
  const catatanSesi = { k: sesi, mulai: sekarang(), selesai: null, alasan: null, pengaturan: { ...p, uji: undefined } };
  K6.sesi.push(catatanSesi);
  keadaan.simpan();
  const mulaiSesi = Date.now();

  // Log ditahan selama selang terukur (klien6.selang memanggil tunda)
  let tahanLog = false;
  const antreanLog = [];
  const log = (t) => (tahanLog ? antreanLog.push(t) : out.log(t));
  const tunda = (aktif) => {
    tahanLog = aktif;
    if (!aktif) while (antreanLog.length) out.log(antreanLog.shift());
  };

  // Berhenti: Ctrl+C, BERHENTI, SESI_JAM, tertunda
  const henti = { alasan: null };
  let proxyPid = null;
  // Galat di luar putaran utama (pemeriksaan awal, pemulihan, kalibrasi): sesi tetap ditutup dengan sebabnya
  akhiriSesi = (e) => {
    if (catatanSesi.selesai) return;
    if (proxyPid) { try { process.kill(proxyPid); } catch {} K6.proxyPid = null; }
    catatanSesi.selesai = sekarang();
    catatanSesi.alasan = `galat: ${e.message}`;
    try { keadaan.simpan(); } catch {}
  };
  process.on("SIGINT", () => {
    if (!henti.alasan) {
      henti.alasan = "Ctrl+C";
      out.log("Ctrl+C: skrip berhenti sesudah ulangan yang sedang berjalan (Ctrl+C sekali lagi: berhenti segera)");
      return;
    }
    out.log("Ctrl+C kedua: berhenti segera; ulangan yang terpotong dibuang saat skrip dijalankan lagi");
    if (proxyPid) { try { process.kill(proxyPid); } catch {} K6.proxyPid = null; }
    catatanSesi.selesai = sekarang();
    catatanSesi.alasan = "Ctrl+C dua kali";
    try { keadaan.simpan(); } catch {}
    process.exit(130);
  });
  let tertundaSesi = 0;
  const cekHenti = () => {
    if (henti.alasan) return true;
    if (fs.existsSync(BERHENTI)) henti.alasan = "berkas BERHENTI";
    else if (p.sesiJam && Date.now() - mulaiSesi > p.sesiJam * 3600_000) henti.alasan = `SESI_JAM ${p.sesiJam} habis`;
    else if (tertundaSesi > BATAS_TERTUNDA_SESI) henti.alasan = `lebih dari ${BATAS_TERTUNDA_SESI} transaksi tertunda dalam sesi ini`;
    if (henti.alasan) log(`berhenti: ${henti.alasan}`);
    return !!henti.alasan;
  };

  log(`=== Pengukuran Tahap 6 Sepolia, sesi ${sesi} — ${catatanSesi.mulai} ===`);
  log(`pengaturan: KONEKSI=${p.koneksi} TUNGGU=${p.tunggu} BAGIAN=${p.bagian} BACA=${p.baca} CALON_D6=${p.calonD6} URUTAN=${p.urutan}` +
    `${p.sesiJam ? ` SESI_JAM=${p.sesiJam}` : ""}${p.periksaSaja ? " PERIKSA_SAJA=1" : ""}` +
    `${Object.keys(p.uji).length ? `; UJI SANDBOX ${JSON.stringify(p.uji)}` : ""}`);
  if (p.koneksi === "lain-terpaksa" && p.bagian !== "gas") {
    log("PERINGATAN: sel berlatensi dijalankan di koneksi selain koneksi utama (KONEKSI=lain-terpaksa); baris diberi " +
      "koneksi=lain-terpaksa dan wajib dilaporkan ke chat utama sebelum analisis (K39 tambahan versi 55)");
  }
  if (fs.existsSync(BERHENTI)) {
    fs.rmSync(BERHENTI);
    log("berkas BERHENTI dari sesi sebelumnya dihapus");
  }

  // ---- Pemeriksaan awal (tanpa transaksi) ----
  const commit = s6.periksaCommit(AKAR_REPO, JALUR_DIPERIKSA);
  log(`commit ${commit}`);
  const isiBerkas = muatBerkasUji();
  log(`berkas pengukuran K30: ${R.UKURAN.map((u) => u.berkas).join(", ")} cocok dengan SHA256SUMS.txt`);
  const artefak = Object.fromEntries(R.VARIAN.map((v) => [v, muatArtefak(R.NAMA_KONTRAK[v])]));
  log("artefak ketiga kontrak cocok dengan sumber yang di-commit (build-info; solc 0.8.24, shanghai, optimizer 200)");
  const penyedia = s6.buatPenyedia();
  const penyediaUkur = new K.PenyediaTerhitung(url, Number(s6.CHAIN_ID));
  await s6.periksaJaringan(penyedia);
  const ipfs = await s46.periksaIpfs();
  log(`IPFS: objek uji ${ipfs.bita} bita kembali utuh`);
  const ku = await L.periksaKlien();
  log(`klien-umbral menyala: python ${ku.versi?.python}, umbral ${ku.versi?.umbral}`);
  const envProxy = await L.periksaEnvProxy();
  if (envProxy.chainId !== s6.CHAIN_ID) throw new Error(`proxy/.env menjawab chainId ${envProxy.chainId}, bukan Sepolia`);
  log(`proxy/.env terbaca kode proxy dan menjawab chainId ${envProxy.chainId}`);

  // Peserta
  const P = Object.fromEntries(peserta.map((x) => [x.nama, x]));
  const alamat = (nama) => P[nama].dompet.address;
  const hashTercatat = new Set();
  let konteksTx = {};
  const bersama = {
    anggaran: { batas: s6.BATAS_KERAS.pengukuran, terpakai: 0n },
    catatan: { push: (c) => { hashTercatat.add(c.hash.toLowerCase()); out.transaksi(c, konteksTx); } },
    antarmuka: null, catat: log, terkirim: 0,
  };
  const pintu = Object.fromEntries(peserta.map((x) => [x.nama, new s6.PintuTahap6({ dompet: x.dompet, provider: penyedia,
    nama: x.nama, bersama, konfirmasi: p.tunggu === "R1" ? KONFIRMASI_R1 : 0, batasTundaMs, selangTanyaMs })]));

  // Nonce seluruh peserta
  const nonceRantai = async (nama) => {
    const [a, b] = await Promise.all(["latest", "pending"].map((t) => penyedia.send("eth_getTransactionCount", [alamat(nama), t])));
    return { latest: Number(BigInt(a)), pending: Number(BigInt(b)) };
  };

  // ---- Pemulihan transaksi dan ulangan yang terputus ----
  const kv = (v) => K6.varian[v];
  const kontrakDari = {};
  const kontrak = (v, ukur = false) => {
    const kk = kv(v).kontrak;
    if (!kk) throw new Error(`kontrak Varian ${v} belum terpasang`);
    const kunci = `${v}:${ukur}`;
    if (!kontrakDari[kunci]) kontrakDari[kunci] = new ethers.Contract(kk.alamat, artefak[v].abi, ukur ? penyediaUkur : penyedia);
    return kontrakDari[kunci];
  };

  /** Efek transaksi yang sudah masuk blok terhadap keadaan (dari tanda terimanya). */
  function terapkan(b, r, tambahan = {}) {
    const ks = kv(b.varian);
    switch (b.fungsi) {
      case "pasang":
        ks.kontrak = { alamat: r.contractAddress, blok: r.blockNumber, hash: r.hash };
        break;
      case "daftarkanKunciPublik": ks.kunci[b.akun] = true; break;
      case "daftarkanKunciVerifikasi": ks.verif[b.akun] = true; break;
      case "daftarBerkas": {
        const ev = r.logs.map((l) => { try { return kontrak(b.varian).interface.parseLog(l); } catch { return null; } })
          .find((e) => e?.name === "BerkasDidaftarkan");
        const id = String(ev.args.idBerkas);
        (ks.berkas[b.akun] ??= []).push({ id, asal: b.tujuan, versi: 1 });
        if (b.khusus) ks.khusus[b.khusus[0]][b.khusus[1]] = id;
        break;
      }
      case "tambahVersi": ks.berkas[b.akun].find((f) => f.id === b.idBerkas).versi += 1; break;
      case "berikanIzin":
        (ks.izin[b.akun] ??= {})[b.ke] = { aktif: true, asal: b.tujuan, kfrag: false, urut: ++K6.urutIzin, ...tambahan };
        break;
      case "cabutIzin": Object.assign(ks.izin[b.akun][b.ke], { aktif: false, ...tambahan }); break;
      case "kalibrasi":
        K6.kalibrasi.push({ sesi, indeks: b.indeks, hash: r.hash, gas: Number(r.gasUsed), blok: r.blockNumber });
        K6.kalibrasiBerikut = b.indeks + 1;
        break;
      default: break;
    }
  }

  /** Mencari transaksi akun dengan nonce tertentu, mulai dari blok `dari` (pemulihan tanpa hash). */
  async function cariNonce(alamatAkun, nonce, dari) {
    const kepala = await penyedia.getBlockNumber();
    for (let n = Math.max(0, dari); n <= Math.min(kepala, dari + BATAS_PINDAI_BLOK); n++) {
      const blok = await s6.ulangi(`blok ${n}`, () => penyedia.getBlock(n, true));
      const tx = blok.prefetchedTransactions.find((t) => t.from.toLowerCase() === alamatAkun.toLowerCase() && t.nonce === nonce);
      if (tx) return tx.hash;
    }
    throw new GalatFatal(`transaksi nonce ${nonce} ${pendek(alamatAkun)} tidak ditemukan di blok ${dari}–${kepala}; berhenti dan lapor`);
  }

  /** Mencatat transaksi hasil pemulihan ke berkas transaksi dan anggaran (sekali per hash). */
  async function catatPulihan(hash, b) {
    if (hashTercatat.has(hash.toLowerCase())) return;
    const r = await penyedia.getTransactionReceipt(hash);
    const tx = await s6.ambilTransaksi(penyedia, hash);
    const blok = await s6.ulangi(`blok ${r.blockNumber}`, () => penyedia.getBlock(r.blockNumber));
    const biaya = r.gasUsed * r.gasPrice;
    bersama.anggaran.terpakai += biaya;
    bersama.terkirim += 1;
    const self = tx.to && tx.to.toLowerCase() === tx.from.toLowerCase() && tx.data === "0x";
    konteksTx = { varian: b.varian ?? "", sel: b.sel ?? "", nomor: b.nomor ?? "" };
    bersama.catatan.push({ urutan: bersama.terkirim, akun: b.akun, fungsi: self ? "pembatalan" : b.fungsi, ke: b.ke ?? "",
      nilai: tx.value, hash, nonce: tx.nonce, blokKirim: b.blokKirim, blokMasuk: r.blockNumber, tip: tx.maxPriorityFeePerGas,
      maks: tx.maxFeePerGas, baseFee: blok.baseFeePerGas, harga: r.gasPrice, batasGas: tx.gasLimit, gas: r.gasUsed, biaya,
      status: r.status });
    log(`  pemulihan: transaksi ${hash} (${self ? "pembatalan" : b.fungsi}) masuk blok ${r.blockNumber}, status ${r.status}, ` +
      `gas ${r.gasUsed}, biaya ${eth(biaya)}`);
    return { r, self };
  }

  /** Pembatalan nonce yang macet (K31 versi 37, 0,1/0,2 gwei). Mengembalikan true bila nonce sudah terpakai. */
  async function batalkan(nama, nonce, label) {
    tertundaSesi += 1;
    log(`TERTUNDA: ${label} (nonce ${nonce}); pembatalan dengan 0,1/0,2 gwei (K31 versi 37); tertunda sesi ini ${tertundaSesi}`);
    const pt = pintu[nama];
    try {
      await pt.batalkan(nonce);
      return true;
    } catch (e) {
      if (e instanceof s6.GalatTertunda) throw new GalatFatal(`pembatalan nonce ${nonce} juga tertunda lebih dari batas; berhenti dan lapor`);
      const n = await nonceRantai(nama);
      if (n.latest > nonce) {
        log(`  pembatalan tidak masuk karena transaksi asli lebih dulu masuk (${e.shortMessage ?? e.message})`);
        return true;
      }
      throw e;
    } finally {
      pt._nonce = null;
    }
  }

  /** Pemulihan transaksi `berjalan` (bila ada) lalu ulangan `ulangan` (dibuang dengan sebab). */
  async function pulihkan(sebab) {
    const b = K6.berjalan;
    if (b) {
      log(`pemulihan (${sebab}): ${b.fungsi} oleh ${b.akun}${b.ke ? ` ke ${b.ke}` : ""} varian ${b.varian ?? "-"} ` +
        `${b.sel ?? ""} ${b.nomor ?? ""}, nonce ${b.nonce}, hash ${b.hash ?? "belum tercatat"}`);
      const a = alamat(b.akun);
      let n = await nonceRantai(b.akun);
      let hash = null;
      if (b.hash && (await penyedia.getTransactionReceipt(b.hash))) {
        hash = b.hash;
      } else if (n.pending > b.nonce && n.latest <= b.nonce) {
        // Masih di mempool: ditunggu sampai batas tunda, lalu dibatalkan (K31)
        if (b.hash) {
          try { await pintu[b.akun].tungguMasuk(b.hash, { label: b.fungsi, nonce: b.nonce }); hash = b.hash; } catch (e) {
            if (!(e instanceof s6.GalatTertunda)) throw e;
          }
        }
        if (!hash) await batalkan(b.akun, b.nonce, `${b.fungsi} ${b.sel ?? ""} ${b.nomor ?? ""}`);
        n = await nonceRantai(b.akun);
      }
      if (!hash && n.latest > b.nonce) hash = await cariNonce(a, b.nonce, b.blokKirim);
      if (hash) {
        const c = await catatPulihan(hash, b);
        const r = c?.r ?? (await penyedia.getTransactionReceipt(hash));
        const tx = await s6.ambilTransaksi(penyedia, hash);
        const asli = !(tx.to && tx.to.toLowerCase() === a.toLowerCase() && tx.data === "0x");
        if (asli && r.status === 1) {
          // RT13: bila pemulihan diulang sesudah efek diterapkan (galat di tengah pemulihan), efek tidak diterapkan lagi
          if (!b.efekDiterapkan) { terapkan(b, r); b.efekDiterapkan = true; }
          log(`  efek ${b.fungsi} dicatat ke keadaan`);
        } else if (asli) {
          throw new GalatFatal(`transaksi ${hash} masuk blok tetapi gagal (status ${r.status}); berhenti dan lapor`);
        }
        if (K6.ulangan && asli) K6.ulangan.hash = hash;
        if (K6.ulangan && !asli) Object.assign(K6.ulangan, { terkirim: b.hash ?? null, pembatalan: hash });
      } else if (K6.ulangan && b.hash) {
        K6.ulangan.terkirim = b.hash; // terkirim tetapi tidak pernah masuk blok
      }
      n = await nonceRantai(b.akun);
      if (n.pending !== n.latest) throw new GalatFatal(`${b.akun} masih memiliki transaksi tertunda sesudah pemulihan; berhenti dan lapor`);
      K6.nonce[b.akun] = n.latest;
      pintu[b.akun]._nonce = null;
      K6.berjalan = null;
      keadaan.simpan();
    }
    const u = K6.ulangan;
    if (u) {
      out.dibuang({ varian: u.varian, sel: u.sel, nomor: u.nomor, sebab, hash: u.hash ?? "",
        catatan: { kondisi: u.kondisi ?? null, terkirim_tidak_masuk: u.terkirim ?? null, pembatalan: u.pembatalan ?? null } });
      K6.sel[u.sel][u.varian].dibuang += 1;
      log(`ulangan ${u.sel} varian ${u.varian} nomor ${u.nomor} dibuang (${sebab})`);
      K6.ulangan = null;
      keadaan.simpan();
    }
    // Varian 3: kfrag dan pencabutan di proxy yang belum tuntas
    const ks3 = kv("3");
    if (ks3.kontrak && proxyPid) {
      for (const [pasien, daftar] of Object.entries(ks3.izin)) {
        for (const [penerima, z] of Object.entries(daftar)) {
          if (z.aktif && !z.kfrag) {
            await K.kirimKfrag(konteks("3"), { pasien, penerima });
            z.kfrag = true;
            log(`  pemulihan Varian 3: kfrag ${pasien} → ${penerima} dikirim ke proxy`);
          } else if (!z.aktif && z.kfrag) {
            await K.pencabutanProxy(konteks("3"), { pasien, penerima, catat: log });
            z.kfrag = false;
            log(`  pemulihan Varian 3: kfrag ${pasien} → ${penerima} dihapus proxy`);
          }
        }
      }
      keadaan.simpan();
    }
  }

  // ---- Proxy pengukuran (Varian 3; RP8): konfigurasi proxy/konfigurasi/sepolia.json, port 8601, proses terlepas ----
  async function statusProxy() {
    return fetch("http://127.0.0.1:8601/status").then((r) => r.json().catch(() => ({})), () => null);
  }
  /** Mematikan proses proxy pengukuran `pid` (bawaan: milik sesi ini) dan menunggu port 8601 kosong. */
  async function matikanProxy(pid = proxyPid) {
    if (!pid) return;
    try { process.kill(pid); } catch {}
    for (let i = 0; i < 40 && (await statusProxy()); i++) await tidur(250);
    if (await statusProxy()) throw new GalatFatal("proxy pengukuran masih menjawab sesudah dimatikan");
    if (pid === proxyPid) proxyPid = null;
    K6.proxyPid = null;
    keadaan.simpan();
  }
  async function nyalakanProxy() {
    const k3 = kv("3").kontrak;
    const konfigurasi = await L.isiKonfigurasi({ provider: penyedia, artefak: { deployedBytecode: artefak["3"].deployedBytecode },
      alamat: k3.alamat, blokPemasangan: k3.blok, jaringan: "sepolia" });
    const teks = `${JSON.stringify(konfigurasi, null, 2)}\n`;
    if (!fs.existsSync(KONFIGURASI_PROXY) || fs.readFileSync(KONFIGURASI_PROXY, "utf8") !== teks) {
      fs.mkdirSync(path.dirname(KONFIGURASI_PROXY), { recursive: true });
      fs.writeFileSync(KONFIGURASI_PROXY, teks);
      log(`konfigurasi proxy pengukuran ditulis: proxy/konfigurasi/sepolia.json (kontrak ${k3.alamat}, blok ${k3.blok})`);
    }
    const lama = await statusProxy();
    if (lama) {
      if (K6.proxyPid && lama.jaringan === "sepolia" && String(lama.alamatKontrak).toLowerCase() === k3.alamat.toLowerCase()) {
        log(`proxy pengukuran sesi sebelumnya (pid ${K6.proxyPid}) masih menyala; dimatikan dan dinyalakan ulang`);
        await matikanProxy(K6.proxyPid);
      } else {
        throw new GalatFatal("port 8601 sudah dipakai program lain; matikan proxy demonstrasi atau proxy skenario lebih dahulu");
      }
    }
    const python = process.platform === "win32" ? path.join(FOLDER_PROXY, ".venv", "Scripts", "python.exe")
      : path.join(FOLDER_PROXY, ".venv", "bin", "python");
    const env = { ...process.env, JARINGAN_PROXY: "sepolia", PYTHONUNBUFFERED: "1", PYTHONIOENCODING: "utf-8" };
    for (const n of ["PROXY_DATA", "PROXY_ENV", "PROXY_KONFIGURASI", "PROXY_SELANG_PEMANTAU"]) delete env[n];
    for (const n of Object.keys(env)) if (/^(KUNCI_|BENIH_|SEPOLIA_RPC)/.test(n)) delete env[n]; // rahasia Node tidak diwariskan
    const fd = fs.openSync(out.berkas.proxy, "a");
    const anak = spawn(python, ["-m", "uvicorn", "layanan:app", "--host", "127.0.0.1", "--port", "8601"],
      { cwd: FOLDER_PROXY, env, stdio: ["ignore", fd, fd], detached: true, windowsHide: true });
    fs.closeSync(fd);
    anak.unref();
    proxyPid = anak.pid;
    K6.proxyPid = anak.pid;
    keadaan.simpan();
    let st = null;
    for (let i = 0; i < 120 && !st; i++) {
      await tidur(250);
      if (anak.exitCode !== null) break;
      st = await statusProxy();
    }
    if (!st) throw new GalatFatal(`proxy pengukuran tidak menyala; lihat ${path.basename(out.berkas.proxy)}`);
    if (!st.sidikKodeCocok || String(st.alamatKontrak).toLowerCase() !== k3.alamat.toLowerCase()) {
      throw new GalatFatal("proxy pengukuran menyala untuk kontrak lain atau sidik kode tidak cocok");
    }
    log(`proxy pengukuran menyala (pid ${anak.pid}): kontrak ${st.alamatKontrak}, sidik kode cocok, kfrag tersimpan ${st.jumlahKfrag}`);
  }

  // ---- Konteks varian untuk klien6 ----
  const jaga = K.buatJaga();
  const konteksDari = {};
  function konteks(v) {
    if (!konteksDari[v]) {
      konteksDari[v] = { v, alamatKontrak: kv(v).kontrak.alamat, kontrak: kontrak(v, true), kontrakLain: kontrak(v),
        penyediaUkur, penyediaLain: penyedia, jaga, serentak: p.baca === "serentak", tunda,
        pintu: (n) => pintu[n], peserta: (n) => P[n], alamat };
    }
    return konteksDari[v];
  }

  /** Satu transaksi dengan catatan `berjalan` (pemulihan) dan efeknya ke keadaan. `fn(terkirim)` → { receipt, … }. */
  async function transaksi(b, fn, tambahan = {}) {
    const pt = pintu[b.akun];
    const nonce = await pt.nonceBerikut();
    K6.berjalan = { ...b, nonce: Number(nonce), blokKirim: await penyedia.getBlockNumber(), mulai: sekarang(), hash: null };
    keadaan.simpan();
    konteksTx = { varian: b.varian ?? "", sel: b.sel ?? "", nomor: b.nomor ?? "" };
    const terkirim = async (kiriman) => { K6.berjalan.hash = kiriman.hash; keadaan.simpan(); };
    // Galat sesudah transaksi masuk blok (mis. POST /kfrag Varian 3) diteruskan; efeknya dicatat lewat pemulihan (hash)
    const hasil = await fn(terkirim);
    terapkan(K6.berjalan, hasil.receipt, typeof tambahan === "function" ? tambahan(hasil) : tambahan);
    K6.nonce[b.akun] = Number(pt._nonce);
    if (K6.ulangan) K6.ulangan.hash = hasil.receipt.hash;
    K6.berjalan = null;
    keadaan.simpan();
    return hasil;
  }

  // =================================================================================================================
  // Pemeriksaan keadaan rantai, pemulihan, batas keras
  // Biaya yang sudah tercatat dimuat lebih dahulu, agar transaksi hasil pemulihan tidak tercatat dua kali
  let tp = terpakaiDariBerkas(AKAR_REPO, FOLDER);
  bersama.anggaran.terpakai = tp.pendanaan + tp.pengukuran;
  for (const h of tp.hash) hashTercatat.add(h);
  if (K6.berjalan || K6.ulangan) await pulihkan("terputus");
  for (const x of peserta) {
    const n = await nonceRantai(x.nama);
    if (n.pending !== n.latest) throw new GalatFatal(`${x.nama} memiliki transaksi tertunda (nonce ${n.latest}/${n.pending}); berhenti dan lapor`);
    if (K6.nonce[x.nama] === undefined) K6.nonce[x.nama] = n.latest;
    if (K6.nonce[x.nama] !== n.latest) {
      throw new GalatFatal(`${x.nama}: nonce di rantai ${n.latest}, tercatat ${K6.nonce[x.nama]}; ada transaksi di luar skrip, berhenti dan lapor`);
    }
  }
  keadaan.simpan();
  log(`nonce 39 peserta cocok dengan keadaan; tidak ada transaksi tertunda (Account 1 nonce ${K6.nonce.account1})`);

  // Saldo 39 peserta pada satu blok dicocokkan dengan catatan: dasar − biaya tercatat − nilai kalibrasi
  tp = terpakaiDariBerkas(AKAR_REPO, FOLDER);
  bersama.anggaran.terpakai = tp.pendanaan + tp.pengukuran;
  const blokSaldo = await penyedia.getBlockNumber();
  const saldo = {};
  for (const x of peserta) saldo[x.nama] = await s6.ulangi(`saldo ${x.nama}`, () => penyedia.getBalance(alamat(x.nama), blokSaldo));
  const jumlahSaldo = Object.values(saldo).reduce((a, b) => a + b, 0n);
  if (!K6.dasar) {
    if (tp.jumlah > 0) throw new GalatFatal("keadaan tanpa saldo dasar padahal sudah ada transaksi pengukuran; berhenti dan lapor");
    K6.dasar = { blok: blokSaldo, jumlahSaldo: jumlahSaldo.toString(), waktu: sekarang() };
    keadaan.simpan();
    log(`saldo dasar 39 peserta dicatat: ${eth(jumlahSaldo)} SepoliaETH pada blok ${blokSaldo}`);
  } else {
    const harap = BigInt(K6.dasar.jumlahSaldo) - tp.pengukuran - tp.nilaiKalibrasi;
    if (harap !== jumlahSaldo) {
      throw new GalatFatal(`jumlah saldo 39 peserta ${jumlahSaldo} wei, seharusnya ${harap} (dasar − biaya tercatat − nilai ` +
        `kalibrasi); selisih ${jumlahSaldo - harap} wei; berhenti dan lapor`);
    }
    log(`saldo 39 peserta cocok dengan catatan: dasar ${eth(BigInt(K6.dasar.jumlahSaldo))} − biaya ${eth(tp.pengukuran)} − ` +
      `kalibrasi ${tp.nilaiKalibrasi} wei = ${eth(jumlahSaldo)} (blok ${blokSaldo})`);
  }
  log(`batas keras: terpakai ${eth(bersama.anggaran.terpakai)} (pendanaan ${eth(tp.pendanaan)}, pengukuran ${tp.jumlah} transaksi ` +
    `${eth(tp.pengukuran)}) dari ${eth(bersama.anggaran.batas)} SepoliaETH; setiap kiriman diperiksa dengan batas gas × maxFeePerGas`);
  // Saldo terhadap sisa rencana: setiap akun wajib mampu membayar transaksi terbesarnya pada maxFeePerGas (bila tidak,
  // berhenti); bila saldo di bawah jumlah batas gas × maxFeePerGas seluruh sisa transaksinya, peringatan (biaya nyata
  // ± sepersepuluhnya, karena harga efektif ± tip)
  const sisaGas = Object.fromEntries(peserta.map((x) => [x.nama, []]));
  const tambahGas = (nama, gas, kali = 1) => { for (let i = 0; i < kali; i++) sisaGas[nama].push(gas); };
  tambahGas("account1", GAS_KALIBRASI);
  for (const v of R.VARIAN) {
    const ks = kv(v);
    if (!ks.persiapanSelesai) {
      if (!ks.kontrak) tambahGas("account1", R.GAS.pasang(v));
      for (const x of peserta) {
        if (!ks.kunci[x.nama]) tambahGas(x.nama, R.GAS.kunci(v));
        if (v === "3" && !x.nama.startsWith("penerima-") && !ks.verif[x.nama]) tambahGas(x.nama, R.GAS.verif(v));
      }
      for (const r of [1, 5, 10]) tambahGas(R.PASIEN_D1[r], R.GAS.m2(v, 0), r - Object.keys(ks.izin[R.PASIEN_D1[r]] ?? {}).length);
      for (const u of R.UKURAN) if (!ks.khusus.m4[u.label]) tambahGas(R.PASIEN_D1[1], R.GAS.d1(v, 1));
      for (const r of R.TINGKAT_R) if (!ks.khusus.d2[String(r)]) tambahGas(R.PASIEN_D1[r], R.GAS.d1(v, r));
      for (const u of unit.filter((x) => x.jenis === "m2")) {
        tambahGas(u.pasien, R.GAS.d1(v, 0), u.n - (ks.berkas[u.pasien] ?? []).filter((f) => f.asal === `m2:n${u.n}`).length);
      }
    }
    for (const u of unit) {
      if (!["d1", "d2", "m2", "m3"].includes(u.jenis) || (p.bagian === "gas" && u.latensi)) continue;
      if (p.uji.SEL_UJI && !p.uji.SEL_UJI.split(",").includes(u.id)) continue;
      const selesai = K6.sel[u.id]?.[v]?.selesai.length ?? 0;
      const sisa = u.ulangan + 1 - selesai + (u.latensi && selesai > 0 && selesai <= u.ulangan ? 1 : 0);
      tambahGas(u.pasien, { d1: () => R.GAS.d1(v, u.r), d2: () => R.GAS.d2(v, u.r), m2: () => R.GAS.m2(v, u.n),
        m3: () => R.GAS.m3(v) }[u.jenis](), sisa);
    }
  }
  const terbesar = (nama) => sisaGas[nama].reduce((a, b) => (b > a ? b : a), 0n);
  const jumlahSisa = (nama) => sisaGas[nama].reduce((a, b) => a + b, 0n) * MAKS;
  const kurang = peserta.filter((x) => saldo[x.nama] < terbesar(x.nama) * MAKS);
  if (kurang.length) {
    throw new GalatFatal(`saldo tidak cukup untuk transaksi terbesar pada maxFeePerGas: ${kurang.map((x) => x.nama).join(", ")}; ` +
      "berhenti dan lapor");
  }
  for (const x of peserta.filter((y) => saldo[y.nama] < jumlahSisa(y.nama))) {
    log(`PERINGATAN: saldo ${x.nama} ${eth(saldo[x.nama])} di bawah sisa terburuk ${eth(jumlahSisa(x.nama))} SepoliaETH ` +
      `(${sisaGas[x.nama].length} transaksi pada maxFeePerGas); laporkan ke chat utama sebelum akun itu habis`);
  }
  const terkecil = peserta.slice(1).reduce((m, x) => (saldo[x.nama] < saldo[m] ? x.nama : m), peserta[1].nama);
  log(`saldo cukup untuk transaksi terbesar setiap akun; Account 1 ${eth(saldo.account1)}, terkecil ${terkecil} ` +
    `${eth(saldo[terkecil])} SepoliaETH; sisa rencana ${Object.values(sisaGas).reduce((a, g) => a + g.length, 0)} transaksi`);

  // Harga: base fee + tip ≤ maxFeePerGas, ditunggu paling lama 10 menit
  for (let i = 0; ; i++) {
    const blok = await penyedia.getBlock("latest");
    if (blok.baseFeePerGas + BIAYA.ukur.tip <= MAKS) {
      log(`blok ${blok.number}: base fee ${gw(blok.baseFeePerGas)} gwei; tip ${gw(BIAYA.ukur.tip)} gwei, maxFeePerGas ${gw(MAKS)} gwei`);
      break;
    }
    if (i >= 20) throw new GalatFatal(`base fee ${gw(blok.baseFeePerGas)} gwei + tip > maxFeePerGas selama 10 menit; sesi ditunda`);
    log(`base fee ${gw(blok.baseFeePerGas)} gwei + tip > maxFeePerGas; ditunggu 30 detik`);
    await tidur(30_000);
  }
  log(await s6.ringkasRiwayatTip(penyedia));
  const rtt = [];
  for (let i = 0; i < 10; i++) {
    const t0 = performance.now();
    await penyedia.send("eth_blockNumber", []);
    rtt.push(performance.now() - t0);
  }
  rtt.sort((a, b) => a - b);
  catatanSesi.rttMs = Number(((rtt[4] + rtt[5]) / 2).toFixed(1));
  log(`waktu bolak-balik RPC (median 10 eth_blockNumber): ${ms1(catatanSesi.rttMs)} ms (rentang ${ms1(rtt[0])}–${ms1(rtt[9])})`);
  keadaan.simpan();

  // ---- RP10: batas gas eth_estimateGas penyedia (sekali, tanpa biaya) ----
  if (!K6.ujiBatasGas) {
    let hasil;
    try {
      const g = await penyedia.estimateGas({ from: alamat("account1"), data: KODE_UJI_BATAS });
      hasil = { lolos: g >= GAS_PERLU_RP10, gas: g.toString(), pesan: g >= GAS_PERLU_RP10 ? null : `perkiraan ${g} < ${GAS_PERLU_RP10}` };
    } catch (e) {
      hasil = { lolos: false, gas: null, pesan: sensor(pesanGalat(e)).slice(0, 300) };
    }
    K6.ujiBatasGas = { sesi, waktu: sekarang(), ...hasil };
    keadaan.simpan();
    log(`RP10 batas gas penyedia: ${hasil.lolos ? "LOLOS" : "TIDAK LOLOS"}; perkiraan 800 CREATE ${hasil.gas ?? "-"} gas` +
      `${hasil.pesan ? ` (${hasil.pesan})` : ""}${hasil.lolos ? "" : "; laporkan ke chat utama sebelum persiapan nomor 9"}`);
  }

  // PERIKSA_SAJA=1: seluruh pemeriksaan awal dan RP10 tanpa satu transaksi pun, lalu sesi ditutup
  if (p.periksaSaja && !henti.alasan) {
    henti.alasan = "periksa saja";
    log("PERIKSA_SAJA: pemeriksaan awal selesai; berhenti sebelum kalibrasi, tidak ada transaksi dikirim");
  }

  // ---- Kalibrasi sesi (K39 nomor 6): 1 wei dari Account 1 ke alamat m/44'/60'/2'/0/k yang belum pernah dipakai ----
  if (!cekHenti()) {
    let k = K6.kalibrasiBerikut;
    for (;;) {
      const a = akun.alamatKalibrasi(benih, k);
      const [n, s] = await Promise.all([penyedia.getTransactionCount(a, "latest"), penyedia.getBalance(a)]);
      if (n === 0 && s === 0n) break;
      log(`alamat kalibrasi ${k} sudah pernah dipakai (nonce ${n}, saldo ${s}); dilewati`);
      k += 1;
    }
    const tujuan = akun.alamatKalibrasi(benih, k);
    const { receipt } = await transaksi({ akun: "account1", fungsi: "kalibrasi", ke: `kalibrasi-${k}`, indeks: k, sel: "kalibrasi" },
      async (terkirim) => {
        const pt = pintu.account1;
        const kiriman = await pt.kirim({ to: tujuan, value: 1n, data: "0x", gasLimit: GAS_KALIBRASI },
          { fungsi: "kalibrasi", ke: `kalibrasi-${k}` });
        await terkirim(kiriman);
        return pt.tunggu(kiriman);
      });
    if (receipt.gasUsed !== s6.GAS_AKUN_BARU) {
      throw new GalatFatal(`kalibrasi sesi ${sesi}: gas ${receipt.gasUsed}, bukan ${s6.GAS_AKUN_BARU}; berhenti dan lapor (K39 nomor 6)`);
    }
    log(`kalibrasi sesi ${sesi} sesuai: kiriman ke alamat kalibrasi ${k} (${pendek(tujuan)}) terpakai ${receipt.gasUsed} gas`);
  }

  if (kv("3").kontrak && !henti.alasan) {
    await nyalakanProxy();
    await pulihkan("pemeriksaan kfrag");
  }

  // =================================================================================================================
  // Persiapan per varian (RP2): pasang, kunci, izin awal pasien D1, berkas M4, berkas D2, berkas pasien M2
  const pernah = (v, pasien) => Object.keys(kv(v).izin[pasien] ?? {});
  const aktifTercatat = (v, pasien) => Object.entries(kv(v).izin[pasien] ?? {}).filter(([, z]) => z.aktif).map(([n]) => n);
  const tunggProxy = p.tunggu === "R1" ? 0 : 1;

  async function persiapan(v) {
    const ks = kv(v);
    if (ks.persiapanSelesai) return;
    log(`== persiapan Varian ${v} (${R.NAMA_KONTRAK[v]}) ==`);
    const meta = (x) => ({ varian: v, sel: "persiapan", nomor: "", ...x });
    if (!ks.kontrak) {
      await transaksi(meta({ akun: "account1", fungsi: "pasang", tujuan: "pasang" }), async (terkirim) => {
        const pt = pintu.account1;
        const kiriman = await pt.kirim({ to: null, data: artefak[v].bytecode, gasLimit: R.GAS.pasang(v) }, { fungsi: "pasang" });
        await terkirim(kiriman);
        return pt.tunggu(kiriman);
      });
      log(`kontrak ${R.NAMA_KONTRAK[v]} terpasang di ${ks.kontrak.alamat} (blok ${ks.kontrak.blok})`);
    }
    const kode = await s6.ulangi("kode kontrak", async () => { const c = await penyedia.getCode(ks.kontrak.alamat); return c === "0x" ? null : c; });
    if (ethers.keccak256(kode) !== ethers.keccak256(artefak[v].deployedBytecode)) {
      throw new GalatFatal(`kode di ${ks.kontrak.alamat} berbeda dengan hasil kompilasi ${R.NAMA_KONTRAK[v]}`);
    }
    if (v === "3" && !proxyPid) await nyalakanProxy();
    const kt = kontrak(v);
    // Kunci publik 39 peserta (Varian 3: kunci Umbral dari klien-umbral) dan kunci verifikasi 8 pasien
    for (const x of peserta) {
      if (ks.kunci[x.nama]) continue;
      if (cekHenti()) return;
      const harap = v === "3" ? (await L.klien("/kunci", { pemilik: alamat(x.nama) })).kunciPublik : x.ecies.kunciPublik;
      const ada = await kt.kunciPublik(alamat(x.nama));
      if (ada !== "0x") {
        if (ada.toLowerCase() !== harap.toLowerCase()) throw new GalatFatal(`kunci publik ${x.nama} di kontrak berbeda`);
        ks.kunci[x.nama] = true;
        continue;
      }
      await transaksi(meta({ akun: x.nama, fungsi: "daftarkanKunciPublik", tujuan: "kunci" }), async (terkirim) => {
        const pt = pintu[x.nama];
        const kiriman = await pt.kirim({ to: ks.kontrak.alamat, data: kt.interface.encodeFunctionData("daftarkanKunciPublik", [harap]),
          gasLimit: R.GAS.kunci(v) }, { fungsi: "daftarkanKunciPublik" });
        await terkirim(kiriman);
        return pt.tunggu(kiriman);
      });
    }
    if (v === "3") {
      for (const x of peserta.filter((y) => !y.nama.startsWith("penerima-"))) {
        if (ks.verif[x.nama]) continue;
        if (cekHenti()) return;
        const harap = (await L.klien("/kunci", { pemilik: alamat(x.nama) })).kunciVerifikasi;
        const ada = await kt.kunciVerifikasi(alamat(x.nama));
        if (ada !== "0x") {
          if (ada.toLowerCase() !== harap.toLowerCase()) throw new GalatFatal(`kunci verifikasi ${x.nama} di kontrak berbeda`);
          ks.verif[x.nama] = true;
          continue;
        }
        await transaksi(meta({ akun: x.nama, fungsi: "daftarkanKunciVerifikasi", tujuan: "verifikasi" }), async (terkirim) => {
          const pt = pintu[x.nama];
          const kiriman = await pt.kirim({ to: ks.kontrak.alamat, data: kt.interface.encodeFunctionData("daftarkanKunciVerifikasi",
            [harap]), gasLimit: R.GAS.verif(v) }, { fungsi: "daftarkanKunciVerifikasi" });
          await terkirim(kiriman);
          return pt.tunggu(kiriman);
        });
      }
    }
    keadaan.simpan();
    log(`kunci publik ${Object.keys(ks.kunci).length} peserta` +
      `${v === "3" ? ` dan kunci verifikasi ${Object.keys(ks.verif).length} pasien` : ""} terdaftar`);
    // Izin awal pasien D1 (r = 1, 5, 10), sebelum berkas pasien itu ada
    const k = konteks(v);
    for (const r of [1, 5, 10]) {
      const pasien = R.PASIEN_D1[r];
      for (const penerima of R.PENERIMA.slice(0, r)) {
        if (ks.izin[pasien]?.[penerima]) continue;
        if (cekHenti()) return;
        if (await kt.izinAktif(alamat(pasien), alamat(penerima))) {
          throw new GalatFatal(`izin ${pasien} → ${penerima} sudah aktif di rantai tetapi tidak tercatat`);
        }
        await transaksi(meta({ akun: pasien, fungsi: "berikanIzin", ke: penerima, tujuan: "awal-d1" }), (terkirim) =>
          K.berikanIzin(k, { pasien, penerima, gasLimit: R.GAS.m2(v, 0), tungguProxyBlok: tunggProxy, catat: log, terkirim }),
        { kfrag: v === "3" });
      }
    }
    log(`izin awal pasien D1: ${[1, 5, 10].map((r) => `${R.PASIEN_D1[r]} ${aktifTercatat(v, R.PASIEN_D1[r]).length}`).join(", ")}`);
    // Berkas persiapan: M4 (5 ukuran, pasien r = 1), D2 (satu 10 KB per pasien D1), pasien M2 (n berkas 10 KB)
    const daftar = [];
    for (const u of R.UKURAN) daftar.push({ pasien: R.PASIEN_D1[1], label: u.label, tujuan: `m4:${u.label}`, khusus: ["m4", u.label] });
    for (const r of R.TINGKAT_R) daftar.push({ pasien: R.PASIEN_D1[r], label: "10KB", tujuan: `d2:r${r}`, khusus: ["d2", String(r)] });
    for (const u of unit.filter((x) => x.jenis === "m2")) {
      for (let i = 1; i <= u.n; i++) daftar.push({ pasien: u.pasien, label: "10KB", tujuan: `m2:n${u.n}`, ke: i });
    }
    const hitung = {};
    for (const f of daftar) {
      hitung[f.tujuan] = (hitung[f.tujuan] ?? 0) + 1;
      const nomor = hitung[f.tujuan];
      const sudah = (ks.berkas[f.pasien] ?? []).filter((x) => x.asal === f.tujuan).length;
      if (sudah >= nomor) continue;
      if (cekHenti()) return;
      const aktif = aktifTercatat(v, f.pasien);
      const h = await transaksi(meta({ akun: f.pasien, fungsi: "daftarBerkas", tujuan: f.tujuan, khusus: f.khusus }), (terkirim) =>
        K.daftarBerkas(k, { pasien: f.pasien, isi: isiBerkas[f.label], calon: pernah(v, f.pasien),
          gasLimit: R.GAS.d1(v, aktif.length), terkirim }));
      if (v !== "3" && h.jumlahAktif !== aktif.length) {
        throw new GalatFatal(`${f.pasien}: penerima aktif ${h.jumlahAktif}, tercatat ${aktif.length}`);
      }
      out.persiapan({ varian: v, kode: "D1", nomor, nilai: h.gas, alamatKontrak: ks.kontrak.alamat,
        ukuranBerkas: isiBerkas[f.label].length, jumlahPenerima: aktif.length, jumlahBerkasPasien: (ks.berkas[f.pasien].length - 1),
        catatan: { tujuan: f.tujuan, pasien: f.pasien, tx: h.receipt.hash, nol: h.nol } });
    }
    ks.persiapanSelesai = true;
    keadaan.simpan();
    log(`persiapan Varian ${v} selesai: berkas ${Object.entries(ks.berkas).map(([n, b]) => `${n} ${b.length}`).join(", ")}`);
  }

  // =================================================================================================================
  // Ulangan terukur (RP2, RP5, RP7)
  const selK = (u, v) => ((K6.sel[u.id] ??= {})[v] ??= { selesai: [], dibuang: 0, pemanasanUlang: 0 });
  const pemanasanSesi = new Set();

  function calonD6(v, pasien) {
    return p.calonD6 === "semua" ? peserta.map((x) => x.nama).filter((n) => n !== pasien) : pernah(v, pasien);
  }
  const baris = (u, v, kode, nomor, nilai, isi) => out.ukur({ varian: v, kode, nomor, nilai, alamatKontrak: kv(v).kontrak.alamat,
    ...isi, catatan: { sel: u.id, ...isi.catatan } });
  // Jeda penanda denyut dicatat bila ≥ 2 detik (di bawah itu denyut biasa); dibuang bila > 10 detik
  const jejak = (s) => ({ rpc: s.rpc, rpc_ms: ms3(s.rpcMs), kirim_ms: s.kirimMs === null ? null : ms3(s.kirimMs),
    rpc_429: s.rpc429 || null, jeda_ms: s.jeda >= 2000 ? s.jeda : null });

  async function ulangan(u, v, nomor, kondisi) {
    const k = konteks(v);
    const ks = kv(v);
    const label = `[${u.id} V${v} #${nomor}${kondisi === "pemanasan-ulang" ? " pemanasan ulang" : ""}]`;
    K6.ulangan = { varian: v, sel: u.id, nomor, kondisi, mulai: sekarang(), hash: null };
    keadaan.simpan();
    const kond = { kondisi };
    const buang = (sebab, rinci) => {
      out.dibuang({ varian: v, sel: u.id, nomor, sebab, hash: K6.ulangan.hash ?? "", catatan: { kondisi, ...rinci } });
      selK(u, v).dibuang += 1;
      log(`${label} DIBUANG (${sebab})`);
      K6.ulangan = null;
      keadaan.simpan();
      return false;
    };

    if (u.jenis === "d1") {
      const pasien = u.pasien;
      const jumlahBerkas = (ks.berkas[pasien] ?? []).length;
      const h = await transaksi({ varian: v, sel: u.id, nomor, akun: pasien, fungsi: "daftarBerkas", tujuan: u.id }, (terkirim) =>
        K.daftarBerkas(k, { pasien, isi: isiBerkas[u.ukuran.label], calon: calonD6(v, pasien), gasLimit: R.GAS.d1(v, u.r), terkirim }));
      const aktif = v === "3" ? aktifTercatat(v, pasien).length : h.jumlahAktif;
      if (aktif !== u.r) throw new GalatFatal(`${label} penerima aktif ${aktif}, bukan ${u.r}`);
      if (h.ukur.jeda > BATAS_JEDA_MS) return buang("jeda", { jeda_ms: h.ukur.jeda, d1: h.gas, d6_ms: ms3(h.ukur.ms) });
      const isi = { ukuranBerkas: u.ukuran.bita, jumlahPenerima: u.r, jumlahBerkasPasien: jumlahBerkas };
      baris(u, v, "D1", nomor, h.gas, { ...isi, catatan: { ...kond, pasien, tx: h.receipt.hash, nol: h.nol } });
      baris(u, v, "D3", nomor, h.d3, { ...isi, catatan: { ...kond, pasien } });
      baris(u, v, "D4", nomor, h.d4, { ...isi, catatan: { ...kond, pasien, ...h.ops } });
      baris(u, v, "D6", nomor, ms3(h.ukur.ms), { ...isi, catatan: { ...kond, pasien, ...jejak(h.ukur),
        calon: v === "3" ? null : calonD6(v, pasien).length } });
      log(`${label} D1 ${ribuan(h.gas)} gas; D6 ${ms1(h.ukur.ms)} ms (rpc ${h.ukur.rpc}, ${ms1(h.ukur.rpcMs)} ms); D3 ${h.d3} bita; D4 ${h.d4}`);
    } else if (u.jenis === "d2") {
      const pasien = u.pasien;
      const id = ks.khusus.d2[String(u.r)];
      const f = ks.berkas[pasien].find((x) => x.id === id);
      const versiSebelum = f.versi;
      const h = await transaksi({ varian: v, sel: u.id, nomor, akun: pasien, fungsi: "tambahVersi", tujuan: u.id, idBerkas: id }, (terkirim) =>
        K.tambahVersi(k, { pasien, id, isi: isiBerkas["10KB"], calon: pernah(v, pasien), gasLimit: R.GAS.d2(v, u.r), terkirim }));
      if (v === "2" && h.jumlahAktif !== u.r) throw new GalatFatal(`${label} penerima aktif ${h.jumlahAktif}, bukan ${u.r}`);
      baris(u, v, "D2", nomor, h.gas, { ukuranBerkas: 10_240, jumlahPenerima: u.r, jumlahBerkasPasien: ks.berkas[pasien].length,
        catatan: { ...kond, pasien, tx: h.receipt.hash, nol: h.nol, versi_ke: versiSebelum } });
      log(`${label} D2 ${ribuan(h.gas)} gas (versi ke-${versiSebelum + 1})`);
    } else if (u.jenis === "m4") {
      const id = ks.khusus.m4[u.ukuran.label];
      const h = await K.bacaBerkas(k, { pembaca: u.pembaca, id, versi: 0 });
      if (!Buffer.from(h.hasil.isi).equals(Buffer.from(isiBerkas[u.ukuran.label]))) {
        throw new GalatFatal(`${label} isi hasil dekripsi berbeda dengan berkas ${u.ukuran.berkas}`);
      }
      if (h.jeda > BATAS_JEDA_MS) return buang("jeda", { jeda_ms: h.jeda, m4_ms: ms3(h.ms) });
      const isi = { ukuranBerkas: u.ukuran.bita, jumlahPenerima: 1, jumlahBerkasPasien: ks.berkas[u.pasien].length };
      baris(u, v, "M4", nomor, ms3(h.ms), { ...isi, catatan: { ...kond, pembaca: u.pembaca, ...jejak(h), rpc_proxy: h.hasil.rpcProxy } });
      if (v === "3") baris(u, v, "M6", nomor, ms3(h.hasil.m6), { ...isi, catatan: { ...kond, pembaca: u.pembaca } });
      log(`${label} M4 ${ms1(h.ms)} ms (rpc ${h.rpc}, ${ms1(h.rpcMs)} ms` +
        `${v === "3" ? `; proxy rpc ${h.hasil.rpcProxy}; M6 ${ms1(h.hasil.m6)} ms` : ""})`);
    } else if (u.jenis === "m2") {
      const pasien = u.pasien;
      const penerima = R.calonPenerima(pasien).find((x) => !ks.izin[pasien]?.[x]);
      if (!penerima) throw new GalatFatal(`${label} calon penerima baru bagi ${pasien} habis`);
      const h = await transaksi({ varian: v, sel: u.id, nomor, akun: pasien, fungsi: "berikanIzin", ke: penerima, tujuan: u.id },
        (terkirim) => K.berikanIzin(k, { pasien, penerima, gasLimit: R.GAS.m2(v, u.n), tungguProxyBlok: tunggProxy, catat: log, terkirim }),
        { kfrag: v === "3" });
      if ((v !== "3" && h.jumlahBerkas !== u.n) || ks.berkas[pasien]?.length !== u.n) {
        throw new GalatFatal(`${label} berkas pasien ${h.jumlahBerkas ?? ks.berkas[pasien]?.length}, bukan ${u.n}`);
      }
      // K23 kedua (RP7), di luar selang
      const semua = v !== "3" || nomor === 0 || nomor === u.ulangan || kondisi === "pemanasan-ulang";
      const diperiksa = await K.periksaIzin(k, { pasien, penerima, daftar: h.daftar, semua, blokMasuk: h.receipt.blockNumber });
      const jeda = h.d7.jeda;
      if (jeda > BATAS_JEDA_MS) return buang("jeda", { jeda_ms: jeda, m2: h.gas, d7_ms: ms3(h.d7.ms), penerima });
      const isi = { ukuranBerkas: 10_240, jumlahPenerima: 1, jumlahBerkasPasien: u.n };
      baris(u, v, "M2", nomor, h.gas, { ...isi, catatan: { ...kond, pasien, penerima, tx: h.receipt.hash, nol: h.nol } });
      baris(u, v, "D5", nomor, h.d5, { ...isi, catatan: { ...kond, penerima, ...h.ops } });
      baris(u, v, "D7", nomor, ms3(h.d7.ms), { ...isi, catatan: { ...kond, penerima, ...jejak(h.d7), rpc_proxy: h.rpcProxy ?? null,
        percobaan_kfrag: h.percobaanKfrag ?? null, k23_versi: diperiksa } });
      if (v === "3") baris(u, v, "M5", nomor, ms3(h.m5), { ...isi, catatan: { ...kond, penerima } });
      log(`${label} M2 ${ribuan(h.gas)} gas ke ${penerima}; D7 ${ms1(h.d7.ms)} ms (rpc ${h.d7.rpc}, ${ms1(h.d7.rpcMs)} ms); ` +
        `D5 ${h.d5}; K23 ${diperiksa} versi cocok${v === "3" ? `; M5 ${ms1(h.m5)} ms` : ""}`);
    } else if (u.jenis === "m3") {
      const pasien = u.pasien;
      let penerima = Object.entries(ks.izin[pasien] ?? {}).filter(([, z]) => z.aktif && /^m2:|^pengganti-m3/.test(z.asal))
        .sort((a, b) => a[1].urut - b[1].urut)[0]?.[0];
      if (!penerima) {
        // Pengganti (rancangan checkpoint): izin persiapan dengan daftar berkas lengkap (K23 kedua) kepada calon baru
        penerima = R.calonPenerima(pasien).find((x) => !ks.izin[pasien]?.[x]);
        if (!penerima) throw new GalatFatal(`${label} tidak ada penerima aktif maupun calon baru`);
        log(`${label} tidak ada penerima M2 aktif; izin pengganti kepada ${penerima} (persiapan)`);
        const g = await transaksi({ varian: v, sel: "persiapan", nomor: "", akun: pasien, fungsi: "berikanIzin", ke: penerima,
          tujuan: "pengganti-m3" }, (terkirim) => K.berikanIzin(k, { pasien, penerima, gasLimit: R.GAS.m2(v, u.n),
          tungguProxyBlok: tunggProxy, catat: log, terkirim }), { kfrag: v === "3" });
        await K.periksaIzin(k, { pasien, penerima, daftar: g.daftar, semua: true, blokMasuk: g.receipt.blockNumber });
        K6.ulangan.hash = null;
      }
      const h = await transaksi({ varian: v, sel: u.id, nomor, akun: pasien, fungsi: "cabutIzin", ke: penerima, tujuan: u.id },
        (terkirim) => K.cabutIzin(k, { pasien, penerima, gasLimit: R.GAS.m3(v), catat: log, terkirim }), { kfrag: false });
      baris(u, v, "M3", nomor, h.gas, { ukuranBerkas: 10_240, jumlahPenerima: 1, jumlahBerkasPasien: u.n,
        catatan: { ...kond, pasien, penerima, tx: h.receipt.hash } });
      log(`${label} M3 ${ribuan(h.gas)} gas, ${penerima} dicabut${v === "3" ? `; proxy dihapus=${h.proxy.dihapus}` : ""}`);
    }
    if (kondisi === "pemanasan-ulang") selK(u, v).pemanasanUlang += 1;
    else selK(u, v).selesai.push(nomor);
    K6.ulangan = null;
    keadaan.simpan();
    return true;
  }

  let gagalBeruntun = 0;
  const galatFatal = (e) => e instanceof GalatFatal || e instanceof s6.GalatBatasKeras || /masuk blok tetapi gagal/.test(e?.message ?? "");
  /** Jeda sebelum dicoba lagi (RT13): bertambah menurut jumlah galat beruntun; selesai lebih awal bila ada permintaan berhenti. */
  async function jedaUlang() {
    const daftar = p.uji.JEDA_ULANG_UJI_MS ? p.uji.JEDA_ULANG_UJI_MS.split(",").map(Number) : JEDA_ULANG_MS;
    const ms = daftar[Math.min(gagalBeruntun, daftar.length) - 1];
    if (gagalBeruntun > 1) log(`menunggu ${ms / 1000} detik sebelum dicoba lagi (galat beruntun ${gagalBeruntun} dari ${BATAS_GAGAL_BERUNTUN})`);
    const akhir = Date.now() + ms;
    while (Date.now() < akhir) {
      if (cekHenti()) return;
      await tidur(Math.min(1000, akhir - Date.now()));
    }
  }
  /**
   * Galat yang tidak fatal: dicatat, transaksi tertunda dibatalkan (K31), transaksi dan ulangan yang terputus dipulihkan,
   * lalu dicoba lagi sesudah jeda yang bertambah (RT13). Galat sementara di dalam pemulihan diperlakukan sama: dicatat,
   * dihitung beruntun, dan pemulihan diulang sesudah jeda. Galat beruntun keenam, galat fatal, batas keras, atau transaksi
   * gagal: berhenti. Permintaan berhenti (Ctrl+C sekali, BERHENTI, SESI_JAM) memotong jeda.
   */
  async function tanganiGalat(e, label) {
    let galat = e, tempat = label;
    for (;;) {
      if (galatFatal(galat)) throw galat;
      gagalBeruntun += 1;
      log(`galat pada ${tempat}: ${pesanGalat(galat)}`);
      let gagalPulih = null;
      try {
        if (galat instanceof s6.GalatTertunda) await batalkan(galat.pintu?.nama ?? K6.berjalan?.akun, galat.nonce, galat.label);
        await pulihkan(galat instanceof s6.GalatTertunda ? "tertunda" : "galat");
      } catch (e2) {
        if (galatFatal(e2)) throw e2;
        gagalPulih = e2;
      }
      if (gagalBeruntun >= BATAS_GAGAL_BERUNTUN) {
        if (gagalPulih) log(`galat pada pemulihan: ${pesanGalat(gagalPulih)}`);
        throw new GalatFatal(`${BATAS_GAGAL_BERUNTUN} galat beruntun; berhenti dan lapor`);
      }
      await jedaUlang();
      if (!gagalPulih || henti.alasan) return;
      galat = gagalPulih;
      tempat = "pemulihan";
    }
  }

  /** Satu langkah di luar ulangan dan persiapan (pembersihan M3) dengan penanganan galat yang sama (RT13). */
  async function langkahAman(label, fn) {
    for (;;) {
      try {
        await fn();
        gagalBeruntun = 0;
        return true;
      } catch (e) {
        await tanganiGalat(e, label);
      }
      if (cekHenti()) return false;
    }
  }

  /** Satu ulangan dengan penanganan galat: diulang dengan entitas baru sampai berhasil, galat fatal, atau berhenti. */
  async function ulanganAman(u, v, nomor, kondisi) {
    for (;;) {
      try {
        const ok = await ulangan(u, v, nomor, kondisi);
        gagalBeruntun = 0;
        if (ok) return true;
      } catch (e) {
        await tanganiGalat(e, `[${u.id} V${v} #${nomor}]`);
      }
      if (cekHenti()) return false;
    }
  }

  /** Persiapan satu varian dengan penanganan galat yang sama; persiapan melewati langkah yang sudah tercatat. */
  async function persiapanAman(v) {
    for (;;) {
      try {
        await persiapan(v);
        gagalBeruntun = 0;
        return;
      } catch (e) {
        await tanganiGalat(e, `persiapan Varian ${v}`);
      }
      if (cekHenti()) return;
    }
  }

  const boleh = (u, v) => u.jenis !== "m3" || (() => {
    const m2 = unit.find((x) => x.id === u.bergantung[0]);
    return selK(m2, v).selesai.length === m2.ulangan + 1;
  })();
  const tuntas = (u, v) => selK(u, v).selesai.length === u.ulangan + 1;

  async function jalankanSel(u) {
    const urutan = [];
    if (p.urutan === "bergilir") {
      for (let nomor = 0; nomor <= u.ulangan; nomor++) for (const v of R.urutanVarian(nomor)) urutan.push([v, nomor]);
    } else {
      for (const v of R.VARIAN) for (let nomor = 0; nomor <= u.ulangan; nomor++) urutan.push([v, nomor]);
    }
    const perlu = R.VARIAN.some((v) => !tuntas(u, v) && boleh(u, v));
    if (perlu) {
      log(`== sel ${u.id} (${u.ulangan} ulangan + pemanasan; ` +
        `${R.VARIAN.map((v) => `V${v} ${selK(u, v).selesai.length}`).join(", ")} sudah) ==`);
    }
    for (const [v, nomor] of perlu ? urutan : []) {
      if (!boleh(u, v) || selK(u, v).selesai.includes(nomor)) continue;
      // Pemanasan tambahan bila sel latensi dilanjutkan di sesi lain (RP2; rancangan checkpoint)
      const kunci = `${u.id}:${v}`;
      if (u.latensi && nomor > 0 && selK(u, v).selesai.length > 0 && !pemanasanSesi.has(kunci)) {
        pemanasanSesi.add(kunci);
        if (!(await ulanganAman(u, v, 0, "pemanasan-ulang"))) return;
      }
      pemanasanSesi.add(kunci);
      if (!(await ulanganAman(u, v, nomor, nomor === 0 ? "pertama" : null))) return;
      if (cekHenti()) return;
    }
    // M3: penerima M2 yang masih aktif sesudah 31 ulangan (ulangan M2 dibuang atau pemanasan tambahan) ikut dicabut
    if (u.jenis === "m3") {
      for (const v of R.VARIAN) {
        if (!tuntas(u, v)) continue;
        const ks = kv(v);
        for (const [penerima, z] of Object.entries(ks.izin[u.pasien] ?? {})) {
          if (!z.aktif || !/^m2:|^pengganti-m3/.test(z.asal)) continue;
          const ok = await langkahAman(`pembersihan M3 Varian ${v}`, async () => {
            if (!kv(v).izin[u.pasien]?.[penerima]?.aktif) return; // sudah dicabut lewat pemulihan
            await transaksi({ varian: v, sel: "persiapan", nomor: "", akun: u.pasien, fungsi: "cabutIzin", ke: penerima,
              tujuan: "pembersihan-m3" }, (terkirim) => K.cabutIzin(konteks(v), { pasien: u.pasien, penerima, gasLimit: R.GAS.m3(v),
              catat: log, terkirim }), { kfrag: false });
            log(`pembersihan M3 Varian ${v}: ${penerima} dicabut (persiapan)`);
          });
          if (!ok) return;
        }
      }
    }
  }

  // =================================================================================================================
  let alasanAkhir = null;
  try {
    for (const u of unit) {
      if (cekHenti()) break;
      if (u.jenis === "persiapan") { await persiapanAman(u.varian); continue; }
      if (p.bagian === "gas" && u.latensi) continue;
      if (p.uji.SEL_UJI && !p.uji.SEL_UJI.split(",").includes(u.id)) continue;
      await jalankanSel(u);
    }
    const sisa = unit.filter((u) => u.jenis !== "persiapan" && R.VARIAN.some((v) => !tuntas(u, v)));
    alasanAkhir = henti.alasan ?? (sisa.length ? `bagian ${p.bagian} selesai; sisa ${sisa.length} sel` : "rencana selesai");
  } catch (e) {
    alasanAkhir = `galat: ${e.message}`;
    throw e;
  } finally {
    jaga.hentikan();
    try { await matikanProxy(); } catch (e) { out.log(`gagal mematikan proxy: ${e.message}`); }
    catatanSesi.selesai = sekarang();
    catatanSesi.alasan = alasanAkhir;
    keadaan.simpan();
    out.log("=== ringkasan sesi ===");
    for (const u of unit.filter((x) => x.jenis !== "persiapan")) {
      out.log(`  ${u.id.padEnd(14)} ${R.VARIAN.map((v) => `V${v} ${String(selK(u, v).selesai.length).padStart(2)}/${u.ulangan + 1}` +
        `${selK(u, v).dibuang ? ` (dibuang ${selK(u, v).dibuang})` : ""}`).join("  ")}`);
    }
    out.log(`transaksi sesi ini ${bersama.terkirim}; terpakai ${eth(bersama.anggaran.terpakai)} dari ${eth(bersama.anggaran.batas)} ` +
      `SepoliaETH; tertunda ${tertundaSesi}; lama ${((Date.now() - mulaiSesi) / 3600_000).toFixed(2)} jam`);
    out.log(`akhir sesi ${sesi}: ${alasanAkhir}`);
  }
}

main().then(() => { process.exitCode = process.exitCode ?? 0; }, (e) => {
  akhiriSesi(e);
  const t = sensor(util.inspect(e)).split("\n").slice(0, 6).join("\n");
  console.error(t);
  if (logGalat) logGalat(`GALAT: ${t}`);
  process.exitCode = 1;
});
