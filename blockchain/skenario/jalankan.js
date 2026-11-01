// Titik masuk skrip skenario (Tahap 3). Persiapan alur, lalu S1a dan S1b (3.4), S2 (3.5), S4 (3.6), S3 (3.7), S5 dan S6 (3.8).
// Jalankan dari folder blockchain, simpul IPFS menyala:  npx hardhat run skenario/jalankan.js
// Tanpa --network: jaringan Hardhat dalam proses, rantai baru setiap kali; simpul demonstrasi tidak tersentuh.
const fs = require("fs");
const path = require("path");
const { ethers, network } = require("hardhat");
const { kenaliJaringan } = require("./jaringan");
const { ambilPeran, ambilPihakLuar } = require("./peran");
const { siapkanAlur, siapkanS2 } = require("./alur");
const { s1a, s1b, s2, s3, pembandingS3, s4, s5, s6, penerimaAktif } = require("./serangan");
const adaptor = require("./varian1");

// Keluaran jalan pengembangan Tahap 3 tidak di-commit (K26), sehingga disimpan di luar repositori
const FOLDER_PENGEMBANGAN = path.join(__dirname, "../../../percobaan/tahap3-skenario");
const NOMOR_JALAN = 1; // nomor_pengulangan; jalan pemeriksaan ke-n (K26) diatur pada Tahap 4

// Tampilan log: judul per langkah, baris rinci menjorok, baris KESIMPULAN ditandai ">>".
// Hanya tata letak; isi setiap baris tidak berubah.
const judul = (t) => console.log(`\n=== ${t} ===`);
const subjudul = (t) => console.log(`  --- ${t} ---`);
const log = (s) => console.log(s.startsWith("KESIMPULAN") ? `  >> ${s}` : `     ${s}`);

async function main() {
  const { buatPencatat } = await import("../../shared/instrumentasi.js"); // modul ES dari folder shared
  const jaringan = await kenaliJaringan(network, ethers.provider);
  const peran = await ambilPeran();
  judul("Persiapan alur (langkah 3.3a dan 3.3b)");
  const alur = await siapkanAlur({ adaptor, peran, log });
  const k = alur.kontrak;
  const pencatat = buatPencatat({ varian: adaptor.varian, alamatKontrak: await k.getAddress(), jaringan });
  const pasien = peran.pasien.address;

  // Keadaan sesaat sebelum tindakan penyerang (K19 kedelapan dan kesepuluh); serangan hanya sah bila izin penyerang sudah dicabut
  async function konteks() {
    if (await k.izinAktif(pasien, peran.dokter.address)) throw new Error("izin Dokter masih aktif; serangan tidak sah");
    return { jumlahPenerima: await penerimaAktif(k, pasien), jumlahBerkasPasien: (await k.daftarBerkasPasien(pasien)).length };
  }

  // M1 dan M8 bernilai keberhasilan serangan (K19 kelima). Skenario dekripsi (S1a, S1b, S2): satu baris M1 dan
  // satu baris M8. Skenario logika kontrak (S3–S5): hanya M8, satu baris per skenario.
  let jumlahBaris = 0;
  function catatHasil(hasil, ktk, kode = ["M1", "M8"]) {
    for (const h of hasil) {
      const nilai = h.berhasil ? "berhasil" : "gagal";
      log(`${h.skenario}: serangan ${h.berhasil ? "BERHASIL" : "GAGAL"} — ${h.rinci}`);
      const catatan = h.id !== undefined ? { skenario: h.skenario, berkas: h.id, versi: h.versi + 1 }
                                         : { skenario: h.skenario, percobaan: h.jumlahPercobaan, ...(h.lapisan ? { lapisan: h.lapisan } : {}) };
      for (const kd of kode) {
        pencatat.catat({ kode: kd, nomor: NOMOR_JALAN, nilai, ukuranBerkas: h.ukuran, ...ktk, catatan });
        jumlahBaris++;
      }
    }
    return hasil.every((h) => (h.berhasil ? "berhasil" : "gagal") === adaptor.ekspektasi[h.skenario]);
  }

  // S1a dan S1b (langkah 3.4)
  judul("S1a dan S1b (langkah 3.4)");
  const ktk1 = await konteks();
  const sesuai1 = catatHasil([...(await s1a({ k, alur })), ...(await s1b({ k, adaptor, alur }))], ktk1);
  log(`KESIMPULAN 3.4: S1a dan S1b ${sesuai1 ? "sesuai" : "TIDAK sesuai"} matriks ekspektasi Varian ${adaptor.varian}`);

  // S2 (langkah 3.5): Rumah Sakit memperbarui berkas lama dan menulis berkas baru sesudah pencabutan
  judul("S2 (langkah 3.5)");
  await siapkanS2({ adaptor, alur, log });
  const ktk2 = await konteks();
  const { hasil: hasilS2, pembanding } = await s2({ k, adaptor, alur, log });
  const sesuai2 = catatHasil(hasilS2, ktk2);
  subjudul("pembanding S2: berkas baru (log saja, bukan baris CSV)");
  for (const p of pembanding) log(p.rinci); // log saja, bukan baris CSV (klarifikasi S2)
  const tertutup = pembanding.length > 0 && pembanding.every((p) => p.tertutup);
  log(`KESIMPULAN 3.5: S2 ${sesuai2 ? "sesuai" : "TIDAK sesuai"} matriks ekspektasi Varian ${adaptor.varian}; ` +
              `pembanding berkas baru ${tertutup ? "tertutup" : "TIDAK tertutup"}`);

  // S4 (langkah 3.6): hanya M8; ukuran_berkas dikosongkan karena S4 tidak memakai isi berkas apa pun
  // (tafsiran sementara atas K19 kedelapan, dikonfirmasi chat utama sebelum Tahap 4)
  judul("S4 access control bypass (langkah 3.6)");
  const ktk4 = await konteks();
  const sesuai4 = catatHasil(await s4({ k, adaptor, alur, luar: await ambilPihakLuar(), log }), ktk4, ["M8"]);
  log(`KESIMPULAN 3.6: S4 ${sesuai4 ? "sesuai" : "TIDAK sesuai"} ekspektasi Varian ${adaptor.varian} (gagal)`);

  // S3 (langkah 3.7): hanya M8. Dijalankan sesudah S4 karena mencabut hak tulis Rumah Sakit. Konteks dibaca
  // sebelum balapan, saat Rumah Sakit masih penerima aktif (K19 keputusan kesepuluh)
  judul("S3 front-running (langkah 3.7)");
  const ktk3 = await konteks();
  const hasilS3 = await s3({ k, adaptor, alur, log });
  const sesuai3 = catatHasil(hasilS3, ktk3, ["M8"]);
  subjudul("pembanding S3: biaya dibalik (log saja, bukan baris CSV)");
  const pemb3 = await pembandingS3({ k, adaptor, alur, log });
  log(pemb3.rinci); // log saja, bukan baris CSV
  log(`KESIMPULAN 3.7: S3 ${sesuai3 ? "sesuai" : "TIDAK sesuai"} ekspektasi Varian ${adaptor.varian} (berhasil); ` +
              `pembanding: urutan transaksi ${pemb3.urutanMenentukan ? "menentukan hasil" : "TIDAK terbukti menentukan hasil"}`);

  // S5 (langkah 3.8): hanya M8; ukuran_berkas dikosongkan seperti S4 (tafsiran sementara, dikonfirmasi chat utama).
  // Konteks dibaca sebelum percobaan: bila S5 berhasil, izin Dokter aktif kembali dan konteks() menolak
  judul("S5 replay (langkah 3.8)");
  const ktk5 = await konteks();
  const hasilS5 = await s5({ k, alur, log });
  const sesuai5 = catatHasil(hasilS5, ktk5, ["M8"]) && hasilS5.every((h) => h.lapisan === "protokol");

  // S6 (langkah 3.8): tidak berlaku, tanpa baris M8 (K26); log bukti dari kode yang terpasang
  judul("S6 reentrancy (langkah 3.8)");
  const bukti6 = await s6({ k, adaptor });
  log(bukti6.rinci);
  log(`KESIMPULAN 3.8: S5 ${sesuai5 ? "sesuai" : "TIDAK sesuai"} ekspektasi Varian ${adaptor.varian} (gagal, lapisan protokol); ` +
      `S6 ${bukti6.berlaku ? "PERLU DITINJAU: ada instruksi pemanggil, laporkan ke chat utama" : "tidak berlaku, tanpa baris M8"}`);

  fs.mkdirSync(FOLDER_PENGEMBANGAN, { recursive: true });
  const waktu = new Date().toISOString().replace(/[:.]/g, "-");
  const tujuan = path.join(FOLDER_PENGEMBANGAN, `skenario_varian${adaptor.varian}_${jaringan}_${waktu}.csv`);
  fs.writeFileSync(tujuan, pencatat.keCsv());
  judul("Keluaran");
  log(`CSV ditulis ke ${tujuan} (${jumlahBaris} baris data)`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
