// Isi kolom `jaringan` pada CSV (K19, K25). Skrip skenario hanya berjalan di jaringan yang dikenali di sini.
// `localhost` (simpul `npx hardhat node`) dikenali sejak D4b untuk skenario Varian 3, karena proxy Python tidak dapat
// menjangkau jaringan dalam proses (K34 keempat). Labelnya sama dengan jaringan dalam proses: keduanya Hardhat 2.29.1,
// chainId 31337, aturan gas osaka. Peran di localhost belum ditetapkan (peran.js), sehingga skenario belum berjalan di
// sana. Simpul yang sama dipakai demonstrasi (Setup bagian 2); skenario yang dijalankan di simpul mengubah keadaannya.
const DIKENALI = {
  hardhat: { label: "hardhat-lokal", chainId: 31337n }, // jaringan Hardhat dalam proses
  localhost: { label: "hardhat-lokal", chainId: 31337n }, // simpul Hardhat yang terus menyala (K34 keempat)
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
