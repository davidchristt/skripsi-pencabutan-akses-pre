// Skrip pengukuran ulang D7 di Sepolia (K40 keputusan pertama dan keenam; rincian UD1–UD13, Catatan Pengerjaan Tahap 6
// bagian 13). Disalin dari ukur6.js (kode data resmi sesi 2–7, commit 9415395). Fungsi klien jalur pemberian izin
// (klien6.js) dan modul yang dipakainya tidak diubah; yang berubah hanya pengatur urutan, penjaga, label, peserta, dan
// folder hasil (K40 "Kode yang diukur"). Empat mode, masing-masing proses terpisah (K40 "Sesi"; UD3, UD12):
//   node pengukuran/ukurD7.js persiapan  pemeriksaan awal, perkiraan biaya (≤ 0,0022 SepoliaETH), pendanaan dari
//                                         Account 1 dengan konfirmasi ketik (UD2), kunci publik 31 penerima baru dan
//                                         pasien baru, lalu 100 berkas pasien baru di Varian 1–2. Tanpa sel terukur.
//   node pengukuran/ukurD7.js ukur       satu sesi pengukuran bernomor baru (8): KONEKSI diketik, daftar periksa K40,
//                                         RTT ≤ 50 ms, perkiraan biaya, kalibrasi, lalu 12 sel M2/D7 bergilir
//                                         antartingkat dan antarvarian (UD5) dengan penjaga dan pemeriksa per baris
//                                         (UD9–UD10). Data resmi dari sesi ini hanya D7 (K40 "Lingkup").
//   node pengukuran/ukurD7.js penutup    kalibrasi penutup pengukuran ulang (K40 "Peserta"; K39 nomor 6): 1 wei dari
//                                         Account 1 ke alamat kalibrasi yang belum pernah dipakai, harus 204.600 gas.
//                                         Ditolak sebelum rencana 12 sel lengkap, kecuali RENCANA_DILEPAS=1, yang hanya
//                                         dipakai atas keputusan chat utama untuk sesi yang berhenti.
//   node pengukuran/ukurD7.js kembali    sesudah penutup: sisa saldo 35 akun yang terlibat dikirim ke Account 1 sesudah
//                                         ketikan "KEMBALIKAN <jumlah akun>" (K39 nomor 5), seperti pascaUkur6.js.
//   node pengukuran/ukurD7.js periksa-skema  hanya membaca: skema daya aktif dan pergantian skema di log System 60
//                                         menit terakhir (K40 tambahan versi 58). Tanpa .env, jaringan, dan keadaan.
// Skrip menolak jalan bila lingkungan jendela masih memuat pengaturan skrip lain (TUNGGU, BAGIAN, KONEKSI, …): buka
// jendela cmd baru. TUNGGU=tanda-terima dan BACA=berurutan dikunci, sama dengan data resmi (UD6).
// Berhenti seperti ukur6.js (berkas BERHENTI, Ctrl+C, lebih dari tiga transaksi tertunda, galat fatal, RT13), ditambah
// penjaga UD9–UD10: sesi berhenti sesudah baris yang memicunya, dan tidak ada baris yang dibuang (K40).
// Keluaran: results/pengukuran/sepolia-d7/ (keluaran6.js). results/pengukuran/sepolia/ hanya dibaca (K40 "Data lama").
// Pengaturan berakhiran _UJI hanya untuk uji sandbox dan ditolak bila SEPOLIA_RPC_URL bukan simpul lokal.
// Prasyarat: klien-umbral menyala (persiapan, ukur); IPFS menyala (persiapan); port 8601 kosong (ukur). Rahasia tidak
// pernah dicetak.
// Jalankan dari folder blockchain.
const fs = require("fs");
const path = require("path");
const util = require("util");
const crypto = require("crypto");
const readline = require("readline");
const { spawn, execFileSync } = require("child_process");
const { performance } = require("perf_hooks");
const { ethers } = require("ethers");
const s6 = require("./sepolia6");
const s46 = require("../skenario/sepolia46");
const akun = require("./akun");
const R = require("./rencana6");
const K = require("./klien6");
const L = require("../skenario/layananVarian3");
const { bukaKeluaran, bacaCsv, Keadaan } = require("./keluaran6");

const AKAR_REPO = path.join(__dirname, "..", "..");
const FOLDER_KONTRAK = path.join(__dirname, "..");
const FOLDER_PROXY = path.join(AKAR_REPO, "proxy");
const KONFIGURASI_PROXY = path.join(FOLDER_PROXY, "konfigurasi", "sepolia.json");
const FOLDER_UJI = path.join(AKAR_REPO, "testdata", "pengukuran");
const JALUR_DIPERIKSA = ["blockchain/pengukuran", "blockchain/skenario/layananVarian3.js", "blockchain/skenario/sepolia46.js",
  "blockchain/contracts", "blockchain/package.json", "blockchain/package-lock.json", "shared", "proxy/layanan.py",
  "proxy/rantai.py", "proxy/penyimpanan.py", "proxy/requirements.txt", "klien-umbral", "testdata/pengukuran",
  // masukan yang hanya dibaca: data resmi sesi 1–7 dan keadaan pasca harus sama dengan commit (K40 "Data lama")
  "results/pengukuran/sepolia", "results/tahap6/pasca-pengukuran"];
const { BIAYA, eth, gw, pendek } = s6;
const MAKS = BIAYA.ukur.maks;
const BATAS_JEDA_MS = 10_000; // jeda penanda denyut di dalam selang latensi; lebih dari ini ulangan dibuang
const BATAS_TERTUNDA_SESI = 3; // lebih dari tiga transaksi tertunda dalam satu sesi: berhenti (RP8)
const BATAS_GAGAL_BERUNTUN = 6; // RT13: galat sementara beruntun keenam menghentikan sesi
const JEDA_ULANG_MS = [5_000, 30_000, 120_000, 300_000, 600_000]; // RT13: jeda sebelum dicoba lagi, ± 17,6 menit
const GAS_KALIBRASI = 300_000n; // batas gas kiriman kalibrasi dan pendanaan; ke akun baru terpakai harus 204.600 (K39 nomor 6)
const GAS_KIRIM_LAMA = 21_000n; // kiriman ke akun yang sudah ada (pendanaan ulang dan pengembalian)
const BATAS_PINDAI_BLOK = 900; // pencarian transaksi menurut nonce saat pemulihan (± 3 jam blok)
// K40 keputusan pertama dan rincian UD1–UD13
const SESI_UKUR_PERTAMA = 8;
const MODE = ["persiapan", "ukur", "penutup", "kembali", "periksa-skema"];
const AWALAN_SESI = { persiapan: "P", penutup: "T", kembali: "K" }; // label sesi selain sesi pengukuran bernomor // sesi 1–7 adalah data resmi; sesi pengukuran ulang memakai nomor baru (K40 "Sesi")
const BATAS_KERAS_D7 = ethers.parseEther("0.0033"); // seluruh pengukuran ulang, biaya gas saja (K40; K39 nomor 7)
const BATAS_PERKIRAAN = ethers.parseEther("0.0022"); // perkiraan di atas ini: berhenti dan lapor sebelum transaksi (K40)
const BATAS_RTT_MS = 50; // median RTT awal sesi; di atas ini sesi tidak dimulai (K40 "Sebelum mulai")
const BATAS_BACA_MS = 100; // rpc_ms/rpc; tiga baris berturut-turut di atas ini menghentikan sesi (K40 penjaga)
const BARIS_BERTURUT = 3;
const EFEK_NOL = 107_920; // gas yang lebih murah per bungkusan berakhiran 0x00 di Sepolia (K38 pertama; Laporan 3.3)
const LONGGAR_M2 = 300; // UD10: rentang resmi M2 sesudah koreksi nol, ± 300 gas
const RENTANG_M5 = [2, 20]; // UD10: ms; tiga baris Varian 3 berturut-turut di luar rentang ini menghentikan sesi
const CADANGAN_ULANGAN = 2n; // dana untuk ulangan yang dibuang lalu diganti (K39 nomor 12), per sel dan varian
const GAS_HARAP = { kirimBaru: 204_600n, kirimLama: 21_000n, kalibrasi: 204_600n }; // perkiraan biaya (K40)

// Peserta baru (UD1): diturunkan dari BENIH_TAHAP6 pada indeks sesudah 39 peserta akun.js (0–38)
const PERAN_D7 = [
  ...Array.from({ length: 31 }, (_, j) => ({ i: 39 + j, nama: `penerima-d7-${String(j + 1).padStart(2, "0")}`,
    tugas: "penerima baru pengukuran ulang D7, dipakai bersama keempat pasien (K39 nomor 4)" })),
  { i: 70, nama: "pasien-d7-n100", tugas: "pasien M2/D7 n=100 Varian 1–2 (K40: Account 1 memegang 233 berkas)" },
];
const PENERIMA_D7 = PERAN_D7.filter((x) => x.nama.startsWith("penerima-d7-")).map((x) => x.nama);
const PASIEN_LAMA = ["pasien-m2-n1", "pasien-m2-n10", "pasien-m2-n50"];
/** Pasien sel ke-i (0–3) di varian v (UD1): tiga pasien M2 resmi; n100 pasien baru di Varian 1–2 dan Account 1 di Varian 3. */
const pasienDari = (i, v) => (i < 3 ? PASIEN_LAMA[i] : (v === "3" ? "account1" : "pasien-d7-n100"));
const TERLIBAT = ["account1", ...PASIEN_LAMA, ...PERAN_D7.map((x) => x.nama)]; // akun yang dapat mengirim transaksi
// Pengaturan skrip lain yang tidak boleh terbawa dari jendela lama (UD6)
const SISA_LAMA = ["TUNGGU", "BAGIAN", "BACA", "CALON_D6", "URUTAN", "KONEKSI", "PERIKSA_SAJA", "SESI_JAM", "BATAS_DILEPAS",
  "SEL_UJI"];
// Daftar periksa K40 "Sebelum mulai" (2), dijawab peneliti sebelum transaksi pertama sesi pengukuran (UD7)
const DAFTAR_PERIKSA = [
  "laptop tercolok listrik",
  "sleep pada kondisi tercolok \"Never\"",
  "mode daya sama dengan sesi 1–7: Legion Quiet Mode (K40 tambahan versi 58)",
  "layar tidak mati selama tercolok (Never)",
  "hemat daya adaptor jaringan dimatikan",
  "Windows Update dijeda",
  "sinkronisasi awan dijeda (Google Drive, OneDrive, dan sejenisnya)",
  "pembaruan aplikasi lain dijeda",
  "tidak ada pekerjaan lain di laptop selama sesi, termasuk audit dan Sistem A",
];

// Mode daya (K40 tambahan versi 58): skema Windows yang aktif sepanjang sesi 1–7
const SKEMA_SESI = { guid: "16edbccd-dee9-4ec4-ace5-2f0b5f2a8975", nama: "Legion Quiet Mode" };

class GalatFatal extends Error { constructor(m) { super(m); this.name = "GalatFatal"; } }
let sensor = (t) => String(t); // diganti penyensor Tahap 6 sesudah .env dibaca
let logGalat = null; // log sesi, untuk galat yang menghentikan skrip
let akhiriSesi = () => {}; // menutup catatan sesi di keadaan.json bila skrip berhenti karena galat

const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const ribuan = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const ms1 = (x) => x.toFixed(1).replace(".", ",");
const ms3 = (x) => x.toFixed(3);
const sekarang = () => new Date().toISOString();
const sha256 = (teks) => crypto.createHash("sha256").update(teks).digest("hex");
/** Pesan galat beserta pesan simpul RPC di dalamnya (ethers: error.error, info.error). */
const pesanGalat = (e) => `${e.shortMessage ?? e.message}${e.error?.message ? ` (${e.error.message})` : ""}` +
  `${e.info?.error?.message ? ` (${e.info.error.message})` : ""}`;
/** Bita bukan nol pada pengodean ABI uint256 (32 bita) sebuah nomor berkas. */
const bitaBukanNol = (id) => ethers.getBytes(ethers.toBeHex(BigInt(id), 32)).filter((b) => b !== 0).length;

// ---------------------------------------------------------------------------------------------------------------
// Pengaturan
function bacaPengaturan(argv, env) {
  const mode = argv[2];
  if (!MODE.includes(mode)) throw new Error(`pemakaian: node pengukuran/ukurD7.js ${MODE.join("|")}`);
  const sisa = SISA_LAMA.filter((n) => env[n] !== undefined);
  if (sisa.length) {
    throw new Error(`jendela ini masih memuat pengaturan skrip lain (${sisa.join(", ")}); tutup jendela, buka jendela cmd ` +
      "baru, lalu jalankan lagi (K40 \"Sesi\"; UD6)");
  }
  const dilepas = (env.RENCANA_DILEPAS ?? "").trim();
  if (dilepas && (mode !== "penutup" || dilepas !== "1")) {
    throw new Error("RENCANA_DILEPAS hanya untuk mode penutup dengan nilai 1, atas keputusan chat utama");
  }
  const p = { mode, tunggu: "tanda-terima", baca: "berurutan", dilepas: dilepas === "1", uji: {} };
  for (const n of ["ULANGAN_UJI", "TINGKAT_N_UJI", "SELANG_TANYA_UJI_MS", "BATAS_TUNDA_UJI_MS", "FOLDER_HASIL_UJI",
    "FOLDER_RESMI_UJI", "KEADAAN_PASCA_UJI", "JEDA_ULANG_UJI_MS", "BATAS_RTT_UJI_MS", "BATAS_BACA_UJI_MS", "RENTANG_M5_UJI", "SKEMA_DAYA_UJI"]) {
    if (env[n]) p.uji[n] = env[n].trim();
  }
  return p;
}

/**
 * Skema daya Windows yang aktif (powercfg /getactivescheme). Di sandbox (bukan Windows) hanya lewat SKEMA_DAYA_UJI.
 * Mengembalikan { guid, nama, teks } atau null bila tidak tersedia.
 */
function bacaSkemaDaya(uji) {
  const teks = uji.SKEMA_DAYA_UJI ?? (process.platform === "win32"
    ? execFileSync("powercfg", ["/getactivescheme"], { encoding: "utf8", windowsHide: true }).trim() : null);
  if (teks === null) return null;
  const m = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*\(([^)]*)\)/i.exec(teks);
  return { guid: m ? m[1].toLowerCase() : null, nama: m ? m[2].trim() : null, teks };
}

/** Pergantian skema daya yang tercatat di log System sejak `sejakMs` (Event ID 12, K40 tambahan versi 58). */
function pergantianSkema(sejakMs) {
  if (process.platform !== "win32") return null;
  const detik = Math.ceil((Date.now() - sejakMs) / 1000) + 60;
  const perintah = `$m = @(Get-WinEvent -FilterHashtable @{LogName='System'; Id=12; StartTime=(Get-Date).AddSeconds(-${detik})} ` +
    "-ErrorAction SilentlyContinue | Where-Object { $_.Message -match 'scheme' }); " +
    "$m | ForEach-Object { $_.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss') + ' ' + ($_.Message -replace '\\s+', ' ') }";
  const keluaran = execFileSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", perintah],
    { encoding: "utf8", windowsHide: true, timeout: 60_000 });
  return keluaran.split(/\r?\n/).map((b) => b.trim()).filter(Boolean);
}

/** Pertanyaan di jendela cmd; Ctrl+C selama bertanya diteruskan ke penangan Ctrl+C skrip. */
function buatPenanya() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.on("SIGINT", () => (process.listenerCount("SIGINT") ? process.emit("SIGINT") : process.exit(130)));
  const antre = [];
  let tunggu = null;
  rl.on("line", (b) => (tunggu ? (tunggu(b.trim()), (tunggu = null)) : antre.push(b.trim())));
  return {
    tanya(teks) {
      process.stdout.write(teks);
      if (antre.length) { const j = antre.shift(); process.stdout.write(`${j}\n`); return Promise.resolve(j); }
      return new Promise((r) => { tunggu = r; });
    },
    tutup() { rl.close(); },
  };
}

/** Peserta baru (UD1), diturunkan seperti akun.turunkan: dompet m/44'/60'/0'/0/i, kunci ECIES m/44'/60'/1'/0/i (K18). */
function turunkanD7(benih) {
  const entropi = ethers.getBytes(benih);
  if (entropi.length !== 32) throw new Error("BENIH_TAHAP6 harus 32 bita");
  const cabang = (jalur) => ethers.HDNodeWallet.fromMnemonic(ethers.Mnemonic.fromEntropy(entropi), jalur);
  const d = cabang(akun.JALUR.dompet);
  const e = cabang(akun.JALUR.ecies);
  return PERAN_D7.map((x) => {
    const k = e.deriveChild(x.i);
    return { ...x, dompet: d.deriveChild(x.i), ecies: { kunciPrivat: k.privateKey,
      kunciPublik: ethers.SigningKey.computePublicKey(k.privateKey, true) } };
  });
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

/** Biaya gas yang sudah terpakai menurut berkas transaksi folder pengukuran ulang (persiapan dan sesi; K40 batas sendiri). */
function terpakaiD7(folder) {
  const hasil = { biaya: 0n, nilaiKalibrasi: 0n, jumlah: 0, hash: new Set() };
  const daftar = fs.existsSync(folder) ? fs.readdirSync(folder).filter((n) => /^transaksi_sesi(?:[0-9]+|[PTK][0-9]+)\.csv$/.test(n)).sort() : [];
  for (const n of daftar) {
    for (const r of bacaCsv(path.join(folder, n))) {
      const h = r.hash.toLowerCase();
      if (hasil.hash.has(h)) continue;
      hasil.hash.add(h);
      hasil.biaya += BigInt(r.biaya_wei);
      if (r.fungsi === "kalibrasi" && r.status === "1") hasil.nilaiKalibrasi += BigInt(r.nilai_wei);
      hasil.jumlah += 1;
    }
  }
  return hasil;
}

/**
 * Nilai pembanding per sel dari data resmi sesi 1–7 (UD10): D5, rpc, rpc_proxy (harus tunggal), dan rentang M2 sesudah
 * koreksi nol. `tingkat`: jumlah berkas per sel. Mengembalikan { sel: { "v:n": … }, berkas: { nama: sha256 } }.
 */
function susunRujukan(folderResmi, tingkat) {
  const sel = {};
  const berkas = {};
  const nilai = (c, kunci) => c.split(";").map((x) => x.split("=")).find(([k]) => k === kunci)?.[1];
  for (const v of R.VARIAN) {
    const nama = path.join(folderResmi, `varian${v}.csv`);
    berkas[`varian${v}.csv`] = sha256(fs.readFileSync(nama));
    const baris = bacaCsv(nama);
    for (const n of tingkat) {
      const di = baris.filter((r) => nilai(r.catatan, "sel") === `m2:n${n}` && Number(r.jumlah_berkas_pasien) === n);
      const m2 = di.filter((r) => r.kode_metrik === "M2").map((r) => Number(r.nilai) + EFEK_NOL * Number(nilai(r.catatan, "nol") ?? 0));
      const d5 = new Set(di.filter((r) => r.kode_metrik === "D5").map((r) => Number(r.nilai)));
      const d7 = di.filter((r) => r.kode_metrik === "D7");
      const rpc = new Set(d7.map((r) => Number(nilai(r.catatan, "rpc"))));
      const rpcProxy = new Set(d7.map((r) => nilai(r.catatan, "rpc_proxy") ?? null).map((x) => (x === null ? null : Number(x))));
      if (!m2.length || d5.size !== 1 || rpc.size !== 1 || rpcProxy.size !== 1) {
        throw new Error(`data resmi sel m2:n${n} Varian ${v} tidak lengkap atau tidak tunggal (M2 ${m2.length} baris, D5 ` +
          `${[...d5]}, rpc ${[...rpc]}, rpc_proxy ${[...rpcProxy]})`);
      }
      const min = Math.min(...m2);
      const maks = Math.max(...m2);
      if (maks - min > 5_000) throw new Error(`rentang M2 resmi sel m2:n${n} Varian ${v} ${maks - min} gas; efek nol tidak cocok`);
      sel[`${v}:${n}`] = { d5: [...d5][0], rpc: [...rpc][0], rpcProxy: [...rpcProxy][0], m2Min: min, m2Maks: maks,
        m2Rata: Math.round(m2.reduce((a, b) => a + b, 0) / m2.length), baris: m2.length };
    }
  }
  return { sel, berkas };
}

// ---------------------------------------------------------------------------------------------------------------
async function main() {
  const p = bacaPengaturan(process.argv, process.env);
  if (p.mode === "periksa-skema") {
    const sk = bacaSkemaDaya(p.uji);
    console.log(sk ? `skema daya aktif: ${sk.guid} (${sk.nama})` +
      (sk.guid === SKEMA_SESI.guid ? ", sama dengan sesi 1–7" : `, BUKAN ${SKEMA_SESI.nama} (K40 tambahan versi 58)`)
      : "skema daya tidak dapat dibaca");
    const g = pergantianSkema(Date.now() - 60 * 60 * 1000);
    console.log(g === null ? "pergantian skema: log System tidak tersedia (bukan Windows)"
      : `pergantian skema daya 60 menit terakhir: ${g.length}${g.length ? `\n  ${g.join("\n  ")}` : ""}`);
    return;
  }
  const { benih, peserta: lama } = s6.muatPeserta();
  const baru = turunkanD7(benih);
  const peserta = [...lama, ...baru];
  const semua = peserta.map((x) => x.dompet.address.toLowerCase());
  if (new Set(semua).size !== semua.length) throw new Error("ada alamat peserta ganda");
  const ujiHardhat = s6.alamatUjiHardhat();
  if (semua.some((a) => ujiHardhat.has(a))) throw new Error("alamat peserta sama dengan akun uji Hardhat (K18); berhenti");
  sensor = s6.buatSensor(process.env, peserta);
  const url = (process.env.SEPOLIA_RPC_URL ?? "").trim();
  if (!url) throw new Error("SEPOLIA_RPC_URL tidak ada di blockchain/.env");
  const lokal = ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
  if (Object.keys(p.uji).length && !lokal) throw new Error(`pengaturan uji (${Object.keys(p.uji).join(", ")}) hanya untuk simpul lokal`);
  const FOLDER = p.uji.FOLDER_HASIL_UJI ? path.resolve(p.uji.FOLDER_HASIL_UJI) : path.join(AKAR_REPO, "results", "pengukuran", "sepolia-d7");
  const RESMI = p.uji.FOLDER_RESMI_UJI ? path.resolve(p.uji.FOLDER_RESMI_UJI) : path.join(AKAR_REPO, "results", "pengukuran", "sepolia");
  const PASCA = p.uji.KEADAAN_PASCA_UJI ? path.resolve(p.uji.KEADAAN_PASCA_UJI)
    : path.join(AKAR_REPO, "results", "tahap6", "pasca-pengukuran", "keadaan.json");
  if (path.resolve(FOLDER) === path.resolve(RESMI)) throw new Error("folder hasil tidak boleh sama dengan folder data resmi (K40)");
  const BERHENTI = path.join(FOLDER, "BERHENTI");
  const selangTanyaMs = p.uji.SELANG_TANYA_UJI_MS ? Number(p.uji.SELANG_TANYA_UJI_MS) : undefined;
  const batasTundaMs = p.uji.BATAS_TUNDA_UJI_MS ? Number(p.uji.BATAS_TUNDA_UJI_MS) : s6.BATAS_TUNDA_MS;
  const batasRtt = p.uji.BATAS_RTT_UJI_MS ? Number(p.uji.BATAS_RTT_UJI_MS) : BATAS_RTT_MS;
  const batasBaca = p.uji.BATAS_BACA_UJI_MS ? Number(p.uji.BATAS_BACA_UJI_MS) : BATAS_BACA_MS;
  const rentangM5 = p.uji.RENTANG_M5_UJI ? p.uji.RENTANG_M5_UJI.split(",").map(Number) : RENTANG_M5;
  const ULANGAN = p.uji.ULANGAN_UJI ? Number(p.uji.ULANGAN_UJI) : R.ULANGAN;
  const TINGKAT = p.uji.TINGKAT_N_UJI ? p.uji.TINGKAT_N_UJI.split(",").map(Number) : R.TINGKAT_N;
  if (TINGKAT.length !== 4) throw new Error("tingkat jumlah berkas harus empat");
  const SEL = TINGKAT.map((n, i) => ({ id: `d7:n${n}`, jenis: "m2", n, i, ulangan: ULANGAN, latensi: true }));

  // Keadaan pengukuran ulang: folder sendiri; dibuat dari keadaan data resmi (kontrak, kunci, izin, berkas) pada jalan pertama
  fs.mkdirSync(FOLDER, { recursive: true });
  const keadaan = new Keadaan(path.join(FOLDER, "keadaan.json"));
  if (!keadaan.ada) {
    const teksResmi = fs.readFileSync(path.join(RESMI, "keadaan.json"), "utf8");
    const r = JSON.parse(teksResmi);
    const teksPasca = fs.existsSync(PASCA) ? fs.readFileSync(PASCA, "utf8") : null;
    const pasca = teksPasca ? JSON.parse(teksPasca) : null;
    const varian = JSON.parse(JSON.stringify(r.varian));
    for (const v of R.VARIAN) varian[v].persiapanD7 = false;
    keadaan.baru({ versi: 1, jaringan: "sepolia", tujuan: "pengukuran ulang D7 (K40)", dibuat: sekarang(),
      asal: { keadaanResmi: sha256(teksResmi), keadaanPasca: teksPasca ? sha256(teksPasca) : null },
      sesi: [], dasar: null, nonce: {}, kalibrasiBerikut: Math.max(r.kalibrasiBerikut ?? 0, pasca?.kalibrasiBerikut ?? 0),
      kalibrasi: [], pendanaan: {}, proxyPid: null, urutIzin: r.urutIzin ?? 0, berjalan: null, ulangan: null, varian,
      sel: {}, rujukan: null, penutup: null, kembali: { akun: {} } });
  }
  const K6 = keadaan.isi;
  K6.penutup ??= null;
  K6.kembali ??= { akun: {} };
  if (K6.penutup && (p.mode === "persiapan" || p.mode === "ukur")) {
    throw new Error(`pengukuran ulang sudah ditutup (kalibrasi penutup ${K6.penutup.sesi}, blok ${K6.penutup.blok}); mode ${p.mode} ditolak`);
  }
  if (K6.penutup && p.mode === "penutup") {
    throw new Error(`pengukuran ulang sudah ditutup (kalibrasi penutup ${K6.penutup.sesi}, blok ${K6.penutup.blok}); tidak ada transaksi`);
  }
  if (!K6.penutup && p.mode === "kembali") {
    throw new Error("kalibrasi penutup pengukuran ulang belum ada; jalankan mode penutup lebih dahulu (K39 nomor 5 dan 6)");
  }
  /** Jumlah ulangan rencana (12 sel × pemanasan dan ulangan 1–30) yang belum selesai. */
  const sisaRencana = () => SEL.reduce((a, u) => a + R.VARIAN.reduce((b, v) => {
    const sk = K6.sel[u.id]?.[v]?.selesai ?? [];
    let n = 0;
    for (let nomor = 0; nomor <= u.ulangan; nomor++) if (!sk.includes(nomor)) n += 1;
    return b + n;
  }, 0), 0);

  if (p.mode === "penutup" && !K6.penutup && sisaRencana() && !p.dilepas) {
    throw new Error(`rencana 12 sel belum lengkap (${sisaRencana()} ulangan tersisa); penutup ditolak. Bila chat utama memutuskan ` +
      "menutup sesi yang berhenti, jalankan dengan RENCANA_DILEPAS=1");
  }
  if (K6.penutup && K6.penutup.gas !== Number(s6.GAS_AKUN_BARU)) {
    throw new Error(`kalibrasi penutup ${K6.penutup.sesi} terpakai ${K6.penutup.gas} gas, bukan ${s6.GAS_AKUN_BARU}; berhenti dan lapor (K39 nomor 6)`);
  }

  // KONEKSI diketik dan daftar periksa (UD6–UD7); persiapan juga mencatat koneksinya sebagai label
  const penanya = buatPenanya();
  const koneksi = await penanya.tanya("Ketik koneksi internet sesi ini (utama = koneksi rumah utama; lain = selain itu): ");
  if (!["utama", "lain"].includes(koneksi)) { penanya.tutup(); throw new Error(`koneksi "${koneksi}" tidak dikenal; ketik utama atau lain`); }
  if (p.mode === "ukur" && koneksi !== "utama") {
    penanya.tutup();
    throw new Error("pengukuran ulang D7 hanya pada koneksi utama di rumah (K40 \"Sesi\"); sesi tidak dimulai");
  }
  const jawaban = [];
  if (p.mode === "ukur") {
    for (const [i, b] of DAFTAR_PERIKSA.entries()) {
      const j = await penanya.tanya(`Periksa ${i + 1}/${DAFTAR_PERIKSA.length}: ${b}. Sudah? Ketik ya: `);
      if (j.toLowerCase() !== "ya") {
        penanya.tutup();
        throw new Error(`daftar periksa butir ${i + 1} (${b}) tidak dijawab "ya"; sesi tidak dimulai (K40 "Sebelum mulai")`);
      }
      jawaban.push(b);
    }
  }
  if (p.mode === "ukur" || p.mode === "penutup") penanya.tutup();

  // Mode daya (K40 tambahan versi 58): diperiksa sebelum sesi dicatat; selain Legion Quiet Mode, sesi tidak dimulai
  let skemaDaya = null;
  if (p.mode === "ukur") {
    skemaDaya = bacaSkemaDaya(p.uji);
    if (!skemaDaya) {
      throw new Error("skema daya tidak dapat dibaca (powercfg); sesi tidak dimulai (K40 tambahan versi 58)");
    }
    if (skemaDaya.guid !== SKEMA_SESI.guid) {
      throw new Error(`skema daya aktif ${skemaDaya.guid ?? "?"} (${skemaDaya.nama ?? skemaDaya.teks}), bukan ${SKEMA_SESI.nama} ` +
        `${SKEMA_SESI.guid}; pindahkan ke ${SKEMA_SESI.nama} (Fn+Q), lalu jalankan lagi. Sesi tidak dimulai (K40 tambahan versi 58)`);
    }
  }

  const urutanSesi = K6.sesi.filter((s) => s.mode === p.mode).length + 1;
  const sesi = p.mode === "ukur" ? SESI_UKUR_PERTAMA + urutanSesi - 1 : `${AWALAN_SESI[p.mode]}${urutanSesi}`;
  const namaSesi = p.mode === "ukur" ? `sesi ${sesi}` : `${p.mode} ${sesi}`;
  const out = await bukaKeluaran({ folder: FOLDER, sesi, koneksi, sensor });
  logGalat = (t) => { try { fs.appendFileSync(out.berkas.log, `${sensor(t)}\n`); } catch {} };
  const catatanSesi = { k: sesi, mode: p.mode, mulai: sekarang(), selesai: null, alasan: null,
    pengaturan: { tunggu: p.tunggu, baca: p.baca, koneksi, dilepas: p.dilepas || undefined,
      uji: Object.keys(p.uji).length ? p.uji : undefined },
    daftarPeriksa: jawaban.length ? jawaban : undefined, skemaDaya: skemaDaya ? { guid: skemaDaya.guid, nama: skemaDaya.nama } : undefined };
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

  // Berhenti: Ctrl+C, BERHENTI, tertunda, penjaga UD9–UD10
  const henti = { alasan: null };
  let proxyPid = null;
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
      out.log("Ctrl+C: skrip berhenti sesudah langkah yang sedang berjalan (Ctrl+C sekali lagi: berhenti segera)");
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
    else if (tertundaSesi > BATAS_TERTUNDA_SESI) henti.alasan = `lebih dari ${BATAS_TERTUNDA_SESI} transaksi tertunda dalam sesi ini`;
    if (henti.alasan) log(`berhenti: ${henti.alasan}`);
    return !!henti.alasan;
  };

  log(`=== Pengukuran ulang D7 Sepolia (K40), ${namaSesi} — ` +
    `${catatanSesi.mulai} ===`);
  log(`pengaturan: KONEKSI=${koneksi} (diketik) TUNGGU=${p.tunggu} BACA=${p.baca} (dikunci, UD6); folder ` +
    `${path.relative(AKAR_REPO, FOLDER) || FOLDER}${p.dilepas ? "; RENCANA_DILEPAS=1 (keputusan chat utama)" : ""}` +
    `${Object.keys(p.uji).length ? `; UJI SANDBOX ${JSON.stringify(p.uji)}` : ""}`);
  if (jawaban.length) log(`daftar periksa K40 dijawab "ya": ${jawaban.map((b, i) => `(${i + 1}) ${b}`).join("; ")}`);
  if (skemaDaya) log(`skema daya aktif: ${skemaDaya.guid} (${skemaDaya.nama}), sama dengan sesi 1–7 (K40 tambahan versi 58)`);
  if (fs.existsSync(BERHENTI)) {
    fs.rmSync(BERHENTI);
    log("berkas BERHENTI dari sesi sebelumnya dihapus");
  }

  // ---- Pemeriksaan awal (tanpa transaksi) ----
  const commit = s6.periksaCommit(AKAR_REPO, JALUR_DIPERIKSA);
  log(`commit ${commit}`);
  const isiBerkas = p.mode === "persiapan" ? muatBerkasUji() : null;
  if (isiBerkas) log(`berkas pengukuran K30: ${R.UKURAN.map((u) => u.berkas).join(", ")} cocok dengan SHA256SUMS.txt`);
  const artefak = Object.fromEntries(R.VARIAN.map((v) => [v, muatArtefak(R.NAMA_KONTRAK[v])]));
  log("artefak ketiga kontrak cocok dengan sumber yang di-commit (build-info; solc 0.8.24, shanghai, optimizer 200)");
  const penyedia = s6.buatPenyedia();
  const penyediaUkur = new K.PenyediaTerhitung(url, Number(s6.CHAIN_ID));
  await s6.periksaJaringan(penyedia);
  if (p.mode === "persiapan") {
    const ipfs = await s46.periksaIpfs();
    log(`IPFS: objek uji ${ipfs.bita} bita kembali utuh`);
  }
  if (p.mode === "persiapan" || p.mode === "ukur") {
    const ku = await L.periksaKlien();
    log(`klien-umbral menyala: python ${ku.versi?.python}, umbral ${ku.versi?.umbral}`);
  }
  if (p.mode === "ukur") {
    const envProxy = await L.periksaEnvProxy();
    if (envProxy.chainId !== s6.CHAIN_ID) throw new Error(`proxy/.env menjawab chainId ${envProxy.chainId}, bukan Sepolia`);
    log(`proxy/.env terbaca kode proxy dan menjawab chainId ${envProxy.chainId}`);
  }

  // Peserta
  const P = Object.fromEntries(peserta.map((x) => [x.nama, x]));
  const alamat = (nama) => P[nama].dompet.address;
  const hashTercatat = new Set();
  let konteksTx = {};
  const bersama = {
    anggaran: { batas: BATAS_KERAS_D7, terpakai: 0n },
    catatan: { push: (c) => { hashTercatat.add(c.hash.toLowerCase()); out.transaksi(c, konteksTx); } },
    antarmuka: null, catat: log, terkirim: 0,
  };
  const pintu = Object.fromEntries(peserta.map((x) => [x.nama, new s6.PintuTahap6({ dompet: x.dompet, provider: penyedia,
    nama: x.nama, bersama, konfirmasi: 0, batasTundaMs, selangTanyaMs })]));

  const nonceRantai = async (nama) => {
    const [a, b] = await Promise.all(["latest", "pending"].map((t) => penyedia.send("eth_getTransactionCount", [alamat(nama), t])));
    return { latest: Number(BigInt(a)), pending: Number(BigInt(b)) };
  };

  // ---- Pemulihan transaksi dan ulangan yang terputus ----
  const kv = (v) => K6.varian[v];
  const kontrakDari = {};
  const kontrak = (v, ukur = false) => {
    const kk = kv(v).kontrak;
    if (!kk) throw new Error(`kontrak Varian ${v} tidak ada di keadaan data resmi`);
    const kunci = `${v}:${ukur}`;
    if (!kontrakDari[kunci]) kontrakDari[kunci] = new ethers.Contract(kk.alamat, artefak[v].abi, ukur ? penyediaUkur : penyedia);
    return kontrakDari[kunci];
  };

  /** Efek transaksi yang sudah masuk blok terhadap keadaan (dari tanda terimanya). */
  function terapkan(b, r, tambahan = {}) {
    const ks = b.varian ? kv(b.varian) : null;
    switch (b.fungsi) {
      case "pendanaan":
        K6.pendanaan[b.ke] = { hash: r.hash, gas: Number(r.gasUsed), nilai: String(b.nilai), blok: r.blockNumber, sesi };
        break;
      case "daftarkanKunciPublik": ks.kunci[b.akun] = true; break;
      case "daftarBerkas": {
        const ev = r.logs.map((l) => { try { return kontrak(b.varian).interface.parseLog(l); } catch { return null; } })
          .find((e) => e?.name === "BerkasDidaftarkan");
        const id = String(ev.args.idBerkas);
        (ks.berkas[b.akun] ??= []).push({ id, asal: b.tujuan, versi: 1 });
        break;
      }
      case "berikanIzin":
        (ks.izin[b.akun] ??= {})[b.ke] = { aktif: true, asal: b.tujuan, kfrag: false, urut: ++K6.urutIzin, ...tambahan };
        break;
      case "kalibrasi":
        K6.kalibrasi.push({ sesi: b.sesi ?? sesi, peran: b.peran ?? "pembuka", indeks: b.indeks, hash: r.hash,
          gas: Number(r.gasUsed), blok: r.blockNumber });
        K6.kalibrasiBerikut = b.indeks + 1;
        if (b.peran === "penutup") {
          K6.penutup = { sesi: b.sesi ?? sesi, indeks: b.indeks, hash: r.hash, blok: r.blockNumber, gas: Number(r.gasUsed),
            waktu: sekarang() };
        }
        break;
      case "pengembalian":
        K6.kembali.akun[b.akun] = { sesi: b.sesi ?? sesi, hash: r.hash, blok: r.blockNumber, nilai: b.nilai,
          gas: Number(r.gasUsed), biaya: String(r.gasUsed * r.gasPrice) };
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
          if (!b.efekDiterapkan) { terapkan(b, r); b.efekDiterapkan = true; }
          log(`  efek ${b.fungsi} dicatat ke keadaan`);
        } else if (asli) {
          throw new GalatFatal(`transaksi ${hash} masuk blok tetapi gagal (status ${r.status}); berhenti dan lapor`);
        }
        if (K6.ulangan && asli) K6.ulangan.hash = hash;
        if (K6.ulangan && !asli) Object.assign(K6.ulangan, { terkirim: b.hash ?? null, pembatalan: hash });
      } else if (K6.ulangan && b.hash) {
        K6.ulangan.terkirim = b.hash;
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
    if (!fs.existsSync(KONFIGURASI_PROXY) || fs.readFileSync(KONFIGURASI_PROXY, "utf8").replace(/\r\n/g, "\n") !== teks) {
      throw new GalatFatal("proxy/konfigurasi/sepolia.json berbeda dengan kontrak pengukuran; tidak ditulis ulang (K40: kontrak tetap sama)");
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
  let tp = terpakaiD7(FOLDER);
  bersama.anggaran.terpakai = tp.biaya;
  for (const h of tp.hash) hashTercatat.add(h);
  if (K6.berjalan || K6.ulangan) await pulihkan("terputus");
  for (const nama of TERLIBAT) {
    const n = await nonceRantai(nama);
    if (n.pending !== n.latest) throw new GalatFatal(`${nama} memiliki transaksi tertunda (nonce ${n.latest}/${n.pending}); berhenti dan lapor`);
    if (K6.nonce[nama] === undefined) K6.nonce[nama] = n.latest;
    if (K6.nonce[nama] !== n.latest) {
      throw new GalatFatal(`${nama}: nonce di rantai ${n.latest}, tercatat ${K6.nonce[nama]}; ada transaksi di luar skrip, berhenti dan lapor`);
    }
  }
  keadaan.simpan();
  log(`nonce ${TERLIBAT.length} akun pengukuran ulang cocok dengan keadaan; tidak ada transaksi tertunda (Account 1 nonce ${K6.nonce.account1})`);

  // Kontrak pengukuran sama dengan data resmi (K40; K24), lalu berkas setiap pasien (K23; UD1)
  for (const v of R.VARIAN) {
    const kode = await s6.ulangi("kode kontrak", async () => { const c = await penyedia.getCode(kv(v).kontrak.alamat); return c === "0x" ? null : c; });
    if (ethers.keccak256(kode) !== ethers.keccak256(artefak[v].deployedBytecode)) {
      throw new GalatFatal(`kode di ${kv(v).kontrak.alamat} berbeda dengan hasil kompilasi ${R.NAMA_KONTRAK[v]}`);
    }
  }
  const idsRantai = {};
  for (const v of R.VARIAN) {
    for (const [i, n] of TINGKAT.entries()) {
      const pasien = pasienDari(i, v);
      const ids = [...(await kontrak(v).daftarBerkasPasien(alamat(pasien)))].map(String);
      const tercatat = (kv(v).berkas[pasien] ?? []).map((f) => f.id);
      if (ids.join(",") !== tercatat.join(",")) {
        throw new GalatFatal(`berkas ${pasien} di Varian ${v}: rantai ${ids.length}, tercatat ${tercatat.length}; berhenti dan lapor`);
      }
      if (pasien !== "pasien-d7-n100" && ids.length !== n) {
        throw new GalatFatal(`${pasien} memegang ${ids.length} berkas di Varian ${v}, bukan ${n} (K23; UD1); berhenti dan lapor`);
      }
      idsRantai[`${v}:${pasien}`] = ids;
    }
  }
  log(`kontrak pengukuran sama dengan data resmi; berkas pasien: ${R.VARIAN.map((v) => `V${v} ` +
    TINGKAT.map((n, i) => `${pasienDari(i, v)} ${idsRantai[`${v}:${pasienDari(i, v)}`].length}`).join(", ")).join("; ")}`);

  // Saldo akun yang terlibat pada satu blok dicocokkan dengan catatan: dasar − biaya tercatat − nilai kalibrasi
  tp = terpakaiD7(FOLDER);
  bersama.anggaran.terpakai = tp.biaya;
  const blokSaldo = await penyedia.getBlockNumber();
  const saldo = {};
  for (const nama of TERLIBAT) saldo[nama] = await s6.ulangi(`saldo ${nama}`, () => penyedia.getBalance(alamat(nama), blokSaldo));
  const jumlahSaldo = Object.values(saldo).reduce((a, b) => a + b, 0n);
  if (!K6.dasar) {
    if (tp.jumlah > 0) throw new GalatFatal("keadaan tanpa saldo dasar padahal sudah ada transaksi; berhenti dan lapor");
    for (const nama of PERAN_D7.map((x) => x.nama)) {
      const n = K6.nonce[nama];
      if (n !== 0 || saldo[nama] !== 0n) throw new GalatFatal(`${nama} bukan akun baru (nonce ${n}, saldo ${saldo[nama]}); berhenti dan lapor`);
    }
    K6.dasar = { blok: blokSaldo, jumlahSaldo: jumlahSaldo.toString(), waktu: sekarang() };
    keadaan.simpan();
    log(`saldo dasar ${TERLIBAT.length} akun dicatat: ${eth(jumlahSaldo)} SepoliaETH pada blok ${blokSaldo}; ` +
      `${PERAN_D7.length} akun baru belum pernah bertransaksi`);
  } else {
    const harap = BigInt(K6.dasar.jumlahSaldo) - tp.biaya - tp.nilaiKalibrasi;
    if (harap !== jumlahSaldo) {
      throw new GalatFatal(`jumlah saldo ${TERLIBAT.length} akun ${jumlahSaldo} wei, seharusnya ${harap} (dasar − biaya tercatat − nilai ` +
        `kalibrasi); selisih ${jumlahSaldo - harap} wei; berhenti dan lapor`);
    }
    log(`saldo ${TERLIBAT.length} akun cocok dengan catatan: dasar ${eth(BigInt(K6.dasar.jumlahSaldo))} − biaya ${eth(tp.biaya)} − ` +
      `kalibrasi ${tp.nilaiKalibrasi} wei = ${eth(jumlahSaldo)} (blok ${blokSaldo})`);
  }

  // Pembanding data resmi (UD10), disusun sekali. Geser M2 (K40 tambahan versi 57): pemeriksa menghitungnya per baris dari
  // calldata sebenarnya (periksaBaris). Di sini hanya bita bukan nol nomor berkas resmi Account 1 n100 Varian 1–2 dan
  // perkiraan geser untuk rencana biaya.
  if (!K6.rujukan) {
    K6.rujukan = { ...susunRujukan(RESMI, TINGKAT), waktu: sekarang() };
    keadaan.simpan();
  }
  const nBaru = TINGKAT[3];
  for (const v of ["1", "2"]) {
    const r = K6.rujukan.sel[`${v}:${nBaru}`];
    if (r.bukanNolResmi === undefined) {
      const resmi = (kv(v).berkas.account1 ?? []).filter((f) => f.asal === `m2:n${nBaru}`).map((f) => f.id);
      if (resmi.length !== nBaru) throw new GalatFatal(`nomor berkas resmi Account 1 n${nBaru} Varian ${v} tidak lengkap`);
      r.bukanNolResmi = resmi.reduce((a, id) => a + bitaBukanNol(id), 0);
      keadaan.simpan();
    }
    const ids = idsRantai[`${v}:pasien-d7-n100`];
    r.geserRencana = ids.length === nBaru ? 12 * (ids.reduce((a, id) => a + bitaBukanNol(id), 0) - r.bukanNolResmi) : 12 * nBaru;
    log(`geser M2 n${nBaru} Varian ${v} (pasien-d7-n100): bita bukan nol nomor berkas resmi Account 1 ${r.bukanNolResmi}; ` +
      `perkiraan geser ${r.geserRencana} gas ${ids.length === nBaru ? "dari nomor berkas di rantai" : "(berkas belum lengkap)"}, ` +
      "hanya untuk rencana biaya; pemeriksa memakai calldata sebenarnya per baris (K40 tambahan versi 57)");
  }
  log(`pembanding data resmi (UD10): ${Object.entries(K6.rujukan.sel).map(([k, r]) => `V${k.replace(":", " n")} D5 ${r.d5} rpc ${r.rpc}` +
    `${r.rpcProxy === null ? "" : `/${r.rpcProxy}`} M2 ${ribuan(r.m2Min)}–${ribuan(r.m2Maks)}`).join("; ")}`);

  // ---- Rencana sisa dan perkiraan biaya (K40: di atas 0,0022 berhenti dan lapor sebelum transaksi pertama) ----
  const rencana = { batas: {}, harap: [] }; // batas: nama → [batas gas …] (saldo); harap: [gas …] (biaya)
  const tambah = (nama, batas, harap, kali = 1n) => {
    for (let i = 0n; i < kali; i++) { (rencana.batas[nama] ??= []).push(batas); if (harap !== null) rencana.harap.push(harap); }
  };
  const nPasienBaru = TINGKAT[3];
  for (const v of R.VARIAN) {
    const ks = kv(v);
    for (const x of PENERIMA_D7) if (!ks.kunci[x]) tambah(x, R.GAS.kunci(v), R.GAS_SIM[v].kunci);
    if (v !== "3") {
      if (!ks.kunci["pasien-d7-n100"]) tambah("pasien-d7-n100", R.GAS.kunci(v), R.GAS_SIM[v].kunci);
      const ada = (ks.berkas["pasien-d7-n100"] ?? []).length;
      tambah("pasien-d7-n100", R.GAS.d1(v, 0), R.GAS_SIM[v].d1(0n) + R.SLOT_BARU, BigInt(nPasienBaru - ada));
    }
    for (const u of SEL) {
      const pasien = pasienDari(u.i, v);
      const selesai = K6.sel[u.id]?.[v]?.selesai.length ?? 0;
      const sisa = BigInt(u.ulangan + 1 - selesai);
      const r = K6.rujukan.sel[`${v}:${u.n}`];
      tambah(pasien, R.GAS.m2(v, u.n), BigInt(Math.round((r.m2Min + r.m2Maks) / 2) + (r.geserRencana ?? 0)), sisa);
      tambah(pasien, R.GAS.m2(v, u.n), null, CADANGAN_ULANGAN); // dana cadangan saja, bukan perkiraan biaya
    }
  }
  const belumDidanai = TERLIBAT.filter((n) => n !== "account1" && !K6.pendanaan[n]);
  for (const nama of belumDidanai) rencana.harap.push(PERAN_D7.some((x) => x.nama === nama) ? GAS_HARAP.kirimBaru : GAS_HARAP.kirimLama);
  if (!K6.sesi.some((s) => s.mode === "ukur" && s.kalibrasi)) rencana.harap.push(GAS_HARAP.kalibrasi); // pembuka sesi 8
  if (!K6.penutup) rencana.harap.push(GAS_HARAP.kalibrasi); // penutup (K39 nomor 6)
  for (const n of TERLIBAT) if (n !== "account1" && !K6.kembali.akun[n]) rencana.harap.push(GAS_HARAP.kirimLama); // pengembalian
  const blokHarga = await penyedia.getBlock("latest");
  const harga = blokHarga.baseFeePerGas + BIAYA.ukur.tip;
  const gasSisa = rencana.harap.reduce((a, b) => a + b, 0n);
  const perkiraan = tp.biaya + gasSisa * harga;
  catatanSesi.perkiraan = { terpakai: tp.biaya.toString(), gasSisa: gasSisa.toString(), harga: harga.toString(), jumlah: perkiraan.toString() };
  log(`perkiraan biaya pengukuran ulang: terpakai ${eth(tp.biaya)} + sisa ${ribuan(gasSisa)} gas × ${gw(harga)} gwei = ` +
    `${eth(perkiraan)} SepoliaETH (berhenti bila di atas ${eth(BATAS_PERKIRAAN)}; batas keras ${eth(BATAS_KERAS_D7)})`);
  if (perkiraan > BATAS_PERKIRAAN && (p.mode === "persiapan" || p.mode === "ukur")) {
    throw new GalatFatal(`perkiraan biaya ${eth(perkiraan)} di atas ${eth(BATAS_PERKIRAAN)} SepoliaETH; berhenti dan lapor (K40)`);
  }
  if (perkiraan > BATAS_PERKIRAAN) {
    log(`PERINGATAN: perkiraan di atas ${eth(BATAS_PERKIRAAN)}; penutup dan pengembalian tetap boleh, batas keras tetap berlaku`);
  }

  // Saldo terhadap rencana: setiap akun wajib mampu membayar transaksi terbesarnya pada maxFeePerGas
  const terbesar = (nama) => (rencana.batas[nama] ?? []).reduce((a, b) => (b > a ? b : a), 0n);
  const jumlahRencana = (nama) => (rencana.batas[nama] ?? []).reduce((a, b) => a + b, 0n) * MAKS;

  // =================================================================================================================
  // PERSIAPAN (UD2–UD3): pendanaan, kunci publik, berkas pasien baru
  const tunggProxy = 1; // tunggu tanda terima, lalu satu blok sebelum POST /kfrag (RP4, sama dengan data resmi)
  const pernah = (v, pasien) => Object.keys(kv(v).izin[pasien] ?? {});

  let disetujui = null; // nama akun yang pendanaannya sudah dikonfirmasi peneliti (tidak ditanya ulang sesudah galat)
  async function pendanaan() {
    const daftar = [];
    for (const nama of TERLIBAT.filter((n) => n !== "account1")) {
      if (K6.pendanaan[nama]) continue;
      const kurang = jumlahRencana(nama) - saldo[nama];
      if (kurang > 0n) daftar.push({ nama, nilai: kurang, baru: PERAN_D7.some((x) => x.nama === nama) });
    }
    if (!daftar.length) { log("pendanaan: tidak ada akun yang perlu didanai"); return; }
    const total = daftar.reduce((a, d) => a + d.nilai, 0n);
    log(`rencana pendanaan dari Account 1 (UD2): ${daftar.length} kiriman, nilai ${eth(total)} SepoliaETH ` +
      `(${daftar.filter((d) => d.baru).length} ke akun baru, ${daftar.filter((d) => !d.baru).length} ke pasien lama); dihitung pada ` +
      `maxFeePerGas ${gw(MAKS)} gwei, sisanya dikembalikan sesudah pengukuran ulang (K39 nomor 5)`);
    for (const d of daftar) log(`  ${d.nama} ${pendek(alamat(d.nama))} ${eth(d.nilai)}${d.baru ? " (akun baru)" : ""}`);
    if (saldo.account1 < total + GAS_KALIBRASI * MAKS * BigInt(daftar.length)) {
      throw new GalatFatal(`saldo Account 1 ${eth(saldo.account1)} tidak cukup untuk pendanaan ${eth(total)}; berhenti dan lapor`);
    }
    if (!disetujui || daftar.some((d) => !disetujui.has(d.nama))) {
      const frasa = `DANAI ${daftar.length}`;
      const j = await penanya.tanya(`Ketik "${frasa}" untuk mengirim ${daftar.length} kiriman, ${eth(total)} SepoliaETH: `);
      if (j !== frasa) { henti.alasan = "pendanaan tidak dikonfirmasi"; log(`pendanaan tidak dikonfirmasi (jawaban "${j}")`); return; }
      log(`pendanaan dikonfirmasi peneliti ("${frasa}")`);
      disetujui = new Set(daftar.map((d) => d.nama));
    }
    for (const d of daftar) {
      if (cekHenti()) return;
      const { receipt } = await transaksi({ akun: "account1", fungsi: "pendanaan", ke: d.nama, nilai: d.nilai, sel: "persiapan" },
        async (terkirim) => {
          const pt = pintu.account1;
          const kiriman = await pt.kirim({ to: alamat(d.nama), value: d.nilai, data: "0x", gasLimit: GAS_KALIBRASI },
            { fungsi: "pendanaan", ke: d.nama });
          await terkirim(kiriman);
          return pt.tunggu(kiriman);
        });
      const harap = d.baru ? s6.GAS_AKUN_BARU : GAS_KIRIM_LAMA;
      if (receipt.gasUsed !== harap) {
        throw new GalatFatal(`pendanaan ${d.nama}: gas ${receipt.gasUsed}, bukan ${harap}; berhenti dan lapor (K39 nomor 6)`);
      }
    }
    log(`pendanaan selesai: ${daftar.length} kiriman; ${daftar.filter((d) => d.baru).length} kiriman ke akun baru masing-masing ` +
      `${s6.GAS_AKUN_BARU} gas (K39 nomor 6)`);
  }

  async function persiapanVarian(v) {
    const ks = kv(v);
    if (ks.persiapanD7) return;
    log(`== persiapan Varian ${v} (${R.NAMA_KONTRAK[v]}) ==`);
    const meta = (x) => ({ varian: v, sel: "persiapan", nomor: "", ...x });
    const kt = kontrak(v);
    // Kunci publik 31 penerima baru (Varian 3: kunci Umbral dari klien-umbral) dan pasien baru (Varian 1–2)
    for (const nama of [...PENERIMA_D7, ...(v !== "3" ? ["pasien-d7-n100"] : [])]) {
      if (ks.kunci[nama]) continue;
      if (cekHenti()) return;
      const harap = v === "3" ? (await L.klien("/kunci", { pemilik: alamat(nama) })).kunciPublik : P[nama].ecies.kunciPublik;
      const ada = await kt.kunciPublik(alamat(nama));
      if (ada !== "0x") {
        if (ada.toLowerCase() !== harap.toLowerCase()) throw new GalatFatal(`kunci publik ${nama} di kontrak berbeda`);
        ks.kunci[nama] = true;
        continue;
      }
      await transaksi(meta({ akun: nama, fungsi: "daftarkanKunciPublik", tujuan: "kunci" }), async (terkirim) => {
        const pt = pintu[nama];
        const kiriman = await pt.kirim({ to: ks.kontrak.alamat, data: kt.interface.encodeFunctionData("daftarkanKunciPublik", [harap]),
          gasLimit: R.GAS.kunci(v) }, { fungsi: "daftarkanKunciPublik" });
        await terkirim(kiriman);
        return pt.tunggu(kiriman);
      });
    }
    keadaan.simpan();
    log(`kunci publik ${PENERIMA_D7.length} penerima baru${v !== "3" ? " dan pasien-d7-n100" : ""} terdaftar di Varian ${v}`);
    // Berkas pasien baru n100 (Varian 1–2): n berkas 10 KB, pasien tanpa penerima (K23; UD1)
    if (v !== "3") {
      const k = konteks(v);
      const pasien = "pasien-d7-n100";
      for (let nomor = (ks.berkas[pasien] ?? []).length + 1; nomor <= nPasienBaru; nomor++) {
        if (cekHenti()) return;
        const h = await transaksi(meta({ akun: pasien, fungsi: "daftarBerkas", tujuan: `d7:n${nPasienBaru}` }), (terkirim) =>
          K.daftarBerkas(k, { pasien, isi: isiBerkas["10KB"], calon: pernah(v, pasien), gasLimit: R.GAS.d1(v, 0), terkirim }));
        if (h.jumlahAktif !== 0) throw new GalatFatal(`${pasien}: penerima aktif ${h.jumlahAktif}, seharusnya 0`);
        out.persiapan({ varian: v, kode: "D1", nomor, nilai: h.gas, alamatKontrak: ks.kontrak.alamat, ukuranBerkas: 10_240,
          jumlahPenerima: 0, jumlahBerkasPasien: ks.berkas[pasien].length - 1,
          catatan: { tujuan: `d7:n${nPasienBaru}`, pasien, tx: h.receipt.hash, nol: h.nol, ukur_ulang: "d7" } });
      }
      const ids = [...(await kontrak(v).daftarBerkasPasien(alamat(pasien)))].map(String);
      if (ids.length !== nPasienBaru || ids.join(",") !== ks.berkas[pasien].map((f) => f.id).join(",")) {
        throw new GalatFatal(`${pasien} di Varian ${v}: berkas di rantai ${ids.length}, bukan ${nPasienBaru}; berhenti dan lapor`);
      }
    }
    ks.persiapanD7 = true;
    keadaan.simpan();
    log(`persiapan Varian ${v} selesai${v !== "3" ? `: pasien-d7-n100 memegang ${ks.berkas["pasien-d7-n100"].length} berkas` : ""}`);
  }

  // =================================================================================================================
  // SESI PENGUKURAN (UD5, UD8–UD12)
  const selK = (u, v) => ((K6.sel[u.id] ??= {})[v] ??= { selesai: [], dibuang: 0, pemanasanUlang: 0, baris429: 0, lambat: 0 });
  const pemanasanSesi = new Set();
  const baris = (u, v, kode, nomor, nilai, isi) => out.ukur({ varian: v, kode, nomor, nilai, alamatKontrak: kv(v).kontrak.alamat,
    ...isi, catatan: { sel: u.id, ...isi.catatan } });
  const jejak = (s) => ({ rpc: s.rpc, rpc_ms: ms3(s.rpcMs), kirim_ms: s.kirimMs === null ? null : ms3(s.kirimMs),
    rpc_429: s.rpc429 || null, jeda_ms: s.jeda >= 2000 ? s.jeda : null });
  /** Calon penerima baru bagi pasien di kontrak v: 31 penerima baru, lalu pasien lain berkunci di kontrak itu (cadangan). */
  const calonD7 = (v, pasien) => [...PENERIMA_D7, ...peserta.map((x) => x.nama)
    .filter((n) => !n.startsWith("penerima-") && n !== pasien)].filter((n) => kv(v).kunci[n]);

  // Penjaga waktu per pembacaan (K40) dan pemeriksa D5/rpc/M2/M5 (UD10) atas setiap baris; tidak ada baris yang dibuang.
  // rpc_proxy baris pemanasan tidak menghentikan sesi: panggilan /kfrag pertama sesudah proxy menyala menambah satu
  // pembacaan (eth_chainId belum tersimpan di penyedia proxy; uji sandbox 29 November). Selisihnya dicatat di log.
  const jagaBaris = { lambat: 0, m5: 0 };
  /**
   * Geser M2 satu baris (K40 tambahan versi 57): 12 gas × selisih bita bukan nol nomor berkas di calldata sebenarnya
   * (data transaksi tertanda, terikat ke tanda terima lewat hash) terhadap nomor berkas resmi Account 1 n100; hanya
   * pasien-d7-n100 Varian 1–2, sel lain null (geser 0).
   */
  function geserBaris(u, v, h) {
    if (pasienDari(u.i, v) !== "pasien-d7-n100") return null;
    const kiriman = h.ukur.hasil.kiriman;
    if (kiriman.hash.toLowerCase() !== h.receipt.hash.toLowerCase()) {
      throw new GalatFatal(`[${u.id} V${v}] hash kiriman ${kiriman.hash} berbeda dengan tanda terima ${h.receipt.hash}; berhenti dan lapor`);
    }
    const tx = kontrak(v).interface.parseTransaction({ data: kiriman.isi.data });
    const ids = tx?.name === "berikanIzin" ? tx.args[2] : null;
    if (!ids || ids.length !== u.n) throw new GalatFatal(`[${u.id} V${v}] calldata berikanIzin tidak memuat ${u.n} nomor berkas`);
    const bukanNol = ids.reduce((a, id) => a + bitaBukanNol(id), 0);
    const r = K6.rujukan.sel[`${v}:${u.n}`];
    return { geser: 12 * (bukanNol - r.bukanNolResmi), bukanNol, resmi: r.bukanNolResmi };
  }

  /** Penjaga UD9 dan pemeriksa UD10 untuk satu baris yang sudah ditulis; mengembalikan nilai untuk log ulangan. */
  function periksaBaris(u, v, nomor, kondisi, h) {
    const catatan = [];
    const perBaca = h.d7.rpc > 0 ? h.d7.rpcMs / h.d7.rpc : 0;
    jagaBaris.lambat = perBaca >= batasBaca ? jagaBaris.lambat + 1 : 0;
    if (perBaca >= batasBaca) selK(u, v).lambat += 1;
    const r = K6.rujukan.sel[`${v}:${u.n}`];
    const salah = [];
    if (h.d5 !== r.d5) salah.push(`D5 ${h.d5}, data resmi ${r.d5}`);
    if (h.d7.rpc !== r.rpc) salah.push(`rpc ${h.d7.rpc}, data resmi ${r.rpc}`);
    if ((h.rpcProxy ?? null) !== r.rpcProxy) {
      const teks = `rpc_proxy ${h.rpcProxy ?? "-"}, data resmi ${r.rpcProxy ?? "-"}`;
      if (kondisi === "pertama" || kondisi === "pemanasan-ulang") catatan.push(`  catatan [${u.id} V${v} #${nomor}] pemanasan: ${teks}; tidak menghentikan sesi`);
      else salah.push(teks);
    }
    const g = geserBaris(u, v, h);
    const geser = g ? g.geser : 0;
    const residu = Number(h.gas) + EFEK_NOL * Number(h.nol ?? 0);
    const bawah = r.m2Min + geser - LONGGAR_M2;
    const atas = r.m2Maks + geser + LONGGAR_M2;
    if (residu < bawah || residu > atas) {
      salah.push(`M2 sesudah koreksi nol ${ribuan(residu)} di luar ${ribuan(bawah)}–${ribuan(atas)}${g ? ` (geser ${geser})` : ""}`);
    }
    if (v === "3") jagaBaris.m5 = h.m5 < rentangM5[0] || h.m5 > rentangM5[1] ? jagaBaris.m5 + 1 : 0;
    let alasan = null;
    if (salah.length) alasan = `pemeriksa UD10 [${u.id} V${v} #${nomor}]: ${salah.join("; ")}`;
    else if (jagaBaris.lambat >= BARIS_BERTURUT) alasan = `penjaga waktu per pembacaan: ${BARIS_BERTURUT} baris berturut-turut ≥ ${batasBaca} ms`;
    else if (jagaBaris.m5 >= BARIS_BERTURUT) alasan = `pemeriksa M5: ${BARIS_BERTURUT} baris Varian 3 berturut-turut di luar ${rentangM5.join("–")} ms`;
    let berhenti = null;
    if (alasan && !henti.alasan) {
      henti.alasan = alasan;
      catatanSesi.penjaga = alasan;
      berhenti = `BERHENTI (${alasan}); sesi berhenti sesudah baris ini, tidak ada baris yang dibuang (K40); lapor ke chat utama`;
    }
    return { perBaca, g, catatan, berhenti };
  }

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
    const pasien = pasienDari(u.i, v);
    const penerima = calonD7(v, pasien).find((x) => !ks.izin[pasien]?.[x]);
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
    const ulang = { ukur_ulang: "d7" };
    baris(u, v, "M2", nomor, h.gas, { ...isi, catatan: { ...kond, pasien, penerima, tx: h.receipt.hash, nol: h.nol, ...ulang } });
    baris(u, v, "D5", nomor, h.d5, { ...isi, catatan: { ...kond, penerima, ...h.ops, ...ulang } });
    baris(u, v, "D7", nomor, ms3(h.d7.ms), { ...isi, catatan: { ...kond, penerima, ...jejak(h.d7), rpc_proxy: h.rpcProxy ?? null,
      percobaan_kfrag: h.percobaanKfrag ?? null, k23_versi: diperiksa, ...ulang } });
    if (v === "3") baris(u, v, "M5", nomor, ms3(h.m5), { ...isi, catatan: { ...kond, penerima, ...ulang } });
    if (h.d7.rpc429) selK(u, v).baris429 += 1;
    const { perBaca, g, catatan, berhenti } = periksaBaris(u, v, nomor, kondisi, h);
    log(`${label} M2 ${ribuan(h.gas)} gas ke ${penerima}${g ? ` (geser ${g.geser}: bita bukan nol nomor berkas ${g.bukanNol}, ` +
      `resmi ${g.resmi})` : ""}; D7 ${ms1(h.d7.ms)} ms (rpc ${h.d7.rpc}, ${ms1(h.d7.rpcMs)} ms; ` +
      `per baca ${ms1(perBaca)} ms${h.d7.rpc429 ? `; 429 ${h.d7.rpc429}` : ""}); D5 ${h.d5}; K23 ${diperiksa} versi cocok` +
      `${v === "3" ? `; M5 ${ms1(h.m5)} ms` : ""}`);
    for (const c of catatan) log(c);
    if (berhenti) log(berhenti);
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
  /** Galat yang tidak fatal: dicatat, transaksi tertunda dibatalkan (K31), dipulihkan, lalu dicoba lagi (RT13). */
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
  /** Satu langkah dengan penanganan galat yang sama (RT13); diulang sampai berhasil, galat fatal, atau berhenti. */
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

  /** Kalibrasi (K39 nomor 6): 1 wei dari Account 1 ke alamat m/44'/60'/2'/0/k yang belum pernah dipakai; 204.600 gas. */
  async function kalibrasi(peran) {
    let k = K6.kalibrasiBerikut;
    for (;;) {
      const a = akun.alamatKalibrasi(benih, k);
      const [n, s] = await Promise.all([penyedia.getTransactionCount(a, "latest"), penyedia.getBalance(a)]);
      if (n === 0 && s === 0n) break;
      log(`alamat kalibrasi ${k} sudah pernah dipakai (nonce ${n}, saldo ${s}); dilewati`);
      k += 1;
    }
    const tujuan = akun.alamatKalibrasi(benih, k);
    const { receipt } = await transaksi({ akun: "account1", fungsi: "kalibrasi", peran, sesi, ke: `kalibrasi-${k}`, indeks: k,
      sel: "kalibrasi" }, async (terkirim) => {
      const pt = pintu.account1;
      const kiriman = await pt.kirim({ to: tujuan, value: 1n, data: "0x", gasLimit: GAS_KALIBRASI },
        { fungsi: "kalibrasi", ke: `kalibrasi-${k}` });
      await terkirim(kiriman);
      return pt.tunggu(kiriman);
    });
    if (receipt.gasUsed !== s6.GAS_AKUN_BARU) {
      throw new GalatFatal(`kalibrasi ${peran} ${p.mode === "ukur" ? `sesi ${sesi}` : sesi}: gas ${receipt.gasUsed}, bukan ${s6.GAS_AKUN_BARU}; berhenti dan lapor (K39 nomor 6)`);
    }
    catatanSesi.kalibrasi = { peran, indeks: k, hash: receipt.hash };
    keadaan.simpan();
    log(`kalibrasi ${peran} ${p.mode === "ukur" ? `sesi ${sesi}` : sesi} sesuai: kiriman ke alamat kalibrasi ${k} (${pendek(tujuan)}) terpakai ${receipt.gasUsed} gas`);
  }

  // Pengembalian (K39 nomor 5), sama dengan pascaUkur6.js mode kembali; akun: 35 akun yang terlibat selain Account 1
  async function modeKembali() {
    const a1 = alamat("account1");
    const blok = await penyedia.getBlockNumber();
    const rencanaKembali = [];
    let debu = 0;
    for (const nama of TERLIBAT.filter((n) => n !== "account1")) {
      const a = alamat(nama);
      const [saldoA, kode] = await Promise.all([penyedia.getBalance(a, blok), penyedia.getCode(a)]);
      if (kode !== "0x") throw new GalatFatal(`${nama} berkode; berhenti dan lapor`);
      const perkiraanGas = BigInt(await penyedia.send("eth_estimateGas", [{ from: a, to: a1, value: "0x1" }]));
      const gas = (perkiraanGas * 11n + 9n) / 10n; // perkiraan × 1,1
      const ket = K6.kembali.akun[nama];
      if (ket || saldoA <= gas * MAKS) {
        debu += 1;
        log(`  ${nama.padEnd(16)} ${pendek(a)}  saldo ${eth(saldoA)}; lewati (${ket ? `sudah dikembalikan ${ket.sesi}` : "sisa tidak cukup untuk satu kiriman"})`);
        continue;
      }
      rencanaKembali.push({ nama, saldo: saldoA, gas, nilai: saldoA - gas * MAKS });
      log(`  ${nama.padEnd(16)} ${pendek(a)}  saldo ${eth(saldoA)}; batas gas ${gas} (perkiraan ${perkiraanGas}); ` +
        `dikembalikan ${eth(saldoA - gas * MAKS)}`);
    }
    if (!rencanaKembali.length) {
      log(`tidak ada saldo yang perlu dikembalikan (${debu} akun dilewati)`);
      return "tidak ada pengembalian";
    }
    const jumlahNilai = rencanaKembali.reduce((a, r) => a + r.nilai, 0n);
    log(`rencana: ${rencanaKembali.length} akun ke Account 1 ${pendek(a1)}, jumlah ${eth(jumlahNilai)} SepoliaETH (blok ${blok}); ` +
      `${debu} dilewati; tip ${gw(BIAYA.ukur.tip)} gwei, maxFeePerGas ${gw(MAKS)} gwei; sisa tiap akun = batas gas × maxFeePerGas ` +
      "− biaya nyata (tidak dapat dikembalikan tanpa biaya baru)");
    const kata = `KEMBALIKAN ${rencanaKembali.length}`;
    const jawab = await penanya.tanya(`Ketik ${kata} lalu Enter untuk mengirim ${rencanaKembali.length} kiriman (selain itu: batal): `);
    penanya.tutup();
    if ((jawab ?? "").trim() !== kata) {
      log("dibatalkan; tidak ada transaksi dikirim");
      return "dibatalkan";
    }
    log(`konfirmasi "${kata}" diterima ${sekarang()}`);
    const awal1 = await penyedia.getBalance(a1, blok);
    let jumlah = 0n;
    let biaya = 0n;
    let sisaDebu = 0n;
    for (const [j, rr] of rencanaKembali.entries()) {
      if (cekHenti()) break;
      const ok = await langkahAman(`pengembalian ${rr.nama}`, async () => {
        if (K6.kembali.akun[rr.nama]) return;
        const a = alamat(rr.nama);
        const saldoA = await penyedia.getBalance(a);
        const nilai = saldoA - rr.gas * MAKS;
        if (nilai <= 0n) throw new GalatFatal(`${rr.nama}: saldo ${saldoA} tidak cukup untuk kiriman; berhenti dan lapor`);
        const { receipt: r } = await transaksi({ akun: rr.nama, fungsi: "pengembalian", sesi, ke: "account1", sel: "pengembalian",
          nomor: j + 1, nilai: String(nilai) }, async (terkirim) => {
          const pt = pintu[rr.nama];
          const kiriman = await pt.kirim({ to: a1, value: nilai, data: "0x", gasLimit: rr.gas }, { fungsi: "pengembalian", ke: "account1" });
          await terkirim(kiriman);
          return pt.tunggu(kiriman);
        });
        const [s0, s1, sx] = await Promise.all([r.blockNumber - 1, r.blockNumber, r.blockNumber].map((bk, i) =>
          s6.ulangi("saldo", () => penyedia.getBalance(i < 2 ? a1 : a, bk))));
        const fee = r.gasUsed * r.gasPrice;
        if (s1 - s0 !== nilai) throw new GalatFatal(`Account 1 bertambah ${s1 - s0} wei di blok ${r.blockNumber}, bukan ${nilai}; berhenti dan lapor`);
        if (sx !== saldoA - nilai - fee) throw new GalatFatal(`saldo ${rr.nama} sesudah kiriman ${sx}, bukan ${saldoA - nilai - fee}; berhenti dan lapor`);
        jumlah += nilai;
        biaya += fee;
        sisaDebu += sx;
        log(`  ${j + 1}/${rencanaKembali.length} ${rr.nama}: dikembalikan ${eth(nilai)} SepoliaETH; gas ${r.gasUsed}; biaya ${eth(fee)}; ` +
          `sisa ${sx} wei (blok ${r.blockNumber})`);
      });
      if (!ok) break;
    }
    const akhir1 = await penyedia.getBalance(a1);
    log(`pengembalian sesi ini: ${eth(jumlah)} SepoliaETH, biaya gas ${eth(biaya)}, sisa di akun turunan ${eth(sisaDebu)}; ` +
      `Account 1 ${eth(awal1)} → ${eth(akhir1)} (selisih ${eth(akhir1 - awal1)})`);
    const belum = rencanaKembali.filter((r) => !K6.kembali.akun[r.nama]).length;
    return belum ? `pengembalian berhenti; ${belum} akun belum` : "pengembalian selesai";
  }

  // =================================================================================================================
  let alasanAkhir = null;
  try {
    if (p.mode === "persiapan") {
      const kurang = TERLIBAT.filter((n) => n !== "account1" && K6.pendanaan[n] && saldo[n] < terbesar(n) * MAKS);
      if (kurang.length) throw new GalatFatal(`saldo tidak cukup untuk transaksi terbesar: ${kurang.join(", ")}; berhenti dan lapor`);
      if (!(await langkahAman("pendanaan", pendanaan))) throw new GalatFatal("pendanaan terhenti");
      penanya.tutup();
      for (const v of R.VARIAN) {
        if (cekHenti()) break;
        await langkahAman(`persiapan Varian ${v}`, () => persiapanVarian(v));
      }
      const sisa = R.VARIAN.filter((v) => !kv(v).persiapanD7);
      alasanAkhir = henti.alasan ?? (sisa.length ? `persiapan belum selesai: Varian ${sisa.join(", ")}` : "persiapan selesai");
    } else if (p.mode === "ukur") {
      const belum = R.VARIAN.filter((v) => !kv(v).persiapanD7);
      if (belum.length) throw new GalatFatal(`persiapan Varian ${belum.join(", ")} belum selesai; jalankan mode persiapan lebih dahulu`);
      const sl = await Promise.all(TERLIBAT.map(async (n) => [n, await penyedia.getBalance(alamat(n))]));
      const kurang = sl.filter(([n, s]) => s < terbesar(n) * MAKS).map(([n]) => n);
      if (kurang.length) throw new GalatFatal(`saldo tidak cukup untuk transaksi terbesar pada maxFeePerGas: ${kurang.join(", ")}; berhenti dan lapor`);
      for (const [n, s] of sl.filter(([x, y]) => y < jumlahRencana(x))) {
        log(`PERINGATAN: saldo ${n} ${eth(s)} di bawah sisa terburuk ${eth(jumlahRencana(n))} SepoliaETH; laporkan ke chat utama`);
      }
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
      // RTT (K40 "Sebelum mulai" 3; UD8): median 10 eth_blockNumber ≤ 50 ms, bila lebih sesi tidak dimulai
      const rtt = [];
      for (let i = 0; i < 10; i++) {
        const t0 = performance.now();
        await penyedia.send("eth_blockNumber", []);
        rtt.push(performance.now() - t0);
      }
      rtt.sort((a, b) => a - b);
      catatanSesi.rttMs = Number(((rtt[4] + rtt[5]) / 2).toFixed(1));
      log(`waktu bolak-balik RPC (median 10 eth_blockNumber): ${ms1(catatanSesi.rttMs)} ms (rentang ${ms1(rtt[0])}–${ms1(rtt[9])}; ` +
        `batas ${batasRtt} ms)`);
      keadaan.simpan();
      if (catatanSesi.rttMs > batasRtt) {
        henti.alasan = `RTT ${ms1(catatanSesi.rttMs)} ms di atas ${batasRtt} ms; sesi tidak dimulai (K40), tanpa transaksi`;
        log(henti.alasan);
      }
      // Kalibrasi pembuka sesi (K39 nomor 6)
      if (!cekHenti()) await kalibrasi("pembuka");
      if (!henti.alasan) {
        await nyalakanProxy();
        await pulihkan("pemeriksaan kfrag");
      }
      // Urutan UD5: urutan dasar 12 sel, pasangan ke-i = tingkat ke-(i mod 4) dan varian ke-(i mod 3); setiap ulangan
      // bergeser satu langkah. Pemanasan (nomor 0) ke-12 sel lebih dahulu, lalu ulangan 1–30.
      const urutan = [];
      for (let nomor = 0; nomor <= ULANGAN; nomor++) {
        for (let i = 0; i < 12; i++) {
          const j = (i + nomor) % 12;
          urutan.push({ u: SEL[j % 4], v: R.VARIAN[j % 3], nomor });
        }
      }
      const tersisa = urutan.filter((x) => !selK(x.u, x.v).selesai.includes(x.nomor)).length;
      if (!henti.alasan) log(`== 12 sel M2/D7 bergilir antartingkat dan antarvarian (UD5): ${tersisa} dari ${urutan.length} ulangan tersisa ==`);
      for (const x of urutan) {
        if (cekHenti()) break;
        if (selK(x.u, x.v).selesai.includes(x.nomor)) continue;
        const kunci = `${x.u.id}:${x.v}`;
        if (x.nomor > 0 && selK(x.u, x.v).selesai.length > 0 && !pemanasanSesi.has(kunci)) {
          pemanasanSesi.add(kunci);
          if (!(await ulanganAman(x.u, x.v, 0, "pemanasan-ulang"))) break;
          if (cekHenti()) break;
        }
        pemanasanSesi.add(kunci);
        if (!(await ulanganAman(x.u, x.v, x.nomor, x.nomor === 0 ? "pertama" : null))) break;
      }
      const sisa = urutan.filter((x) => !selK(x.u, x.v).selesai.includes(x.nomor)).length;
      alasanAkhir = henti.alasan ?? (sisa ? `sisa ${sisa} ulangan` : "rencana selesai");
    } else if (p.mode === "penutup") {
      if (K6.penutup) {
        log(`pengukuran ulang sudah ditutup: kalibrasi penutup ${K6.penutup.sesi}, blok ${K6.penutup.blok}; tidak ada transaksi`);
        alasanAkhir = "penutup sudah ada";
      } else {
        const sisa = sisaRencana();
        log(sisa ? `RENCANA_DILEPAS=1: ${sisa} ulangan tidak dijalankan (keputusan chat utama)` : "rencana 12 sel lengkap");
        await langkahAman("kalibrasi penutup", () => (K6.penutup ? undefined : kalibrasi("penutup"))); // tidak dikirim dua kali
        if (K6.penutup) log("pengukuran ulang D7 di Sepolia ditutup dengan kiriman ke akun baru (K39 nomor 6; K40 \"Peserta\")");
        alasanAkhir = henti.alasan ?? (K6.penutup ? "kalibrasi penutup sesuai" : "penutup belum selesai");
      }
    } else {
      alasanAkhir = henti.alasan ?? (await modeKembali());
    }
  } catch (e) {
    alasanAkhir = `galat: ${e.message}`;
    throw e;
  } finally {
    penanya.tutup();
    jaga.hentikan();
    try { await matikanProxy(); } catch (e) { out.log(`gagal mematikan proxy: ${e.message}`); }
    catatanSesi.selesai = sekarang();
    catatanSesi.alasan = alasanAkhir;
    keadaan.simpan();
    if (p.mode === "ukur") {
      try {
        const ganti = pergantianSkema(mulaiSesi);
        if (ganti === null) {
          out.log("pergantian skema daya selama sesi: log System tidak tersedia (bukan Windows)");
        } else {
          catatanSesi.pergantianSkema = ganti;
          out.log(ganti.length
            ? `PERINGATAN: ${ganti.length} pergantian skema daya tercatat di log System selama sesi; laporkan ke chat utama ` +
              `(K40 tambahan versi 58): ${ganti.join(" | ")}`
            : "pergantian skema daya selama sesi: tidak ada di log System (K40 tambahan versi 58)");
        }
        keadaan.simpan();
      } catch (e) {
        out.log(`pergantian skema daya selama sesi: log System gagal dibaca (${e.message}); periksa manual dan laporkan`);
      }
    }
    out.log("=== ringkasan ===");
    if (p.mode === "ukur") {
      for (const u of SEL) {
        out.log(`  ${u.id.padEnd(9)} ${R.VARIAN.map((v) => `V${v} ${String(selK(u, v).selesai.length).padStart(2)}/${u.ulangan + 1}` +
          `${selK(u, v).dibuang ? ` (dibuang ${selK(u, v).dibuang})` : ""}; 429 ${selK(u, v).baris429}; ≥ ${batasBaca} ms ` +
          `${selK(u, v).lambat}`).join("  ")}`);
      }
    } else if (p.mode === "persiapan") {
      out.log(`  pendanaan ${Object.keys(K6.pendanaan).length} akun; persiapan ${R.VARIAN.map((v) => `V${v} ` +
        `${kv(v).persiapanD7 ? "selesai" : "belum"}`).join(", ")}`);
    } else {
      out.log(`  penutup ${K6.penutup ? `${K6.penutup.sesi}, alamat kalibrasi ${K6.penutup.indeks}, blok ${K6.penutup.blok}` : "belum"}; ` +
        `pengembalian ${Object.keys(K6.kembali.akun).length} dari ${TERLIBAT.length - 1} akun`);
    }
    out.log(`transaksi sesi ini ${bersama.terkirim}; terpakai ${eth(bersama.anggaran.terpakai)} dari ${eth(bersama.anggaran.batas)} ` +
      `SepoliaETH; tertunda ${tertundaSesi}; lama ${((Date.now() - mulaiSesi) / 3600_000).toFixed(2)} jam`);
    out.log(`akhir ${namaSesi}: ${alasanAkhir}`);
  }
}

main().then(() => { process.exitCode = process.exitCode ?? 0; }, (e) => {
  akhiriSesi(e);
  const t = sensor(util.inspect(e)).split("\n").slice(0, 6).join("\n");
  console.error(t);
  if (logGalat) logGalat(`GALAT: ${t}`);
  process.exitCode = 1;
});
