// Rencana pengukuran Tahap 6 = RA2 (K39 nomor 1–4; rincian RP2 dan RP3, disetujui peneliti 26 November 2026).
// Modul murni: daftar unit kerja, urutan varian, peserta per peran, dan batas gas per transaksi. Tidak ada I/O.
const { PERAN } = require("./akun");

const VARIAN = ["1", "2", "3"];
const NAMA_KONTRAK = { 1: "VarianStatis", 2: "VarianRotasiKunci", 3: "VarianPRE" };
// Berkas pengukuran K30 (RP1, commit 9f2bbdc); SHA-256 dicocokkan dengan testdata/pengukuran/SHA256SUMS.txt saat mulai
const UKURAN = [
  { label: "10KB", berkas: "fhir_10KB.json", bita: 10_240 },
  { label: "100KB", berkas: "fhir_100KB.json", bita: 102_400 },
  { label: "1MB", berkas: "fhir_1MB.json", bita: 1_048_576 },
  { label: "5MB", berkas: "fhir_5MB.json", bita: 5_242_880 },
  { label: "10MB", berkas: "fhir_10MB.json", bita: 10_485_760 },
];
const ULANGAN = 30; // D1/D6, M2/D7, M3, M4 (K39 nomor 2); setiap sel ditambah satu pemanasan bernomor 0
const ULANGAN_D2 = 10; // D2 gas saja (K39 nomor 2)
const TINGKAT_R = [0, 1, 5, 10]; // penerima aktif D1 dan D2 (K24 tambahan 29 Oktober)
const TINGKAT_N = [1, 10, 50, 100]; // jumlah berkas M2 (K39 nomor 1, berlaku sesudah gerbang P6 lulus)

const PASIEN_D1 = { 0: "pasien-d1-r0", 1: "pasien-d1-r1", 5: "pasien-d1-r5", 10: "pasien-d1-r10" };
const PASIEN_M2 = { 1: "pasien-m2-n1", 10: "pasien-m2-n10", 50: "pasien-m2-n50", 100: "account1" };
const PENERIMA = PERAN.filter((p) => p.nama.startsWith("penerima-")).map((p) => p.nama); // 31, dipakai bersama
const PEMBACA_M4 = "penerima-01"; // penerima aktif pasien D1 r = 1

/**
 * Calon penerima M2 bagi seorang pasien di satu kontrak, berurutan: 31 penerima bersama (susunan A), lalu pasien lain
 * sebagai cadangan bila ada ulangan yang dibuang atau pemanasan tambahan. Semuanya "baru bagi pasien itu" selama belum
 * pernah diberi izin olehnya di kontrak itu (K39 nomor 4).
 */
const calonPenerima = (pasien) => [...PENERIMA, ...PERAN.filter((p) => !p.nama.startsWith("penerima-") && p.nama !== pasien)
  .map((p) => p.nama)];

/** Urutan varian dalam satu ulangan (P-5, RP3): bergilir 1-2-3, 2-3-1, 3-1-2; "per-varian" selalu 1-2-3. */
function urutanVarian(k, cara = "bergilir") {
  if (cara !== "bergilir") return [...VARIAN];
  const g = k % VARIAN.length;
  return [...VARIAN.slice(g), ...VARIAN.slice(0, g)];
}

/**
 * Unit kerja berurutan. `latensi`: unit memuat ukuran latensi (tidak dijalankan pada BAGIAN=gas). `bergantung`: unit yang
 * harus selesai lebih dahulu. D2 memakai berkas D2 pasien D1 yang didaftarkan saat persiapan, sehingga dapat berjalan
 * tanpa menunggu sel D1; M3 menunggu M2 tingkat yang sama.
 */
function susunUnit() {
  const persiapan = VARIAN.map((v) => `persiapan:${v}`);
  const unit = VARIAN.map((v) => ({ id: `persiapan:${v}`, jenis: "persiapan", varian: v, latensi: false, bergantung: [] }));
  for (const u of UKURAN) {
    unit.push({ id: `d1:${u.label}:r0`, jenis: "d1", ukuran: u, r: 0, pasien: PASIEN_D1[0], ulangan: ULANGAN, latensi: true,
      bergantung: persiapan });
  }
  for (const r of [1, 5, 10]) {
    unit.push({ id: `d1:10KB:r${r}`, jenis: "d1", ukuran: UKURAN[0], r, pasien: PASIEN_D1[r], ulangan: ULANGAN, latensi: true,
      bergantung: persiapan });
  }
  for (const r of TINGKAT_R) {
    unit.push({ id: `d2:r${r}`, jenis: "d2", ukuran: UKURAN[0], r, pasien: PASIEN_D1[r], ulangan: ULANGAN_D2, latensi: false,
      bergantung: persiapan });
  }
  for (const u of UKURAN) {
    unit.push({ id: `m4:${u.label}`, jenis: "m4", ukuran: u, r: 1, pasien: PASIEN_D1[1], pembaca: PEMBACA_M4, ulangan: ULANGAN,
      latensi: true, bergantung: persiapan });
  }
  for (const n of TINGKAT_N) {
    unit.push({ id: `m2:n${n}`, jenis: "m2", n, pasien: PASIEN_M2[n], ulangan: ULANGAN, latensi: true, bergantung: persiapan });
    unit.push({ id: `m3:n${n}`, jenis: "m3", n, pasien: PASIEN_M2[n], ulangan: ULANGAN, latensi: false, bergantung: [`m2:n${n}`] });
  }
  return unit;
}

// Gas simulasi EDR 0.25.0 aturan Amsterdam, keadaan tetap, bungkusan tanpa akhiran 0x00 (Catatan Pengerjaan Tahap 6
// bagian 3.3). Di Sepolia gas sebenarnya sedikit lebih rendah (−900 per slot dingin, bagian 6.12), kecuali pemasangan
// (+1.000). Dipakai hanya untuk batas gas transaksi (RP5), bukan sebagai data.
const SLOT_BARU = 97_920n;
const GAS_SIM = {
  1: { pasang: 8_322_463n, kunci: 352_474n, verif: 0n, d1: (r) => 1_609_119n + 669_962n * r, d2: () => 593_262n,
    m2: (n) => 133_715n + 672_910n * n, m3: 30_872n },
  2: { pasang: 8_899_297n, kunci: 352_474n, verif: 0n, d1: (r) => 1_609_173n + 670_036n * r,
    d2: (r) => 1_263_962n + 669_897n * r, m2: (n) => 134_320n + 673_166n * n, m3: 30_894n },
  3: { pasang: 7_809_033n, kunci: 352_438n, verif: 352_437n, d1: () => 1_719_463n, d2: () => 1_374_152n,
    m2: () => 132_551n, m3: 30_894n },
};
const BATAS_GAS_TERTINGGI = 70_000_000n; // batas gas yang sudah diuji gerbang P6 (K39 nomor 8)

/** Batas gas = gas simulasi × 1,05 (dibulatkan ke atas) ditambah tambahan, paling tinggi 70 juta (RP5). */
function batasGas(gasSimulasi, tambahan = 0n) {
  const b = (gasSimulasi * 105n + 99n) / 100n + tambahan;
  return b > BATAS_GAS_TERTINGGI ? BATAS_GAS_TERTINGGI : b;
}

const GAS = {
  pasang: (v) => batasGas(GAS_SIM[v].pasang, 2_000n),
  kunci: (v) => batasGas(GAS_SIM[v].kunci),
  verif: (v) => batasGas(GAS_SIM[v].verif),
  // daftarBerkas: dua slot tambahan untuk berkas pertama kontrak (jumlahBerkas) dan berkas pertama pasien
  d1: (v, r) => batasGas(GAS_SIM[v].d1(BigInt(r)), 2n * SLOT_BARU),
  d2: (v, r) => batasGas(GAS_SIM[v].d2(BigInt(r))),
  m2: (v, n) => batasGas(GAS_SIM[v].m2(BigInt(n))),
  m3: (v) => batasGas(GAS_SIM[v].m3 + 20_000n),
};

module.exports = { VARIAN, NAMA_KONTRAK, UKURAN, ULANGAN, ULANGAN_D2, TINGKAT_R, TINGKAT_N, PASIEN_D1, PASIEN_M2, PENERIMA,
  PEMBACA_M4, calonPenerima, urutanVarian, susunUnit, GAS_SIM, GAS, BATAS_GAS_TERTINGGI, SLOT_BARU };
