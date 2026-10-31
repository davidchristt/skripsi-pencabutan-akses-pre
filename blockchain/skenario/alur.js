// Persiapan alur skenario (langkah 3.3): keadaan "Dokter sudah dicabut, tetapi masih memegang bahan".
// Mengikuti alur demonstrasi Sistem A (Setup bagian 2, Fase B), tanpa antarmuka.
// Langkah 3.3a: pasang kontrak, daftarkan kunci, Pasien mengunggah berkas 1, beri izin.
const enc = new TextEncoder();
const dec = new TextDecoder();

// Rekam medis sintetis yang terbaca, buatan sendiri (K13, isi berkas skenario S1–S2)
const ISI = {
  berkas1: "REKAM MEDIS SINTETIS | berkas 1 versi 1 | ditulis Pasien | keluhan: demam 3 hari, suhu 38,5 C",
};

async function siapkanAlur({ adaptor, peran, log }) {
  const { pasien, rumahSakit, dokter } = peran;

  const k = await adaptor.pasang(pasien); // dipasang Pasien, sama dengan K27 di Sepolia
  log(`${adaptor.namaKontrak} dipasang Pasien di ${await k.getAddress()}`);

  const kunci = {};
  for (const [nama, akun] of Object.entries(peran)) {
    kunci[nama] = await adaptor.buatKunciEnkripsi();
    await adaptor.daftarkanKunci(k, akun, kunci[nama]);
  }
  log("kunci publik terdaftar: Pasien, Rumah Sakit, Dokter");

  const isi1 = enc.encode(ISI.berkas1);
  const b1 = await adaptor.unggahBerkas(k, pasien, pasien.address, isi1, []);
  log(`berkas ${b1.id} didaftarkan Pasien: ${isi1.length} bita, CID ${b1.cid}`);

  const nRs = await adaptor.beriIzin(k, pasien, kunci.pasien, rumahSakit.address, true);
  const nDr = await adaptor.beriIzin(k, pasien, kunci.pasien, dokter.address, false);
  log(`izin diberikan: Rumah Sakit baca dan tulis (${nRs} berkas), Dokter baca (${nDr} berkas)`);

  // Pemeriksaan sela 3.3a: kedua izin aktif, dan Dokter membuka berkas 1 lewat jalur resmi
  const rsAktif = await k.izinAktif(pasien.address, rumahSakit.address);
  const drAktif = await k.izinAktif(pasien.address, dokter.address);
  const kunciDr = await adaptor.bukaKunciBerkas(k, b1.id, dokter.address, kunci.dokter.kunciPrivat);
  const baca = await adaptor.bacaVersi(k, dokter, b1.id, 0, kunciDr);
  log(`pemeriksaan sela 3.3a: izin Rumah Sakit aktif=${rsAktif}; izin Dokter aktif=${drAktif}; ` +
      `Dokter membuka berkas ${b1.id} lewat ambilVersi, SHA-256 cocok=${baca.utuh}: "${dec.decode(baca.isi)}"`);
  const lulus = rsAktif && drAktif && baca.utuh;
  log(`KESIMPULAN 3.3a: ${lulus ? "LULUS" : "TIDAK LULUS"}`);
  if (!lulus) throw new Error("pemeriksaan sela 3.3a tidak lulus");

  return { kontrak: k, peran, kunci, berkas: [b1] };
}

module.exports = { siapkanAlur };
