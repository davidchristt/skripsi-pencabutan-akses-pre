require("@nomicfoundation/hardhat-chai-matchers");
const fs = require("fs");
const path = require("path");

// Jaringan `sepolia` (jalan resmi 4.6, K25 dan K31) hanya ada bila .env ada dan lengkap, sehingga `npx hardhat node`,
// skrip demonstrasi, dan jalan Hardhat lokal tetap berjalan tanpa .env (K26). Urutan akun: Pasien, Rumah Sakit,
// Dokter (K27). Nilai .env tidak pernah dicetak; .env diabaikan Git; format URL diperiksa periksaEnv.js.
const BERKAS_ENV = path.join(__dirname, ".env");
const networks = {};
if (fs.existsSync(BERKAS_ENV)) {
  process.loadEnvFile(BERKAS_ENV);
  const url = (process.env.SEPOLIA_RPC_URL ?? "").trim();
  const kunci = ["KUNCI_PASIEN", "KUNCI_RUMAH_SAKIT", "KUNCI_DOKTER"].map((n) => (process.env[n] ?? "").trim());
  if (url && kunci.every((k) => /^(0x)?[0-9a-fA-F]{64}$/.test(k))) {
    networks.sepolia = { url, chainId: 11155111, accounts: kunci.map((k) => (k.startsWith("0x") ? k : `0x${k}`)) };
  }
}

module.exports = {
  solidity: {
    version: "0.8.24",
    settings: {
      evmVersion: "shanghai",
      optimizer: { enabled: true, runs: 200 },
    },
  },
  networks,
};
