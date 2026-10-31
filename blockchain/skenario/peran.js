// Akun per peran untuk skrip skenario. Di jaringan `hardhat` pemetaannya sama dengan antarmuka Sistem A
// (frontend/src/peran.js): akun #1 Pasien, #2 Rumah Sakit, #3 Dokter.
// Akun uji Hardhat tidak pernah dipakai di Sepolia (K18); pemetaan Sepolia (K27) ditambahkan pada langkah 4.5.
const { ethers, network } = require("hardhat");

async function ambilPeran() {
  if (network.name !== "hardhat") throw new Error(`peran untuk jaringan "${network.name}" belum ditetapkan`);
  const [, pasien, rumahSakit, dokter] = await ethers.getSigners();
  return { pasien, rumahSakit, dokter };
}

module.exports = { ambilPeran };
