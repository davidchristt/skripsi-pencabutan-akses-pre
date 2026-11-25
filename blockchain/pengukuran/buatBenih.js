// Pembangkit BENIH_TAHAP6 (K39 nomor 5; K38 tambahan versi 49). Membangkitkan 32 bita acak dan menuliskannya
// langsung ke blockchain/.env, tanpa menampilkannya dan tanpa lewat baris perintah, sehingga tidak masuk riwayat
// terminal. Tidak pernah menimpa: bila BENIH_TAHAP6 sudah ada, hanya menampilkan daftar peran dari benih yang ada.
// Menolak bila .env tidak ada atau tidak diabaikan Git. Yang dicetak hanya peran, jalur turunan, dan alamat
// tujuh karakter (0x + lima, K27). Turunan dan peran ada di pengukuran/akun.js.
// Jalankan dari folder blockchain:  node pengukuran/buatBenih.js
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");
const { ethers } = require("ethers");
const akun = require("./akun");

const BERKAS_ENV = path.join(__dirname, "..", ".env");
const pendek = (a) => `${a.slice(0, 7)}…`;

function main() {
  if (!fs.existsSync(BERKAS_ENV)) throw new Error("blockchain/.env tidak ada");
  try {
    execFileSync("git", ["check-ignore", "-q", BERKAS_ENV], { cwd: path.dirname(BERKAS_ENV) });
  } catch {
    throw new Error("blockchain/.env tidak diabaikan Git; berhenti tanpa menulis");
  }
  const isi = fs.readFileSync(BERKAS_ENV, "utf8");
  if (/^\s*BENIH_TAHAP6\s*=/m.test(isi)) {
    console.log("BENIH_TAHAP6 sudah ada di blockchain/.env dan tidak ditimpa. Daftar peran dari benih yang ada:");
  } else {
    const akhir = isi.includes("\r\n") ? "\r\n" : "\n";
    const awal = isi.length === 0 || isi.endsWith("\n") ? "" : akhir;
    fs.appendFileSync(BERKAS_ENV, `${awal}BENIH_TAHAP6=0x${crypto.randomBytes(32).toString("hex")}${akhir}`);
    console.log("BENIH_TAHAP6 dibangkitkan (32 bita acak) dan ditulis ke blockchain/.env; nilainya tidak ditampilkan.");
  }

  process.loadEnvFile(BERKAS_ENV);
  const benih = (process.env.BENIH_TAHAP6 ?? "").trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(benih)) throw new Error("BENIH_TAHAP6 di .env tidak berbentuk 0x dan 64 digit heksadesimal");
  const k1 = (process.env.KUNCI_PASIEN ?? "").trim();
  const peserta = akun.turunkan(benih, k1.startsWith("0x") ? k1 : `0x${k1}`);
  if (!peserta[0].dompet.address.toLowerCase().startsWith("0xe949b")) throw new Error("KUNCI_PASIEN bukan Account 1 (0xe949b…)");

  // Tidak ada alamat ganda, dan tidak satu pun sama dengan 20 akun uji Hardhat (K18: akun itu dilarang di Sepolia)
  const hardhat = ethers.HDNodeWallet.fromPhrase("test test test test test test test test test test test junk", undefined,
    "m/44'/60'/0'/0");
  const uji = new Set(Array.from({ length: 20 }, (_, i) => hardhat.deriveChild(i).address.toLowerCase()));
  const kalibrasi = [0, 1, 2].map((k) => akun.alamatKalibrasi(benih, k));
  const semua = [...peserta.map((p) => p.dompet.address), ...kalibrasi].map((a) => a.toLowerCase());
  if (new Set(semua).size !== semua.length) throw new Error("ada alamat turunan ganda");
  if (semua.some((a) => uji.has(a))) throw new Error("alamat turunan sama dengan akun uji Hardhat");
  const ecies = peserta.map((p) => p.ecies.kunciPublik.toLowerCase());
  if (new Set(ecies).size !== ecies.length) throw new Error("ada kunci ECIES ganda");

  console.log(`dompet ${akun.JALUR.dompet}/i (i = 0: KUNCI_PASIEN); ECIES ${akun.JALUR.ecies}/i; kalibrasi ${akun.JALUR.kalibrasi}/k`);
  for (const p of peserta) console.log(`  ${String(p.i).padStart(2)}  ${p.nama.padEnd(14)} ${pendek(p.dompet.address)}  ${p.tugas}`);
  console.log(`  kalibrasi k = 0, 1, 2: ${kalibrasi.map(pendek).join(", ")}`);
  console.log(`${peserta.length} peserta (8 pasien termasuk Account 1, ${akun.JUMLAH_PENERIMA} penerima); ${peserta.length - 1} akun ` +
    "turunan perlu didanai. Tidak ada alamat ganda; tidak satu pun akun uji Hardhat.");
}

try {
  main();
} catch (e) {
  console.error(`GALAT: ${e.message}`);
  process.exitCode = 1;
}
