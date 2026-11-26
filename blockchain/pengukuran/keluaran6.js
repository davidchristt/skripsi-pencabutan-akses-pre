// Keluaran dan keadaan skrip pengukuran Tahap 6 (rincian RP6 dan RP8; rancangan checkpoint, Catatan Pengerjaan Tahap 6
// bagian 7.5). Semua berkas di results/pengukuran/sepolia/ ditulis baris demi baris (tahan putus):
//   varian{1,2,3}.csv   dua belas kolom K19 (shared/instrumentasi.js), satu baris per nilai terukur
//   persiapan.csv       dua belas kolom, berkas persiapan (kode D1, catatan persiapan=ya;tujuan=…)
//   dibuang.csv         ulangan yang dibuang: sebab dan hash
//   transaksi_sesiNN.csv  per transaksi, format Tahap 6 (sepolia6.KOLOM_TRANSAKSI) ditambah varian, sel, nomor
//   sesiNN_log.txt      log sesi (lewat penyensor); sesiNN_proxy_log.txt keluaran proxy pengukuran
//   keadaan.json        kemajuan dan alamat kontrak, tanpa rahasia dan tanpa alamat peserta; ditulis atomik
// Modul ini tidak mencetak apa pun selain lewat fungsi log yang diberikan.
const fs = require("fs");
const path = require("path");
const s6 = require("./sepolia6");

const KOLOM_DIBUANG = ["waktu", "sesi", "varian", "sel", "nomor", "sebab", "hash", "catatan"];
const KOLOM_TRANSAKSI = [...s6.KOLOM_TRANSAKSI, "varian", "sel", "nomor"];
const dua = (n) => String(n).padStart(2, "0");

/** Sel CSV (RFC 4180), sama dengan shared/instrumentasi.js. */
function selCsv(v) {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Kolom catatan K19 kelima: kunci=nilai dipisah titik koma; ";" dan "=" ditolak. Nilai null/undefined dilewati. */
function keCatatan(catatan) {
  return Object.entries(catatan).filter(([, v]) => v !== null && v !== undefined).map(([k, v]) => {
    if (/[;=]/.test(`${k}${v}`)) throw new Error(`catatan tidak boleh memuat ";" atau "=": ${k}`);
    return `${k}=${v}`;
  }).join(";");
}

/** Menulis berkas utuh secara atomik (berkas sementara lalu ganti nama); diulang sebentar bila berkas sedang dibuka. */
function tulisAtomik(berkas, isi) {
  const sementara = `${berkas}.sementara`;
  fs.writeFileSync(sementara, isi);
  for (let i = 0; ; i++) {
    try {
      fs.renameSync(sementara, berkas);
      return;
    } catch (e) {
      if (i >= 20 || !["EPERM", "EACCES", "EBUSY"].includes(e.code)) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
}

/**
 * Keluaran satu sesi. `sensor`: penyensor log (sepolia6.buatSensor). `koneksi`: koneksi internet sesi ini (utama atau
 * lain), ditulis di kolom catatan setiap baris bersama `sesi`; kata "jaringan" hanya untuk jaringan blockchain (K19;
 * K39 tambahan versi 55).
 */
async function bukaKeluaran({ folder, sesi, koneksi, sensor, jaringan = "sepolia", gema = true }) {
  const { KOLOM, SATUAN } = await import("../../shared/instrumentasi.js");
  fs.mkdirSync(folder, { recursive: true });
  const berkas = {
    log: path.join(folder, `sesi${dua(sesi)}_log.txt`),
    proxy: path.join(folder, `sesi${dua(sesi)}_proxy_log.txt`),
    transaksi: path.join(folder, `transaksi_sesi${dua(sesi)}.csv`),
    persiapan: path.join(folder, "persiapan.csv"),
    dibuang: path.join(folder, "dibuang.csv"),
    varian: (v) => path.join(folder, `varian${v}.csv`),
  };
  const tambah = (b, kolom, sel) => {
    if (!fs.existsSync(b)) fs.writeFileSync(b, `${kolom.join(",")}\n`);
    fs.appendFileSync(b, `${sel.map(selCsv).join(",")}\n`);
  };

  const log = (teks) => {
    const t = sensor(teks);
    if (gema) console.log(t);
    fs.appendFileSync(berkas.log, `${t}\n`);
  };

  /** Satu baris dua belas kolom. */
  const barisUkur = (b, { varian, kode, nomor, nilai, alamatKontrak, ukuranBerkas, jumlahPenerima, jumlahBerkasPasien, catatan }) => {
    if (!(kode in SATUAN)) throw new Error(`kode metrik tidak dikenal: ${kode}`);
    tambah(b, KOLOM, [new Date().toISOString(), varian, kode, nomor, String(nilai), SATUAN[kode], alamatKontrak, jaringan,
      ukuranBerkas, jumlahPenerima, jumlahBerkasPasien, keCatatan({ ...catatan, sesi, koneksi })]);
  };

  return {
    berkas,
    log,
    ukur: (isi) => barisUkur(berkas.varian(isi.varian), isi),
    persiapan: (isi) => barisUkur(berkas.persiapan, { ...isi, catatan: { persiapan: "ya", ...isi.catatan } }),
    dibuang: ({ varian, sel, nomor, sebab, hash, catatan = {} }) => tambah(berkas.dibuang, KOLOM_DIBUANG,
      [new Date().toISOString(), sesi, varian, sel, nomor, sebab, hash ?? "", keCatatan(catatan)]),
    /** Baris transaksi dari PintuTahap6 (baris.nilai, biaya, dst. BigInt) beserta konteksnya. */
    transaksi: (c, { varian = "", sel = "", nomor = "" } = {}) => tambah(berkas.transaksi, KOLOM_TRANSAKSI,
      [c.urutan, c.akun, c.fungsi, c.ke, c.nilai, c.hash, c.nonce, c.blokKirim, c.blokMasuk, c.tip, c.maks, c.baseFee, c.harga,
        c.batasGas, c.gas, c.biaya, c.status, varian, sel, nomor]),
  };
}

/** Baris CSV sederhana (tanpa sel berkutip yang memuat baris baru): cukup untuk berkas transaksi buatan skrip ini. */
function bacaCsv(berkas) {
  const baris = fs.readFileSync(berkas, "utf8").split(/\r?\n/).filter(Boolean);
  const kepala = baris.shift().split(",");
  return baris.map((b) => {
    const sel = [];
    let s = "";
    let kutip = false;
    for (let i = 0; i < b.length; i++) {
      const c = b[i];
      if (kutip) {
        if (c === '"' && b[i + 1] === '"') { s += '"'; i++; } else if (c === '"') kutip = false; else s += c;
      } else if (c === '"') kutip = true;
      else if (c === ",") { sel.push(s); s = ""; } else s += c;
    }
    sel.push(s);
    return Object.fromEntries(kepala.map((k, i) => [k, sel[i]]));
  });
}

/**
 * Biaya gas yang sudah terpakai menurut berkas transaksi: pendanaan (results/tahap6/pendanaan) dan semua sesi
 * pengukuran. Mengembalikan { pendanaan, pengukuran, nilaiKalibrasi, jumlah, hash } dalam wei.
 */
function terpakaiDariBerkas(akarRepo, folder) {
  const hasil = { pendanaan: 0n, pengukuran: 0n, nilaiKalibrasi: 0n, jumlah: 0, hash: new Set() };
  const folderDana = path.join(akarRepo, "results", "tahap6", "pendanaan");
  const dana = fs.existsSync(folderDana) ? fs.readdirSync(folderDana).filter((n) => /_transaksi\.csv$/.test(n)) : [];
  for (const n of dana) for (const r of bacaCsv(path.join(folderDana, n))) if (r.status !== "") hasil.pendanaan += BigInt(r.biaya_wei);
  const sesi = fs.existsSync(folder) ? fs.readdirSync(folder).filter((n) => /^transaksi_sesi\d+\.csv$/.test(n)).sort() : [];
  for (const n of sesi) {
    for (const r of bacaCsv(path.join(folder, n))) {
      const h = r.hash.toLowerCase();
      if (hasil.hash.has(h)) continue; // satu transaksi dihitung sekali
      hasil.hash.add(h);
      hasil.pengukuran += BigInt(r.biaya_wei);
      if (r.fungsi === "kalibrasi" && r.status === "1") hasil.nilaiKalibrasi += BigInt(r.nilai_wei);
      hasil.jumlah += 1;
    }
  }
  return hasil;
}

/** keadaan.json: dibaca sekali, diubah di memori, ditulis atomik setiap kali `simpan()` dipanggil. */
class Keadaan {
  constructor(berkas) {
    this.berkas = berkas;
    this.isi = fs.existsSync(berkas) ? JSON.parse(fs.readFileSync(berkas, "utf8")) : null;
  }
  get ada() { return this.isi !== null; }
  baru(isi) { this.isi = isi; this.simpan(); }
  simpan() {
    this.isi.diperbarui = new Date().toISOString();
    tulisAtomik(this.berkas, `${JSON.stringify(this.isi, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2)}\n`);
  }
}

module.exports = { bukaKeluaran, keCatatan, bacaCsv, terpakaiDariBerkas, Keadaan, tulisAtomik, dua, KOLOM_TRANSAKSI };
