// Titik masuk skrip skenario (Tahap 3). Langkah 3.3: persiapan alur; skenario diisi pada langkah 3.4–3.8.
// Jalankan dari folder blockchain, simpul IPFS menyala:  npx hardhat run skenario/jalankan.js
// Tanpa --network: jaringan Hardhat dalam proses, rantai baru setiap kali; simpul demonstrasi tidak tersentuh.
const fs = require("fs");
const path = require("path");
const { ethers, network } = require("hardhat");
const { kenaliJaringan } = require("./jaringan");
const { ambilPeran } = require("./peran");
const { siapkanAlur } = require("./alur");
const adaptor = require("./varian1");

// Keluaran jalan pengembangan Tahap 3 tidak di-commit (K26), sehingga disimpan di luar repositori
const FOLDER_PENGEMBANGAN = path.join(__dirname, "../../../percobaan/tahap3-skenario");

async function main() {
  const { buatPencatat } = await import("../../shared/instrumentasi.js"); // modul ES dari folder shared
  const jaringan = await kenaliJaringan(network, ethers.provider);
  const peran = await ambilPeran();
  const alur = await siapkanAlur({ adaptor, peran, log: console.log });
  const alamat = await alur.kontrak.getAddress();
  const pencatat = buatPencatat({ varian: adaptor.varian, alamatKontrak: alamat, jaringan });

  // Skenario S1a sampai S6 ditambahkan di sini pada langkah 3.4–3.8

  fs.mkdirSync(FOLDER_PENGEMBANGAN, { recursive: true });
  const waktu = new Date().toISOString().replace(/[:.]/g, "-");
  const tujuan = path.join(FOLDER_PENGEMBANGAN, `skenario_varian${adaptor.varian}_${jaringan}_${waktu}.csv`);
  fs.writeFileSync(tujuan, pencatat.keCsv());
  console.log(`CSV ditulis ke ${tujuan}`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
