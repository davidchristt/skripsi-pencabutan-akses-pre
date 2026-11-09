// Langkah 5.2c (K17 kelima konsekuensi 2): jumlah bungkusan terbanyak dalam satu transaksi pemberian izin Varian 2.
// Pemberian izin Varian 2 membungkus kunci setiap versi setiap berkas (K17 keenam), sehingga satuannya bungkusan.
// Batas yang mengikat: batas gas per transaksi EIP-7825 (2^24) dengan aturan osaka Hardhat 2.29.1.
// Bukan data M2. Di Sepolia diukur ulang dengan aturan Glamsterdam (K32, butir verifikasi 19).
const { ethers, network } = require("hardhat");

const BATAS = 16_777_216n; // 2^24
const CID = "Qm" + "1".repeat(44); // panjang CIDv0 (K22)
const HASH = ethers.keccak256("0x01");

/** Kontrak baru berisi `berkas` berkas, masing-masing `versi` versi; bungkusan dokter untuk setiap versi. */
async function siapkan(berkas, versi, m) {
  const [pasien, dokter] = await ethers.getSigners();
  const kp = m.buatPasanganKunci(), kd = m.buatPasanganKunci();
  const k = await ethers.deployContract("VarianRotasiKunci");
  await k.connect(dokter).daftarkanKunciPublik(kd.kunciPublik);
  const id = [], ke = [], b = [];
  for (let i = 1; i <= berkas; i++) {
    for (let v = 0; v < versi; v++) {
      const aes = m.buatKunci();
      const bp = await m.bungkus(kp.kunciPublik, aes);
      if (v === 0) await k.connect(pasien).daftarBerkas(pasien.address, CID, HASH, bp, [], []);
      else await k.connect(pasien).tambahVersi(i, CID, HASH, bp, [], []);
      id.push(i); ke.push(v); b.push(await m.bungkus(kd.kunciPublik, aes)); // bungkusan sungguhan 129 bita
    }
  }
  const gas = (n) => k.connect(pasien).berikanIzin.estimateGas(dokter.address, false, id.slice(0, n), ke.slice(0, n), b.slice(0, n));
  const kirim = (n) => k.connect(pasien).berikanIzin(dokter.address, false, id.slice(0, n), ke.slice(0, n), b.slice(0, n), { gasLimit: BATAS });
  return { gas, kirim, b, stok: b.length };
}

/** n terbesar dengan perkiraan gas (eth_estimateGas) <= BATAS; transaksi n itu lalu dikirim dan gasUsed-nya dicatat. */
async function ukur(label, { gas, kirim, b, stok }) {
  let lo = 1, hi = stok;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const g = await gas(mid).catch(() => BATAS + 1n);
    if (g <= BATAS) lo = mid; else hi = mid - 1;
  }
  if (lo === stok) throw new Error(`${label}: stok ${stok} bungkusan habis sebelum batas tercapai`);
  const g1 = await gas(1), g2 = await gas(2), gMax = await gas(lo);
  console.log(`[${label}] gas 1 bungkusan ${g1}, tambahan bungkusan kedua ${g2 - g1}`);
  console.log(`[${label}] bungkusan maksimum ${lo}, gas ${gMax}`);
  const lebih = await gas(lo + 1).then((g) => `gas ${g}`, (e) => `ditolak: ${e.shortMessage ?? e.message}`);
  console.log(`[${label}] ${lo + 1} bungkusan: ${lebih}`);
  const rc = await (await kirim(lo)).wait();
  console.log(`[${label}] transaksi ${lo} bungkusan dikirim: status ${rc.status}, gasUsed ${rc.gasUsed}`);
  // Bungkusan berakhiran 0x00 tidak mengisi slot data terakhirnya, sehingga gasnya lebih kecil (uji sandbox Sistem C, 9 November 2026)
  console.log(`[${label}] bungkusan berakhiran 0x00 di antara ${lo}: ${b.slice(0, lo).filter((x) => x[x.length - 1] === 0).length}`);
}

async function main() {
  if (network.name !== "hardhat") throw new Error("Skrip ini hanya untuk jaringan Hardhat dalam proses (tanpa --network)");
  const m = {};
  for (const n of ["ecies", "enkripsi"]) Object.assign(m, await import(`../../shared/${n}.js`));
  console.log(`jaringan ${network.name}, hardfork ${network.config.hardfork}, batas per transaksi ${BATAS}`);
  await ukur("berkas 1 versi", await siapkan(160, 1, m));
  await ukur("berkas 2 versi", await siapkan(90, 2, m));
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
