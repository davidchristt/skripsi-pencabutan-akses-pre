// Akun pengukuran Tahap 6 (K39 nomor 4 dan 5; K38 tambahan versi 49; K18 kesatu; K36 kedelapan).
// Satu rahasia, BENIH_TAHAP6 (32 bita acak di blockchain/.env), menjadi frasa BIP-39, lalu diturunkan menurut BIP-44:
//   dompet       m/44'/60'/0'/0/i  (i >= 1; i = 0 adalah Account 1, dompetnya KUNCI_PASIEN dari .env)
//   kunci ECIES  m/44'/60'/1'/0/i  (cabang berbeda dari dompet, K18 kesatu; i = 0 juga untuk Account 1)
//   kalibrasi    m/44'/60'/2'/0/k  (alamat tujuan kiriman kalibrasi pembuka dan penutup sesi, K39 nomor 6)
// Kunci Umbral Varian 3 tidak diturunkan dari benih: dibuat klien-umbral, satu berkas per alamat (K36 kedelapan).
// Modul ini tidak mencetak apa pun. Objek dompet memuat kunci privat: jangan pernah dicetak atau ditulis ke log.
const { ethers } = require("ethers");

const JALUR = { dompet: "m/44'/60'/0'/0", ecies: "m/44'/60'/1'/0", kalibrasi: "m/44'/60'/2'/0" };
const JUMLAH_PENERIMA = 31; // 30 ulangan + 1 pemanasan per tingkat M2; dipakai bersama antartingkat dan antarvarian

const PERAN = [
  { i: 0, nama: "account1", tugas: "pemasang ketiga kontrak, sumber dana, pasien M2 n=100" },
  { i: 1, nama: "pasien-d1-r0", tugas: "pasien D1/D6 dan D2, 0 penerima aktif" },
  { i: 2, nama: "pasien-d1-r1", tugas: "pasien D1/D6 dan D2, 1 penerima aktif; lima berkas M4" },
  { i: 3, nama: "pasien-d1-r5", tugas: "pasien D1/D6 dan D2, 5 penerima aktif" },
  { i: 4, nama: "pasien-d1-r10", tugas: "pasien D1/D6 dan D2, 10 penerima aktif" },
  { i: 5, nama: "pasien-m2-n1", tugas: "pasien M2/D7 dan M3, 1 berkas" },
  { i: 6, nama: "pasien-m2-n10", tugas: "pasien M2/D7 dan M3, 10 berkas" },
  { i: 7, nama: "pasien-m2-n50", tugas: "pasien M2/D7 dan M3, 50 berkas" },
  ...Array.from({ length: JUMLAH_PENERIMA }, (_, j) => ({
    i: 8 + j, nama: `penerima-${String(j + 1).padStart(2, "0")}`, tugas: "penerima bersama (susunan A)" })),
];

function cabang(benih, jalur) {
  const entropi = ethers.getBytes(benih);
  if (entropi.length !== 32) throw new Error("BENIH_TAHAP6 harus 32 bita");
  return ethers.HDNodeWallet.fromMnemonic(ethers.Mnemonic.fromEntropy(entropi), jalur);
}

/** Seluruh peserta: { i, nama, tugas, dompet, ecies: { kunciPrivat, kunciPublik } }; kunciPublik 33 bita (K15). */
function turunkan(benih, kunciAccount1) {
  const d = cabang(benih, JALUR.dompet);
  const e = cabang(benih, JALUR.ecies);
  return PERAN.map((p) => {
    const dompet = p.i === 0 ? new ethers.Wallet(kunciAccount1) : d.deriveChild(p.i);
    const k = e.deriveChild(p.i);
    return { ...p, dompet, ecies: { kunciPrivat: k.privateKey, kunciPublik: ethers.SigningKey.computePublicKey(k.privateKey, true) } };
  });
}

/** Alamat tujuan kiriman kalibrasi ke-k; tidak pernah dipakai mengirim. */
const alamatKalibrasi = (benih, k) => cabang(benih, JALUR.kalibrasi).deriveChild(k).address;

module.exports = { JALUR, JUMLAH_PENERIMA, PERAN, turunkan, alamatKalibrasi };
