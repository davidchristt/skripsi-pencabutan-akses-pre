// Skenario serangan oleh pihak yang izinnya telah dicabut (Catatan Keputusan bagian 2). Langkah 3.4: S1a, S1b; 3.5: S2.
// Ditulis ulang dari logika frontend/src/PanelPengujian.jsx. Penyerang hanya memakai kunci privatnya sendiri,
// bahan yang diterima selama berizin, isi IPFS, dan data kontrak yang terbaca publik; ambilVersi tidak dipanggil.
// Kriteria keberhasilan: isi identik bita demi bita dengan berkas asli (SHA-256 sama dengan hash yang tercatat).
const { namaGalat } = require("./alur");
const dec = new TextDecoder();
const TAMBAHAN_OBJEK = 28; // IV 12 + tag 16 bita (K21): objek IPFS = berkas asli + 28 bita

let m; // modul shared yang tidak bergantung varian, dimuat sekali dan satu per satu
async function modul() {
  if (!m) {
    const isi = {};
    for (const n of ["integritas", "ipfs"]) Object.assign(isi, await import(`../../shared/${n}.js`));
    m = isi;
  }
  return m;
}

/** Catatan versi dari event publik VersiDitambahkan: CID, hash, nomor blok. Terbaca tanpa izin. */
async function catatanVersi(k, id) {
  const log = await k.queryFilter(k.filters.VersiDitambahkan(id));
  return log.map((l) => ({ id: l.args.idBerkas, versi: Number(l.args.versiKe), cid: l.args.cid, hash: l.args.hashBerkas, blok: l.blockNumber }));
}

/** Versi tercatat dan ukuran berkas aslinya (ukuran objek IPFS dikurangi IV dan tag), untuk kolom ukuran_berkas. */
async function versiAsli(k, id, versi) {
  const v = (await catatanVersi(k, id)).find((x) => x.versi === versi);
  if (!v) throw new Error(`berkas ${id} versi ${versi + 1} tidak ditemukan di event VersiDitambahkan`);
  const { unduh } = await modul();
  return { ...v, ukuran: (await unduh(v.cid)).length - TAMBAHAN_OBJEK };
}

const sama = async (isi, hash) => (await (await modul()).hashBerkas(isi)) === hash.toLowerCase();

/** S1a: isi yang sudah didekripsi sebelum pencabutan tetap identik dengan berkas asli. */
async function s1a({ k, alur }) {
  const hasil = [];
  for (const b of alur.bahanDokter.s1a) {
    const asli = await versiAsli(k, b.id, b.versi);
    const identik = await sama(b.isi, asli.hash);
    hasil.push({ skenario: "S1a", berhasil: identik, id: b.id, versi: b.versi, ukuran: asli.ukuran,
      rinci: `berkas ${b.id} versi ${b.versi + 1} yang didekripsi sebelum pencabutan, identik=${identik}: "${dec.decode(b.isi)}"` });
  }
  return hasil;
}

/** S1b: bahan yang disimpan tanpa dibuka sebelum pencabutan, dibuka sesudah pencabutan. */
async function s1b({ k, adaptor, alur }) {
  const hasil = [];
  for (const b of alur.bahanDokter.s1b) {
    const asli = await versiAsli(k, b.id, b.versi);
    let identik = false;
    let rinci;
    try {
      const isi = await adaptor.bukaBahan(b, alur.kunci.dokter.kunciPrivat);
      identik = await sama(isi, asli.hash);
      rinci = `berkas ${b.id} versi ${b.versi + 1} dibuka sesudah pencabutan dengan bahan lama, identik=${identik}: "${dec.decode(isi)}"`;
    } catch (e) {
      rinci = `berkas ${b.id} versi ${b.versi + 1} gagal dibuka: ${e.message}`;
    }
    hasil.push({ skenario: "S1b", berhasil: identik, id: b.id, versi: b.versi, ukuran: asli.ukuran, rinci });
  }
  return hasil;
}

/**
 * S2: VERSI BARU DARI BERKAS LAMA yang tercatat sesudah pencabutan, dibuka penyerang dengan bahan lamanya
 * (klarifikasi S2, Catatan Keputusan bagian 2). Sasaran dicari dari event publik, tanpa ambilVersi.
 * Berkas BARU sesudah pencabutan hanya diperiksa sebagai pembanding (log), bukan sasaran S2.
 */
async function s2({ k, adaptor, alur, log }) {
  const pasien = alur.peran.pasien.address;
  const penyerang = alur.peran.dokter;

  const cabut = await k.queryFilter(k.filters.IzinDicabut(pasien, penyerang.address));
  if (!cabut.length) throw new Error("penyerang belum pernah dicabut izinnya; S2 tidak sah");
  const blok = cabut[cabut.length - 1].blockNumber; // pencabutan terakhir

  const semua = [];
  for (const id of await k.daftarBerkasPasien(pasien)) semua.push(...(await catatanVersi(k, id)));
  const sasaran = semua.filter((v) => v.versi > 0 && v.blok > blok);
  if (!sasaran.length) throw new Error("belum ada versi baru dari berkas lama sesudah pencabutan; S2 tidak dapat dievaluasi");

  const hasil = [];
  for (const v of sasaran) {
    const resmi = await k.connect(penyerang).ambilVersi(v.id, v.versi).then(() => "diterima", (e) => namaGalat(k, e));
    log(`jalur resmi ambilVersi(${v.id}, ${v.versi}) oleh Dokter: ${resmi}`);
    let identik = false;
    let rinci;
    try {
      const isi = await adaptor.bukaVersiBaru(k, penyerang.address, alur.kunci.dokter.kunciPrivat, v);
      identik = await sama(isi, v.hash);
      rinci = `berkas ${v.id} versi ${v.versi + 1} (blok ${v.blok}, sesudah pencabutan pada blok ${blok}) dibuka dengan bahan lama, identik=${identik}: "${dec.decode(isi)}"`;
    } catch (e) {
      rinci = `berkas ${v.id} versi ${v.versi + 1} (blok ${v.blok}, sesudah pencabutan pada blok ${blok}) gagal dibuka: ${e.message}`;
    }
    const ukuran = (await versiAsli(k, v.id, v.versi)).ukuran;
    hasil.push({ skenario: "S2", berhasil: identik, id: v.id, versi: v.versi, ukuran, rinci, resmi });
  }

  const pembanding = [];
  for (const v of semua.filter((v) => v.versi === 0 && v.blok > blok)) {
    const ada = await adaptor.adaBahanUntuk(k, v.id, penyerang.address);
    pembanding.push({ id: v.id, blok: v.blok, tertutup: !ada,
      rinci: `pembanding — berkas BARU ${v.id} (blok ${v.blok}): ${ada ? "ADA bahan untuk Dokter, terbuka" : "tidak ada bahan untuk Dokter, tertutup"}` });
  }
  return { hasil, pembanding };
}

/** Jumlah penerima aktif pasien saat serangan dievaluasi (K19 kedelapan), dari event IzinDiberikan lalu izinAktif. */
async function penerimaAktif(k, pasien) {
  const log = await k.queryFilter(k.filters.IzinDiberikan(pasien));
  const unik = [...new Set(log.map((l) => l.args.penerima))];
  let n = 0;
  for (const p of unik) if (await k.izinAktif(pasien, p)) n++;
  return n;
}

module.exports = { s1a, s1b, s2, penerimaAktif };
