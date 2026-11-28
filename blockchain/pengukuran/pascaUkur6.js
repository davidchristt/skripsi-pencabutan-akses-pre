// Pekerjaan Sepolia sesudah pengukuran resmi Tahap 6 (K39 nomor 5, 6, 9, dan 11; rincian PS1–PS9, Catatan Pengerjaan
// Tahap 6 bagian 10).
// Satu jalan = satu sesi pasca; nomornya berurutan di results/tahap6/pasca-pengukuran/keadaan.json. Tiga mode:
//   batas    K39 nomor 9: kalibrasi pembuka sesi (nomor 6); Account 1 dilengkapi sampai 233 berkas 10 KB di Varian 1
//            dan 2 (berkas persiapan, nomor 11); lalu pencarian biner eth_estimateGas atas jumlah berkas berikanIzin
//            kepada pasien-d1-r0, penerima yang belum pernah diberi izin oleh Account 1 (nomor 4). berikanIzin tidak
//            pernah dikirim. Daftar berkas sebagian hanya untuk perkiraan ini, bukan fitur (K23 kedua).
//   penutup  K39 nomor 6: kalibrasi penutup Tahap 6, 1 wei dari Account 1 ke alamat kalibrasi yang belum pernah dipakai;
//            harus terpakai 204.600 gas. Ditolak bila nomor 9 belum selesai, kecuali BATAS_DILEPAS=1 (tuas pertama).
//   kembali  K39 nomor 5: sesudah penutup, sisa saldo 38 akun turunan dikirim ke Account 1, sesudah ketikan
//            "KEMBALIKAN <jumlah akun>".
// Setiap sesi: commit; jaringan; keadaan pengukuran sesi 1–7 tidak berubah (SHA-256 keadaan.json); transaksi terputus
// dipulihkan; nonce 39 peserta sama dengan catatan dan jumlah saldonya sama dengan saldo dasar dikurangi biaya gas dan
// nilai kalibrasi yang tercatat (tidak ada transaksi di luar skrip); batas keras 0,0044 SepoliaETH atas biaya gas
// pendanaan, pengukuran, dan pasca, diperiksa sebelum setiap kiriman. Biaya tip 0,0003 gwei, maxFeePerGas 0,003 gwei;
// tunggu tanda terima; tertunda > 10 menit dibatalkan 0,1/0,2 gwei; lebih dari tiga tertunda dalam sesi: berhenti.
// Ctrl+C sekali: berhenti sesudah langkah yang sedang berjalan; dua kali: berhenti segera (dipulihkan jalan berikutnya).
// Galat sementara: dicoba lagi sesudah jeda 5 detik sampai 10 menit; galat beruntun keenam: berhenti dan lapor (RT13).
// Prasyarat mode batas: IPFS menyala. Keluaran di results/tahap6/pasca-pengukuran/, tanpa URL, kunci, dan alamat peserta.
// Pengaturan berakhiran _UJI hanya untuk uji sandbox dan ditolak bila SEPOLIA_RPC_URL bukan simpul lokal.
// Jalankan dari folder blockchain:  node pengukuran/pascaUkur6.js <batas|penutup|kembali>
const fs = require("fs");
const path = require("path");
const util = require("util");
const crypto = require("crypto");
const readline = require("readline");
const { ethers } = require("ethers");
const s6 = require("./sepolia6");
const s46 = require("../skenario/sepolia46");
const akun = require("./akun");
const R = require("./rencana6");
const K = require("./klien6");
const { keCatatan, terpakaiDariBerkas, Keadaan, bacaCsv, KOLOM_TRANSAKSI, dua } = require("./keluaran6");

const AKAR_REPO = path.join(__dirname, "..", "..");
const FOLDER_KONTRAK = path.join(__dirname, "..");
const FOLDER_BERKAS_UJI = path.join(AKAR_REPO, "testdata", "pengukuran");
// Kode dan masukan yang dibaca harus sama dengan commit: termasuk hasil pengukuran dan pendanaan (hanya dibaca)
const JALUR_DIPERIKSA = ["blockchain/pengukuran", "blockchain/skenario/sepolia46.js", "blockchain/skenario/layananVarian3.js",
  "blockchain/contracts", "blockchain/package.json", "blockchain/package-lock.json", "shared", "testdata/pengukuran",
  "results/pengukuran/sepolia", "results/tahap6/pendanaan"];
const MODE = ["batas", "penutup", "kembali"];
const { BIAYA, eth, gw, pendek } = s6;
const MAKS = BIAYA.ukur.maks;
const SASARAN_BERKAS = 233; // K39 nomor 9: diuji sampai 233 berkas, ≥ 10% di atas perkiraan 211 (versi 55 nomor 1)
const PENERIMA_BATAS = "pasien-d1-r0"; // penerima perkiraan: baru bagi Account 1 di Varian 1 dan 2 (bagian 7.1; K39 nomor 4)
const VARIAN_BATAS = ["1", "2"];
const PEMBANDING = { 1: { model: 211, simulator: 196 }, 2: { model: 211, simulator: 195 } }; // Catatan Tahap 6 bagian 7.1
const IZIN_DIBERI_DICABUT = 0x010001n; // struct Izin {diberikan, hakTulis, dicabut} dalam satu slot: diberikan dan dicabut
const GAS_KALIBRASI = 300_000n; // batas gas kiriman kalibrasi; terpakai harus 204.600 (K39 nomor 6)
const BATAS_GAGAL_BERUNTUN = 6; // RT13
const JEDA_ULANG_MS = [5_000, 30_000, 120_000, 300_000, 600_000]; // RT13: ± 17,6 menit
const BATAS_TERTUNDA_SESI = 3; // K39 nomor 7
const BATAS_PINDAI_BLOK = 900; // pencarian transaksi menurut nonce saat pemulihan
const KOLOM_PERKIRAAN = ["waktu", "pasca", "upaya", "varian", "peran", "jumlah_berkas", "blok", "hasil", "gas_perkiraan",
  "kode_galat", "pesan_galat", "bita_nol_bungkusan", "alamat_kontrak", "penerima"];
// Pesan simpul untuk perkiraan yang kehabisan gas (geth, reth, erigon, nethermind, EDR); galat lain bukan bukti batas
const POLA_GAS = /out of gas|gas required exceeds|exceeds allowance|gas.*exceed|exceed.*gas/i;

class GalatFatal extends Error { constructor(m) { super(m); this.name = "GalatFatal"; } }
class GalatTolak extends Error { constructor(m) { super(m); this.name = "GalatTolak"; } } // urutan atau mode tidak sah
let sensor = (t) => String(t); // diganti penyensor Tahap 6 sesudah .env dibaca
let logGalat = null;
let akhiriSesi = () => {};

const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const sekarang = () => new Date().toISOString();
const ribuan = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const selCsv = (v) => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const pesanGalat = (e) => `${e.shortMessage ?? e.message}${e.error?.message ? ` (${e.error.message})` : ""}` +
  `${e.info?.error?.message ? ` (${e.info.error.message})` : ""}`;
/** Jawaban galat JSON-RPC dari simpul ({ code, message, data }); null bila galat terjadi di sambungan. */
const galatRpc = (e) => { const g = e?.info?.error ?? e?.error; return g && typeof g.message === "string" ? g : null; };
const dataRevert = (g) => {
  const d = typeof g.data === "string" ? g.data : typeof g.data?.data === "string" ? g.data.data : null;
  return d && /^0x[0-9a-fA-F]{8}/.test(d) ? d : null;
};

/** Bytecode dan ABI dari artifacts Hardhat, dicocokkan dengan sumber .sol yang di-commit (sama dengan ukur6.js). */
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
  return { abi: a.abi, deployedBytecode: a.deployedBytecode };
}

/** Berkas K30 10 KB (RT2: berkas pasien M2 memakai fhir_10KB.json), dicocokkan dengan SHA256SUMS.txt. */
function muatBerkas10KB() {
  const u = R.UKURAN[0];
  const jumlah = Object.fromEntries(fs.readFileSync(path.join(FOLDER_BERKAS_UJI, "SHA256SUMS.txt"), "utf8").split(/\r?\n/)
    .filter(Boolean).map((b) => b.trim().split(/\s+\*?/)).map(([h, n]) => [n, h]));
  const b = fs.readFileSync(path.join(FOLDER_BERKAS_UJI, u.berkas));
  if (b.length !== u.bita || crypto.createHash("sha256").update(b).digest("hex") !== jumlah[u.berkas]) {
    throw new Error(`${u.berkas} tidak cocok dengan SHA256SUMS.txt`);
  }
  return new Uint8Array(b);
}

/** Biaya gas dan nilai kalibrasi menurut berkas transaksi pasca (satu transaksi dihitung sekali). */
function terpakaiPasca(folder) {
  const hasil = { biaya: 0n, nilaiKalibrasi: 0n, jumlah: 0, hash: new Set() };
  const daftar = fs.existsSync(folder) ? fs.readdirSync(folder).filter((n) => /^transaksi_pasca\d+\.csv$/.test(n)).sort() : [];
  for (const n of daftar) {
    for (const r of bacaCsv(path.join(folder, n))) {
      const h = r.hash.toLowerCase();
      if (hasil.hash.has(h)) continue;
      hasil.hash.add(h);
      hasil.biaya += BigInt(r.biaya_wei);
      hasil.jumlah += 1;
      if (r.fungsi === "kalibrasi" && r.status === "1") hasil.nilaiKalibrasi += BigInt(r.nilai_wei);
    }
  }
  return hasil;
}

/** Slot penyimpanan izin[pasien][pemegang]: mapping bersarang di slot 0 RekamMedisBase. */
function slotIzin(pasien, pemegang) {
  const k = ethers.AbiCoder.defaultAbiCoder();
  const dalam = ethers.keccak256(k.encode(["address", "uint256"], [pasien, 0n]));
  return ethers.keccak256(k.encode(["address", "bytes32"], [pemegang, dalam]));
}

function tanya(pertanyaan) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((selesai) => {
    rl.on("close", () => selesai(null));
    rl.on("SIGINT", () => rl.close());
    rl.question(pertanyaan, (jawab) => { selesai(jawab); rl.close(); });
  });
}

async function main() {
  const mode = (process.argv[2] ?? "").trim();
  if (!MODE.includes(mode)) throw new GalatTolak(`mode wajib diisi: ${MODE.join(", ")} (node pengukuran/pascaUkur6.js <mode>)`);
  const { benih, peserta } = s6.muatPeserta();
  sensor = s6.buatSensor(process.env, peserta);
  const url = (process.env.SEPOLIA_RPC_URL ?? "").trim();
  if (!url) throw new Error("SEPOLIA_RPC_URL tidak ada di blockchain/.env");
  const lokal = ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
  const uji = {};
  for (const n of ["FOLDER_UKUR_UJI", "FOLDER_PASCA_UJI", "SELANG_TANYA_UJI_MS", "BATAS_TUNDA_UJI_MS", "JEDA_ULANG_UJI_MS"]) {
    if (process.env[n]) uji[n] = process.env[n].trim();
  }
  if (Object.keys(uji).length && !lokal) throw new Error(`pengaturan uji (${Object.keys(uji).join(", ")}) hanya untuk simpul lokal`);
  const dilepas = process.env.BATAS_DILEPAS === "1";
  const FOLDER_UKUR = uji.FOLDER_UKUR_UJI ? path.resolve(uji.FOLDER_UKUR_UJI) : path.join(AKAR_REPO, "results", "pengukuran", "sepolia");
  const FOLDER = uji.FOLDER_PASCA_UJI ? path.resolve(uji.FOLDER_PASCA_UJI) : path.join(AKAR_REPO, "results", "tahap6", "pasca-pengukuran");
  const selangTanyaMs = uji.SELANG_TANYA_UJI_MS ? Number(uji.SELANG_TANYA_UJI_MS) : undefined;
  const batasTundaMs = uji.BATAS_TUNDA_UJI_MS ? Number(uji.BATAS_TUNDA_UJI_MS) : s6.BATAS_TUNDA_MS;
  const jedaUlangMs = uji.JEDA_ULANG_UJI_MS ? uji.JEDA_ULANG_UJI_MS.split(",").map(Number) : JEDA_ULANG_MS;

  // Keadaan pengukuran sesi 1–7: hanya dibaca; harus selesai dan tidak berubah sejak sesi pasca pertama
  const teksUkur = fs.readFileSync(path.join(FOLDER_UKUR, "keadaan.json"));
  const shaUkur = crypto.createHash("sha256").update(teksUkur).digest("hex");
  const K6 = JSON.parse(teksUkur.toString("utf8"));
  if (K6.berjalan || K6.ulangan) throw new Error("keadaan pengukuran memuat transaksi atau ulangan terputus; berhenti dan lapor");
  if (K6.sesi.at(-1)?.alasan !== "rencana selesai") throw new Error("pengukuran resmi belum selesai menurut keadaan.json; berhenti");

  fs.mkdirSync(FOLDER, { recursive: true });
  const keadaan = new Keadaan(path.join(FOLDER, "keadaan.json"));
  if (!keadaan.ada) {
    keadaan.baru({ versi: 1, dibuat: sekarang(), sumber: { keadaanPengukuranSha256: shaUkur, sesiPengukuran: K6.sesi.length },
      sesi: [], nonce: { ...K6.nonce }, kalibrasiBerikut: K6.kalibrasiBerikut, kalibrasi: [], berjalan: null,
      batas: { penerima: PENERIMA_BATAS, sasaran: SASARAN_BERKAS, berkas: { 1: [], 2: [] }, perkiraan: { 1: null, 2: null } },
      penutup: null, kembali: { akun: {} } });
  }
  const KP = keadaan.isi;
  if (KP.sumber.keadaanPengukuranSha256 !== shaUkur) {
    throw new Error("keadaan.json pengukuran berubah sejak sesi pasca pertama; berhenti dan lapor");
  }
  const batasSelesai = () => VARIAN_BATAS.every((v) => KP.batas.perkiraan[v]);
  // Urutan K39: nomor 9 → penutup (Tahap 6 ditutup) → pengembalian (sesudah Tahap 6)
  if (mode === "batas" && KP.penutup) {
    throw new GalatTolak(`Tahap 6 sudah ditutup (kalibrasi penutup sesi pasca ${KP.penutup.sesi}); mode batas tidak dijalankan lagi`);
  }
  if (mode === "penutup" && !KP.penutup && !batasSelesai() && !dilepas) {
    throw new GalatTolak("K39 nomor 9 belum selesai; penutup ditolak. Bila verifikasi dilepas (tuas pertama K39 nomor 9), " +
      'jalankan dengan set "BATAS_DILEPAS=1"');
  }
  if (mode === "kembali" && !KP.penutup) {
    throw new GalatTolak("kalibrasi penutup Tahap 6 belum ada; pengembalian dana sesudah Tahap 6 (K39 nomor 5): jalankan mode penutup dulu");
  }

  const sesi = KP.sesi.length + 1;
  const berkas = {
    log: path.join(FOLDER, `pasca${dua(sesi)}_${mode}_log.txt`),
    transaksi: path.join(FOLDER, `transaksi_pasca${dua(sesi)}.csv`),
    persiapan: path.join(FOLDER, "persiapan_batas.csv"),
    perkiraan: path.join(FOLDER, "perkiraan_batas.csv"),
  };
  const log = (t) => { const s = sensor(t); console.log(s); fs.appendFileSync(berkas.log, `${s}\n`); };
  logGalat = (t) => { try { fs.appendFileSync(berkas.log, `${sensor(t)}\n`); } catch {} };
  const tambahCsv = (b, kolom, sel) => {
    if (!fs.existsSync(b)) fs.writeFileSync(b, `${kolom.join(",")}\n`);
    fs.appendFileSync(b, `${sel.map(selCsv).join(",")}\n`);
  };
  const catatanSesi = { k: sesi, mode, mulai: sekarang(), selesai: null, alasan: null, commit: null };
  KP.sesi.push(catatanSesi);
  keadaan.simpan();
  const mulaiSesi = Date.now();
  akhiriSesi = (e) => {
    if (catatanSesi.selesai) return;
    catatanSesi.selesai = sekarang();
    catatanSesi.alasan = `galat: ${e.message}`;
    try { keadaan.simpan(); } catch {}
  };
  const henti = { alasan: null };
  process.on("SIGINT", () => {
    if (!henti.alasan) {
      henti.alasan = "Ctrl+C";
      log("Ctrl+C: skrip berhenti sesudah langkah yang sedang berjalan (Ctrl+C sekali lagi: berhenti segera)");
      return;
    }
    log("Ctrl+C kedua: berhenti segera; transaksi yang terputus dipulihkan saat skrip dijalankan lagi");
    catatanSesi.selesai = sekarang();
    catatanSesi.alasan = "Ctrl+C dua kali";
    try { keadaan.simpan(); } catch {}
    process.exit(130);
  });
  let tertundaSesi = 0;
  const cekHenti = () => {
    if (!henti.alasan && tertundaSesi > BATAS_TERTUNDA_SESI) {
      henti.alasan = `lebih dari ${BATAS_TERTUNDA_SESI} transaksi tertunda dalam sesi ini`;
      log(`berhenti: ${henti.alasan}`);
    }
    return !!henti.alasan;
  };

  log(`=== Pasca-pengukuran Tahap 6 Sepolia, sesi pasca ${sesi}, mode ${mode} — ${catatanSesi.mulai} ===`);
  if (Object.keys(uji).length) log(`UJI SANDBOX ${JSON.stringify(uji)}`);
  if (dilepas) log("BATAS_DILEPAS=1: verifikasi K39 nomor 9 dilepas (tuas pertama); dicatat untuk laporan");
  catatanSesi.commit = s6.periksaCommit(AKAR_REPO, JALUR_DIPERIKSA);
  log(`commit ${catatanSesi.commit}`);
  const penyedia = s6.buatPenyedia();
  await s6.periksaJaringan(penyedia);
  log(`chainId ${s6.CHAIN_ID}; keadaan pengukuran ${K6.sesi.length} sesi, terakhir "${K6.sesi.at(-1).alasan}", ` +
    `SHA-256 ${shaUkur.slice(0, 16)}… sama dengan saat sesi pasca pertama`);
  const { KOLOM, SATUAN } = await import("../../shared/instrumentasi.js");
  const artefak = Object.fromEntries(VARIAN_BATAS.map((v) => [v, muatArtefak(R.NAMA_KONTRAK[v])]));

  // Peserta, pintu transaksi, kontrak
  const P = Object.fromEntries(peserta.map((x) => [x.nama, x]));
  const alamat = (nama) => P[nama].dompet.address;
  const a1 = alamat("account1");
  const hashTercatat = new Set();
  let konteksTx = {};
  const bersama = {
    anggaran: { batas: s6.BATAS_KERAS.pengukuran, terpakai: 0n },
    catatan: {
      push: (c) => {
        hashTercatat.add(c.hash.toLowerCase());
        tambahCsv(berkas.transaksi, KOLOM_TRANSAKSI, [c.urutan, c.akun, c.fungsi, c.ke, c.nilai, c.hash, c.nonce, c.blokKirim,
          c.blokMasuk, c.tip, c.maks, c.baseFee, c.harga, c.batasGas, c.gas, c.biaya, c.status, konteksTx.varian ?? "",
          konteksTx.sel ?? "", konteksTx.nomor ?? ""]);
      },
    },
    antarmuka: null, catat: log, terkirim: 0,
  };
  const pintu = Object.fromEntries(peserta.map((x) => [x.nama, new s6.PintuTahap6({ dompet: x.dompet, provider: penyedia,
    nama: x.nama, bersama, konfirmasi: 0, batasTundaMs, selangTanyaMs })]));
  const nonceRantai = async (nama) => {
    const [a, b] = await Promise.all(["latest", "pending"].map((t) => penyedia.send("eth_getTransactionCount", [alamat(nama), t])));
    return { latest: Number(BigInt(a)), pending: Number(BigInt(b)) };
  };
  const penyediaUkur = new K.PenyediaTerhitung(url, Number(s6.CHAIN_ID));
  const alamatKontrak = (v) => K6.varian[v].kontrak.alamat;
  const kontrakDari = {};
  const kontrak = (v, ukur = false) => (kontrakDari[`${v}:${ukur}`] ??= new ethers.Contract(alamatKontrak(v), artefak[v].abi,
    ukur ? penyediaUkur : penyedia));
  const awal = (v) => K6.varian[v].berkas.account1.length; // berkas Account 1 dari persiapan M2 n = 100

  // ---- Efek transaksi yang sudah masuk blok terhadap keadaan pasca; mengembalikan masalah (string) atau null ----
  async function efek(b, r) {
    if (b.fungsi === "kalibrasi") {
      KP.kalibrasi.push({ sesi: b.sesi, peran: b.peran, indeks: b.indeks, hash: r.hash, gas: Number(r.gasUsed), blok: r.blockNumber });
      KP.kalibrasiBerikut = b.indeks + 1;
      if (r.gasUsed !== s6.GAS_AKUN_BARU) {
        return `kalibrasi ${b.peran}: gas terpakai ${r.gasUsed}, bukan ${s6.GAS_AKUN_BARU}; berhenti dan lapor (K39 nomor 6)`;
      }
      if (b.peran === "penutup") KP.penutup = { sesi: b.sesi, indeks: b.indeks, hash: r.hash, blok: r.blockNumber, waktu: sekarang() };
      return null;
    }
    if (b.fungsi === "daftarBerkas") {
      const kt = kontrak(b.varian);
      const ev = r.logs.map((l) => { try { return kt.interface.parseLog(l); } catch { return null; } })
        .find((e) => e?.name === "BerkasDidaftarkan");
      if (!ev) return `daftarBerkas ${r.hash}: event BerkasDidaftarkan tidak ditemukan; berhenti dan lapor`;
      const tx = await s6.ambilTransaksi(penyedia, r.hash);
      const a = kt.interface.parseTransaction({ data: tx.data }).args; // pasien, cid, hash, bungkusanPasien, penerima, bungkusan
      const nol = [a[3], ...a[5]].reduce((n, x) => n + (ethers.getBytes(x).at(-1) === 0 ? 1 : 0), 0);
      const daftar = KP.batas.berkas[b.varian];
      const sebelum = awal(b.varian) + daftar.length;
      daftar.push({ id: String(ev.args.idBerkas), hash: r.hash, gas: Number(r.gasUsed) });
      tambahCsv(berkas.persiapan, KOLOM, [sekarang(), b.varian, "D1", sebelum + 1, String(r.gasUsed), SATUAN.D1,
        alamatKontrak(b.varian), "sepolia", R.UKURAN[0].bita, a[4].length, sebelum,
        keCatatan({ persiapan: "ya", tujuan: "batas-n9", pasien: "account1", tx: r.hash, nol, pasca: b.sesi })]);
      if (a[0].toLowerCase() !== a1.toLowerCase() || a[4].length !== 0) {
        return `daftarBerkas ${r.hash}: pasien atau jumlah penerima (${a[4].length}) tidak sesuai rencana; berhenti dan lapor`;
      }
      return null;
    }
    if (b.fungsi === "pengembalian") {
      KP.kembali.akun[b.akun] = { sesi: b.sesi, hash: r.hash, blok: r.blockNumber, nilai: b.nilai, gas: Number(r.gasUsed),
        biaya: String(r.gasUsed * r.gasPrice) };
    }
    return null;
  }

  /** Satu transaksi dengan catatan `berjalan` (pemulihan) dan efeknya. `fn(terkirim)` → { receipt, … }. */
  async function transaksi(b, fn) {
    const pt = pintu[b.akun];
    const nonce = await pt.nonceBerikut();
    KP.berjalan = { ...b, sesi, nonce: Number(nonce), blokKirim: await penyedia.getBlockNumber(), mulai: sekarang(), hash: null };
    keadaan.simpan();
    konteksTx = { varian: b.varian ?? "", sel: b.sel ?? "", nomor: b.nomor ?? "" };
    const terkirim = async (kiriman) => { KP.berjalan.hash = kiriman.hash; keadaan.simpan(); };
    const hasil = await fn(terkirim);
    const masalah = await efek(KP.berjalan, hasil.receipt);
    KP.nonce[b.akun] = Number(pt._nonce);
    KP.berjalan = null;
    keadaan.simpan();
    if (masalah) throw new GalatFatal(masalah);
    return hasil;
  }

  async function cariNonce(alamatAkun, nonce, dari) {
    const kepala = await penyedia.getBlockNumber();
    for (let n = Math.max(0, dari); n <= Math.min(kepala, dari + BATAS_PINDAI_BLOK); n++) {
      const blok = await s6.ulangi(`blok ${n}`, () => penyedia.getBlock(n, true));
      const tx = blok.prefetchedTransactions.find((t) => t.from.toLowerCase() === alamatAkun.toLowerCase() && t.nonce === nonce);
      if (tx) return tx.hash;
    }
    throw new GalatFatal(`transaksi nonce ${nonce} ${pendek(alamatAkun)} tidak ditemukan di blok ${dari}–${kepala}; berhenti dan lapor`);
  }

  async function catatPulihan(hash, b) {
    if (hashTercatat.has(hash.toLowerCase())) return null;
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
    return { r };
  }

  /** Pembatalan nonce yang macet (K31 versi 37, 0,1/0,2 gwei). */
  async function batalkan(nama, nonce, label) {
    tertundaSesi += 1;
    log(`TERTUNDA: ${label} (nonce ${nonce}); pembatalan dengan 0,1/0,2 gwei (K31 versi 37); tertunda sesi ini ${tertundaSesi}`);
    const pt = pintu[nama];
    try {
      await pt.batalkan(nonce);
    } catch (e) {
      if (e instanceof s6.GalatTertunda) throw new GalatFatal(`pembatalan nonce ${nonce} juga tertunda lebih dari batas; berhenti dan lapor`);
      const n = await nonceRantai(nama);
      if (n.latest <= nonce) throw e;
      log(`  pembatalan tidak masuk karena transaksi asli lebih dulu masuk (${e.shortMessage ?? e.message})`);
    } finally {
      pt._nonce = null;
    }
  }

  /** Pemulihan transaksi `berjalan`: dicari lewat hash atau nonce, dicatat sekali, efeknya diterapkan sekali. */
  async function pulihkan(sebab) {
    const b = KP.berjalan;
    if (!b) return;
    log(`pemulihan (${sebab}): ${b.fungsi} oleh ${b.akun}${b.ke ? ` ke ${b.ke}` : ""}${b.varian ? ` Varian ${b.varian}` : ""}, ` +
      `nonce ${b.nonce}, hash ${b.hash ?? "belum tercatat"}`);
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
      if (!hash) await batalkan(b.akun, b.nonce, b.fungsi);
      n = await nonceRantai(b.akun);
    }
    if (!hash && n.latest > b.nonce) hash = await cariNonce(a, b.nonce, b.blokKirim);
    let masalah = null;
    if (hash) {
      const c = await catatPulihan(hash, b);
      const r = c?.r ?? (await penyedia.getTransactionReceipt(hash));
      const tx = await s6.ambilTransaksi(penyedia, hash);
      const asli = !(tx.to && tx.to.toLowerCase() === a.toLowerCase() && tx.data === "0x");
      if (asli && r.status === 1) {
        if (!b.efekDiterapkan) {
          masalah = await efek(b, r);
          b.efekDiterapkan = true;
          keadaan.simpan();
        }
        log(`  efek ${b.fungsi} dicatat ke keadaan pasca`);
      } else if (asli) {
        masalah = `transaksi ${hash} masuk blok tetapi gagal (status ${r.status}); berhenti dan lapor`;
      }
    }
    n = await nonceRantai(b.akun);
    if (n.pending !== n.latest) throw new GalatFatal(`${b.akun} masih memiliki transaksi tertunda sesudah pemulihan; berhenti dan lapor`);
    KP.nonce[b.akun] = n.latest;
    pintu[b.akun]._nonce = null;
    KP.berjalan = null;
    keadaan.simpan();
    if (masalah) throw new GalatFatal(masalah);
  }

  // ---- Galat sementara (RT13) ----
  let gagalBeruntun = 0;
  const galatFatal = (e) => e instanceof GalatFatal || e instanceof s6.GalatBatasKeras || /masuk blok tetapi gagal/.test(e?.message ?? "");
  async function jedaUlang() {
    const ms = jedaUlangMs[Math.min(gagalBeruntun, jedaUlangMs.length) - 1];
    if (gagalBeruntun > 1) log(`menunggu ${ms / 1000} detik sebelum dicoba lagi (galat beruntun ${gagalBeruntun} dari ${BATAS_GAGAL_BERUNTUN})`);
    const akhir = Date.now() + ms;
    while (Date.now() < akhir) {
      if (cekHenti()) return;
      await tidur(Math.min(1000, akhir - Date.now()));
    }
  }
  async function tanganiGalat(e, label) {
    let galat = e, tempat = label;
    for (;;) {
      if (galatFatal(galat)) throw galat;
      gagalBeruntun += 1;
      log(`galat pada ${tempat}: ${pesanGalat(galat)}`);
      let gagalPulih = null;
      try {
        if (galat instanceof s6.GalatTertunda) await batalkan(galat.pintu?.nama ?? KP.berjalan?.akun, galat.nonce, galat.label);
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
  /** Satu langkah dengan penanganan galat; langkah harus aman diulang (memeriksa keadaan sebelum mengirim). */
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

  // ---- Pemeriksaan rantai: pemulihan, nonce, jumlah saldo, batas keras ----
  async function cocokkanSaldo(kapan) {
    const tp = terpakaiDariBerkas(AKAR_REPO, FOLDER_UKUR);
    const tq = terpakaiPasca(FOLDER);
    for (const h of tq.hash) if (tp.hash.has(h)) throw new GalatFatal(`hash ${h} tercatat di berkas pengukuran dan pasca`);
    bersama.anggaran.terpakai = tp.pendanaan + tp.pengukuran + tq.biaya;
    const blok = await penyedia.getBlockNumber();
    let jumlah = 0n;
    for (const x of peserta) jumlah += await s6.ulangi(`saldo ${x.nama}`, () => penyedia.getBalance(alamat(x.nama), blok));
    const harap = BigInt(K6.dasar.jumlahSaldo) - tp.pengukuran - tq.biaya - tp.nilaiKalibrasi - tq.nilaiKalibrasi;
    if (jumlah !== harap) {
      throw new GalatFatal(`${kapan}: jumlah saldo 39 peserta ${jumlah} wei, seharusnya ${harap} (dasar − biaya gas − nilai ` +
        `kalibrasi tercatat); selisih ${jumlah - harap} wei; berhenti dan lapor`);
    }
    log(`${kapan}: saldo 39 peserta cocok dengan catatan pada blok ${blok}: dasar ${eth(BigInt(K6.dasar.jumlahSaldo))} − biaya ` +
      `pengukuran ${eth(tp.pengukuran)} − biaya pasca ${eth(tq.biaya)} − kalibrasi ${tp.nilaiKalibrasi + tq.nilaiKalibrasi} wei = ` +
      `${eth(jumlah)} SepoliaETH`);
    log(`batas keras: terpakai ${eth(bersama.anggaran.terpakai)} (pendanaan ${eth(tp.pendanaan)}, pengukuran ${tp.jumlah} ` +
      `transaksi ${eth(tp.pengukuran)}, pasca ${tq.jumlah} transaksi ${eth(tq.biaya)}) dari ${eth(bersama.anggaran.batas)} SepoliaETH`);
    return tp;
  }

  const tpAwal = terpakaiDariBerkas(AKAR_REPO, FOLDER_UKUR);
  const tqAwal = terpakaiPasca(FOLDER);
  for (const h of [...tpAwal.hash, ...tqAwal.hash]) hashTercatat.add(h);
  bersama.anggaran.terpakai = tpAwal.pendanaan + tpAwal.pengukuran + tqAwal.biaya;
  if (KP.berjalan) await pulihkan("terputus");
  for (const x of peserta) {
    const n = await nonceRantai(x.nama);
    if (n.pending !== n.latest) throw new GalatFatal(`${x.nama} memiliki transaksi tertunda (nonce ${n.latest}/${n.pending}); berhenti dan lapor`);
    if (KP.nonce[x.nama] !== n.latest) {
      throw new GalatFatal(`${x.nama}: nonce di rantai ${n.latest}, tercatat ${KP.nonce[x.nama]}; ada transaksi di luar skrip, berhenti dan lapor`);
    }
  }
  log(`nonce 39 peserta cocok dengan catatan; tidak ada transaksi tertunda (Account 1 nonce ${KP.nonce.account1})`);
  await cocokkanSaldo("awal sesi");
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

  // ---- Kalibrasi (K39 nomor 6): 1 wei dari Account 1 ke alamat m/44'/60'/2'/0/k yang belum pernah dipakai ----
  async function kalibrasi(peran) {
    if (KP.kalibrasi.some((c) => c.sesi === sesi && c.peran === peran)) return;
    let k = KP.kalibrasiBerikut;
    for (;;) {
      const a = akun.alamatKalibrasi(benih, k);
      const [n, s] = await Promise.all([penyedia.getTransactionCount(a, "latest"), penyedia.getBalance(a)]);
      if (n === 0 && s === 0n) break;
      log(`alamat kalibrasi ${k} sudah pernah dipakai (nonce ${n}, saldo ${s}); dilewati`);
      k += 1;
    }
    const tujuan = akun.alamatKalibrasi(benih, k);
    await transaksi({ akun: "account1", fungsi: "kalibrasi", ke: `kalibrasi-${k}`, indeks: k, peran, sel: "kalibrasi" },
      async (terkirim) => {
        const pt = pintu.account1;
        const kiriman = await pt.kirim({ to: tujuan, value: 1n, data: "0x", gasLimit: GAS_KALIBRASI },
          { fungsi: "kalibrasi", ke: `kalibrasi-${k}` });
        await terkirim(kiriman);
        return pt.tunggu(kiriman);
      });
    log(`kalibrasi ${peran} sesi pasca ${sesi} sesuai: kiriman ke alamat kalibrasi ${k} (${pendek(tujuan)}) terpakai ` +
      `${s6.GAS_AKUN_BARU} gas (K39 nomor 6)`);
  }

  // =================================================================================================================
  // Mode batas (K39 nomor 9)
  async function periksaKeadaanBatas(v) {
    const kt = kontrak(v);
    const kode = await s6.ulangi("kode kontrak", async () => { const c = await penyedia.getCode(alamatKontrak(v)); return c === "0x" ? null : c; });
    if (ethers.keccak256(kode) !== ethers.keccak256(artefak[v].deployedBytecode)) {
      throw new GalatFatal(`kode kontrak Varian ${v} berbeda dengan hasil kompilasi ${R.NAMA_KONTRAK[v]}`);
    }
    const ids = [...(await kt.daftarBerkasPasien(a1))].map(String);
    const tercatat = [...K6.varian[v].berkas.account1.map((f) => f.id), ...KP.batas.berkas[v].map((f) => f.id)];
    if (ids.length !== tercatat.length || ids.some((id, i) => id !== tercatat[i])) {
      throw new GalatFatal(`Varian ${v}: daftar berkas Account 1 di rantai (${ids.length}) tidak sama dengan catatan ` +
        `(${tercatat.length}); berhenti dan lapor`);
    }
    for (const x of peserta.slice(1)) {
      if (await kt.izinAktif(a1, x.dompet.address)) throw new GalatFatal(`Varian ${v}: ${x.nama} berizin aktif dari Account 1; berhenti dan lapor`);
    }
    const kp = await kt.kunciPublik(alamat(PENERIMA_BATAS));
    if (kp.toLowerCase() !== P[PENERIMA_BATAS].ecies.kunciPublik.toLowerCase()) {
      throw new GalatFatal(`Varian ${v}: kunci publik ${PENERIMA_BATAS} di kontrak berbeda dengan turunan benih`);
    }
    if (K6.varian[v].izin.account1?.[PENERIMA_BATAS]) throw new GalatFatal(`Varian ${v}: ${PENERIMA_BATAS} pernah diberi izin oleh Account 1 (catatan)`);
    const pembanding = Object.keys(K6.varian[v].izin.account1 ?? {})[0];
    const nilai = async (nama) => BigInt(await penyedia.getStorage(alamatKontrak(v), slotIzin(a1, alamat(nama))));
    if (!pembanding || (await nilai(pembanding)) !== IZIN_DIBERI_DICABUT) {
      throw new GalatFatal(`Varian ${v}: slot izin Account 1 → ${pembanding} bukan "diberikan lalu dicabut"; susunan penyimpanan tidak sesuai`);
    }
    if ((await nilai(PENERIMA_BATAS)) !== 0n) throw new GalatFatal(`Varian ${v}: slot izin Account 1 → ${PENERIMA_BATAS} tidak kosong`);
    log(`Varian ${v} (${R.NAMA_KONTRAK[v]} ${pendek(alamatKontrak(v))}): kode cocok; berkas Account 1 ${ids.length}, sama dengan ` +
      `catatan; penerima aktif Account 1 0; ${PENERIMA_BATAS} terdaftar dan slot izin Account 1 → ${PENERIMA_BATAS} kosong ` +
      `(pembanding ${pembanding}: diberikan lalu dicabut)`);
  }

  /** Ringkasan M2 terukur pada n berkas dari varianN.csv pengukuran (hanya dibaca). */
  function m2Terukur(v, n) {
    const g = bacaCsv(path.join(FOLDER_UKUR, `varian${v}.csv`))
      .filter((r) => r.kode_metrik === "M2" && /(?:^|;)sel=m2:n(\d+)(?:;|$)/.exec(r.catatan)?.[1] === String(n))
      .map((r) => BigInt(r.nilai)).sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
    if (!g.length) return null;
    const t = Math.floor(g.length / 2);
    return { jumlah: g.length, min: g[0], maks: g.at(-1), median: g.length % 2 ? g[t] : (g[t - 1] + g[t]) / 2n };
  }

  const upayaVarian = {};
  async function cariBatas(v) {
    const upaya = (upayaVarian[v] = (upayaVarian[v] ?? 0) + 1); // pencarian diulang dari awal (bungkusan baru) bila terputus
    const kt = kontrak(v);
    const ar = alamat(PENERIMA_BATAS);
    const ids = [...(await kt.daftarBerkasPasien(a1))];
    if (ids.length !== SASARAN_BERKAS || new Set(ids.map(String)).size !== ids.length) {
      throw new GalatFatal(`Varian ${v}: berkas Account 1 ${ids.length}, bukan ${SASARAN_BERKAS} berkas berbeda; berhenti dan lapor`);
    }
    const { bungkus, buka } = await K.shared();
    const priv1 = P.account1.ecies.kunciPrivat;
    const privR = P[PENERIMA_BATAS].ecies.kunciPrivat;
    const kpR = P[PENERIMA_BATAS].ecies.kunciPublik;
    const bungkusan = [];
    let dibuatUlang = 0;
    for (const id of ids) {
      if (v === "2" && (await kt.jumlahVersi(id)) !== 1n) throw new GalatFatal(`Varian 2: berkas ${id} tidak berversi tunggal`);
      const bp = v === "2" ? await kt.bungkusan(id, 0, a1) : await kt.bungkusan(id, a1);
      const kunciAes = await buka(priv1, ethers.getBytes(bp));
      let w;
      for (let i = 0; ; i++) {
        w = await bungkus(kpR, kunciAes);
        if (w[w.length - 1] !== 0) break;
        dibuatUlang += 1;
        if (i >= 20) throw new GalatFatal("bungkusan tanpa akhiran 0x00 tidak didapat dalam 20 percobaan");
      }
      if (ethers.hexlify(await buka(privR, w)) !== ethers.hexlify(kunciAes)) {
        throw new GalatFatal(`Varian ${v}: bungkusan berkas ${id} tidak terbuka menjadi kunci yang sama dengan kunci ${PENERIMA_BATAS}`);
      }
      bungkusan.push(ethers.hexlify(w));
    }
    const nolSampai = [0]; // jumlah bita 0x00 di n bungkusan pertama (derau calldata, bagian 7.1)
    for (const w of bungkusan) nolSampai.push(nolSampai.at(-1) + ethers.getBytes(w).filter((x) => x === 0).length);
    log(`Varian ${v}: ${ids.length} bungkusan untuk ${PENERIMA_BATAS} dibuat dari bungkusan Account 1 dan terbuka dengan kunci ` +
      `${PENERIMA_BATAS} (cocok); ${dibuatUlang} bungkusan berakhiran 0x00 dibuat ulang (sisi atas, sama dengan bagian 7.1)`);
    const data = (n) => (v === "2"
      ? kt.interface.encodeFunctionData("berikanIzin", [ar, false, ids.slice(0, n), Array(n).fill(0), bungkusan.slice(0, n)])
      : kt.interface.encodeFunctionData("berikanIzin", [ar, false, ids.slice(0, n), bungkusan.slice(0, n)]));
    const hasil = [];
    async function coba(n, peran) {
      const blok = await penyedia.getBlockNumber();
      let r;
      for (let i = 1; ; i++) {
        try {
          r = { berhasil: true, gas: BigInt(await penyedia.send("eth_estimateGas", [{ from: a1, to: alamatKontrak(v), data: data(n) }, "latest"])) };
          break;
        } catch (e) {
          const g = galatRpc(e);
          if (g) {
            const d = dataRevert(g);
            if (d || /revert/i.test(g.message)) {
              let nama = "";
              try { nama = d ? ` ${kt.interface.parseError(d)?.name ?? ""}` : ""; } catch {}
              throw new GalatFatal(`perkiraan ${n} berkas Varian ${v} ditolak kontrak (${sensor(g.message)}${d ? `; ${d.slice(0, 10)}${nama}` : ""}); berhenti dan lapor`);
            }
            if (POLA_GAS.test(g.message)) {
              r = { berhasil: false, kode: String(g.code ?? ""), pesan: sensor(String(g.message)).slice(0, 200) };
              break;
            }
            if (i >= 5) {
              throw new GalatFatal(`perkiraan ${n} berkas Varian ${v}: galat simpul yang bukan kehabisan gas (${sensor(g.message)}); ` +
                "bukan bukti batas, berhenti dan lapor");
            }
          } else if (i >= 5) {
            throw e;
          }
          log(`  perkiraan ${n} berkas: galat ${g ? `simpul (${sensor(g.message)})` : `sambungan (${pesanGalat(e)})`}; dicoba lagi 5 detik lagi`);
          await tidur(5000);
        }
      }
      tambahCsv(berkas.perkiraan, KOLOM_PERKIRAAN, [sekarang(), sesi, upaya, v, peran, n, blok, r.berhasil ? "berhasil" : "gagal",
        r.gas ?? "", r.kode ?? "", r.pesan ?? "", nolSampai[n], alamatKontrak(v), PENERIMA_BATAS]);
      log(`  Varian ${v} ${peran} ${n} berkas: ${r.berhasil ? `berhasil, perkiraan ${ribuan(r.gas)} gas` : `gagal (${r.kode}: ${r.pesan})`} ` +
        `(blok ${blok})`);
      hasil.push({ n, ...r });
      return r;
    }
    if (!(await coba(1, "periksa")).berhasil) throw new GalatFatal(`perkiraan 1 berkas Varian ${v} gagal; berhenti dan lapor`);
    const rAwal = await coba(awal(v), "pembanding");
    if (!rAwal.berhasil) throw new GalatFatal(`perkiraan ${awal(v)} berkas Varian ${v} gagal, padahal M2 n=${awal(v)} masuk blok; berhenti dan lapor`);
    const m2 = m2Terukur(v, awal(v));
    if (m2) {
      const d = rAwal.gas - m2.median;
      log(`  pembanding: perkiraan ${awal(v)} berkas ${ribuan(rAwal.gas)} gas; M2 n=${awal(v)} terukur (${m2.jumlah} ulangan) median ` +
        `${ribuan(m2.median)}, rentang ${ribuan(m2.min)}–${ribuan(m2.maks)}; perkiraan − median ${d >= 0n ? "+" : ""}${ribuan(d)} gas ` +
        `(${(Number(d) / Number(m2.median) * 100).toFixed(2).replace(".", ",")}%)`);
    }
    if (cekHenti()) return false;
    let batas = null;
    let rBatas = null;
    let rSesudah = null;
    if ((await coba(SASARAN_BERKAS, "periksa")).berhasil) {
      log(`  Varian ${v}: ${SASARAN_BERKAS} berkas masih berhasil; batas ≥ ${SASARAN_BERKAS}, di luar rentang uji (versi 55 nomor 1); ` +
        "tidak ada berkas tambahan, dilaporkan ke chat utama");
    } else {
      let lo = 1;
      let hi = SASARAN_BERKAS;
      while (hi - lo > 1) {
        if (cekHenti()) return false;
        const mid = Math.floor((lo + hi) / 2);
        if ((await coba(mid, "cari")).berhasil) lo = mid; else hi = mid;
      }
      batas = lo;
      rBatas = await coba(batas, "ulang");
      rSesudah = await coba(batas + 1, "ulang");
      const taatAsas = hasil.every((h) => h.berhasil === (h.n <= batas));
      if (!rBatas.berhasil || rSesudah.berhasil || !taatAsas) {
        throw new GalatFatal(`Varian ${v}: hasil perkiraan tidak taat asas di sekitar ${batas} berkas; berhenti dan lapor`);
      }
    }
    KP.batas.perkiraan[v] = { sesi, upaya, batas: batas ?? `>=${SASARAN_BERKAS}`, gasPadaBatas: rBatas?.gas?.toString() ?? null,
      kodeSesudahBatas: rSesudah?.kode ?? null, pesanSesudahBatas: rSesudah?.pesan ?? null, gasPembanding: rAwal.gas.toString(),
      jumlahPerkiraan: hasil.length, dibuatUlang, bitaNolPadaBatas: batas ? nolSampai[batas] : null, waktu: sekarang() };
    keadaan.simpan();
    if (batas) {
      log(`HASIL K39 nomor 9 Varian ${v}: berikanIzin kepada penerima baru paling banyak ${batas} berkas per transaksi di Sepolia ` +
        `(perkiraan ${ribuan(rBatas.gas)} gas pada ${batas} berkas; ${batas + 1} berkas gagal: ${rSesudah.pesan}). Pembanding: ` +
        `perkiraan bagian 7.1 ${PEMBANDING[v].model}, simulator EDR ${PEMBANDING[v].simulator}`);
    }
    return true;
  }

  async function modeBatas() {
    if (batasSelesai()) {
      log("K39 nomor 9 sudah selesai untuk Varian 1 dan 2; tidak ada yang dikerjakan");
      return "batas sudah selesai";
    }
    const isi10 = muatBerkas10KB();
    log("berkas fhir_10KB.json cocok dengan SHA256SUMS.txt; artefak Varian 1 dan 2 cocok dengan sumber yang di-commit");
    const ipfs = await s46.periksaIpfs();
    log(`IPFS: objek uji ${ipfs.bita} bita kembali utuh`);
    for (const v of VARIAN_BATAS) if (!KP.batas.perkiraan[v]) await periksaKeadaanBatas(v);
    const sisaV = (v) => (KP.batas.perkiraan[v] ? 0 : SASARAN_BERKAS - awal(v) - KP.batas.berkas[v].length);
    const sisa = VARIAN_BATAS.reduce((n, v) => n + sisaV(v), 0);
    const terburuk = (VARIAN_BATAS.reduce((g, v) => g + BigInt(sisaV(v)) * R.GAS.d1(v, 0), 0n) + GAS_KALIBRASI) * MAKS;
    const saldo1 = await penyedia.getBalance(a1);
    if (saldo1 < terburuk) throw new GalatFatal(`saldo Account 1 ${eth(saldo1)} di bawah sisa terburuk ${eth(terburuk)}; berhenti dan lapor`);
    log(`sisa persiapan ${sisa} daftarBerkas Account 1 (berkas 10 KB, tanpa penerima; batas gas ${R.GAS.d1("1", 0)} dan ` +
      `${R.GAS.d1("2", 0)}); terburuk ` +
      `${eth(terburuk)} pada maxFeePerGas; saldo Account 1 ${eth(saldo1)} SepoliaETH`);
    if (cekHenti() || !(await langkahAman("kalibrasi pembuka", () => kalibrasi("pembuka")))) return henti.alasan;
    const jaga = K.buatJaga();
    try {
      for (const v of VARIAN_BATAS) {
        if (KP.batas.perkiraan[v]) continue;
        const k = { v, alamatKontrak: alamatKontrak(v), kontrak: kontrak(v, true), kontrakLain: kontrak(v), penyediaUkur,
          penyediaLain: penyedia, jaga, serentak: false, pintu: (n) => pintu[n], peserta: (n) => P[n], alamat };
        const calon = Object.keys(K6.varian[v].izin.account1 ?? {});
        if (KP.batas.berkas[v].length + awal(v) < SASARAN_BERKAS) log(`== persiapan Varian ${v}: Account 1 sampai ${SASARAN_BERKAS} berkas ==`);
        while (awal(v) + KP.batas.berkas[v].length < SASARAN_BERKAS) {
          if (cekHenti()) return henti.alasan;
          const ok = await langkahAman(`persiapan Varian ${v}`, async () => {
            if (awal(v) + KP.batas.berkas[v].length >= SASARAN_BERKAS) return;
            const nomor = awal(v) + KP.batas.berkas[v].length + 1;
            await transaksi({ akun: "account1", fungsi: "daftarBerkas", varian: v, sel: "batas-n9", nomor }, (terkirim) =>
              K.daftarBerkas(k, { pasien: "account1", isi: isi10, calon, gasLimit: R.GAS.d1(v, 0), terkirim }));
            const f = KP.batas.berkas[v].at(-1);
            log(`  Varian ${v} berkas ${nomor}/${SASARAN_BERKAS}: id ${f.id}, ${ribuan(f.gas)} gas`);
          });
          if (!ok) return henti.alasan;
        }
        if (cekHenti()) return henti.alasan;
        log(`== pencarian biner Varian ${v}: berikanIzin Account 1 → ${PENERIMA_BATAS}, 1–${SASARAN_BERKAS} berkas, ` +
          "hanya eth_estimateGas (tidak dikirim; daftar sebagian hanya untuk perkiraan ini, K23 kedua) ==");
        let selesai = false;
        if (!(await langkahAman(`perkiraan Varian ${v}`, async () => { selesai = await cariBatas(v); }))) return henti.alasan;
        if (!selesai) return henti.alasan;
      }
    } finally {
      jaga.hentikan();
    }
    const b = KP.batas.perkiraan;
    log(`RINGKASAN K39 nomor 9: Varian 1 ${b[1].batas} berkas, Varian 2 ${b[2].batas} berkas per transaksi berikanIzin ` +
      `(pembanding: perkiraan bagian 7.1 ${PEMBANDING[1].model}/${PEMBANDING[2].model}; simulator EDR ${PEMBANDING[1].simulator}/` +
      `${PEMBANDING[2].simulator}); berkas: ${path.basename(berkas.perkiraan)}, ${path.basename(berkas.persiapan)}`);
    return "batas selesai";
  }

  // =================================================================================================================
  async function modePenutup() {
    if (KP.penutup) {
      log(`Tahap 6 sudah ditutup: kalibrasi penutup sesi pasca ${KP.penutup.sesi}, blok ${KP.penutup.blok}; tidak ada transaksi`);
      return "penutup sudah ada";
    }
    log(`K39 nomor 9: ${VARIAN_BATAS.map((v) => `Varian ${v} ${KP.batas.perkiraan[v] ? `selesai (${KP.batas.perkiraan[v].batas} berkas)`
      : `belum selesai (${KP.batas.berkas[v].length} berkas persiapan)`}`).join("; ")}`);
    if (!(await langkahAman("kalibrasi penutup", () => kalibrasi("penutup")))) return henti.alasan;
    log("Tahap 6 di Sepolia ditutup dengan kiriman ke akun baru (K39 nomor 6)");
    return "kalibrasi penutup sesuai";
  }

  // =================================================================================================================
  async function modeKembali() {
    const blok = await penyedia.getBlockNumber();
    const rencana = [];
    let debu = 0;
    for (const x of peserta.slice(1)) {
      const a = alamat(x.nama);
      const [saldo, kode] = await Promise.all([penyedia.getBalance(a, blok), penyedia.getCode(a)]);
      if (kode !== "0x") throw new GalatFatal(`${x.nama} berkode; berhenti dan lapor`);
      const perkiraan = BigInt(await penyedia.send("eth_estimateGas", [{ from: a, to: a1, value: "0x1" }]));
      const gas = (perkiraan * 11n + 9n) / 10n; // perkiraan × 1,1
      const ket = KP.kembali.akun[x.nama];
      if (ket || saldo <= gas * MAKS) {
        debu += 1;
        log(`  ${String(x.i).padStart(2)}  ${x.nama.padEnd(14)} ${pendek(a)}  saldo ${eth(saldo)}; lewati (${ket ? `sudah dikembalikan sesi pasca ${ket.sesi}` : "sisa tidak cukup untuk satu kiriman"})`);
        continue;
      }
      rencana.push({ x, saldo, gas, nilai: saldo - gas * MAKS });
      log(`  ${String(x.i).padStart(2)}  ${x.nama.padEnd(14)} ${pendek(a)}  saldo ${eth(saldo)}; batas gas ${gas} (perkiraan ${perkiraan}); ` +
        `dikembalikan ${eth(saldo - gas * MAKS)}`);
    }
    if (!rencana.length) {
      log(`tidak ada saldo yang perlu dikembalikan (${debu} akun dilewati)`);
      return "tidak ada pengembalian";
    }
    const jumlahNilai = rencana.reduce((s, r) => s + r.nilai, 0n);
    log(`rencana: ${rencana.length} akun ke Account 1 ${pendek(a1)}, jumlah ${eth(jumlahNilai)} SepoliaETH (blok ${blok}); ` +
      `${debu} dilewati; tip ${gw(BIAYA.ukur.tip)} gwei, maxFeePerGas ${gw(MAKS)} gwei; sisa tiap akun = batas gas × maxFeePerGas ` +
      "− biaya nyata (tidak dapat dikembalikan tanpa biaya baru)");
    const kata = `KEMBALIKAN ${rencana.length}`;
    const jawab = await tanya(`Ketik ${kata} lalu Enter untuk mengirim ${rencana.length} kiriman (selain itu: batal): `);
    if ((jawab ?? "").trim() !== kata) {
      log("dibatalkan; tidak ada transaksi dikirim");
      return "dibatalkan";
    }
    log(`konfirmasi "${kata}" diterima ${sekarang()}`);
    const awal1 = await penyedia.getBalance(a1, blok);
    let jumlah = 0n;
    let biaya = 0n;
    let sisaDebu = 0n;
    for (const [j, rr] of rencana.entries()) {
      if (cekHenti()) break;
      const ok = await langkahAman(`pengembalian ${rr.x.nama}`, async () => {
        if (KP.kembali.akun[rr.x.nama]) return;
        const a = alamat(rr.x.nama);
        const saldo = await penyedia.getBalance(a);
        const nilai = saldo - rr.gas * MAKS;
        if (nilai <= 0n) throw new GalatFatal(`${rr.x.nama}: saldo ${saldo} tidak cukup untuk kiriman; berhenti dan lapor`);
        const { receipt: r } = await transaksi({ akun: rr.x.nama, fungsi: "pengembalian", ke: "account1", sel: "pengembalian",
          nomor: j + 1, nilai: String(nilai) }, async (terkirim) => {
          const pt = pintu[rr.x.nama];
          const kiriman = await pt.kirim({ to: a1, value: nilai, data: "0x", gasLimit: rr.gas }, { fungsi: "pengembalian", ke: "account1" });
          await terkirim(kiriman);
          return pt.tunggu(kiriman);
        });
        const [s0, s1, sx] = await Promise.all([r.blockNumber - 1, r.blockNumber, r.blockNumber].map((bk, i) =>
          s6.ulangi("saldo", () => penyedia.getBalance(i < 2 ? a1 : a, bk))));
        const fee = r.gasUsed * r.gasPrice;
        if (s1 - s0 !== nilai) throw new GalatFatal(`Account 1 bertambah ${s1 - s0} wei di blok ${r.blockNumber}, bukan ${nilai}; berhenti dan lapor`);
        if (sx !== saldo - nilai - fee) throw new GalatFatal(`saldo ${rr.x.nama} sesudah kiriman ${sx}, bukan ${saldo - nilai - fee}; berhenti dan lapor`);
        jumlah += nilai;
        biaya += fee;
        sisaDebu += sx;
        log(`  ${j + 1}/${rencana.length} ${rr.x.nama}: dikembalikan ${eth(nilai)} SepoliaETH; gas ${r.gasUsed}; biaya ${eth(fee)}; ` +
          `sisa ${sx} wei (blok ${r.blockNumber})`);
      });
      if (!ok) break;
    }
    const akhir1 = await penyedia.getBalance(a1);
    log(`pengembalian sesi ini: ${eth(jumlah)} SepoliaETH, biaya gas ${eth(biaya)}, sisa di akun turunan ${eth(sisaDebu)}; ` +
      `Account 1 ${eth(awal1)} → ${eth(akhir1)} (selisih ${eth(akhir1 - awal1)})`);
    const belum = peserta.slice(1).filter((x) => !KP.kembali.akun[x.nama] && rencana.some((r) => r.x.nama === x.nama)).length;
    return belum ? `pengembalian berhenti; ${belum} akun belum` : "pengembalian selesai";
  }

  // =================================================================================================================
  let alasan = null;
  try {
    alasan = mode === "batas" ? await modeBatas() : mode === "penutup" ? await modePenutup() : await modeKembali();
    if (!KP.berjalan) await cocokkanSaldo("akhir sesi");
  } catch (e) {
    alasan = `galat: ${e.message}`;
    throw e;
  } finally {
    catatanSesi.selesai = sekarang();
    catatanSesi.alasan = alasan ?? henti.alasan;
    keadaan.simpan();
    log(`transaksi sesi ini ${bersama.terkirim}; terpakai ${eth(bersama.anggaran.terpakai)} dari ${eth(bersama.anggaran.batas)} ` +
      `SepoliaETH; tertunda ${tertundaSesi}; lama ${((Date.now() - mulaiSesi) / 60_000).toFixed(1)} menit`);
    log(`akhir sesi pasca ${sesi}: ${catatanSesi.alasan}`);
  }
}

main().then(() => { process.exitCode = process.exitCode ?? 0; }, (e) => {
  if (e instanceof GalatTolak) {
    console.error(`DITOLAK: ${e.message}; tidak ada transaksi dikirim`);
    process.exitCode = 1;
    return;
  }
  akhiriSesi(e);
  const t = sensor(util.inspect(e)).split("\n").slice(0, 6).join("\n");
  console.error(t);
  if (logGalat) logGalat(`GALAT: ${t}`);
  process.exitCode = 1;
});
