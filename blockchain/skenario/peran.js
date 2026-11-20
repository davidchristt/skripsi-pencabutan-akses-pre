// Akun per peran untuk skrip skenario. Di jaringan `hardhat` pemetaannya sama dengan antarmuka Sistem A
// (frontend/src/peran.js): akun #1 Pasien, #2 Rumah Sakit, #3 Dokter. Akun #4 dipakai sebagai pihak luar (S4),
// sengaja di luar ambilPeran agar persiapan alur (pendaftaran kunci per peran) tidak berubah.
// Di `localhost` (simpul npx hardhat node, pilihan P Tahap 5): akun #5 Pasien, #6 Rumah Sakit, #7 Dokter, dan #8
// pihak luar, karena simpul itu dipakai juga antarmuka (#0 pemasang kontrak, #1–#3 di MetaMask) dan pengujian proxy
// memakai #10, #12, dan #13; transaksi skenario dan kunci klien-umbral miliknya terpisah dari keduanya.
// Akun uji Hardhat tidak pernah dipakai di Sepolia (K18). Di `sepolia` (K27): akun dari .env dengan urutan
// Pasien, Rumah Sakit, Dokter (hardhat.config.js), dicocokkan lima karakter awal alamatnya.
const { ethers, network } = require("hardhat");
const { AWALAN, NAMA_PERAN } = require("./sepolia46");

// Nomor akun uji per jaringan Hardhat: Pasien, Rumah Sakit, Dokter, lalu pihak luar
const NOMOR_AKUN = { hardhat: [1, 2, 3, 4], localhost: [5, 6, 7, 8] };

function nomorAkun() {
  const n = NOMOR_AKUN[network.name];
  if (!n) throw new Error(`peran untuk jaringan "${network.name}" belum ditetapkan`);
  return n;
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
  const n = nomorAkun();
  const akun = await ethers.getSigners();
  return { pasien: akun[n[0]], rumahSakit: akun[n[1]], dokter: akun[n[2]] };
}

/** Pihak luar: tidak pernah diberi izin dan tidak memegang bahan apa pun (S4). */
async function ambilPihakLuar() {
  const n = nomorAkun();
  return (await ethers.getSigners())[n[3]];
}

module.exports = { ambilPeran, ambilPihakLuar };
