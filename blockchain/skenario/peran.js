// Akun per peran untuk skrip skenario. Di jaringan `hardhat` pemetaannya sama dengan antarmuka Sistem A
// (frontend/src/peran.js): akun #1 Pasien, #2 Rumah Sakit, #3 Dokter. Akun #4 dipakai sebagai pihak luar (S4),
// sengaja di luar ambilPeran agar persiapan alur (pendaftaran kunci per peran) tidak berubah.
// Akun uji Hardhat tidak pernah dipakai di Sepolia (K18). Di `sepolia` (K27): akun dari .env dengan urutan
// Pasien, Rumah Sakit, Dokter (hardhat.config.js), dicocokkan lima karakter awal alamatnya.
const { ethers, network } = require("hardhat");
const { AWALAN, NAMA_PERAN } = require("./sepolia46");

function wajibHardhat() {
  if (network.name !== "hardhat") throw new Error(`peran untuk jaringan "${network.name}" belum ditetapkan`);
}

async function ambilPeran() {
  if (network.name === "sepolia") {
    const [pasien, rumahSakit, dokter] = await ethers.getSigners();
    const peran = { pasien, rumahSakit, dokter };
    for (const [n, awalan] of Object.entries(AWALAN)) {
      const a = peran[n]?.address ?? "";
      if (!a.toLowerCase().startsWith(awalan)) {
        throw new Error(`akun ${NAMA_PERAN[n]} di .env tidak cocok: alamatnya ${a.slice(0, 7)}…, seharusnya ${awalan}… (K27)`);
      }
    }
    return peran;
  }
  wajibHardhat();
  const [, pasien, rumahSakit, dokter] = await ethers.getSigners();
  return { pasien, rumahSakit, dokter };
}

/** Pihak luar: tidak pernah diberi izin dan tidak memegang bahan apa pun (S4). */
async function ambilPihakLuar() {
  wajibHardhat();
  return (await ethers.getSigners())[4];
}

module.exports = { ambilPeran, ambilPihakLuar };
