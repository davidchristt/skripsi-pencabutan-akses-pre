// Menerapkan VarianStatis ke simpul Hardhat lokal (K18 ketiga) dan menuliskan alamat serta ABI untuk antarmuka.
const fs = require("fs");
const path = require("path");
const { ethers, network, artifacts } = require("hardhat");

async function main() {
  const k = await ethers.deployContract("VarianStatis");
  await k.waitForDeployment();
  const { chainId } = await ethers.provider.getNetwork();
  const keluaran = {
    varian: 1,
    jaringan: network.name,
    chainId: Number(chainId),
    alamat: await k.getAddress(), // dicatat sebagai data penelitian (Rencana)
    abi: (await artifacts.readArtifact("VarianStatis")).abi,
  };
  const tujuan = path.join(__dirname, "../../frontend/src/kontrak/VarianStatis.json");
  fs.mkdirSync(path.dirname(tujuan), { recursive: true });
  fs.writeFileSync(tujuan, JSON.stringify(keluaran, null, 2));
  console.log(`VarianStatis di ${keluaran.alamat} (${network.name}, chainId ${keluaran.chainId})`);
  console.log(`ditulis ke ${path.relative(process.cwd(), tujuan)}`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });