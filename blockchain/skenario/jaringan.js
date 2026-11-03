// Isi kolom `jaringan` pada CSV (K19, K25). Skrip skenario hanya berjalan di jaringan yang dikenali di sini.
// `localhost` sengaja tidak dikenali: itu simpul demonstrasi Sistem A (Setup bagian 2), bukan tempat skenario.
const DIKENALI = {
  hardhat: { label: "hardhat-lokal", chainId: 31337n }, // jaringan Hardhat dalam proses
  sepolia: { label: "sepolia", chainId: 11155111n }, // jalan resmi 4.6 (K25, K31); hanya bila .env ada
};

/** Label jaringan untuk CSV. Menolak jaringan yang tidak dikenali atau chainId yang tidak cocok. */
async function kenaliJaringan(network, penyedia) {
  const d = DIKENALI[network.name];
  if (!d) throw new Error(`jaringan "${network.name}" ditolak; yang dikenali: ${Object.keys(DIKENALI).join(", ")}`);
  const { chainId } = await penyedia.getNetwork();
  if (chainId !== d.chainId) throw new Error(`chainId ${chainId} tidak cocok dengan ${network.name} (${d.chainId})`);
  return d.label;
}

module.exports = { kenaliJaringan };
