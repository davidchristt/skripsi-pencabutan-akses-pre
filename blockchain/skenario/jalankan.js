// Titik masuk skrip skenario (Tahap 3). Langkah 3.4: persiapan alur, lalu S1a dan S1b; skenario lain pada 3.5–3.8.
// Jalankan dari folder blockchain, simpul IPFS menyala:  npx hardhat run skenario/jalankan.js
// Tanpa --network: jaringan Hardhat dalam proses, rantai baru setiap kali; simpul demonstrasi tidak tersentuh.
const fs = require("fs");
const path = require("path");
const { ethers, network } = require("hardhat");
const { kenaliJaringan } = require("./jaringan");
const { ambilPeran } = require("./peran");
const { siapkanAlur } = require("./alur");
const { s1a, s1b, penerimaAktif } = require("./serangan");
const adaptor = require("./varian1");

// Keluaran jalan pengembangan Tahap 3 tidak di-commit (K26), sehingga disimpan di luar repositori
const FOLDER_PENGEMBANGAN = path.join(__dirname, "../../../percobaan/tahap3-skenario");
const NOMOR_JALAN = 1; // nomor_pengulangan; jalan pemeriksaan ke-n (K26) diatur pada Tahap 4

async function main() {
  const { buatPencatat } = await import("../../shared/instrumentasi.js"); // modul ES dari folder shared
  const jaringan = await kenaliJaringan(network, ethers.provider);
  const peran = await ambilPeran();
  const alur = await siapkanAlur({ adaptor, peran, log: console.log });
  const k = alur.kontrak;
  const pencatat = buatPencatat({ varian: adaptor.varian, alamatKontrak: await k.getAddress(), jaringan });

  // Keadaan saat serangan dievaluasi (K19 kedelapan); serangan hanya sah bila izin penyerang sudah dicabut
  const pasien = peran.pasien.address;
  if (await k.izinAktif(pasien, peran.dokter.address)) throw new Error("izin Dokter masih aktif; serangan tidak sah");
  const konteks = { jumlahPenerima: await penerimaAktif(k, pasien), jumlahBerkasPasien: (await k.daftarBerkasPasien(pasien)).length };

  // S1a dan S1b (langkah 3.4); M1 dan M8 bernilai keberhasilan serangan (K19 kelima)
  const hasil = [...(await s1a({ k, alur })), ...(await s1b({ k, adaptor, alur }))];
  for (const h of hasil) {
    const nilai = h.berhasil ? "berhasil" : "gagal";
    console.log(`${h.skenario}: serangan ${h.berhasil ? "BERHASIL" : "GAGAL"} — ${h.rinci}`);
    for (const kode of ["M1", "M8"])
      pencatat.catat({ kode, nomor: NOMOR_JALAN, nilai, ukuranBerkas: h.ukuran, ...konteks,
        catatan: { skenario: h.skenario, berkas: h.id, versi: h.versi + 1 } });
  }
  const sesuai = hasil.every((h) => (h.berhasil ? "berhasil" : "gagal") === adaptor.ekspektasi[h.skenario]);
  console.log(`KESIMPULAN 3.4: S1a dan S1b ${sesuai ? "sesuai" : "TIDAK sesuai"} matriks ekspektasi Varian ${adaptor.varian}`);

  // Skenario S2 sampai S6 ditambahkan di sini pada langkah 3.5–3.8

  fs.mkdirSync(FOLDER_PENGEMBANGAN, { recursive: true });
  const waktu = new Date().toISOString().replace(/[:.]/g, "-");
  const tujuan = path.join(FOLDER_PENGEMBANGAN, `skenario_varian${adaptor.varian}_${jaringan}_${waktu}.csv`);
  fs.writeFileSync(tujuan, pencatat.keCsv());
  console.log(`CSV ditulis ke ${tujuan} (${hasil.length * 2} baris data)`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
