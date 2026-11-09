// Menerapkan VarianRotasiKunci (Varian 2) ke simpul Hardhat lokal (K18 ketiga, K34 kelima) dan menuliskan alamat
// serta ABI untuk antarmuka. Dijalankan SESUDAH terapkanVarianStatis.js, agar alamat Varian 1 tetap yang tercatat di
// Setup (akun #0, nonce pertama). Skrip Varian 1 tidak diubah.
const fs = require("fs");
const path = require("path");
const { ethers, network, artifacts } = require("hardhat");

async function main() {
  const k = await ethers.deployContract("VarianRotasiKunci");
  await k.waitForDeployment();
  const { chainId } = await ethers.provider.getNetwork();
  const keluaran = {
    varian: 2,
    jaringan: network.name,
    chainId: Number(chainId),
    alamat: await k.getAddress(),
    abi: (await artifacts.readArtifact("VarianRotasiKunci")).abi,
  };
  const tujuan = path.join(__dirname, "../../frontend/src/kontrak/VarianRotasiKunci.json");
  fs.mkdirSync(path.dirname(tujuan), { recursive: true });
  fs.writeFileSync(tujuan, JSON.stringify(keluaran, null, 2));
  console.log(`VarianRotasiKunci di ${keluaran.alamat} (${network.name}, chainId ${keluaran.chainId})`);
  console.log(`ditulis ke ${path.relative(process.cwd(), tujuan)}`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
