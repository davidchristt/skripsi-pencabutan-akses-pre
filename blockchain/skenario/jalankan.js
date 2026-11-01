// Titik masuk skrip skenario (Tahap 3 dan 4). Persiapan alur, lalu S1a dan S1b (3.4), S2 (3.5), S4 (3.6), S3 (3.7), S5 dan S6 (3.8).
// Jalankan dari folder blockchain, simpul IPFS menyala:  npx hardhat run skenario/jalankan.js
// Tanpa --network: jaringan Hardhat dalam proses, rantai baru setiap kali; simpul demonstrasi tidak tersentuh.
// Dua mode. Tanpa JALAN_RESMI: mode pengembangan, CSV ke folder percobaan. Dengan JALAN_RESMI bernilai 1, 2, atau 3
// (di cmd: set JALAN_RESMI=1): jalan pemeriksaan resmi ke-n (K26); CSV dan log terminal ke results/ (K28).
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { ethers, network } = require("hardhat");
const { kenaliJaringan } = require("./jaringan");
const { ambilPeran, ambilPihakLuar } = require("./peran");
const { siapkanAlur, siapkanS2 } = require("./alur");
const { s1a, s1b, s2, s3, pembandingS3, s4, s5, s6, penerimaAktif } = require("./serangan");
const adaptor = require("./varian1");

const AKAR_REPO = path.join(__dirname, "../..");
// Keluaran jalan pengembangan tidak di-commit (K26), sehingga disimpan di luar repositori
const FOLDER_PENGEMBANGAN = path.join(__dirname, "../../../percobaan/tahap3-skenario");
// Log kerja jalan resmi, ditulis selama jalan; disalin ke results/ hanya bila jalan selesai tanpa galat
const FOLDER_KERJA_RESMI = path.join(__dirname, "../../../percobaan/tahap4-skenario");
// Jalur yang menentukan hasil jalan; jalan resmi ditolak bila ada perubahan belum di-commit di sini
const JALUR_DIPERIKSA = ["blockchain/skenario", "blockchain/contracts", "blockchain/hardhat.config.js",
  "blockchain/package.json", "blockchain/package-lock.json", "shared", "testdata/skenario"];

// nomor dipakai sebagai nomor_pengulangan: 1 pada mode pengembangan, n pada jalan resmi ke-n
function bacaMode() {
  const nilai = (process.env.JALAN_RESMI ?? "").trim();
  if (nilai === "") return { resmi: false, nomor: 1 };
  if (!/^[123]$/.test(nilai)) throw new Error(`JALAN_RESMI harus 1, 2, atau 3, bukan "${nilai}"`);
  return { resmi: true, nomor: Number(nilai) };
}

const git = (...arg) => execFileSync("git", arg, { cwd: AKAR_REPO, encoding: "utf8" }).trim();
const relatif = (b) => path.relative(AKAR_REPO, b).split(path.sep).join("/");
const stempel = () => new Date().toISOString().replace(/[:.]/g, "-");

// Syarat jalan resmi: jalur yang menentukan hasil sudah di-commit, sehingga commit mewakili kode yang dijalankan
function periksaCommit() {
  const perubahan = git("status", "--porcelain", "--untracked-files=all", "--", ...JALUR_DIPERIKSA);
  if (perubahan) throw new Error(`jalan resmi ditolak: ada perubahan belum di-commit\n${perubahan}`);
  return git("rev-parse", "HEAD");
}

// Tampilan log: judul per langkah, baris rinci menjorok, baris KESIMPULAN ditandai ">>".
// Hanya tata letak; isi setiap baris tidak berubah. Pada jalan resmi setiap baris juga ditulis ke berkas log saat tercetak.
let berkasLog = null;
function cetak(teks) {
  console.log(teks);
  if (berkasLog) fs.appendFileSync(berkasLog, `${teks}\n`);
}
const judul = (t) => cetak(`\n=== ${t} ===`);
const subjudul = (t) => cetak(`  --- ${t} ---`);
const log = (s) => cetak(s.startsWith("KESIMPULAN") ? `  >> ${s}` : `     ${s}`);

async function main() {
  const mode = bacaMode();
  const commit = mode.resmi ? periksaCommit() : null;
  const { buatPencatat } = await import("../../shared/instrumentasi.js"); // modul ES dari folder shared
  const jaringan = await kenaliJaringan(network, ethers.provider);

  // Jalan resmi: berkas tujuan ditetapkan dan diperiksa sebelum transaksi pertama; hasil yang sudah ada tidak ditimpa
  let tujuanCsv, tujuanLog;
  if (mode.resmi) {
    const folder = path.join(AKAR_REPO, "results", "skenario", `varian${adaptor.varian}`, jaringan);
    const dasar = `skenario_varian${adaptor.varian}_${jaringan}_jalan${mode.nomor}`;
    tujuanCsv = path.join(folder, `${dasar}.csv`);
    tujuanLog = path.join(folder, `${dasar}_log.txt`);
    for (const b of [tujuanCsv, tujuanLog]) {
      if (fs.existsSync(b)) throw new Error(`jalan resmi ditolak: ${relatif(b)} sudah ada dan tidak ditimpa`);
    }
    fs.mkdirSync(FOLDER_KERJA_RESMI, { recursive: true });
    berkasLog = path.join(FOLDER_KERJA_RESMI, `${dasar}_${stempel()}_log.txt`);
    judul(`Jalan resmi ${mode.nomor} dari 3 (K26), Varian ${adaptor.varian}`);
    log(`commit ${commit}`);
    log(`tanpa perubahan belum di-commit di ${JALUR_DIPERIKSA.join(", ")}`);
    log(`mulai ${new Date().toISOString()}; Node ${process.version}; Hardhat ${require("hardhat/package.json").version}; ` +
        `jaringan ${jaringan} (chainId ${(await ethers.provider.getNetwork()).chainId})`);
  }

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
        pencatat.catat({ kode: kd, nomor: mode.nomor, nilai, ukuranBerkas: h.ukuran, ...ktk, catatan });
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

  if (mode.resmi) {
    fs.mkdirSync(path.dirname(tujuanCsv), { recursive: true });
    fs.writeFileSync(tujuanCsv, pencatat.keCsv(), { flag: "wx" }); // wx: gagal bila berkas sudah ada
    judul("Keluaran");
    log(`CSV ditulis ke ${relatif(tujuanCsv)} (${jumlahBaris} baris data)`);
    log(`selesai ${new Date().toISOString()}; log terminal disalin ke ${relatif(tujuanLog)}`);
    fs.copyFileSync(berkasLog, tujuanLog, fs.constants.COPYFILE_EXCL);
    return;
  }
  fs.mkdirSync(FOLDER_PENGEMBANGAN, { recursive: true });
  const tujuan = path.join(FOLDER_PENGEMBANGAN, `skenario_varian${adaptor.varian}_${jaringan}_${stempel()}.csv`);
  fs.writeFileSync(tujuan, pencatat.keCsv());
  judul("Keluaran");
  log(`CSV ditulis ke ${tujuan} (${jumlahBaris} baris data)`);
}

main().catch((e) => {
  console.error(e);
  if (berkasLog) {
    fs.appendFileSync(berkasLog, `GALAT: ${require("util").inspect(e)}\n`); // sama dengan yang tercetak, termasuk penyebab
    console.error(`jalan resmi terhenti karena galat; log kerja tersimpan di ${berkasLog}`);
  }
  process.exitCode = 1;
});
