// Adaptor Varian 1 (K11, K14). Hal yang khusus VarianStatis dikumpulkan di sini, agar skrip skenario
// tidak bergantung varian (K25). Varian 2 dan 3 kelak menambah adaptor dengan bentuk yang sama.
// Fungsi lain (daftarkan kunci, unggah, beri izin, cabut) ditambahkan pada langkah 3.3.
const { ethers } = require("hardhat");

module.exports = {
  varian: "1",
  namaKontrak: "VarianStatis",

  /** Memasang kontrak baru dan menunggu sampai terpasang. */
  async pasang() {
    const k = await ethers.deployContract("VarianStatis");
    await k.waitForDeployment();
    return k;
  },
};
