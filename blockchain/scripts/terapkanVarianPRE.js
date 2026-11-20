// Menerapkan VarianPRE (Varian 3) ke simpul Hardhat lokal untuk antarmuka dan proxy (langkah A3c; pilihan R Tahap 5),
// lalu menuliskan alamat serta ABI untuk antarmuka dan konfigurasi proxy (K34 keempat). Dijalankan SESUDAH
// terapkanVarianStatis.js (A3) dan terapkanVarianRotasiKunci.js (A3b): skrip menolak bila kontrak Varian 1 dan 2 belum
// ada di alamat yang tercatat di berkas kontraknya, sehingga di simpul baru VarianPRE selalu dipasang akun #0 pada
// nonce ketiga dan alamatnya tetap. Skrip Varian 1 dan 2 tidak diubah.
//   npx hardhat run scripts/terapkanVarianPRE.js --network localhost
const fs = require("fs");
const path = require("path");
const { ethers, network, artifacts } = require("hardhat");
const { isiKonfigurasi } = require("../skenario/layananVarian3");

const FOLDER_KONTRAK = path.join(__dirname, "../../frontend/src/kontrak");
const KONFIGURASI_PROXY = path.join(__dirname, "../../proxy/konfigurasi/localhost.json");
const PRASYARAT = [
  ["VarianStatis.json", "A3 (terapkanVarianStatis.js)"],
  ["VarianRotasiKunci.json", "A3b (terapkanVarianRotasiKunci.js)"],
];

async function main() {
  // Konfigurasi Sepolia (Tahap 6) bukan lingkup skrip ini; proxy hanya mengenal localhost dan sepolia
  if (network.name !== "localhost") throw new Error("hanya untuk --network localhost (simpul npx hardhat node)");
  for (const [berkas, langkah] of PRASYARAT) {
    const jalur = path.join(FOLDER_KONTRAK, berkas);
    if (!fs.existsSync(jalur)) throw new Error(`${berkas} belum ada; jalankan langkah ${langkah} lebih dahulu`);
    const { alamat } = JSON.parse(fs.readFileSync(jalur, "utf8"));
    if ((await ethers.provider.getCode(alamat)) === "0x") {
      throw new Error(`rantai ini belum memuat kontrak di ${alamat} (${berkas}); jalankan langkah ${langkah} lebih dahulu`);
    }
  }
  const k = await ethers.deployContract("VarianPRE");
  await k.waitForDeployment();
  const rc = await k.deploymentTransaction().wait();
  const { chainId } = await ethers.provider.getNetwork();
  const artefak = await artifacts.readArtifact("VarianPRE");
  const keluaran = { varian: 3, jaringan: network.name, chainId: Number(chainId), alamat: await k.getAddress(), abi: artefak.abi };
  const tujuan = path.join(FOLDER_KONTRAK, "VarianPRE.json");
  fs.mkdirSync(FOLDER_KONTRAK, { recursive: true });
  fs.writeFileSync(tujuan, JSON.stringify(keluaran, null, 2));
  // Lima medan K34 keempat; sidik kode di alamat itu dicocokkan dulu dengan hasil kompilasi
  const konfigurasi = await isiKonfigurasi({ provider: ethers.provider, artefak, alamat: keluaran.alamat,
    blokPemasangan: rc.blockNumber });
  fs.mkdirSync(path.dirname(KONFIGURASI_PROXY), { recursive: true });
  fs.writeFileSync(KONFIGURASI_PROXY, `${JSON.stringify(konfigurasi, null, 2)}\n`);
  console.log(`VarianPRE di ${keluaran.alamat} (${network.name}, chainId ${keluaran.chainId}), blok pemasangan ${rc.blockNumber}`);
  console.log(`ditulis ke ${path.relative(process.cwd(), tujuan)}`);
  console.log(`ditulis ke ${path.relative(process.cwd(), KONFIGURASI_PROXY)} (sidik kode ${konfigurasi.sidikKode.slice(0, 8)}…)`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
