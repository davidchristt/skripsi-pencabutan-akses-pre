// Operasi sisi klien pengukuran Tahap 6 untuk ketiga varian (K38 kelima; rincian RP5 dan RP7, disetujui peneliti
// 26 November 2026). Alur tiap operasi mengikuti adaptor skenario (blockchain/skenario/varian1-3.js), dengan dua beda:
// pembacaan yang sama dalam satu operasi dibaca sekali, dan kiriman dipisah dari penantian tanda terima agar selang
// berakhir saat eth_sendRawTransaction menjawab (PintuTahap6.kirim).
// Selang diukur dengan performance.now(). `rpc` = permintaan baca JSON-RPC klien lewat penyedia terhitung selama selang
// (tanpa permintaan berkelompok); `rpcMs` = jumlah waktu tunggu pembacaan itu (K39 tambahan versi 55: pembacaan di dalam
// proxy Varian 3 tidak termasuk, dihitung pada rpc_proxy); `kirimMs` = waktu tunggu eth_sendRawTransaction, dicatat
// terpisah agar rpc + kiriman = seluruh permintaan RPC di dalam selang (RP5); `rpc429` = jawaban 429 yang diulang
// otomatis oleh ethers di dalam selang. Penanda denyut mencatat jeda terpanjang di dalam selang, agar selang yang
// terpotong laptop tidur dapat dibuang. Pembacaan rantai di dalam selang berurutan (P-3 pilihan a) kecuali konteks
// meminta serentak (k.serentak, P-3 pilihan b).
// Setiap operasi bertransaksi memanggil `terkirim(kiriman)` sesudah selang dan sebelum menunggu tanda terima, agar
// pemanggil dapat mencatat hash di luar selang. Modul ini tidak mencetak apa pun dan tidak menulis kunci ke mana pun.
const { performance } = require("perf_hooks");
const { ethers } = require("ethers");
const L = require("../skenario/layananVarian3");

const PANJANG_CAPSULE = 98;
const PANJANG_BAHAN = 170; // capsule 98 + ciphertext kunci 72 (K9)
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const bita = (heks) => ethers.getBytes(heks).length;
const hex = (b) => ethers.hexlify(b);
const nolAkhir = (b) => (b[b.length - 1] === 0 ? 1 : 0); // bungkusan berakhiran 0x00 (K38 pertama)

let m; // modul shared (ESM), dimuat sekali dan satu per satu (pola adaptor skenario)
async function shared() {
  if (!m) {
    const isi = {};
    for (const n of ["enkripsi", "integritas", "ipfs", "ecies"]) Object.assign(isi, await import(`../../shared/${n}.js`));
    m = isi;
  }
  return m;
}

/**
 * Penyedia JSON-RPC yang menghitung permintaan dan lama tunggunya (RP5): satu permintaan per kiriman HTTP
 * (batchMaxCount 1, tanpa jeda pengelompokan); eth_sendRawTransaction dihitung terpisah dari pembacaan. Jawaban 429
 * tetap diulang ethers seperti bawaan, tetapi dihitung.
 */
class PenyediaTerhitung extends ethers.JsonRpcProvider {
  constructor(url, chainId) {
    const permintaan = new ethers.FetchRequest(url);
    let hitung429 = () => {};
    permintaan.retryFunc = async () => { hitung429(); return true; };
    super(permintaan, chainId, { staticNetwork: true, batchMaxCount: 1 });
    hitung429 = () => { this.jumlah429 += 1; };
    this.jumlah = 0;
    this.ms = 0;
    this.jumlahKirim = 0;
    this.msKirim = 0;
    this.jumlah429 = 0;
  }
  async _send(muatan) {
    const t0 = performance.now();
    try {
      return await super._send(muatan);
    } finally {
      const daftar = Array.isArray(muatan) ? muatan : [muatan];
      const ms = performance.now() - t0;
      if (daftar.length === 1 && daftar[0].method === "eth_sendRawTransaction") {
        this.jumlahKirim += 1;
        this.msKirim += ms;
      } else {
        this.jumlah += daftar.length;
        this.ms += ms;
      }
    }
  }
}

/** Penanda denyut tiap detik; `selesai()` mengembalikan jeda terpanjang (ms) sejak `mulai()`. */
function buatJaga() {
  let terakhir = Date.now();
  let jedaMaks = 0;
  const t = setInterval(() => {
    const s = Date.now();
    if (s - terakhir > jedaMaks) jedaMaks = s - terakhir;
    terakhir = s;
  }, 1000);
  t.unref();
  return {
    mulai() { terakhir = Date.now(); jedaMaks = 0; },
    selesai() { return Math.max(jedaMaks, Date.now() - terakhir); },
    hentikan() { clearInterval(t); },
  };
}

/**
 * Menjalankan `fn` sebagai satu selang terukur. `k.tunda(true/false)` (bila ada) menahan penulisan log selama selang,
 * agar baris log PintuTahap6.kirim tidak ikut terukur; baris yang tertahan ditulis sesudah jam dihentikan.
 */
async function selang(k, fn) {
  const p = k.penyediaUkur;
  const [r0, ms0, k0, km0, t4290] = [p.jumlah, p.ms, p.jumlahKirim, p.msKirim, p.jumlah429];
  k.tunda?.(true);
  k.jaga.mulai();
  const t0 = performance.now();
  let ms;
  let jeda;
  let hasil;
  try {
    hasil = await fn();
  } finally {
    ms = performance.now() - t0;
    jeda = k.jaga.selesai();
    k.tunda?.(false);
  }
  return { ms, rpc: p.jumlah - r0, rpcMs: p.ms - ms0, kirimMs: p.jumlahKirim > k0 ? p.msKirim - km0 : null,
    rpc429: p.jumlah429 - t4290, jeda, hasil };
}

/** Beberapa pembacaan: berurutan (P-3 a) atau serentak (P-3 b). */
async function baca(k, fns) {
  if (k.serentak) return Promise.all(fns.map((f) => f()));
  const hasil = [];
  for (const f of fns) hasil.push(await f());
  return hasil;
}

async function kunciPublikWajib(kontrak, alamat, nama) {
  const kp = await kontrak.kunciPublik(alamat);
  if (kp === "0x") throw new Error(`${nama} belum mendaftarkan kunci publik`);
  return kp;
}

/*
 * Konteks per varian `k`: { v, alamatKontrak, kontrak (penyedia terhitung), kontrakLain (penyedia biasa), penyediaUkur,
 * penyediaLain, jaga, serentak, pintu(nama), peserta(nama), alamat(nama) }. `pintu(nama)` = PintuTahap6 akun itu.
 */

/** Penerima aktif di antara calon (alamat), lewat izinAktif (K38 kelima; tanpa pencarian event, K33). */
async function aktifDari(k, kontrak, pasien, calon) {
  const status = await baca(k, calon.map((a) => () => kontrak.izinAktif(pasien, a)));
  return calon.filter((_, i) => status[i]);
}

/**
 * Berkas baru oleh pasien sendiri: D1 (gas), D3 (bita bahan kunci), D4 (operasi), D6 (selang sampai kiriman). Dipakai
 * juga untuk berkas persiapan. `calon`: nama calon penerima (P-4); Varian 3 tidak memakainya.
 */
async function daftarBerkas(k, { pasien, isi, calon, gasLimit, terkirim = async () => {} }) {
  const ap = k.alamat(pasien);
  const pintu = k.pintu(pasien);
  const { buatKunci, enkripsi, unggah, hashBerkas, bungkus } = await shared();
  const blokKirim = await k.penyediaLain.getBlockNumber();
  const ukur = await selang(k, async () => {
    if (k.v === "3") {
      const kp = await kunciPublikWajib(k.kontrak, ap, pasien);
      const kunciAes = buatKunci();
      const objek = await enkripsi(kunciAes, isi);
      const cid = await unggah(objek);
      const hash = await hashBerkas(objek); // K37
      const c = await L.klien("/enkripsi", { kunciPublikPasien: kp, kunciAes: hex(kunciAes) });
      const bahan = ethers.concat([c.capsule, c.ciphertextKunci]);
      if (bita(bahan) !== PANJANG_BAHAN) throw new Error(`bahan kunci ${bita(bahan)} bita, bukan ${PANJANG_BAHAN}`);
      const data = k.kontrak.interface.encodeFunctionData("daftarBerkas", [ap, cid, hash, bahan]);
      const kiriman = await pintu.kirim({ to: k.alamatKontrak, data, gasLimit },
        { fungsi: "daftarBerkas", penyedia: k.penyediaUkur, blokKirim });
      return { kiriman, d3: PANJANG_BAHAN, ops: { aes: 1, sha256: 1, umbral: 1 }, nol: null, aktif: [] };
    }
    const aktif = await aktifDari(k, k.kontrak, ap, calon.map(k.alamat));
    const kunciAes = buatKunci();
    const objek = await enkripsi(kunciAes, isi);
    const cid = await unggah(objek);
    const hash = await hashBerkas(objek); // K37
    const kunci = await baca(k, [ap, ...aktif].map((a) => () => kunciPublikWajib(k.kontrak, a, a)));
    const semua = [];
    for (const kp of kunci) semua.push(await bungkus(kp, kunciAes));
    const data = k.kontrak.interface.encodeFunctionData("daftarBerkas", [ap, cid, hash, semua[0], aktif, semua.slice(1)]);
    const kiriman = await pintu.kirim({ to: k.alamatKontrak, data, gasLimit },
      { fungsi: "daftarBerkas", penyedia: k.penyediaUkur, blokKirim });
    return { kiriman, d3: semua.reduce((n, b) => n + b.length, 0), ops: { aes: 1, sha256: 1, ecies: semua.length },
      nol: semua.reduce((n, b) => n + nolAkhir(b), 0), aktif };
  });
  await terkirim(ukur.hasil.kiriman);
  const { baris, receipt } = await pintu.tunggu(ukur.hasil.kiriman);
  const ev = receipt.logs.map((l) => { try { return k.kontrak.interface.parseLog(l); } catch { return null; } })
    .find((e) => e?.name === "BerkasDidaftarkan");
  if (!ev) throw new Error("event BerkasDidaftarkan tidak ditemukan");
  const { d3, ops, nol, aktif } = ukur.hasil;
  return { ukur, baris, receipt, gas: receipt.gasUsed, id: ev.args.idBerkas, d3, d4: Object.values(ops).reduce((a, b) => a + b, 0),
    ops, nol, jumlahAktif: aktif.length };
}

/** Versi baru oleh pasien sendiri (D2, gas saja). Varian 1 memakai kunci lama (K2); Varian 2 dan 3 kunci baru. */
async function tambahVersi(k, { pasien, id, isi, calon, gasLimit, terkirim = async () => {} }) {
  const a = k.alamat(pasien);
  const pintu = k.pintu(pasien);
  const { buatKunci, enkripsi, unggah, hashBerkas, bungkus, buka } = await shared();
  let data;
  let nol = null;
  let jumlahAktif = 0;
  if (k.v === "1") {
    const b = await k.kontrakLain.bungkusan(id, a);
    const kunciAes = await buka(k.peserta(pasien).ecies.kunciPrivat, ethers.getBytes(b));
    const objek = await enkripsi(kunciAes, isi); // IV baru (K21)
    const cid = await unggah(objek);
    data = k.kontrak.interface.encodeFunctionData("tambahVersi", [id, cid, await hashBerkas(objek)]);
  } else if (k.v === "2") {
    const aktif = await aktifDari({ serentak: false }, k.kontrakLain, a, calon.map(k.alamat));
    jumlahAktif = aktif.length;
    const kunciAes = buatKunci();
    const objek = await enkripsi(kunciAes, isi);
    const cid = await unggah(objek);
    const hash = await hashBerkas(objek);
    const bp = await bungkus(await kunciPublikWajib(k.kontrakLain, a, pasien), kunciAes);
    const bPenerima = [];
    for (const x of aktif) bPenerima.push(await bungkus(await kunciPublikWajib(k.kontrakLain, x, x), kunciAes));
    nol = [bp, ...bPenerima].reduce((n, b) => n + nolAkhir(b), 0);
    data = k.kontrak.interface.encodeFunctionData("tambahVersi", [id, cid, hash, bp, aktif, bPenerima]);
  } else {
    const kunciAes = buatKunci();
    const objek = await enkripsi(kunciAes, isi);
    const cid = await unggah(objek);
    const hash = await hashBerkas(objek);
    const c = await L.klien("/enkripsi", { kunciPublikPasien: await kunciPublikWajib(k.kontrakLain, a, pasien),
      kunciAes: hex(kunciAes) });
    data = k.kontrak.interface.encodeFunctionData("tambahVersi", [id, cid, hash, ethers.concat([c.capsule, c.ciphertextKunci])]);
  }
  const blokKirim = await k.penyediaLain.getBlockNumber();
  const kiriman = await pintu.kirim({ to: k.alamatKontrak, data, gasLimit }, { fungsi: "tambahVersi", blokKirim });
  await terkirim(kiriman);
  const { baris, receipt } = await pintu.tunggu(kiriman);
  return { baris, receipt, gas: receipt.gasUsed, nol, jumlahAktif };
}

/**
 * Pemberian izin oleh pasien kepada penerima baru: M2 (gas), D5 (operasi), D7 (selang), M5 (Varian 3, durasi /kfrag).
 * Varian 1–2: selang = membaca, membuka, membungkus ulang seluruh bungkusan pasien, lalu kirim (K38 kelima); daftar
 * berkas = daftarBerkasPasien, tanpa ganda (K23 kedua). Varian 3: selang 1 = kunci publik penerima, /kfrag, kirim;
 * selang 2 = POST /kfrag sesudah transaksi masuk (dan terkonfirmasi pada R1); D7 = jumlah keduanya. Juga dipakai untuk
 * izin persiapan; pada pasien tanpa berkas daftarnya kosong.
 */
async function berikanIzin(k, { pasien, penerima, gasLimit, tungguProxyBlok = 0, catat = () => {}, terkirim = async () => {} }) {
  const ap = k.alamat(pasien);
  const ar = k.alamat(penerima);
  const pintu = k.pintu(pasien);
  const { bungkus, buka } = await shared();
  const blokKirim = await k.penyediaLain.getBlockNumber();
  const ukur = await selang(k, async () => {
    if (k.v === "3") {
      const kp = await kunciPublikWajib(k.kontrak, ar, penerima);
      const kf = await L.klien("/kfrag", { pemilik: ap, kunciPublikPenerima: kp });
      const data = k.kontrak.interface.encodeFunctionData("berikanIzin", [ar, false]);
      const kiriman = await pintu.kirim({ to: k.alamatKontrak, data, gasLimit },
        { fungsi: "berikanIzin", ke: penerima, penyedia: k.penyediaUkur, blokKirim });
      return { kiriman, kfrag: kf.kfrag, m5: kf.durasiMs, daftar: [] };
    }
    const [idsMentah, kp] = await baca(k, [() => k.kontrak.daftarBerkasPasien(ap), () => kunciPublikWajib(k.kontrak, ar, penerima)]);
    const ids = [...idsMentah];
    // K23 kedua: daftar yang dikirim = seluruh berkas pasien, tanpa ganda; bila tidak, pengukuran dibatalkan
    if (new Set(ids.map(String)).size !== ids.length) throw new Error(`daftar berkas ${pasien} memuat berkas ganda`);
    const pasangan = [];
    if (k.v === "2") {
      const jumlah = await baca(k, ids.map((id) => () => k.kontrak.jumlahVersi(id)));
      ids.forEach((id, i) => { for (let versi = 0; versi < Number(jumlah[i]); versi++) pasangan.push({ id, versi }); });
    } else {
      for (const id of ids) pasangan.push({ id, versi: 0 });
    }
    const bungkusan = await baca(k, pasangan.map((p) => () => (k.v === "2" ? k.kontrak.bungkusan(p.id, p.versi, ap)
      : k.kontrak.bungkusan(p.id, ap))));
    const priv = k.peserta(pasien).ecies.kunciPrivat;
    const daftar = []; // { id, versi, kunciAes, bungkusan } untuk pemeriksaan sesudah transaksi
    for (const [i, p] of pasangan.entries()) {
      const kunciAes = await buka(priv, ethers.getBytes(bungkusan[i]));
      const b = await bungkus(kp, kunciAes);
      daftar.push({ ...p, kunciAes: hex(kunciAes), bungkusan: hex(b), nol: nolAkhir(b) });
    }
    const data = k.v === "2"
      ? k.kontrak.interface.encodeFunctionData("berikanIzin", [ar, false, daftar.map((d) => d.id), daftar.map((d) => d.versi),
        daftar.map((d) => d.bungkusan)])
      : k.kontrak.interface.encodeFunctionData("berikanIzin", [ar, false, ids, daftar.map((d) => d.bungkusan)]);
    const kiriman = await pintu.kirim({ to: k.alamatKontrak, data, gasLimit },
      { fungsi: "berikanIzin", ke: penerima, penyedia: k.penyediaUkur, blokKirim });
    return { kiriman, daftar, jumlahBerkas: ids.length };
  });
  await terkirim(ukur.hasil.kiriman);
  const { baris, receipt } = await pintu.tunggu(ukur.hasil.kiriman);
  const dasar = { ukur, baris, receipt, gas: receipt.gasUsed, daftar: ukur.hasil.daftar };
  if (k.v === "1" || k.v === "2") {
    const n = ukur.hasil.daftar.length;
    return { ...dasar, d7: ukur, d5: 2 * n, ops: { ecies_buka: n, ecies_bungkus: n }, jumlahBerkas: ukur.hasil.jumlahBerkas,
      nol: ukur.hasil.daftar.reduce((a, d) => a + d.nol, 0) };
  }
  // Varian 3: POST /kfrag sesudah transaksi masuk; pada cara tanda terima, satu blok lagi lalu diulang bila proxy belum
  // melihat izin aktif (RP4). Hanya percobaan yang berhasil masuk selang 2; jumlah percobaan dicatat.
  if (tungguProxyBlok > 0) await pintu.tungguKonfirmasi(receipt.blockNumber, `${pasien} berikanIzin`, tungguProxyBlok);
  for (let percobaan = 1; ; percobaan++) {
    const s2 = await selang(k, () => L.proxy("/kfrag", { pasien: ap, penerima: ar, kfrag: ukur.hasil.kfrag }).catch((e) => e));
    if (!(s2.hasil instanceof Error)) {
      const d7 = { ms: ukur.ms + s2.ms, rpc: ukur.rpc + s2.rpc, rpcMs: ukur.rpcMs + s2.rpcMs, kirimMs: ukur.kirimMs,
        rpc429: ukur.rpc429 + s2.rpc429, jeda: Math.max(ukur.jeda, s2.jeda) };
      return { ...dasar, d7, d5: 1, ops: { kfrag: 1 }, m5: ukur.hasil.m5, rpcProxy: s2.hasil.rpc ?? null, percobaanKfrag: percobaan,
        sidikKfrag: s2.hasil.sidik, jumlahBerkas: null, nol: null };
    }
    const e = s2.hasil;
    // Transaksi izin sudah masuk blok; pemanggil mencatat efeknya lewat hash yang sudah diterimanya (terkirim)
    if (e.galat !== "IzinTidakAktif" || percobaan >= 5) throw e;
    catat(`proxy belum melihat izin aktif (percobaan ${percobaan}); diulang 3 detik lagi`);
    await tidur(3000);
  }
}

/** Kfrag untuk izin yang sudah aktif di rantai tetapi belum diterima proxy (pemulihan; tanpa ukuran). */
async function kirimKfrag(k, { pasien, penerima }) {
  const ap = k.alamat(pasien);
  const ar = k.alamat(penerima);
  const kp = await kunciPublikWajib(k.kontrakLain, ar, penerima);
  const kf = await L.klien("/kfrag", { pemilik: ap, kunciPublikPenerima: kp });
  return L.proxy("/kfrag", { pasien: ap, penerima: ar, kfrag: kf.kfrag });
}

/** Pencabutan oleh pasien (M3, gas). Varian 3: POST /pencabutan diulang sampai proxy melihat izin tidak aktif (tanpa ukuran). */
async function cabutIzin(k, { pasien, penerima, gasLimit, catat = () => {}, terkirim = async () => {} }) {
  const ap = k.alamat(pasien);
  const ar = k.alamat(penerima);
  const pintu = k.pintu(pasien);
  const data = k.kontrak.interface.encodeFunctionData("cabutIzin", [ar]);
  const blokKirim = await k.penyediaLain.getBlockNumber();
  const kiriman = await pintu.kirim({ to: k.alamatKontrak, data, gasLimit }, { fungsi: "cabutIzin", ke: penerima, blokKirim });
  await terkirim(kiriman);
  const { baris, receipt } = await pintu.tunggu(kiriman);
  const proxy = k.v === "3" ? await pencabutanProxy(k, { pasien, penerima, catat }) : null;
  return { baris, receipt, gas: receipt.gasUsed, proxy };
}

/** POST /pencabutan sampai proxy melihat izin tidak aktif (paling banyak 5 kali, jeda 3 detik). */
async function pencabutanProxy(k, { pasien, penerima, catat = () => {} }) {
  for (let i = 1; ; i++) {
    const r = await L.proxy("/pencabutan", { pasien: k.alamat(pasien), penerima: k.alamat(penerima) });
    if (!r.izinAktif) return { dihapus: r.dihapus, percobaan: i };
    if (i >= 5) throw new Error(`proxy masih melihat izin ${penerima} aktif sesudah 5 percobaan`);
    catat(`proxy masih melihat izin aktif (percobaan ${i}); diulang 3 detik lagi`);
    await tidur(3000);
  }
}

/**
 * Jalur akses sah penerima berizin (M4; M6 pada Varian 3): baca rujukan berkas dan bahan kunci dari kontrak, unduh dari
 * IPFS, periksa SHA-256 objek (K37), buka kunci, dekripsi (K33). Varian 3 ditambah transformasi proxy dan pembukaan di
 * klien-umbral. Isi hasil dekripsi dikembalikan untuk dicocokkan pemanggil di luar selang.
 */
async function bacaBerkas(k, { pembaca, id, versi = 0 }) {
  const ar = k.alamat(pembaca);
  const { unduh, dekripsi, buka, periksaIntegritas } = await shared();
  return selang(k, async () => {
    let cid;
    let hashBerkas;
    let kunciAes;
    let t = null;
    if (k.v === "3") {
      const [v, bk] = await baca(k, [() => k.kontrak.ambilVersi(id, versi, { from: ar }), () => k.kontrak.bahanKunci(id, versi)]);
      [cid, hashBerkas] = v;
      const [pasien, bahan] = bk;
      const b = ethers.getBytes(bahan);
      const [kp, kv] = await baca(k, [() => k.kontrak.kunciPublik(pasien), () => k.kontrak.kunciVerifikasi(pasien)]);
      t = await L.proxy("/transformasi", { idBerkas: Number(id), versiKe: versi, penerima: ar });
      const r = await L.klien("/buka-transformasi", { pemilik: ar, kunciPublikPasien: kp, kunciVerifikasiPasien: kv,
        capsule: hex(b.slice(0, PANJANG_CAPSULE)), ciphertextKunci: hex(b.slice(PANJANG_CAPSULE)), cfrag: t.cfrag });
      kunciAes = ethers.getBytes(r.kunciAes);
    } else {
      const [v, bb] = await baca(k, [() => k.kontrak.ambilVersi(id, versi, { from: ar }),
        () => (k.v === "2" ? k.kontrak.bungkusan(id, versi, ar) : k.kontrak.bungkusan(id, ar))]);
      [cid, hashBerkas] = v;
      kunciAes = await buka(k.peserta(pembaca).ecies.kunciPrivat, ethers.getBytes(bb));
    }
    const objek = await unduh(cid);
    if (!(await periksaIntegritas(objek, hashBerkas))) throw new Error(`hash objek berkas ${id} tidak cocok (K37)`);
    return { isi: await dekripsi(kunciAes, objek), m6: t?.durasiMs ?? null, rpcProxy: t?.rpc ?? null };
  });
}

/** Menjalankan fungsi atas butir dengan paling banyak `n` sekaligus (pemeriksaan di luar selang). */
async function serentak(butir, n, fn) {
  const hasil = new Array(butir.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, butir.length) }, async () => {
    while (i < butir.length) {
      const j = i++;
      hasil[j] = await fn(butir[j], j);
    }
  }));
  return hasil;
}

/** Pembacaan dengan ulangan pendek (pola R5): simpul penyedia bisa tertinggal satu-dua blok dari simpul tanda terima. */
async function ulangiBaca(fn, kali = 5) {
  let galat;
  for (let i = 0; i < kali; i++) {
    try { return await fn(); } catch (e) { galat = e; }
    await tidur(3000);
  }
  throw galat;
}

/**
 * Pemeriksaan K23 kedua sesudah M2, di luar selang (RP7). Varian 1–2: setiap bungkusan yang dikirim tersimpan apa adanya
 * dan dibuka penerima menjadi kunci AES yang sama dengan kunci yang dibuka pasien saat M2; dibaca pada blok tanda terima
 * `blokMasuk` dengan ulangan, karena simpul penyedia bisa tertinggal (pola R5). Varian 3: `semua` = seluruh
 * berkas (pemanasan dan ulangan terakhir tiap tingkat), selain itu satu berkas; kunci hasil transformasi harus sama
 * dengan milik pasien. Mengembalikan jumlah versi yang diperiksa; galat bila ada yang tidak cocok.
 */
async function periksaIzin(k, { pasien, penerima, daftar, semua, blokMasuk = null }) {
  const ap = k.alamat(pasien);
  const ar = k.alamat(penerima);
  const { buka } = await shared();
  if (k.v === "1" || k.v === "2") {
    const priv = k.peserta(penerima).ecies.kunciPrivat;
    await serentak(daftar, 3, async (d) => {
      const tag = blokMasuk === null ? {} : { blockTag: blokMasuk };
      const b = await ulangiBaca(async () => {
        const x = k.v === "2" ? await k.kontrakLain.bungkusan(d.id, d.versi, ar, tag) : await k.kontrakLain.bungkusan(d.id, ar, tag);
        if (x === "0x") throw new Error("bungkusan belum terbaca");
        return x;
      });
      if (b.toLowerCase() !== d.bungkusan.toLowerCase()) {
        throw new Error(`K23: bungkusan berkas ${d.id} versi ${d.versi} untuk ${penerima} di kontrak berbeda dengan yang dikirim`);
      }
      if (hex(await buka(priv, ethers.getBytes(b))) !== d.kunciAes) {
        throw new Error(`K23: kunci berkas ${d.id} versi ${d.versi} yang dibuka ${penerima} berbeda dengan milik pasien`);
      }
    });
    return daftar.length;
  }
  const ids = [...(await k.kontrakLain.daftarBerkasPasien(ap))];
  const pilih = semua ? ids : ids.slice(0, 1);
  const pasangan = [];
  for (const id of pilih) {
    const n = Number(await k.kontrakLain.jumlahVersi(id));
    for (let versi = 0; versi < n; versi++) pasangan.push({ id, versi });
  }
  const kp = await k.kontrakLain.kunciPublik(ap);
  const kv = await k.kontrakLain.kunciVerifikasi(ap);
  await serentak(pasangan, 2, async (d) => {
    const [, bahan] = await k.kontrakLain.bahanKunci(d.id, d.versi);
    const b = ethers.getBytes(bahan);
    const capsule = hex(b.slice(0, PANJANG_CAPSULE));
    const ciphertextKunci = hex(b.slice(PANJANG_CAPSULE));
    const milikPasien = await L.klien("/buka", { pemilik: ap, capsule, ciphertextKunci });
    const t = await ulangiBaca(() => L.proxy("/transformasi", { idBerkas: Number(d.id), versiKe: d.versi, penerima: ar }));
    const r = await L.klien("/buka-transformasi", { pemilik: ar, kunciPublikPasien: kp, kunciVerifikasiPasien: kv, capsule,
      ciphertextKunci, cfrag: t.cfrag });
    if (r.kunciAes !== milikPasien.kunciAes) {
      throw new Error(`K23: kunci berkas ${d.id} versi ${d.versi} hasil transformasi untuk ${penerima} berbeda dengan milik pasien`);
    }
  });
  return pasangan.length;
}

module.exports = { PenyediaTerhitung, buatJaga, shared, aktifDari, daftarBerkas, tambahVersi, berikanIzin, kirimKfrag, cabutIzin,
  pencabutanProxy, bacaBerkas, periksaIzin, serentak, ulangiBaca, PANJANG_BAHAN };
