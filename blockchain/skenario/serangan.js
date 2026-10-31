// Skenario serangan oleh pihak yang izinnya telah dicabut (Catatan Keputusan bagian 2). Langkah 3.4: S1a, S1b.
// Ditulis ulang dari logika frontend/src/PanelPengujian.jsx. Penyerang hanya memakai kunci privatnya sendiri,
// bahan yang diterima selama berizin, isi IPFS, dan data kontrak yang terbaca publik; ambilVersi tidak dipanggil.
// Kriteria keberhasilan: isi identik bita demi bita dengan berkas asli (SHA-256 sama dengan hash yang tercatat).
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

/** Jumlah penerima aktif pasien saat serangan dievaluasi (K19 kedelapan), dari event IzinDiberikan lalu izinAktif. */
async function penerimaAktif(k, pasien) {
  const log = await k.queryFilter(k.filters.IzinDiberikan(pasien));
  const unik = [...new Set(log.map((l) => l.args.penerima))];
  let n = 0;
  for (const p of unik) if (await k.izinAktif(pasien, p)) n++;
  return n;
}

module.exports = { s1a, s1b, penerimaAktif };
