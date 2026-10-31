// Akun per peran untuk skrip skenario. Di jaringan `hardhat` pemetaannya sama dengan antarmuka Sistem A
// (frontend/src/peran.js): akun #1 Pasien, #2 Rumah Sakit, #3 Dokter. Akun #4 dipakai sebagai pihak luar (S4),
// sengaja di luar ambilPeran agar persiapan alur (pendaftaran kunci per peran) tidak berubah.
// Akun uji Hardhat tidak pernah dipakai di Sepolia (K18); pemetaan Sepolia (K27) ditambahkan pada langkah 4.5.
const { ethers, network } = require("hardhat");

function wajibHardhat() {
  if (network.name !== "hardhat") throw new Error(`peran untuk jaringan "${network.name}" belum ditetapkan`);
}

async function ambilPeran() {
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
