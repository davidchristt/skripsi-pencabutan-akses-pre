// Persiapan alur skenario (langkah 3.3): keadaan "Dokter sudah dicabut, tetapi masih memegang bahan".
// Mengikuti alur demonstrasi Sistem A (Setup bagian 2, Fase B), tanpa antarmuka.
// 3.3a: pasang kontrak, daftarkan kunci, Pasien mengunggah berkas 1, beri izin.
// 3.3b: Rumah Sakit mengunggah berkas 2, Dokter menyimpan bahan S1a dan S1b, Pasien mencabut izin Dokter.
// 3.5 (siapkanS2): sesudah pencabutan, Rumah Sakit memperbarui berkas 1 dan menulis berkas 3.
// ISI diekspor agar isi berkas skenario lain (S3, langkah 3.7) tetap terkumpul di satu tempat.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// Isi berkas skenario: rekam medis sintetis FHIR R4 Bundle JSON buatan sendiri di testdata/skenario (K30).
// Dibaca sebagai bita apa adanya; tidak diurai sebagai FHIR. SHA-256 tiap berkas dicatat untuk lampiran (K28).
const FOLDER_ISI = path.join(__dirname, "../../testdata/skenario");
const BERKAS_ISI = {
  berkas1: "berkas1_versi1.json",
  berkas2: "berkas2_versi1.json",
  berkas1v2: "berkas1_versi2.json",
  berkas3: "berkas3_versi1.json",
  // S3 (langkah 3.7): versi yang dikirim Rumah Sakit saat pencabutan izinnya sendiri menunggu di antrean
  s3: "berkas1_versi3_s3.json",
  s3Pembanding: "berkas1_versi4_pembanding_s3.json",
};
const ISI = Object.fromEntries(Object.entries(BERKAS_ISI).map(
  ([kunci, nama]) => [kunci, new Uint8Array(fs.readFileSync(path.join(FOLDER_ISI, nama)))]));

// SHA-256 heksadesimal (tanpa 0x) dengan crypto Node, terpisah dari modul integritas yang menghitung hash di rantai.
const sha256Hex = (bita) => crypto.createHash("sha256").update(bita).digest("hex");

// Kriteria S1–S2 (K37, pilihan M1): SHA-256 berkas testdata/ yang ditulis untuk setiap versi, berkunci "id:versiKe".
// Dicatat saat alur menulis, lalu dipakai serangan.js sebagai pembanding isi hasil dekripsi penyerang.
function catatAsli(asli, id, versi, isi) {
  asli.set(`${id}:${versi}`, sha256Hex(isi));
}

// Ringkasan isi untuk log: ukuran, SHA-256, dan 80 karakter pertama (spasi dan baris baru dirapatkan).
// Menggantikan pencetakan isi utuh, yang kini berupa JSON beberapa KB.
function ringkasIsi(bita) {
  const sha = crypto.createHash("sha256").update(bita).digest("hex");
  const awal = Buffer.from(bita).toString("utf8").replace(/\s+/g, " ").slice(0, 80);
  return `${bita.length} bita, SHA-256 ${sha}, awal isi: ${awal}…`;
}

// Uraian log yang bergantung varian (Varian 3, D5). Varian 1 dan 2 tidak menyediakannya, sehingga teks log keduanya
// sama persis dengan sebelumnya.
const uraianKunci = (adaptor) => adaptor.uraianKunci ?? "kunci publik";
const uraianBungkus = (adaptor, aktif) =>
  adaptor.uraianBungkus?.(aktif) ?? `dibungkus untuk pasien dan ${aktif.length} penerima aktif`;
const uraianBahan = (adaptor, b) => adaptor.uraianBahan?.(b) ?? `CID dan bungkusan ${b.bungkusan.length} bita`;
const uraianPencabutan = (adaptor) => adaptor.uraianPencabutan ?? "penanda saja, tanpa tindakan kriptografis";
// Penerima yang izinnya aktif saat itu, dari daftar kandidat; dipakai penulis saat membungkus berkas baru
async function aktifDari(k, pasien, kandidat) {
  const aktif = [];
  for (const a of kandidat) if (await k.izinAktif(pasien, a)) aktif.push(a);
  return aktif;
}

// Nama custom error kontrak (mis. AksesDitolak), selain itu pesan galat. Ethers menaruhnya di e.revert;
// jaringan Hardhat dalam proses melempar SolidityError dengan data galat mentah di e.data.
function namaGalat(k, e) {
  if (e.revert?.name) return e.revert.name;
  // Data galat ada di lapisan yang berbeda menurut jalurnya: Hardhat dalam proses (e.data), simpul JSON-RPC lewat
  // Hardhat (bersarang, e.data.data atau e.error.data.data), atau RPC bergaya geth (e.info.error.data). Temuan 4.5.
  const kandidat = [e.data, e.error?.data, e.data?.data, e.error?.data?.data, e.info?.error?.data,
    e.info?.error?.data?.data, e.error?.error?.data];
  for (const data of kandidat) {
    if (typeof data !== "string" || !/^0x[0-9a-fA-F]{8}/.test(data)) continue;
    try {
      const g = k.interface.parseError(data);
      if (g) return g.name;
    } catch {}
  }
  return e.shortMessage ?? e.message;
}

async function siapkanAlur({ adaptor, peran, log }) {
  const { pasien, rumahSakit, dokter } = peran;

  // ---- 3.3a ----
  const k = await adaptor.pasang(pasien); // dipasang Pasien, sama dengan K27 di Sepolia
  log(`${adaptor.namaKontrak} dipasang Pasien di ${await k.getAddress()}`);

  const kunci = {};
  for (const [nama, akun] of Object.entries(peran)) {
    kunci[nama] = await adaptor.buatKunciEnkripsi();
    await adaptor.daftarkanKunci(k, akun, kunci[nama]);
  }
  log(`${uraianKunci(adaptor)} terdaftar: Pasien, Rumah Sakit, Dokter`);

  const asli = new Map(); // berkas asli per versi untuk kriteria S1–S2 (K37)
  const isi1 = ISI.berkas1;
  const b1 = await adaptor.unggahBerkas(k, pasien, pasien.address, isi1, []);
  catatAsli(asli, b1.id, 0, isi1);
  log(`berkas ${b1.id} didaftarkan Pasien: ${isi1.length} bita, CID ${b1.cid}`);

  // Argumen terakhir untuk pemeriksaan pemberian izin Varian 2 (jebakan ketiga); Varian 1 mengabaikannya
  const nRs = await adaptor.beriIzin(k, pasien, kunci.pasien, rumahSakit.address, true, { kunciPenerima: kunci.rumahSakit, log, nama: "Rumah Sakit" });
  const nDr = await adaptor.beriIzin(k, pasien, kunci.pasien, dokter.address, false, { kunciPenerima: kunci.dokter, log, nama: "Dokter" });
  log(`izin diberikan: Rumah Sakit baca dan tulis (${nRs} berkas), Dokter baca (${nDr} berkas)`);

  // Pemeriksaan sela 3.3a: kedua izin aktif, dan Dokter membuka berkas 1 lewat jalur resmi
  const rsAktif = await k.izinAktif(pasien.address, rumahSakit.address);
  const drAktif = await k.izinAktif(pasien.address, dokter.address);
  // Versi 0 disebut: Varian 2 memakai kunci per versi; Varian 1 mengabaikan argumen ini (kunci per berkas)
  const kunciDr = await adaptor.bukaKunciBerkas(k, b1.id, dokter.address, kunci.dokter.kunciPrivat, 0);
  const baca = await adaptor.bacaVersi(k, dokter, b1.id, 0, kunciDr);
  log(`pemeriksaan sela 3.3a: izin Rumah Sakit aktif=${rsAktif}; izin Dokter aktif=${drAktif}; ` +
      `Dokter membuka berkas ${b1.id} lewat ambilVersi, SHA-256 cocok=${baca.utuh}; ${ringkasIsi(baca.isi)}`);
  const lulusA = rsAktif && drAktif && baca.utuh;
  log(`KESIMPULAN 3.3a: ${lulusA ? "LULUS" : "TIDAK LULUS"}`);
  if (!lulusA) throw new Error("pemeriksaan sela 3.3a tidak lulus");

  // ---- 3.3b ----
  // Rumah Sakit menulis berkas 2 untuk pasien, dibungkus untuk penerima yang aktif saat itu (termasuk dirinya)
  const aktif = await aktifDari(k, pasien.address, [rumahSakit.address, dokter.address]);
  const isi2 = ISI.berkas2;
  const b2 = await adaptor.unggahBerkas(k, rumahSakit, pasien.address, isi2, aktif);
  catatAsli(asli, b2.id, 0, isi2);
  log(`berkas ${b2.id} didaftarkan Rumah Sakit: ${isi2.length} bita, CID ${b2.cid}, ${uraianBungkus(adaptor, aktif)}`);

  // Bahan yang dipegang Dokter selama berizin (K4): S1a = isi yang sudah didekripsi, S1b = bahan belum dibuka
  const bahanDokter = {
    s1a: [{ id: b1.id, versi: 0, isi: baca.isi }],
    s1b: [await adaptor.simpanBahan(k, dokter, b2.id, 0)],
  };
  log(`bahan Dokter: S1a berkas ${b1.id} versi 1 (isi sudah didekripsi); ` +
      `S1b berkas ${b2.id} versi 1 (${uraianBahan(adaptor, bahanDokter.s1b[0])}, belum dibuka)`);

  const blokPencabutan = await adaptor.cabutIzin(k, pasien, dokter.address);
  log(`izin Dokter dicabut pada blok ${blokPencabutan} (${uraianPencabutan(adaptor)})`);

  // Pemeriksaan sela 3.3b: izin Dokter tidak aktif, dan jalur resmi menolak Dokter
  const drAktifSesudah = await k.izinAktif(pasien.address, dokter.address);
  const resmi = await k.connect(dokter).ambilVersi(b1.id, 0).then(() => "diterima", (e) => namaGalat(k, e));
  log(`pemeriksaan sela 3.3b: izin Dokter aktif=${drAktifSesudah}; jalur resmi ambilVersi(${b1.id}, 0) oleh Dokter: ${resmi}`);
  const lulusB = !drAktifSesudah && resmi === "AksesDitolak";
  log(`KESIMPULAN 3.3b: ${lulusB ? "LULUS" : "TIDAK LULUS"}`);
  if (!lulusB) throw new Error("pemeriksaan sela 3.3b tidak lulus");

  return { kontrak: k, peran, kunci, berkas: [b1, b2], bahanDokter, blokPencabutan, asli };
}

/** Persiapan S2 (langkah 3.5): sesudah pencabutan, Rumah Sakit memperbarui berkas 1 dan menulis berkas 3. */
async function siapkanS2({ adaptor, alur, log }) {
  const { kontrak: k, peran, kunci } = alur;
  const { pasien, rumahSakit, dokter } = peran;
  const b1 = alur.berkas[0];

  // Penerima aktif dibaca sebelum versi ditulis: Varian 2 membungkus kunci versi baru untuk mereka, Varian 1
  // mengabaikannya (kunci lama). Pembacaan ini tidak mengubah keadaan, sehingga hasil Varian 1 tetap sama.
  const aktif = await aktifDari(k, pasien.address, [rumahSakit.address, dokter.address]);
  const isiV2 = ISI.berkas1v2;
  const v2 = await adaptor.tambahVersi(k, rumahSakit, kunci.rumahSakit, b1.id, isiV2, aktif);
  catatAsli(alur.asli, b1.id, v2.versi, isiV2);
  log(`berkas ${b1.id} diperbarui Rumah Sakit menjadi versi ${v2.versi + 1} pada blok ${v2.blok}: ${isiV2.length} bita, CID ${v2.cid}`);

  const isi3 = ISI.berkas3;
  const b3 = await adaptor.unggahBerkas(k, rumahSakit, pasien.address, isi3, aktif);
  catatAsli(alur.asli, b3.id, 0, isi3);
  log(`berkas ${b3.id} (BARU) didaftarkan Rumah Sakit: ${isi3.length} bita, ${uraianBungkus(adaptor, aktif)}`);
  alur.berkas.push(b3);
  return { versiBaru: v2, berkasBaru: b3 };
}

module.exports = { siapkanAlur, siapkanS2, aktifDari, namaGalat, ISI, BERKAS_ISI, ringkasIsi, sha256Hex };
