// Butir verifikasi 14: jumlah berkas terbanyak dalam satu transaksi pemberian izin Varian 1.
// Batas yang mengikat: batas gas per transaksi EIP-7825 (2^24), berlaku di Sepolia dan di Hardhat 2.29.1 (osaka).
const { ethers, network } = require("hardhat");

const BATAS = 16_777_216n; // 2^24
const STOK = 160; // jumlah berkas yang didaftarkan lebih dahulu

async function main() {
  const { buatPasanganKunci, bungkus } = await import("../../shared/ecies.js");
  const { buatKunci } = await import("../../shared/enkripsi.js");
  const [pasien, dokter] = await ethers.getSigners();
  const kp = buatPasanganKunci(), kd = buatPasanganKunci();
  const k = await ethers.deployContract("VarianStatis");
  await k.connect(dokter).daftarkanKunciPublik(kd.kunciPublik);

  const cid = "Qm" + "1".repeat(44); // panjang CIDv0 (K22)
  const hash = ethers.keccak256("0x01");
  const ulang = [];
  for (let i = 0; i < STOK; i++) {
    const aes = buatKunci();
    await k.connect(pasien).daftarBerkas(pasien.address, cid, hash, await bungkus(kp.kunciPublik, aes), [], []);
    ulang.push(await bungkus(kd.kunciPublik, aes)); // bungkusan sungguhan 129 bita untuk dokter
  }
  const id = ulang.map((_, i) => i + 1);
  const gas = (n) => k.connect(pasien).berikanIzin.estimateGas(dokter.address, false, id.slice(0, n), ulang.slice(0, n));

  let lo = 1, hi = STOK; // cari n terbesar dengan gas <= BATAS
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const g = await gas(mid).catch(() => BATAS + 1n);
    if (g <= BATAS) lo = mid; else hi = mid - 1;
  }
  const g1 = await gas(1), g2 = await gas(2), gMax = await gas(lo);
  console.log(`jaringan ${network.name}, hardfork ${network.config.hardfork}, batas per transaksi ${BATAS}`);
  console.log(`gas 1 berkas ${g1}, tambahan per berkas ${g2 - g1}`);
  console.log(`berkas maksimum ${lo}, gas ${gMax}`);
  const lebih = await gas(lo + 1).then((g) => `gas ${g}`, (e) => `ditolak: ${e.shortMessage ?? e.message}`);
  console.log(`${lo + 1} berkas: ${lebih}`);
  const tx = await k.connect(pasien).berikanIzin(dokter.address, false, id.slice(0, lo), ulang.slice(0, lo), { gasLimit: BATAS });
  console.log(`transaksi ${lo} berkas dikirim: status ${(await tx.wait()).status}`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });